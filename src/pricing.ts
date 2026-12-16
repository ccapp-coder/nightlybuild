// Retail prices: set once, by product type, in wrangler.toml (RETAIL_PRICES_CENTS).
//
// Printify holds a retail price on every variant of all 288 products. Before 2026-12-16 the
// store charged exactly that number (read through the catalog). Now the store's own table
// wins: it is applied to the catalog as it leaves getCatalog(), so the product page, cards,
// cart quote, Stripe line items and the Product schema all read the same number, and a
// price change is one line in wrangler.toml with no Printify edits.
//
// Sizes that Printify prices higher than the product's base size (the 2XL tee, +$6.00)
// keep that same upcharge on top of the new base price.
import type { Catalog, NBProduct } from "./types.ts";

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

/** One product priced from the table. Products of a type not in the table keep Printify's price. */
export function priceProduct(p: NBProduct, table: PriceTable): NBProduct {
  const base = table[p.productType];
  if (base === undefined || !p.variants.length) return p;
  const enabled = p.variants.filter((v) => v.is_enabled);
  const floor = Math.min(...(enabled.length ? enabled : p.variants).map((v) => v.price));
  const variants = p.variants.map((v) => ({ ...v, price: base + Math.max(0, v.price - floor) }));
  const live = variants.filter((v) => v.is_enabled).map((v) => v.price);
  const prices = live.length ? live : variants.map((v) => v.price);
  return { ...p, variants, priceMin: Math.min(...prices), priceMax: Math.max(...prices) };
}

export function priceCatalog(catalog: Catalog, table: PriceTable): Catalog {
  if (!Object.keys(table).length) return catalog;
  return { ...catalog, products: catalog.products.map((p) => priceProduct(p, table)) };
}
