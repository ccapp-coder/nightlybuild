// Prices and free shipping, end to end through the real Worker with the real wrangler.toml
// config: a fake Printify catalog in KV, and fetch() stubbed to capture what goes to Stripe.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker from "../src/worker.ts";
import { parsePriceTable, priceProduct, upToDollar } from "../src/pricing.ts";

/** [vars] from wrangler.toml, so these tests check the config that actually ships. */
function tomlVars() {
  const toml = readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8");
  const block = toml.split(/^\[vars\]\s*$/m)[1].split(/^\[/m)[0];
  const vars = {};
  for (const m of block.matchAll(/^([A-Z_]+)\s*=\s*"([^"]*)"/gm)) vars[m[1]] = m[2];
  return vars;
}
const VARS = tomlVars();

function variant(id, size, price, color = "Black", cost) {
  return { id, color, colorHex: "#000", size, price, ...(cost ? { cost } : {}), is_enabled: true, image: null };
}
function product(id, productType, bp, pp, variants) {
  const prices = variants.map((v) => v.price);
  return {
    id, handle: id, title: id.toUpperCase(), kind: productType, description: "", tags: [],
    productType, drop: null, priceMin: Math.min(...prices), priceMax: Math.max(...prices),
    colors: [{ name: "Black", hex: "#000" }], sizes: [...new Set(variants.map((v) => v.size))],
    images: [], variants, blueprint_id: bp, print_provider_id: pp,
  };
}
// Printify's retail prices as they were on 2026-12-16 (what the store used to charge), and
// the real production costs read from the Printify API on 2026-12-17.
const RAW = [
  product("hoodie", "Hoodie", 1, 10, [variant(101, "S", 5350, "Black", 2355), variant(102, "XL", 5350, "Black", 2355), variant(103, "2XL", 5350, "Black", 2580)]),
  product("tee", "Tee", 2, 20, [variant(201, "S", 2650, "Black", 1177), variant(202, "XL", 2650, "Black", 1177), variant(203, "2XL", 3250, "Black", 1438)]),
  product("mug", "Mug", 3, 30, [variant(301, "11oz", 1600, "", 644)]),
  product("tumbler", "Tumbler", 4, 40, [variant(401, "20oz", 4700, "Black", 2179), variant(402, "20oz", 4700, "White", 2179)]),
];
function profile(ids, first, extra, countries) {
  return { variant_ids: ids, first_item: { cost: first, currency: "USD" }, additional_items: { cost: extra, currency: "USD" }, countries };
}
// Real US costs (Monster Digital hoodie etc.), and a rest-of-world rate for everything.
const SHIP = {
  "ship:1:10": [profile([101, 102, 103], 799, 209, ["US"]), profile([101, 102, 103], 1899, 999, ["REST_OF_THE_WORLD"])],
  "ship:2:20": [profile([201, 202, 203], 449, 209, ["US"]), profile([201, 202, 203], 1039, 459, ["REST_OF_THE_WORLD"])],
  "ship:3:30": [profile([301], 669, 669, ["US"]), profile([301], 1499, 1499, ["REST_OF_THE_WORLD"])],
  "ship:4:40": [profile([401, 402], 1099, 1099, ["US"]), profile([401, 402], 2299, 2299, ["REST_OF_THE_WORLD"])],
};

function makeEnv(overrides = {}) {
  const kv = new Map(Object.entries({ "catalog:v3": { updatedAt: Date.now(), products: RAW }, ...SHIP }));
  return {
    ...VARS,
    STRIPE_SECRET_KEY: "sk_test_dummy",
    ...overrides,
    CATALOG_KV: {
      get: async (k) => (kv.has(k) ? structuredClone(kv.get(k)) : null),
      put: async (k, v) => kv.set(k, JSON.parse(v)),
    },
    ASSETS: { fetch: async () => new Response("asset") },
  };
}
const ctx = { waitUntil() {} };

let stripeForms = [];
globalThis.fetch = async (url, init) => {
  if (String(url).startsWith("https://api.stripe.com/")) {
    stripeForms.push(new URLSearchParams(init.body));
    return new Response(JSON.stringify({ id: "cs_test_1", url: "https://checkout.stripe.test/1" }), { status: 200 });
  }
  throw new Error("unexpected network call: " + url);
};

async function call(env, path, body) {
  const init = body ? { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } } : {};
  const res = await worker.fetch(new Request("https://nightlybuild.test" + path, init), env, ctx);
  return { status: res.status, body: await res.json() };
}
async function checkout(env, items, country = "US") {
  stripeForms = [];
  const res = await call(env, "/api/checkout", { country, items });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(stripeForms.length, 1);
  const form = stripeForms[0];
  const units = [];
  for (let i = 0; form.has(`line_items[${i}][quantity]`); i++) {
    units.push(Number(form.get(`line_items[${i}][price_data][unit_amount]`)));
  }
  return {
    units,
    shipping: Number(form.get("shipping_options[0][shipping_rate_data][fixed_amount][amount]")),
    shippingName: form.get("shipping_options[0][shipping_rate_data][display_name]"),
  };
}
const item = (productId, variantId, quantity = 1) => ({ productId, variantId, quantity });

