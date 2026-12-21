// Old hoodie links (before the 2026-12-16 move to new Printify products) 301 to the new page.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker from "../src/worker.ts";
import { slugify } from "../src/printify.ts";
import { HOODIE_MOVES_2026_12_16 as MOVES, RETIRED_HOODIES_2026_12_17 as RETIRED, movedProductId } from "../src/redirects.ts";

const MAP_FILE = readFileSync(new URL("../data/hoodie-id-map-2026-12-16.txt", import.meta.url), "utf8");
const FILE_PAIRS = [...MAP_FILE.matchAll(/^([0-9a-f]{24}) -> ([0-9a-f]{24})/gm)].map((m) => [m[1], m[2]]);

// Real titles for a few, read from Printify on 2026-12-17; the rest get a stand-in title.
const TITLES = {
  "6b22b6c0d9a92548310912f5": "SHOWED UP FOR MYSELF AGAIN - Nightly Build Hoodie",
  "6b22d9f915cf6ec2c6065e56": "BUILT WHILE YOU SLEPT - Nightly Build Hoodie",
  "6b22c2df8a0798423404d311": "PUSHED TO PROD ON A FRIDAY, LIVING ON THE EDGE - Nightly Build Hoodie",
  "6b22d1346fe67e7af80ff83a": "SHIPPING WHILE YOU'RE SLEEPING - Nightly Build Hoodie",
};
const titleOf = (id) => TITLES[id] ?? `DESIGN ${id.slice(-4)} - Nightly Build Hoodie`;

function product(id, title, productType = "Hoodie") {
  return {
    id, handle: slugify(title, id), title, kind: productType, description: "", tags: [], productType, drop: null,
    priceMin: 5700, priceMax: 5700, colors: [], sizes: ["S"], images: [],
    variants: [{ id: 1, color: "Black", colorHex: null, size: "S", price: 5350, cost: 2355, is_enabled: true, image: null }],
    blueprint_id: 77, print_provider_id: 29,
  };
}
// Every new hoodie, plus a live mug whose slug also ends in hex (it must never redirect).
const MUG = product("6a64b7f5fa6c2bfd160864a0", "SHOWED UP FOR MYSELF AGAIN - Nightly Build Ceramic Mug 11oz", "Mug");
const CATALOG = [...MOVES.map(([, n]) => product(n, titleOf(n))), MUG];
const handleOf = (newId) => CATALOG.find((p) => p.id === newId).handle;

const NOT_FOUND_HTML = readFileSync(new URL("../public/404.html", import.meta.url), "utf8");
function makeEnv(products = CATALOG) {
  const kv = new Map([["catalog:v3", { updatedAt: Date.now(), products }]]);
  return {
    RETAIL_PRICES_CENTS: "Hoodie=5700,Tee=2900,Mug=1900,Tumbler=4900",
    CATALOG_KV: { get: async (k) => (kv.has(k) ? structuredClone(kv.get(k)) : null), put: async (k, v) => kv.set(k, JSON.parse(v)) },
    ASSETS: {
      fetch: async (req) =>
        new URL(req.url).pathname === "/404"
          ? new Response(NOT_FOUND_HTML, { headers: { "content-type": "text/html" } })
          : new Response("<html><head><title>t</title></head><body></body></html>", { headers: { "content-type": "text/html" } }),
    },
  };
}
const ctx = { waitUntil() {} };
// Node has no HTMLRewriter; a live product page only needs it to pass the page through.
globalThis.HTMLRewriter ??= class { on() { return this; } transform(res) { return res; } };
async function get(path, env = makeEnv()) {
  return worker.fetch(new Request("https://nightlybuild.courtrightco.com" + path, { redirect: "manual" }), env, ctx);
}
async function expectMove(path, newId) {
  const res = await get(path);
  assert.equal(res.status, 301, `${path} should 301`);
  assert.equal(res.headers.get("location"), `https://nightlybuild.courtrightco.com/p/${handleOf(newId)}`, path);
}
async function expectNotFound(path, env) {
  const res = await get(path, env);
  assert.equal(res.status, 404, `${path} should 404`);
  assert.match(await res.text(), /Nothing at this address\./);
}

test("the redirect table is exactly data/hoodie-id-map-2026-12-16.txt", () => {
  assert.equal(FILE_PAIRS.length, 72);
  assert.deepEqual(MOVES.map((p) => [...p]), FILE_PAIRS);
  assert.equal(new Set(MOVES.map(([o]) => o.slice(-6))).size, 72, "old id suffixes are unique, so a slug names one hoodie");
  const newSuffixes = new Set(MOVES.map(([, n]) => n.slice(-6)));
  assert.ok(MOVES.every(([o]) => !newSuffixes.has(o.slice(-6))), "no old suffix is a new one");
});

test("the links from tonight's check redirect", async () => {
  await expectMove("/p/6a64b7f5fa6c2bfd160864e8", "6b22b6c0d9a92548310912f5");
  await expectMove("/p/showed-up-for-myself-again-nightly-build-hoodie-0864e8", "6b22b6c0d9a92548310912f5");
});

