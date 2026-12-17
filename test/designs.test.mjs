// Draft products stay out of the store, dark garments lead, and the design files are sound.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { getCatalog, isDraft } from "../src/printify.ts";
import { DESIGNS, REFRESH } from "../designs/designs.mjs";
import { inkSpan, cupScale, MUG_FACE, TUMBLER_MAX_SCALE } from "../designs/printify.mjs";
import { deflateSync } from "node:zlib";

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

/** A w x h RGBA PNG, transparent except columns [x0, x1), with the given row filter. */
function png(w, h, x0, x1, filter = 0) {
  const rows = [];
  for (let y = 0; y < h; y++) {
    const row = Buffer.alloc(w * 4);
    for (let x = x0; x < x1; x++) row.writeUInt32BE(0x112233ff, x * 4);
    if (filter === 1) for (let i = row.length - 1; i >= 4; i--) row[i] = (row[i] - row[i - 4]) & 255; // Sub
    rows.push(Buffer.from([filter]), row);
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    return Buffer.concat([len, Buffer.from(type, "ascii"), data, Buffer.alloc(4)]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(Buffer.concat(rows))), chunk("IEND", Buffer.alloc(0))]);
}

test("a mug or tumbler design is measured by its ink, not its canvas", () => {
  for (const filter of [0, 1]) assert.deepEqual(inkSpan(png(100, 4, 30, 70, filter)), { left: 0.3, right: 0.7 });
});

test("wide mug designs shrink to fit the front; narrow ones keep the template scale", () => {
  // Wide: the ink ends up MUG_FACE of the file at the template's scale, so it reads whole.
  assert.equal(cupScale("Mug", 0.9212, { left: 0.2, right: 0.8 }), +((0.9212 * MUG_FACE) / 0.6).toFixed(4));
  assert.equal(cupScale("Mug", 0.9212, { left: 0.45, right: 0.55 }), 0.9212);
  // Never bigger than the template, never bigger than the tumbler cap.
  assert.ok(cupScale("Mug", 0.9212, { left: 0, right: 1 }) < 0.9212);
  assert.equal(cupScale("Tumbler", 0.42, { left: 0.45, right: 0.55 }), TUMBLER_MAX_SCALE);
});
