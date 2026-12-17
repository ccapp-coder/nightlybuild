// Draft products stay out of the store, dark garments lead, and the design files are sound.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { getCatalog, isDraft } from "../src/printify.ts";
import { DESIGNS, REFRESH } from "../designs/designs.mjs";

function raw(id, title, tags, colors) {
  // A Printify product: one size, the given colours in Printify's order, one front image per colour.
  const values = colors.map((name, i) => ({ id: 100 + i, title: name, colors: ["#000000"] }));
  return {
    id, title, tags, description: "", blueprint_id: 12, print_provider_id: 29,
    options: [{ type: "color", values }, { type: "size", values: [{ id: 9, title: "M" }] }],
    variants: colors.map((name, i) => ({ id: 1000 + i, title: `${name} / M`, options: [100 + i, 9], price: 2650, cost: 1177, is_enabled: true })),
    images: colors.map((name, i) => ({ src: `https://img.test/${id}/${name}.jpg`, variant_ids: [1000 + i], position: "front", is_default: i === 0 })),
  };
}

async function catalogOf(products) {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ data: products, last_page: 1 }), { status: 200 });
  try {
    const env = { PRINTIFY_SHOP_ID: "1", PRINTIFY_API_TOKEN: "x", CATALOG_KV: { get: async () => null, put: async () => {} } };
    return (await getCatalog(env, true)).products;
  } finally {
    globalThis.fetch = realFetch;
  }
}

test("a product tagged draft never reaches the store", async () => {
  assert.equal(isDraft({ tags: ["drop: night", " Draft "] }), true);
  assert.equal(isDraft({ tags: ["drafted"] }), false);
  const products = await catalogOf([
    raw("live", "LIVE - Nightly Build T-Shirt", [], ["Black"]),
    raw("new", "NEW - Nightly Build T-Shirt", ["draft"], ["Black"]),
  ]);
  assert.deepEqual(products.map((p) => p.id), ["live"]);
});

test("dark colours lead: the page opens on black and the card shows the black shirt", async () => {
  const [p] = await catalogOf([raw("t", "T - Nightly Build T-Shirt", [], ["White", "Natural", "Navy", "Black", "Athletic Heather"])]);
  assert.deepEqual(p.colors.map((c) => c.name), ["Black", "Navy", "White", "Natural", "Athletic Heather"]);
  assert.equal(p.images[0], "https://img.test/t/Black.jpg");
});

test("every design has a front and a mug, and hoodie backs only where it makes sense", () => {
  const all = [...DESIGNS, ...REFRESH];
  assert.equal(new Set(all.map((d) => d.slug)).size, all.length, "slugs are unique");
  for (const d of all) {
    assert.ok(d.front && d.mug, d.slug);
    assert.ok(["chest", "leftchest"].includes(d.placement), d.slug);
    if (d.placement === "leftchest") assert.equal(d.back, undefined, `${d.slug}: a mark has no back print`);
  }
  assert.equal(REFRESH.length, 24);
  assert.ok(REFRESH.every((d) => d.replaces), "each refresh names the product it replaces");
});

test("no em dashes in the design files", () => {
  const dir = new URL("../designs/", import.meta.url);
  for (const f of readdirSync(dir).filter((f) => /\.(mjs|py|md)$/.test(f))) {
    assert.ok(!readFileSync(new URL(f, dir), "utf8").includes("\u2014"), f);
  }
});

test("the catalog reads every page even when Printify's last_page is stale", async () => {
  // 120 products over 3 pages, while Printify claims 1 page (what happened on 2026-12-17).
  const all = Array.from({ length: 120 }, (_, i) => raw(`p${i}`, `P${i} - Nightly Build T-Shirt`, [], ["Black"]));
  const realFetch = globalThis.fetch;
  const pages = [];
  globalThis.fetch = async (url) => {
    const page = Number(new URL(String(url)).searchParams.get("page"));
    pages.push(page);
    return new Response(JSON.stringify({ data: all.slice((page - 1) * 50, page * 50), last_page: 1, total: 50 }), { status: 200 });
  };
  try {
    const env = { PRINTIFY_SHOP_ID: "1", PRINTIFY_API_TOKEN: "x", CATALOG_KV: { get: async () => null, put: async () => {} } };
    assert.equal((await getCatalog(env, true)).products.length, 120);
    assert.deepEqual(pages, [1, 2, 3]);
  } finally {
    globalThis.fetch = realFetch;
  }
});
