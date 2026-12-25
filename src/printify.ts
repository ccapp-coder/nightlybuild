// Printify catalog: fetch (paginated), normalize, and cache in KV.
import type { Env, Catalog, NBProduct, NBVariant, NBColor } from "./types.ts";
import { parsePriceTable, priceCatalog } from "./pricing.ts";

const PRINTIFY_API = "https://api.printify.com/v1";
// v4: products carry their photos per colour. v3: variants carry Printify's production
// cost (size upcharges follow it). Older entries simply expire.
const CACHE_KEY = "catalog:v4";
const LOCK_KEY = "catalog:v4:lock";
/** Read once after a deploy, so the first visitor doesn't wait on a full rebuild. */
const LEGACY_KEY = "catalog:v3";
/** After this the catalog is served stale while a fresh copy is built in the background. */
const FRESH_MS = 10 * 60 * 1000;
/** KV keeps a copy this long, so a visitor almost never waits on a full Printify rebuild. */
const KEEP_SECONDS = 7 * 24 * 60 * 60;
const UA = "nightlybuild-store/1.0 (+https://nightlybuild.courtrightco.com)";

// --- Public: cached catalog, stale-while-revalidate ---
//
// Building the catalog reads every Printify page (288 products is 6 pages of 50) and took
// 10 s or more. It used to live in KV for only 10 minutes, so the first visitor after each
// expiry sat on skeleton cards for the whole rebuild. Now KV keeps the last good copy for a
// week: a stale copy is served at once and refreshed in the background (ctx.waitUntil), and
// only a truly empty cache, or ?refresh=1, waits on Printify.
//
// Every catalog read goes through here, so the store's price table (src/pricing.ts) is
// applied once, on the way out, and the cached copy keeps Printify's own numbers.
export async function getCatalog(env: Env, refresh = false, ctx?: ExecutionContext): Promise<Catalog> {
  const raw = await getRawCatalog(env, refresh, ctx);
  return priceCatalog(raw, parsePriceTable(env.RETAIL_PRICES_CENTS));
}

async function getRawCatalog(env: Env, refresh: boolean, ctx?: ExecutionContext): Promise<Catalog> {
  if (!refresh) {
    const cached = await env.CATALOG_KV.get<Catalog>(CACHE_KEY, "json");
    if (cached) {
      if (ctx && Date.now() - (cached.updatedAt ?? 0) > FRESH_MS) {
        ctx.waitUntil(revalidate(env).catch((err) => console.error("catalog refresh failed:", err?.message ?? err)));
      }
      return cached;
    }
    // Right after the v4 deploy only: serve the v3 copy (same prices; without the photo map
    // each colour shows its one variant photo) and build v4 in the background. Without ctx
    // there is no background, so build now.
    if (ctx) {
      const legacy = await env.CATALOG_KV.get<Catalog>(LEGACY_KEY, "json");
      if (legacy) {
        ctx.waitUntil(revalidate(env).catch((err) => console.error("catalog refresh failed:", err?.message ?? err)));
        return legacy;
      }
    }
  }
  return rebuild(env);
}

async function rebuild(env: Env): Promise<Catalog> {
  const catalog = await buildCatalog(env);
  await env.CATALOG_KV.put(CACHE_KEY, JSON.stringify(catalog), { expirationTtl: KEEP_SECONDS });
  return catalog;
}

/** One background rebuild at a time (best effort: KV is eventually consistent). */
async function revalidate(env: Env): Promise<void> {
  if (await env.CATALOG_KV.get(LOCK_KEY)) return;
  await env.CATALOG_KV.put(LOCK_KEY, "1", { expirationTtl: 60 });
  await rebuild(env);
}

export function findProduct(catalog: Catalog, idOrHandle: string): NBProduct | undefined {
  return catalog.products.find((p) => p.id === idOrHandle || p.handle === idOrHandle);
}

export function findVariant(product: NBProduct, variantId: number): NBVariant | undefined {
  return product.variants.find((v) => v.id === variantId);
}

// --- Build the normalized catalog from the Printify API ---
async function buildCatalog(env: Env): Promise<Catalog> {
  const shopId = env.PRINTIFY_SHOP_ID;
  const raw = await fetchAllProducts(env, shopId);
  // A product tagged "draft" in Printify stays out of the store until the tag is removed,
  // so new designs can be set up and checked in Printify first (designs/README.md).
  const products = raw
    .filter((p) => !isDraft(p))
    .map(normalizeProduct)
    .filter((p): p is NBProduct => p !== null && p.variants.length > 0);
  return { updatedAt: Date.now(), products };
}

export function isDraft(p: any): boolean {
  return Array.isArray(p?.tags) && p.tags.some((t: any) => String(t).trim().toLowerCase() === "draft");
}

