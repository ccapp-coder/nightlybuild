// The home page "Featured" strip: a small, varied pick from the catalog.
import type { NBProduct } from "./types.ts";

export const FEATURED_MAX = 12;

/** Types in the order the strip cycles through them. */
const TYPE_ORDER: NBProduct["productType"][] = ["Hoodie", "Tee", "Tumbler", "Mug", "Other"];

/**
 * Up to `max` products for the Featured strip.
 *
 * Any product tagged "featured" in Printify comes first, in catalog order. The rest is
 * filled newest first (Printify lists newest first), cycling hoodie, tee, tumbler, mug so
 * the strip shows the range, and never repeating a design name, so it reads as twelve
 * different designs rather than one design on four blanks.
 */
export function pickFeatured(products: NBProduct[], max = FEATURED_MAX): NBProduct[] {
  const picked: NBProduct[] = [];
  const usedIds = new Set<string>();
  const usedNames = new Set<string>();
  const take = (p: NBProduct) => {
    picked.push(p);
    usedIds.add(p.id);
    usedNames.add(p.title.toLowerCase());
  };

  for (const p of products) {
    if (picked.length >= max) return picked;
    if (p.tags.some((t) => t.trim().toLowerCase() === "featured")) take(p);
  }

  const queues = TYPE_ORDER.map((type) => products.filter((p) => p.productType === type));
  let progressed = true;
  while (picked.length < max && progressed) {
    progressed = false;
    for (const queue of queues) {
      if (picked.length >= max) break;
      while (queue.length) {
        const p = queue.shift()!;
        if (usedIds.has(p.id) || usedNames.has(p.title.toLowerCase())) continue;
        take(p);
        progressed = true;
        break;
      }
    }
  }

  // A small catalog may not have enough distinct names: fill with whatever is left.
  for (const p of products) {
    if (picked.length >= max) break;
    if (!usedIds.has(p.id)) take(p);
  }
  return picked;
}