test("every old product id redirects to its new product page", async () => {
  for (const [oldId, newId] of MOVES) await expectMove(`/p/${oldId}`, newId);
});

test("old slugs redirect, built from the title and the old id like every slug", async () => {
  const sample = [
    ["6a447d7ba03f30df7e085c85", "6b22d9f915cf6ec2c6065e56"], // last line of the map
    ["6a465ef31b973c4d59037280", "6b22c2df8a0798423404d311"], // long title, cut at 48
    ["6a465df1a867fdbb420b7b57", "6b22d1346fe67e7af80ff83a"], // apostrophe
  ];
  for (const [oldId, newId] of sample) await expectMove(`/p/${slugify(titleOf(newId), oldId)}`, newId);
  // A title edited since the slug was shared still lands, and so does a trailing slash.
  await expectMove("/p/some-older-wording-0864e8", "6b22b6c0d9a92548310912f5");
  await expectMove("/p/showed-up-for-myself-again-nightly-build-hoodie-0864e8/", "6b22b6c0d9a92548310912f5");
  await expectMove("/p/6A64B7F5FA6C2BFD160864E8", "6b22b6c0d9a92548310912f5");
});

test("the query string survives the redirect", async () => {
  const res = await get("/p/6a64b7f5fa6c2bfd160864e8?utm_source=ig");
  assert.equal(res.status, 301);
  assert.ok(res.headers.get("location").endsWith("?utm_source=ig"));
});

test("unknown old links still get the friendly not-found page", async () => {
  await expectNotFound("/p/6a64b7f5fa6c2bfd160864e9"); // one character off
  await expectNotFound("/p/some-made-up-hoodie-abcdef");
  await expectNotFound("/p/nope");
  assert.equal(movedProductId("0864e8x"), null);
});

test("a live product is served, never redirected, even if its slug ends in hex", async () => {
  const res = await get(`/p/${MUG.handle}`);
  assert.equal(res.status, 200);
  const hoodie = await get(`/p/${handleOf("6b22b6c0d9a92548310912f5")}`);
  assert.equal(hoodie.status, 200);
});

test("a move whose new product is gone gets the not-found page, not a redirect loop", async () => {
  const env = makeEnv(CATALOG.filter((p) => p.id !== "6b22b6c0d9a92548310912f5"));
  await expectNotFound("/p/6a64b7f5fa6c2bfd160864e8", env);
});

// 2026-12-17: 48 original designs were hidden. Their hoodies were redirect targets, so an old
// link to one of them goes on to the closest live design.
const HIDDEN = new Set(RETIRED.map(([h]) => h));
const STAND_IN = new Map(RETIRED);
function afterHiding() {
  const live = CATALOG.filter((p) => !HIDDEN.has(p.id));
  for (const id of new Set(STAND_IN.values())) if (!live.some((p) => p.id === id)) live.push(product(id, titleOf(id)));
  return live;
}

test("the stand-in table covers every hidden redirect target, once, and never chains", () => {
  const targets = new Set(MOVES.map(([, n]) => n));
  assert.equal(RETIRED.length, 48);
  assert.equal(HIDDEN.size, 48, "each hidden hoodie has one stand-in");
  for (const [hidden, live] of RETIRED) {
    assert.ok(targets.has(hidden), `${hidden} is a redirect target`);
    assert.ok(!HIDDEN.has(live), `${live} stands in, so it must not be hidden too`);
  }
});

test("with the 48 hidden, every one of the 72 old hoodie links still lands on a live page", async () => {
  const products = afterHiding();
  const env = makeEnv(products);
  for (const [oldId, newId] of MOVES) {
    const want = HIDDEN.has(newId) ? STAND_IN.get(newId) : newId;
    const res = await get(`/p/${oldId}`, env);
    assert.equal(res.status, 301, oldId);
    assert.equal(res.headers.get("location"), `https://nightlybuild.courtrightco.com/p/${products.find((p) => p.id === want).handle}`, oldId);
  }
});

test("a hidden design that comes back gets its own old links again", async () => {
  // PUSHED TO PROD ON A FRIDAY is hidden; with its hoodie back in the catalog, its link goes home.
  const env = makeEnv([...afterHiding(), product("6b22c2df8a0798423404d311", titleOf("6b22c2df8a0798423404d311"))]);
  const res = await get("/p/6a465ef31b973c4d59037280", env);
  assert.equal(res.headers.get("location"), `https://nightlybuild.courtrightco.com/p/${handleOf("6b22c2df8a0798423404d311")}`);
});

test("a hidden design whose stand-in is gone too gets the not-found page", async () => {
  const stand = STAND_IN.get("6b22c2df8a0798423404d311");
  await expectNotFound("/p/6a465ef31b973c4d59037280", makeEnv(afterHiding().filter((p) => p.id !== stand)));
});
