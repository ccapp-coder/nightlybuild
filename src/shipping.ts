// Real shipping cost for a cart, from each product's Printify shipping profile.
// Per product type (blueprint + provider): the first unit pays the first-item rate, every
// other unit the additional-item rate. Grouping by blueprint can only over-estimate.
import type { Env, NBProduct } from "./types.ts";

const PRINTIFY_API = "https://api.printify.com/v1";
const UA = "nightlybuild-store/1.0 (+https://nightlybuild.courtrightco.com)";
const SHIP_TTL = 60 * 60 * 24; // 24h

/** Countries we sell to. Checkout ships only to the one the shopper picked. */
export const SHIP_COUNTRIES = ["US", "CA", "GB", "AU", "NZ", "IE"] as const;
export type ShipCountry = (typeof SHIP_COUNTRIES)[number];

export function shipCountry(value: unknown, request: Request): ShipCountry {
  const v = String(value ?? "").toUpperCase();
  if ((SHIP_COUNTRIES as readonly string[]).includes(v)) return v as ShipCountry;
  const geo = String((request as any).cf?.country ?? "").toUpperCase();
  return (SHIP_COUNTRIES as readonly string[]).includes(geo) ? (geo as ShipCountry) : "US";
}

interface ShipProfile {
  variant_ids: number[];
  first_item: { cost: number; currency: string };
  additional_items: { cost: number; currency: string };
  countries: string[];
}

async function profiles(env: Env, bp: number, pp: number): Promise<ShipProfile[]> {
  const key = `ship:${bp}:${pp}`;
  const cached = await env.CATALOG_KV.get<ShipProfile[]>(key, "json");
  if (cached) return cached;
  const res = await fetch(`${PRINTIFY_API}/catalog/blueprints/${bp}/print_providers/${pp}/shipping.json`, {
    headers: { Authorization: `Bearer ${env.PRINTIFY_API_TOKEN}`, "User-Agent": UA },
  });
  if (!res.ok) throw new Error(`Printify shipping ${bp}/${pp} failed (${res.status})`);
  const j: any = await res.json();
  const list: ShipProfile[] = j.profiles ?? [];
  await env.CATALOG_KV.put(key, JSON.stringify(list), { expirationTtl: SHIP_TTL });
  return list;
}

function pick(list: ShipProfile[], variantId: number, country: string): ShipProfile | null {
  const forVariant = list.filter((p) => (p.variant_ids ?? []).includes(variantId));
  const pool = forVariant.length ? forVariant : list;
  return (
    pool.find((p) => p.countries.includes(country)) ??
    pool.find((p) => p.countries.includes("REST_OF_THE_WORLD")) ??
    null
  );
}

export interface ShipLine {
  product: NBProduct;
  variantId: number;
  quantity: number;
}

/** USD cents Printify will charge to ship these lines to `country`. Throws "no_shipping" if it can't. */
export async function shippingCents(env: Env, lines: ShipLine[], country: string): Promise<number> {
  const groups = new Map<string, ShipLine[]>();
  for (const l of lines) {
    const key = `${l.product.blueprint_id}:${l.product.print_provider_id}`;
    groups.set(key, [...(groups.get(key) ?? []), l]);
  }
  let total = 0;
  for (const [key, group] of groups) {
    const [bp, pp] = key.split(":").map(Number);
    if (!bp || !pp) throw new Error("no_shipping");
    const list = await profiles(env, bp, pp);
    let firstMax = 0;
    let addSum = 0;
    let addMin = Infinity;
    let units = 0;
    for (const l of group) {
      const prof = pick(list, l.variantId, country);
      if (!prof) throw new Error("no_shipping");
      firstMax = Math.max(firstMax, prof.first_item.cost);
      addSum += prof.additional_items.cost * l.quantity;
      addMin = Math.min(addMin, prof.additional_items.cost);
      units += l.quantity;
    }
    total += firstMax + addSum - (units > 0 ? addMin : 0);
  }
  return total;
}

