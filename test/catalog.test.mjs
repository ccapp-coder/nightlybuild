// Display names and the Featured pick. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { displayName, slugify } from "../src/printify.ts";
import { pickFeatured } from "../src/featured.ts";

test("drops the ' - Nightly Build ...' suffix and keeps the kind", () => {
  assert.deepEqual(displayName("GAINS COMPILE OVERNIGHT - Nightly Build Hoodie"), { name: "GAINS COMPILE OVERNIGHT", kind: "Hoodie" });
  assert.deepEqual(displayName("THE 11PM CLUB - Nightly Build T-Shirt"), { name: "THE 11PM CLUB", kind: "T-Shirt" });
  assert.deepEqual(displayName("SUDO SLEEP LATER - Nightly Build Ceramic Mug 11oz"), { name: "SUDO SLEEP LATER", kind: "Ceramic Mug 11oz" });
  assert.deepEqual(displayName("rm -rf doubts - Nightly Build Insulated Tumbler"), { name: "rm -rf doubts", kind: "Insulated Tumbler" });
  assert.deepEqual(displayName("FOUNDER MODE: ON - Nightly Build Hoodie"), { name: "FOUNDER MODE: ON", kind: "Hoodie" });
});

test("titles without the suffix are left alone", () => {
  assert.deepEqual(displayName("Plain Tee"), { name: "Plain Tee", kind: null });
  assert.deepEqual(displayName("PRE-REVENUE POST-DOUBT"), { name: "PRE-REVENUE POST-DOUBT", kind: null });
});

test("handles still come from the full title, so product URLs do not change", () => {
  assert.equal(
    slugify("GAINS COMPILE OVERNIGHT - Nightly Build Hoodie", "6a64b7ab1c50def8930477ab"),
    "gains-compile-overnight-nightly-build-hoodie-0477ab"
  );
});

let n = 0;
function product(title, productType, tags = []) {
  n += 1;
  return { id: "p" + n, title, productType, tags };
}
const DESIGNS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N"];
// Newest first, the way Printify lists them: each design on all four blanks.
const catalog = DESIGNS.flatMap((d) => [
  product(d, "Hoodie"),
  product(d, "Tumbler"),
  product(d, "Mug"),
  product(d, "Tee"),
]);

test("Featured shows 12 products, cycling types, with no repeated design", () => {
  const picks = pickFeatured(catalog);
  assert.equal(picks.length, 12);
  assert.deepEqual(picks.slice(0, 4).map((p) => p.productType), ["Hoodie", "Tee", "Tumbler", "Mug"]);
  assert.equal(new Set(picks.map((p) => p.title)).size, 12);
  assert.equal(new Set(picks.map((p) => p.id)).size, 12);
});

test("products tagged 'featured' lead the strip", () => {
  const tagged = [...catalog];
  tagged[40] = { ...tagged[40], tags: ["Featured"] };
  const picks = pickFeatured(tagged);
  assert.equal(picks[0].id, tagged[40].id);
  assert.equal(picks.length, 12);
});

test("a small catalog fills what it can", () => {
  const few = [product("X", "Tee"), product("X", "Hoodie"), product("Y", "Mug")];
  assert.equal(pickFeatured(few).length, 3);
  assert.equal(pickFeatured([]).length, 0);
});