// ---- the config itself ----

test("wrangler.toml sets the new prices by type, and free US shipping at $100", () => {
  assert.deepEqual(parsePriceTable(VARS.RETAIL_PRICES_CENTS), { Hoodie: 5700, Tee: 2900, Mug: 1900, Tumbler: 4900 });
  assert.equal(VARS.US_FREE_SHIPPING_OVER_CENTS, "10000");
  assert.equal(VARS.SHIPPING_PRICING, "round_up");
});

test("the price table ignores junk", () => {
  assert.deepEqual(parsePriceTable("hoodie=5700, Tee = 2900,Mug=abc,Nope=1,Tumbler=-5"), { Hoodie: 5700, Tee: 2900 });
  assert.equal(priceProduct(RAW[1], {}), RAW[1], "a type not in the table keeps Printify's price");
});

// ---- size upcharges follow real cost ----

test("a bigger size pays only what it costs extra to make, rounded up to a whole dollar", () => {
  const hoodie = priceProduct(RAW[0], { Hoodie: 5700 });
  assert.deepEqual(hoodie.variants.map((v) => [v.size, v.price]), [["S", 5700], ["XL", 5700], ["2XL", 6000]]);
  assert.equal(hoodie.priceMin, 5700);
  assert.equal(hoodie.priceMax, 6000);
  const tee = priceProduct(RAW[1], { Tee: 2900 });
  assert.deepEqual(tee.variants.map((v) => v.price), [2900, 2900, 3200], "not Printify's +$6");
});

test("rounding: same cost pays the base, a cent more rounds up, a whole dollar stays", () => {
  assert.deepEqual([0, -50, 1, 99, 100, 101, 225, 261, 300].map(upToDollar), [0, 0, 100, 100, 100, 200, 300, 300, 300]);
  const p = product("x", "Tee", 9, 90, [
    variant(1, "S", 1000, "Black", 1000), variant(2, "M", 1000, "Black", 1000),
    variant(3, "L", 1000, "Black", 1001), variant(4, "XL", 9999, "Black", 1200), variant(5, "2XL", 1000, "Black", 1201),
  ]);
  assert.deepEqual(priceProduct(p, { Tee: 2900 }).variants.map((v) => v.price), [2900, 2900, 3000, 3100, 3200],
    "Printify's retail price plays no part once costs are known");
});