// Dark garments lead (designs/README.md): the first colour is what a product page opens on,
// and its front mockup is the card photo. Light colours keep Printify's order after these.
const DARK_FIRST = ["black", "navy", "charcoal", "dark grey heather", "dark heather", "black heather"];
export function darkFirst(a: NBColor, b: NBColor): number {
  const rank = (c: NBColor) => {
    const i = DARK_FIRST.indexOf(c.name.trim().toLowerCase());
    return i === -1 ? DARK_FIRST.length : i;
  };
  return rank(a) - rank(b);
}

async function fetchAllProducts(env: Env, shopId: string): Promise<any[]> {
  const all: any[] = [];
  let page = 1;
  // Printify caps limit at 50. Read pages until one comes back short: never stop at
  // last_page. On 2026-12-17 Printify kept reporting total 288 / last_page 6 while the list
  // held 372 products (84 new drafts first), and stopping at page 6 dropped 72 live
  // products from the store. The cap only guards against a runaway loop.
  const LIMIT = 50, MAX_PAGES = 100;
  for (;;) {
    const url = `${PRINTIFY_API}/shops/${shopId}/products.json?limit=${LIMIT}&page=${page}`;
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${env.PRINTIFY_API_TOKEN}`,
        "User-Agent": UA,
      },
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Printify products fetch failed (${res.status}): ${body.slice(0, 300)}`);
    }
    const json: any = await res.json();
    const data: any[] = json.data ?? [];
    all.push(...data);
    if (data.length < LIMIT || page >= MAX_PAGES) break;
    page += 1;
    if (page > 50) break; // hard safety cap
  }
  return all;
}

// --- Normalization helpers ---
function normalizeProduct(p: any): NBProduct | null {
  if (!p || !p.id) return null;

  // Map option-value id -> { type, title, hex }
  const optionMap = new Map<number, { type: string; title: string; hex: string | null }>();
  for (const opt of p.options ?? []) {
    const type = String(opt.type ?? opt.name ?? "").toLowerCase();
    for (const val of opt.values ?? []) {
      const hex = Array.isArray(val.colors) && val.colors.length ? String(val.colors[0]) : null;
      optionMap.set(val.id, { type, title: val.title, hex });
    }
  }

  // Per-variant mockup: first image (prefer front/default) whose variant_ids includes it.
  const images: any[] = Array.isArray(p.images) ? p.images : [];
  const imageForVariant = (variantId: number): string | null => {
    const matches = images.filter((im) => (im.variant_ids ?? []).includes(variantId));
    if (!matches.length) return null;
    matches.sort(imageSort);
    return matches[0]?.src ?? null;
  };

  const variants: NBVariant[] = (p.variants ?? []).map((v: any): NBVariant => {
    const { color, colorHex, size } = variantColorSize(v, optionMap);
    return {
      id: v.id,
      color,
      colorHex,
      size,
      price: typeof v.price === "number" ? v.price : Number(v.price) || 0,
      ...(Number.isFinite(Number(v.cost)) && Number(v.cost) > 0 ? { cost: Number(v.cost) } : {}),
      is_enabled: Boolean(v.is_enabled),
      image: imageForVariant(v.id),
    };
  });

  const enabled = variants.filter((v) => v.is_enabled);
  if (enabled.length === 0) return null; // nothing sellable

  const prices = enabled.map((v) => v.price);
  const priceMin = Math.min(...prices);
  const priceMax = Math.max(...prices);

  // Distinct colors / sizes from enabled variants, order preserved.
  const colors: NBColor[] = [];
  const seenColor = new Set<string>();
  const sizes: string[] = [];
  const seenSize = new Set<string>();
  for (const v of enabled) {
    if (v.color && !seenColor.has(v.color)) {
      seenColor.add(v.color);
      colors.push({ name: v.color, hex: v.colorHex });
    }
    if (v.size && !seenSize.has(v.size)) {
      seenSize.add(v.size);
      sizes.push(v.size);
    }
  }

  colors.sort(darkFirst); // stable: equal ranks keep Printify's order

  // Gallery: the lead colour's images first, then front/default images, deduped by src.
  const lead = colors.length ? new Set(enabled.filter((v) => v.color === colors[0].name).map((v) => v.id)) : null;
  const ofLead = (im: any) => (lead && (im.variant_ids ?? []).some((id: number) => lead.has(id)) ? 0 : 1);
  const sorted = [...images].sort((a, b) => ofLead(a) - ofLead(b) || imageSort(a, b));
  const gallery: string[] = [];
  const seenSrc = new Set<string>();
  for (const im of sorted) {
    if (im.src && !seenSrc.has(im.src)) {
      seenSrc.add(im.src);
      gallery.push(im.src);
    }
  }

  // Each colour's own photos, from Printify's variant_ids. Taken from the full list, not the
  // 12 kept in `images`, which run out before the last colours' back and folded photos.
  const colorImages: Record<string, string[]> = {};
  for (const { name: color } of colors) {
    const ids = new Set(enabled.filter((v) => v.color === color).map((v) => v.id));
    const own = sorted.filter((im) => im.src && (im.variant_ids ?? []).some((id: number) => ids.has(id)));
    colorImages[color] = [...new Set(own.map((im) => String(im.src)))];
  }

  const tags: string[] = Array.isArray(p.tags) ? p.tags.map((t: any) => String(t)) : [];
  const rawTitle = String(p.title ?? "Untitled");
  const { name, kind } = displayName(rawTitle);

  return {
    id: String(p.id),
    // The handle stays built from the full Printify title so every product URL that is
    // already shared or indexed keeps working.
    handle: slugify(rawTitle, String(p.id)),
    title: name,
    kind,
    description: stripHtml(String(p.description ?? "")),
    tags,
    productType: detectType(rawTitle, tags),
    drop: detectDrop(tags),
    priceMin,
    priceMax,
    colors,
    sizes,
    images: gallery.slice(0, 12),
    colorImages,
    variants,
    blueprint_id: typeof p.blueprint_id === "number" ? p.blueprint_id : null,
    print_provider_id: typeof p.print_provider_id === "number" ? p.print_provider_id : null,
  };
}

