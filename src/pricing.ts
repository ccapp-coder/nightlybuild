// Retail prices: set once, by product type, in wrangler.toml (RETAIL_PRICES_CENTS).
//
// Printify holds a retail price on every variant of all 288 products. Before 2026-12-16 the
// store charged exactly that number (read through the catalog). Now the store's own table
// wins: it is applied to the catalog as it leaves getCatalog(), so the product page, cards,
// cart quote, Stripe line items and the Product schema all read the same number, and a
// price change is one line in wrangler.toml with no Printify edits.
//
// Size upcharges follow real cost (Dillon, 2026-12-17: "2XL should only increase if it
// costs more to make it"). Each variant carries Printify's production cost. The cheapest
// enabled variant of a product is the base and pays the table price. A variant that costs
// more pays the table price plus the cost difference, rounded up to the next whole dollar.
// A size that costs the same as the base pays the base price.
//
// A catalog cached before costs were read has no cost on its variants. Until it is rebuilt
// (seconds, in the background) such a product keeps the old rule: Printify's own retail
// upcharge on top of the table price, which is exactly what the store charged before.
import type { Catalog, NBProduct, NBVariant } from "./types.ts";

export type ProductType = NBProduct["productType"];
export type PriceTable = Partial<Record<ProductType, number>>;

const TYPES: ProductType[] = ["Tee", "Mug", "Tumbler", "Hoodie", "Other"];

/** "Hoodie=5700,Tee=2900" -> { Hoodie: 5700, Tee: 2900 }. Bad entries are ignored. */
export function parsePriceTable(raw: unknown): PriceTable {
  const table: PriceTable = {};
  for (const part of String(raw ?? "").split(",")) {
    const [k, v] = part.split("=").map((s) => s.trim());
    const type = TYPES.find((t) => t.toLowerCase() === (k ?? "").toLowerCase());
    if (!type || !/^\d+$/.test(v ?? "")) continue;
    const cents = Number(v);
    if (cents > 0) table[type] = cents;
  }
  return table;
}

/** Cents up to the next whole dollar: 225 -> 300, 200 -> 200, 0 -> 0. */
export function upToDollar(cents: number): number {
  return cents <= 0 ? 0 : Math.ceil(cents / 100) * 100;
}

const hasCost = (v: NBVariant) => typeof v.cost === "number" && Number.isFinite(v.cost) && v.cost > 0;

/** What each variant costs above the product's cheapest one, as a price upcharge in cents. */
export function sizeUpcharges(p: NBProduct): Map<number, number> {
  const enabled = p.variants.filter((v) => v.is_enabled);
  const pool = enabled.length ? enabled : p.variants;
  const out = new Map<number, number>();
  if (pool.length && p.variants.every(hasCost)) {
    const floor = Math.min(...pool.map((v) => v.cost as number));
    for (const v of p.variants) out.set(v.id, upToDollar((v.cost as number) - floor));
  } else {
    const floor = Math.min(...pool.map((v) => v.price));
    for (const v of p.variants) out.set(v.id, Math.max(0, v.price - floor));
  }
  return out;
}

/** One product priced from the table. Products of a type not in the table keep Printify's price. */
export function priceProduct(p: NBProduct, table: PriceTable): NBProduct {
  const base = table[p.productType];
  if (base === undefined || !p.variants.length) return p;
  const up = sizeUpcharges(p);
  const variants = p.variants.map((v) => ({ ...v, price: base + (up.get(v.id) ?? 0) }));
  const live = variants.filter((v) => v.is_enabled).map((v) => v.price);
  const prices = live.length ? live : variants.map((v) => v.price);
  return { ...p, variants, priceMin: Math.min(...prices), priceMax: Math.max(...prices) };
}

export function priceCatalog(catalog: Catalog, table: PriceTable): Catalog {
  if (!Object.keys(table).length) return catalog;
  return { ...catalog, products: catalog.products.map((p) => priceProduct(p, table)) };
}
