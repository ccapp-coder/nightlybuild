// The gallery shows only photos of the chosen colour. Before 2026-12-24 every colour also
// showed the black shirt's back, folded and hanging photos. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { getCatalog } from "../src/printify.ts";
import worker from "../src/worker.ts";

// The four blanks as Printify lists them: camera angles per colour, 2 sizes per garment.
const BLANKS = {
  Hoodie: { title: "Hoodie", colors: ["White", "Sport Grey", "Black", "Charcoal", "Navy"], cams: ["front", "back", "back-2", "folded"], sizes: ["S", "M"] },
  Tee: { title: "T-Shirt", colors: ["White", "Natural", "Black", "Athletic Heather", "Dark Grey Heather", "Navy"], cams: ["front-2", "back-2", "folded", "hanging-1"], sizes: ["S", "M"] },
  Tumbler: { title: "Insulated Tumbler", colors: ["Black", "White"], cams: ["front", "left", "back", "right"], sizes: ["20oz"] },
  Mug: { title: "Ceramic Mug 11oz", colors: [], cams: ["front", "left", "right", "context-1"], sizes: ["11oz"] },
};
const src = (id, color, cam) => `https://img.test/${id}/${encodeURIComponent(color || "plain")}/${cam}.jpg`;

function raw(id, { title, colors, cams, sizes }, extraImages = []) {
  const list = colors.length ? colors : [""];
  const vid = (c, s) => 1000 + c * 10 + s;
  return {
    id, title: `X - Nightly Build ${title}`, tags: [], description: "", blueprint_id: 1, print_provider_id: 1,
    options: [
      ...(colors.length ? [{ type: "color", values: colors.map((c, i) => ({ id: 100 + i, title: c, colors: ["#000000"] })) }] : []),
      { type: "size", values: sizes.map((s, i) => ({ id: 1 + i, title: s })) },
    ],
    variants: list.flatMap((c, i) => sizes.map((s, j) => ({ id: vid(i, j), title: s, options: [...(c ? [100 + i] : []), 1 + j], price: 2650, cost: 1000, is_enabled: true }))),
    images: [
      ...list.flatMap((c, i) => cams.map((cam) => ({ src: src(id, c, cam), variant_ids: sizes.map((_, j) => vid(i, j)), position: cam.startsWith("front") ? "front" : "other", is_default: c === "Black" && cam === cams[0] }))),
      ...extraImages,
    ],
  };
}
const RAWS = Object.entries(BLANKS).map(([id, b]) => raw(id, b));

async function catalogOf(products) {
  const real = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ data: products }));
  try {
    const env = { PRINTIFY_SHOP_ID: "1", PRINTIFY_API_TOKEN: "x", CATALOG_KV: { get: async () => null, put: async () => {} } };
    return await getCatalog(env, true);
  } finally {
    globalThis.fetch = real;
  }
}

// The browser's own function, from public/js/render.js.
const NB = {};
vm.runInNewContext(readFileSync(new URL("../public/js/render.js", import.meta.url), "utf8"), { NB });
const photosFor = (p, color) => [...NB.photosFor(p, color)];

async function apiProduct(catalog, id) {
  const env = { CATALOG_KV: { get: async (k) => (k === "catalog:v4" ? structuredClone(catalog) : null), put: async () => {} } };
  const res = await worker.fetch(new Request(`https://nb.test/api/product?id=${id}`), env, { waitUntil() {} });
  return (await res.json()).product;
}

test("every colour of every blank shows all of its own photos and nobody else's", async () => {
  const catalog = await catalogOf(RAWS);
  for (const [id, b] of Object.entries(BLANKS)) {
    const p = await apiProduct(catalog, id);
    for (const color of b.colors) {
      const got = photosFor(p, color);
      assert.deepEqual([...got].sort(), b.cams.map((cam) => src(id, color, cam)).sort(), `${id} ${color}`);
      assert.equal(got[0], p.variants.find((v) => v.color === color).image, `${id} ${color}: opens on the photo the picker shows`);
    }
  }
});

test("a product with no colours keeps its whole gallery", async () => {
  const p = await apiProduct(await catalogOf(RAWS), "Mug");
  assert.equal(photosFor(p, null).length, 4);
});

test("a photo Printify ties to no variant is left out of the colour galleries", async () => {
  const p = await apiProduct(await catalogOf([raw("t", BLANKS.Tee, [{ src: "https://img.test/loose.jpg", variant_ids: [] }])]), "t");
  for (const c of BLANKS.Tee.colors) assert.ok(!photosFor(p, c).includes("https://img.test/loose.jpg"));
});

test("without the colour map (a page or catalog from before this change) only the colour's own photo shows", () => {
  const p = {
    images: ["black-front", "black-back", "white-front"], colors: [{ name: "Black" }, { name: "White" }],
    variants: [{ color: "Black", image: "black-front" }, { color: "White", image: "white-front" }],
  };
  assert.deepEqual(photosFor(p, "White"), ["white-front"]);
});