// ---- Flat US shipping (optional, off until both vars are set in wrangler.toml) ----
//
// With US_FLAT_SHIPPING_CENTS unset, checkout charges Printify's real cost, as it always
// has. Set it and US carts pay that flat rate instead, free at or above
// US_FREE_SHIPPING_OVER_CENTS (leave that unset for no free tier). Other countries keep
// Printify's real cost either way. The store absorbs the difference, so check the numbers
// in README.md ("Shipping") before turning it on.

export interface FlatRule {
  flat: number; // cents
  freeOver: number | null; // cents, subtotal at which shipping is free
}

function cents(value: unknown): number | null {
  const s = String(value ?? "").trim();
  if (!/^\d+$/.test(s)) return null;
  return Number(s);
}

/** The flat rule for this country, or null to charge Printify's real cost. */
export function flatRule(env: Pick<Env, "US_FLAT_SHIPPING_CENTS" | "US_FREE_SHIPPING_OVER_CENTS">, country: string): FlatRule | null {
  if (country !== "US") return null;
  const flat = cents(env.US_FLAT_SHIPPING_CENTS);
  if (flat === null) return null;
  return { flat, freeOver: cents(env.US_FREE_SHIPPING_OVER_CENTS) };
}

/** What the shopper pays under a flat rule for a cart of this subtotal (cents). */
export function flatShippingCents(rule: FlatRule, subtotal: number): number {
  return rule.freeOver !== null && subtotal >= rule.freeOver ? 0 : rule.flat;
}

// ---- Break-even shipping (SHIPPING_PRICING = "round_up") ----
//
// The shopper pays what Printify charges us to ship, plus the card fee on that amount,
// rounded UP to the next whole dollar. Shipping can never cost the store money, and the
// rounding is the only margin (a few cents to under a dollar). Every country, no free tier.

/** Printify cost (cents) -> what the shopper pays (cents), rounded up to a whole dollar. */
export function roundUpShippingCents(printifyCents: number, feeBps = 300): number {
  if (!Number.isFinite(printifyCents) || printifyCents <= 0) return 0;
  const withFee = Math.ceil((printifyCents * (10000 + Math.max(0, feeBps))) / 10000);
  return Math.ceil(withFee / 100) * 100;
}

export function roundUpEnabled(env: Pick<Env, "SHIPPING_PRICING">): boolean {
  return String(env.SHIPPING_PRICING ?? "").trim() === "round_up";
}

// ---- Free US shipping over a threshold (US_FREE_SHIPPING_OVER_CENTS) ----
//
// US carts whose subtotal (after the store's prices) reaches the threshold ship free; the
// store absorbs Printify's cost. Below it, and in every other country, break-even shipping
// as above. International carts never ship free.

/** The free-shipping threshold (cents) for this country, or null when there is none. */
export function freeShippingOver(env: Pick<Env, "US_FREE_SHIPPING_OVER_CENTS">, country: string): number | null {
  if (country !== "US") return null;
  const over = cents(env.US_FREE_SHIPPING_OVER_CENTS);
  return over && over > 0 ? over : null;
}

export function qualifiesForFreeShipping(
  env: Pick<Env, "US_FREE_SHIPPING_OVER_CENTS">,
  country: string,
  subtotal: number
): boolean {
  const over = freeShippingOver(env, country);
  return over !== null && subtotal >= over;
}

/**
 * Shipping the shopper pays (cents). Always prices the cart with Printify first, so a cart
 * Printify cannot ship still fails with "no_shipping" under a flat rate.
 */
export async function chargedShippingCents(
  env: Env,
  lines: ShipLine[],
  country: string,
  subtotal: number
): Promise<{ charged: number; printify: number; flat: boolean }> {
  const printify = await shippingCents(env, lines, country);
  if (roundUpEnabled(env)) {
    if (qualifiesForFreeShipping(env, country, subtotal)) return { charged: 0, printify, flat: false };
    const bps = cents(env.SHIPPING_FEE_BPS) ?? 300;
    return { charged: roundUpShippingCents(printify, bps), printify, flat: false };
  }
  const rule = flatRule(env, country);
  if (!rule) return { charged: printify, printify, flat: false };
  return { charged: flatShippingCents(rule, subtotal), printify, flat: true };
}