function variantColorSize(
  v: any,
  optionMap: Map<number, { type: string; title: string; hex: string | null }>
): { color: string; colorHex: string | null; size: string } {
  let color = "";
  let colorHex: string | null = null;
  let size = "";
  for (const optId of v.options ?? []) {
    const info = optionMap.get(optId);
    if (!info) continue;
    if (info.type.includes("color")) {
      color = info.title;
      colorHex = info.hex;
    } else if (info.type.includes("size")) {
      size = info.title;
    }
  }
  // Fallback: parse "Black / M"-style titles when options are missing.
  if ((!color || !size) && typeof v.title === "string" && v.title.includes("/")) {
    const parts = v.title.split("/").map((s: string) => s.trim());
    if (!color && parts[0]) color = parts[0];
    if (!size && parts[1]) size = parts[1];
  }
  return { color, colorHex, size };
}

// front/default images sort earliest
function imageSort(a: any, b: any): number {
  const score = (im: any) => {
    let s = 0;
    if (im.is_default) s -= 4;
    if (String(im.position ?? "").toLowerCase() === "front") s -= 2;
    if (im.is_selected_for_publishing) s -= 1;
    return s;
  };
  return score(a) - score(b);
}

function detectType(title: string, tags: string[]): NBProduct["productType"] {
  const hay = (title + " " + tags.join(" ")).toLowerCase();
  if (/\b(hoodie|sweatshirt|crewneck|pullover)\b/.test(hay)) return "Hoodie";
  if (/\btumbler\b/.test(hay)) return "Tumbler";
  if (/\bmug\b/.test(hay)) return "Mug";
  if (/\b(tee|t-?shirt|shirt)\b/.test(hay)) return "Tee";
  return "Other";
}

function detectDrop(tags: string[]): string | null {
  for (const t of tags) {
    const m = t.match(/^drop[:\-\s]+(.+)$/i);
    if (m) return m[1].trim();
  }
  return null;
}

/**
 * Printify titles read "GAINS COMPILE OVERNIGHT - Nightly Build Hoodie". The store shows
 * the design name alone and keeps what followed "Nightly Build" as the product kind.
 */
export function displayName(rawTitle: string): { name: string; kind: string | null } {
  const m = rawTitle.match(/^(.*\S)\s+[-\u2013\u2014|]\s+nightly build\b\s*(.*)$/i);
  if (!m) return { name: rawTitle.trim(), kind: null };
  return { name: m[1].trim(), kind: m[2].trim() || null };
}

export function slugify(title: string, id: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  const suffix = id.slice(-6);
  return base ? `${base}-${suffix}` : suffix;
}

/**
 * The generated descriptions open with the title in quotes. A title that already holds
 * quotes (GIT COMMIT -M "ONE MORE THING") then reads with doubled quotes, so drop the outer
 * pair on that opening line. Done at render time so cached catalogs are fixed too.
 * 2026-12-21.
 */
export function cleanDescription(desc: string): string {
  const s = String(desc ?? "");
  const nl = s.indexOf("\n");
  const first = nl === -1 ? s : s.slice(0, nl);
  const m = first.trim().match(/^"(.*)"$/);
  if (!m || !m[1].includes('"')) return s;
  return m[1] + (nl === -1 ? "" : s.slice(nl));
}

function stripHtml(html: string): string {
  return html
    .replace(/<\s*br\s*\/?\s*>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6])\s*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