test("the base is the cheapest enabled size, not a disabled one", () => {
  const p = product("y", "Hoodie", 9, 90, [variant(1, "XS", 5000, "Black", 2000), variant(2, "S", 5350, "Black", 2355), variant(3, "2XL", 5350, "Black", 2580)]);
  p.variants[0].is_enabled = false;
  assert.deepEqual(priceProduct(p, { Hoodie: 5700 }).variants.slice(1).map((v) => v.price), [5700, 6000]);
});

test("a catalog cached before costs were read prices exactly as before", () => {
  const strip = (p) => ({ ...p, variants: p.variants.map(({ cost, ...v }) => v) });
  assert.deepEqual(priceProduct(strip(RAW[1]), { Tee: 2900 }).variants.map((v) => v.price), [2900, 2900, 3500]);
  assert.deepEqual(priceProduct(strip(RAW[0]), { Hoodie: 5700 }).variants.map((v) => v.price), [5700, 5700, 5700]);
});

test("production cost never reaches the browser", async () => {
  const env = makeEnv();
  const bodies = [
    (await call(env, "/api/catalog")).body,
    (await call(env, "/api/featured")).body,
    (await call(env, "/api/product?handle=hoodie")).body,
  ];
  for (const b of bodies) assert.ok(!/"cost"/.test(JSON.stringify(b)), JSON.stringify(b).slice(0, 200));
});

// ---- every price shown equals the price charged ----

// 2XL pays only what it costs extra to make, rounded up to a whole dollar: hoodie +$2.25 -> +$3,
// tee +$2.61 -> +$3.
const EXPECTED = { 101: 5700, 102: 5700, 103: 6000, 201: 2900, 202: 2900, 203: 3200, 301: 1900, 401: 4900, 402: 4900 };

test("product page, cards, featured, quote and Stripe all use the same price", async () => {
  const env = makeEnv();
  const catalog = (await call(env, "/api/catalog")).body.products;
  const featured = (await call(env, "/api/featured")).body.products;
  for (const p of RAW) {
    const shown = (await call(env, "/api/product?handle=" + p.id)).body.product;
    const card = catalog.find((c) => c.id === p.id);
    const feat = featured.find((c) => c.id === p.id);
    for (const v of shown.variants) {
      assert.equal(v.price, EXPECTED[v.id], `product page price, variant ${v.id}`);
      const quote = (await call(env, "/api/quote", { country: "US", items: [item(p.id, v.id)] })).body;
      assert.equal(quote.lines[0].unitAmount, v.price, `cart quote, variant ${v.id}`);
      assert.equal(quote.subtotal, v.price);
      const charged = await checkout(env, [item(p.id, v.id)]);
      assert.deepEqual(charged.units, [v.price], `Stripe unit_amount, variant ${v.id}`);
    }
    const prices = shown.variants.map((v) => v.price);
    for (const listed of [card, feat]) {
      assert.equal(listed.priceMin, Math.min(...prices));
      assert.equal(listed.priceMax, Math.max(...prices));
    }
  }
});

test("Stripe never sees Printify's old retail price", async () => {
  const charged = await checkout(makeEnv(), RAW.map((p) => item(p.id, p.variants[0].id)));
  for (const p of RAW) assert.ok(!charged.units.includes(p.variants[0].price), `${p.id} at Printify's ${p.variants[0].price}`);
  assert.deepEqual(charged.units, [5700, 2900, 1900, 4900]);
});

test("a cart holding an old price is quoted, and charged, at the current one", async () => {
  // The browser sends no price at all: whatever it stored, the quote returns the real one.
  const quote = (await call(makeEnv(), "/api/quote", { country: "US", items: [item("hoodie", 101, 2)], price: 5350 })).body;
  assert.equal(quote.lines[0].unitAmount, 5700);
  assert.equal(quote.subtotal, 11400);
});

// ---- the $100 threshold ----

test("$99.99 pays shipping, $100.00 ships free (US)", async () => {
  for (const [mug, free] of [[9999, false], [10000, true], [10001, true]]) {
    const env = makeEnv({ RETAIL_PRICES_CENTS: `Mug=${mug}` });
    const quote = (await call(env, "/api/quote", { country: "US", items: [item("mug", 301)] })).body;
    assert.equal(quote.subtotal, mug);
    assert.equal(quote.freeOver, 10000);
    const charged = await checkout(env, [item("mug", 301)]);
    if (free) {
      assert.equal(quote.shipping, 0, `at ${mug}`);
      assert.equal(charged.shipping, 0);
      assert.equal(charged.shippingName, "Free shipping");
    } else {
      assert.equal(quote.shipping, 700, `at ${mug}: break-even $6.69 + 3% rounds up to $7`);
      assert.equal(charged.shipping, 700);
    }
    assert.equal(charged.shipping, quote.shipping, "the cart shows what Stripe charges");
  }
});

test("real carts either side of $100", async () => {
  const env = makeEnv();
  const q = async (items) => (await call(env, "/api/quote", { country: "US", items })).body;
  assert.equal((await q([item("hoodie", 101), item("tee", 201)])).shipping, 1300, "$86: pays $7.99 + $4.49 (two blanks, two first items) + 3% -> $13");
  assert.equal((await q([item("hoodie", 101), item("tumbler", 401)])).shipping, 0, "$106 ships free");
  assert.equal((await q([item("hoodie", 101, 2)])).shipping, 0, "$114 ships free");
  assert.equal((await q([item("hoodie", 101), item("tee", 201), item("mug", 301)])).shipping, 0, "$105 ships free");
});

// ---- international carts never ship free ----

test("international carts never ship free, however big", async () => {
  const env = makeEnv();
  const big = [item("hoodie", 101, 4), item("tumbler", 401, 2)]; // $326
  for (const country of ["CA", "GB", "AU", "NZ", "IE"]) {
    const quote = (await call(env, "/api/quote", { country, items: big })).body;
    assert.equal(quote.country, country);
    assert.ok(quote.subtotal >= 10000);
    assert.equal(quote.freeOver, null, `${country} has no threshold`);
    assert.ok(quote.shipping > 0, `${country} pays shipping`);
    const charged = await checkout(env, big, country);
    assert.equal(charged.shipping, quote.shipping);
    assert.notEqual(charged.shippingName, "Free shipping");
  }
});

// ---- the static top bar says the configured threshold ----

test("every page's top bar matches US_FREE_SHIPPING_OVER_CENTS, worded or more", () => {
  const dollars = "$" + Number(VARS.US_FREE_SHIPPING_OVER_CENTS) / 100;
  const pages = ["index", "shop", "product", "cart", "about", "contact", "privacy", "terms", "success"];
  for (const page of pages) {
    const html = readFileSync(new URL(`../public/${page}.html`, import.meta.url), "utf8");
    const bar = html.match(/<p class="ship-bar"[^>]*>([^<]*)<\/p>/);
    assert.ok(bar, `${page}.html has the bar`);
    assert.equal(bar[1], `Free US shipping on orders of ${dollars} or more`, page);
  }
});

test("right after deploy, the old cached catalog is served at once and rebuilt in the background", async () => {
  const strip = (p) => ({ ...p, variants: p.variants.map(({ cost, ...v }) => v) });
  const env = makeEnv();
  await env.CATALOG_KV.put("catalog:v3", "null");
  await env.CATALOG_KV.put("catalog:v2", JSON.stringify({ updatedAt: Date.now(), products: RAW.map(strip) }));
  const pending = [];
  const res = await worker.fetch(new Request("https://nightlybuild.test/api/product?handle=tee"), env, { waitUntil: (p) => pending.push(p) });
  const prices = (await res.json()).product.variants.map((v) => v.price);
  assert.deepEqual(prices, [2900, 2900, 3500], "the v2 copy has no costs, so it prices as before");
  assert.equal(pending.length, 1, "a v3 rebuild was started in the background");
  await Promise.allSettled(pending);
});
