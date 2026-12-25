// Nightly Build storefront Worker: static assets + /api/* (Printify + Stripe).
import type { Catalog, Env, NBProduct } from "./types.ts";
import { movedProduct } from "./redirects.ts";
import { getCatalog, findProduct, findVariant, cleanDescription } from "./printify.ts";
import { createCheckoutSession, verifyWebhook, retrieveSession, STORE_TAG, type CheckoutLine } from "./stripe.ts";
import { chargedShippingCents, flatRule, freeShippingOver, roundUpEnabled, shipCountry, type ShipLine } from "./shipping.ts";
import { fulfillOrder } from "./fulfillment.ts";
import { pickFeatured } from "./featured.ts";

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    try {
      if (pathname.startsWith("/api/")) {
        return await handleApi(pathname, request, env, ctx, url);
      }

      // /p/:handle has no static file, so serve the product template shell with
      // this product's metadata written into the head.
      //
      // It used to serve the bare template for ANY /p/* path, which meant every
      // product URL returned byte-identical HTML: the same "nightly build"
      // title, the same generic description, no canonical, and a 200 even for
      // slugs that do not exist. To a crawler that is one page duplicated across
      // unlimited URLs, so nothing on this store could rank on its own terms.
      if (pathname === "/p" || pathname.startsWith("/p/")) {
        return await serveProductPage(pathname, request, env, url, ctx);
      }

      // Generated here rather than served from public/sitemap.xml, which listed
      // six static pages and not one product. The shop grid is rendered
      // client-side, so there was no crawlable path to any product at all: not
      // from the sitemap, not from /shop. This is the only discovery route.
      if (pathname === "/sitemap.xml") {
        return await serveSitemap(env, ctx);
      }

      // Short, guessable addresses for the policies people look for. Both live in Terms.
      const policy = POLICY_REDIRECTS[pathname.replace(/\/+$/, "")];
      if (policy) {
        return new Response(null, { status: 301, headers: { Location: new URL(policy, url).toString(), "Cache-Control": "public, max-age=86400" } });
      }

      // The 404 template itself is not a page of its own.
      if (pathname === "/404" || pathname === "/404.html") {
        return await notFoundPage(env, request, url, "");
      }

      // Everything else: static assets (html_handling maps /shop -> /shop.html, etc.).
      // With not_found_handling = "none" an unknown path came back as an empty 404;
      // it now gets the store's own 404 page, still with a 404 status.
      const asset = await env.ASSETS.fetch(request);
      if (asset.status === 404 && (request.method === "GET" || request.method === "HEAD")) {
        return await notFoundPage(env, request, url, "");
      }
      return asset;
    } catch (err: any) {
      console.error("Unhandled error:", err?.stack ?? err);
      if (pathname.startsWith("/api/")) {
        return json({ error: "internal_error", message: String(err?.message ?? err) }, 500);
      }
      return new Response("Something broke while we were building. Try again.", { status: 500 });
    }
  },
} satisfies ExportedHandler<Env>;

const SITE_ORIGIN = "https://nightlybuild.courtrightco.com";

/** Escapes for an HTML attribute value or text node. */
function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Joins a description's lines into one run of text, ending each with a full stop when it
 * has no closing punctuation. The descriptions open with the design name on its own line,
 * which otherwise ran straight into the copy ("...THING Part of Nightly Build"). 2026-12-21.
 */
export function sentences(text: string): string {
  return String(text ?? "")
    .split(/\n+/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .map((line) => (/[.!?\u2026]["'\u201d\u2019)]*$/.test(line) ? line : line + "."))
    .join(" ");
}

/** Google renders ~155 characters of a description; cut on a word boundary. */
function clamp(s: string, max = 155): string {
  const flat = s.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  return cut.slice(0, cut.lastIndexOf(" ")).trimEnd() + "…";
}

function money(cents: number): string {
  return (cents / 100).toFixed(2);
}

/**
 * A product page with its own title, description, canonical, card and Product
 * schema, streamed through HTMLRewriter over the shared template.
 *
 * An unknown handle gets a real 404. Returning 200 for every string after /p/
 * is what let this store present unlimited near-identical pages, which spends
 * crawl budget and invites Google to collapse or drop the real ones.
 */
async function serveProductPage(
  pathname: string,
  request: Request,
  env: Env,
  url: URL,
  ctx: ExecutionContext
): Promise<Response> {
  const handle = decodeURIComponent(pathname.slice("/p/".length)).replace(/\/+$/, "");

  let product: NBProduct | undefined;
  let catalog: Catalog = { updatedAt: 0, products: [] };
  if (handle) {
    // A catalog fetch that fails must not turn a real product page into a 404:
    // that would deindex the whole store on one bad upstream response. Fall
    // through to the unmodified template instead: stale metadata beats a lie
    // about the page not existing.
    try {
      catalog = await getCatalog(env, false, ctx);
      product = findProduct(catalog, handle);
    } catch (err: any) {
      console.error("catalog lookup failed for", handle, err?.message ?? err);
      const res = await env.ASSETS.fetch(new Request(new URL("/product", url), request));
      return new Response(res.body, { status: res.status, headers: res.headers });
    }
  }

  if (!product) {
    // Hoodies that moved to new Printify products on 2026-12-16 (src/redirects.ts).
    const moved = movedProduct(catalog, handle);
    if (moved) {
      const to = new URL(`/p/${encodeURIComponent(moved.handle)}`, url);
      to.search = url.search;
      return new Response(null, { status: 301, headers: { Location: to.toString(), "Cache-Control": "public, max-age=86400" } });
    }
    return await notFoundPage(env, request, url, handle);
  }

  const canonical = `${SITE_ORIGIN}/p/${encodeURIComponent(product.handle)}`;
  // The page shows the design name alone; the tab and search result keep the kind.
  const fullName = productName(product);
  const title = `${fullName} | nightly build`;
  const description = clamp(
    sentences(cleanDescription(product.description)) || `${product.productType} from Nightly Build, printed on demand.`
  );
  const image = product.images[0] ?? `${SITE_ORIGIN}/img/og.png`;

  const schema = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: fullName,
    description,
    image: product.images.length ? product.images : [`${SITE_ORIGIN}/img/og.png`],
    sku: product.handle,
    brand: { "@type": "Brand", name: "Nightly Build" },
    offers: {
      // AggregateOffer because a product has size and colour variants spanning
      // a price range; a single Offer would have to invent one price.
      "@type": "AggregateOffer",
      url: canonical,
      priceCurrency: "USD",
      lowPrice: money(product.priceMin),
      highPrice: money(product.priceMax),
      offerCount: product.variants.length,
      availability: "https://schema.org/InStock",
    },
  };

  const inlineData = { product: publicProduct(product, true), freeShippingOverUS: freeShippingOver(env, "US") };
  const mainImage = initialImage(product);

  const res = await env.ASSETS.fetch(new Request(new URL("/product", url), request));
  if (!res.ok) return new Response(res.body, { status: res.status, headers: res.headers });

  const rewritten = new HTMLRewriter()
    .on("title", {
      element(el) {
        el.setInnerContent(title);
      },
    })
    .on('meta[name="description"]', {
      element(el) {
        el.setAttribute("content", description);
      },
    })
    .on('meta[property="og:image"]', {
      element(el) {
        el.setAttribute("content", image);
      },
    })
    .on("head", {
      element(el) {
        el.append(
          `<link rel="canonical" href="${esc(canonical)}">` +
            `<meta property="og:title" content="${esc(fullName)}">` +
            `<meta property="og:description" content="${esc(description)}">` +
            `<meta property="og:url" content="${esc(canonical)}">` +
            `<meta name="twitter:title" content="${esc(fullName)}">` +
            `<meta name="twitter:description" content="${esc(description)}">` +
            `<script type="application/ld+json">${JSON.stringify(schema).replace(/</g, "\\u003c")}</script>` +
            // The product itself, so product.js renders at once instead of fetching it,
            // and a preload for the main image so it starts with the HTML.
            `<script type="application/json" id="nb-product">${JSON.stringify(inlineData).replace(/</g, "\\u003c")}</script>` +
            (mainImage
              ? `<link rel="preload" as="image" href="${esc(printifySized(mainImage, 1200))}"` +
                (printifySrcset(mainImage) ? ` imagesrcset="${esc(printifySrcset(mainImage))}" imagesizes="${MAIN_IMAGE_SIZES}"` : "") +
                ` fetchpriority="high">`
              : ""),
          { html: true }
        );
      },
    })
    .transform(res);

  const headers = new Headers(rewritten.headers);
  headers.set("Cache-Control", "public, max-age=120");
  return new Response(rewritten.body, { status: 200, headers });
}

/** Static pages worth crawling. /cart and /success are excluded by robots.txt. */
const SITEMAP_STATIC = ["/", "/shop", "/about", "/contact", "/privacy", "/terms"];

/** sitemap.xml: the static pages plus every real product URL. */
async function serveSitemap(env: Env, ctx: ExecutionContext): Promise<Response> {
  let handles: string[] = [];
  try {
    const catalog = await getCatalog(env, false, ctx);
    handles = catalog.products.map((p) => p.handle);
  } catch (err: any) {
    // Serve the static pages rather than a 500. A sitemap that errors teaches a
    // crawler the endpoint is unreliable and gets it fetched less often.
    console.error("sitemap catalog lookup failed:", err?.message ?? err);
  }

  const urls = [
    ...SITEMAP_STATIC.map((p) => `${SITE_ORIGIN}${p}`),
    ...handles.map((h) => `${SITE_ORIGIN}/p/${encodeURIComponent(h)}`),
  ];

  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    urls.map((u) => `  <url><loc>${esc(u)}</loc></url>\n`).join("") +
    `</urlset>\n`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=600",
    },
  });
}

/** 404 for a slug with no product, marked noindex so a stray link cannot index it. */
/** Addresses that redirect into a section of Terms (2026-12-21). */
export const POLICY_REDIRECTS: Record<string, string> = {
  "/shipping": "/terms#shipping",
  "/returns": "/terms#returns",
};

/**
 * The store's 404 page (public/404.html: header, footer, a way back to the shop) with a
 * real 404 status. For an unknown product handle the detail line names it.
 */
async function notFoundPage(env: Env, request: Request, url: URL, handle: string): Promise<Response> {
  const headers = { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" };
  let page: Response | null = null;
  try {
    page = await env.ASSETS.fetch(new Request(new URL("/404", url), { method: "GET", headers: request.headers }));
  } catch (err: any) {
    console.error("404 template fetch failed", err?.message ?? err);
  }
  if (!page || !page.ok) {
    return new Response('<!doctype html><title>Not found | nightly build</title><p>Nothing at this address. <a href="/shop">Browse the shop</a></p>', { status: 404, headers });
  }
  const detail = handle
    ? `Nothing is published under &ldquo;${esc(handle)}&rdquo;. It may have sold through a drop, or the link has a typo.`
    : null;
  const body = detail
    ? new HTMLRewriter().on("[data-404-detail]", { element(el) { el.setInnerContent(detail, { html: true }); } }).transform(page).body
    : page.body;
  return new Response(request.method === "HEAD" ? null : body, { status: 404, headers });
}

async function handleApi(
  pathname: string,
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  url: URL
): Promise<Response> {
  switch (pathname) {
    case "/api/catalog":
      return apiCatalog(env, url, ctx);
    case "/api/featured":
      return apiFeatured(env, ctx);
    case "/api/product":
      return apiProduct(env, url, ctx);
    case "/api/suggest":
      return apiSuggest(env, url, ctx);
    case "/api/config":
      return json({ publishableKey: env.STRIPE_PUBLISHABLE_KEY, freeShippingOverUS: freeShippingOver(env, "US") });
    case "/api/session":
      return apiSession(env, url);
    case "/api/quote":
      if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
      return apiQuote(env, request, ctx);
    case "/api/checkout":
      if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
      return apiCheckout(env, request, ctx);
    case "/api/stripe-webhook":
      if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
      return apiWebhook(env, ctx, request);
    default:
      return json({ error: "not_found" }, 404);
  }
}

// GET /api/catalog?refresh=1  -> full normalized catalog (enabled variants only)
async function apiCatalog(env: Env, url: URL, ctx: ExecutionContext): Promise<Response> {
  const refresh = url.searchParams.get("refresh") === "1";
  const catalog = await getCatalog(env, refresh, ctx);
  const products = catalog.products.map((p) => publicProduct(p));
  return json(
    { updatedAt: catalog.updatedAt, count: products.length, products },
    200,
    { "Cache-Control": "public, max-age=120" }
  );
}

// GET /api/featured  -> the home page's Featured strip (up to 12 lean products).
// Its own small request, so the home page no longer waits on the full 200 KB catalog.
async function apiFeatured(env: Env, ctx: ExecutionContext): Promise<Response> {
  const catalog = await getCatalog(env, false, ctx);
  const products = pickFeatured(catalog.products).map((p) => publicProduct(p));
  return json({ products }, 200, { "Cache-Control": "public, max-age=120" });
}

// GET /api/product?handle=... (or ?id=...)
async function apiProduct(env: Env, url: URL, ctx: ExecutionContext): Promise<Response> {
  const key = url.searchParams.get("handle") ?? url.searchParams.get("id") ?? "";
  if (!key) return json({ error: "missing_handle" }, 400);
  const catalog = await getCatalog(env, false, ctx);
  const product = findProduct(catalog, key);
  if (!product) return json({ error: "not_found" }, 404);
  return json(
    { product: publicProduct(product, true), freeShippingOverUS: freeShippingOver(env, "US") },
    200,
    { "Cache-Control": "public, max-age=120" }
  );
}

// GET /api/suggest?product=ID  -> up to 6 related products.
// v1 logic: same product type OR a shared tag/theme, shuffled, capped.
async function apiSuggest(env: Env, url: URL, ctx: ExecutionContext): Promise<Response> {
  const key = url.searchParams.get("product") ?? "";
  const catalog = await getCatalog(env, false, ctx);
  const base = findProduct(catalog, key);
  const themeTags = new Set(
    (base?.tags ?? [])
      .map((t) => t.toLowerCase())
      .filter((t) => /founder|builder|dev|ship|build|terminal|night/.test(t))
  );

  const scored = catalog.products
    .filter((p) => p.id !== base?.id)
    .map((p) => {
      let score = 0;
      if (base && p.productType === base.productType) score += 2;
      for (const t of p.tags) if (themeTags.has(t.toLowerCase())) score += 3;
      return { p, score };
    })
    .filter((x) => (base ? x.score > 0 : true));

  // Stable-ish shuffle without Math.random (not available at module top; fine here
  // but we keep it deterministic-per-request by seeding off the base id length).
  const seed = (base?.id.length ?? 7) * 31 + catalog.products.length;
  const shuffled = seededShuffle(scored, seed).sort((a, b) => b.score - a.score);
  const picks = shuffled.slice(0, 6).map((x) => publicProduct(x.p));
  return json({ products: picks }, 200, { "Cache-Control": "public, max-age=120" });
}

// GET /api/session?id=cs_...  -> safe summary for the success page.
async function apiSession(env: Env, url: URL): Promise<Response> {
  const id = url.searchParams.get("id") ?? "";
  if (!id.startsWith("cs_")) return json({ error: "bad_id" }, 400);
  try {
    const s = await retrieveSession(env, id);
    if (s?.metadata?.store && s.metadata.store !== STORE_TAG) return json({ error: "not_found" }, 404);
    const shipping = s.shipping_details ?? s.collected_information?.shipping_details;
    return json({
      order: {
        total: s.amount_total ?? null,
        currency: s.currency ?? "usd",
        email: s.customer_details?.email ?? null,
        shippingName: shipping?.name ?? s.customer_details?.name ?? null,
        paid: s.payment_status === "paid",
      },
    });
  } catch {
    return json({ error: "not_found" }, 404);
  }
}

/** Re-price a browser cart from the live catalog. Throws a user-safe message. */
async function resolveLines(
  env: Env,
  items: any[],
  ctx: ExecutionContext
): Promise<{ lines: CheckoutLine[]; ship: ShipLine[] }> {
  if (!Array.isArray(items) || !items.length) throw new Error("empty_cart");
  const catalog = await getCatalog(env, false, ctx);
  const lines: CheckoutLine[] = [];
  const ship: ShipLine[] = [];
  for (const item of items) {
    const productId = String(item?.productId ?? "");
    const variantId = Number(item?.variantId);
    const quantity = Math.max(1, Math.min(20, Number(item?.quantity) || 1));
    if (!Number.isFinite(variantId)) continue;

    // Printify variant ids are shared across every product built on the same
    // blueprint, so we MUST match on the specific product id the customer chose.
    const owner = catalog.products.find((p) => p.id === productId);
    const variant = owner ? findVariant(owner, variantId) : undefined;
    if (!owner || !variant || !variant.is_enabled) throw new Error("invalid_item");

    const namePieces = [productName(owner)];
    if (variant.color) namePieces.push(variant.color);
    if (variant.size) namePieces.push(variant.size);
    lines.push({
      productId: owner.id,
      variantId,
      quantity,
      unitAmount: variant.price, // server-trusted cents
      name: namePieces.join(" · "),
      image: variant.image ?? owner.images[0] ?? null,
      taxCode: owner.productType === "Tee" || owner.productType === "Hoodie" ? "txcd_30011000" : "txcd_99999999",
    });
    ship.push({ product: owner, variantId, quantity });
  }
  if (!lines.length) throw new Error("no_valid_items");
  return { lines, ship };
}

// POST /api/quote  { items, country } -> { subtotal, shipping, total, country, freeOver } (USD cents)
async function apiQuote(env: Env, request: Request, ctx: ExecutionContext): Promise<Response> {
  let payload: any;
  try {
    payload = await request.json();
  } catch {
    return json({ error: "bad_json" }, 400);
  }
  const country = shipCountry(payload?.country, request);
  try {
    const { lines, ship } = await resolveLines(env, payload?.items, ctx);
    const subtotal = lines.reduce((n, l) => n + l.unitAmount * l.quantity, 0);
    const { charged } = await chargedShippingCents(env, ship, country, subtotal);
    const freeOver = roundUpEnabled(env) ? freeShippingOver(env, country) : (flatRule(env, country)?.freeOver ?? null);
    // Per-line prices, so the cart can show exactly what Stripe will charge even when a
    // price changed after the item went into the cart.
    const priced = lines.map((l) => ({ productId: l.productId, variantId: l.variantId, unitAmount: l.unitAmount, quantity: l.quantity }));
    return json(
      { country, subtotal, shipping: charged, total: subtotal + charged, freeOver, lines: priced },
      200,
      { "Cache-Control": "no-store" }
    );
  } catch (err: any) {
    return json({ error: String(err?.message ?? "quote_failed") }, 400);
  }
}

// POST /api/checkout  { items: [{ productId, variantId, quantity }], country }
async function apiCheckout(env: Env, request: Request, ctx: ExecutionContext): Promise<Response> {
  let payload: any;
  try {
    payload = await request.json();
  } catch {
    return json({ error: "bad_json" }, 400);
  }
  const country = shipCountry(payload?.country, request);
  let resolved: { lines: CheckoutLine[]; ship: ShipLine[] };
  let shipping: number;
  try {
    resolved = await resolveLines(env, payload?.items, ctx);
    const subtotal = resolved.lines.reduce((n, l) => n + l.unitAmount * l.quantity, 0);
    const quote = await chargedShippingCents(env, resolved.ship, country, subtotal);
    shipping = quote.charged;
    if (quote.flat || quote.charged === 0) {
      // What the store absorbs (or keeps) on this cart: visible in `wrangler tail`.
      console.log(`flat shipping: charged ${quote.charged}, Printify ${quote.printify}, subtotal ${subtotal}`);
    }
  } catch (err: any) {
    return json({ error: String(err?.message ?? "checkout_failed") }, 400);
  }

  const session = await createCheckoutSession(env, resolved.lines, { country, amount: shipping });
  return json({
    url: session.url,
    id: session.id,
    lines: resolved.lines.map((l) => ({ name: l.name, unitAmount: l.unitAmount, quantity: l.quantity })),
  });
}

// POST /api/stripe-webhook  -> verify signature, create Printify order.
async function apiWebhook(env: Env, ctx: ExecutionContext, request: Request): Promise<Response> {
  const payload = await request.text();
  const sig = request.headers.get("stripe-signature");
  const event = await verifyWebhook(payload, sig, env.STRIPE_WEBHOOK_SECRET);
  if (!event) return json({ error: "invalid_signature" }, 400);

  if (event.type === "checkout.session.completed") {
    const session = event.data.object;
    // The Stripe account is shared with other stores. Sessions from before the store tag
    // existed carry only metadata.cart, so accept an untagged session but never another store's.
    const store = session?.metadata?.store;
    if (store && store !== STORE_TAG) return json({ ignored: "other_store" });
    // Ensure we have full shipping details before fulfilling.
    ctx.waitUntil(
      (async () => {
        try {
          const full = await retrieveSession(env, session.id);
          await fulfillOrder(env, full);
        } catch (err) {
          console.error("Fulfillment error:", err);
        }
      })()
    );
  }
  // Always 200 quickly so Stripe doesn't retry a slow-but-successful handler.
  return json({ received: true });
}

// ---- helpers ----

/** The widths public/js/app.js offers in every srcset, and the product page's main slot. */
const IMG_WIDTHS = [200, 400, 1200];
const MAIN_IMAGE_SIZES = "(max-width: 860px) 100vw, 520px";
const PRINTIFY_IMG = /^https:\/\/images-api\.printify\.com\//;

/** Printify's image service resizes with ?s=<width>; other URLs pass through. */
export function printifySized(url: string, w: number): string {
  if (!PRINTIFY_IMG.test(url)) return url;
  return url + (url.includes("?") ? "&" : "?") + "s=" + w;
}
export function printifySrcset(url: string): string {
  if (!PRINTIFY_IMG.test(url)) return "";
  return IMG_WIDTHS.map((w) => `${printifySized(url, w)} ${w}w`).join(", ");
}

/** The image product.js shows first: the first colour's first available size. */
export function initialImage(p: NBProduct): string | null {
  const enabled = p.variants.filter((v) => v.is_enabled);
  const color = p.colors.find((c) => c.name)?.name ?? null;
  const ofColor = enabled.filter((v) => !color || v.color === color);
  const bySize = p.sizes.length
    ? p.sizes.map((s) => ofColor.find((v) => v.size === s)).find(Boolean)
    : ofColor[0];
  return bySize?.image ?? p.images[0] ?? null;
}

/** Design name plus kind, for places with no picture to say what it is: "X Hoodie". */
function productName(p: NBProduct): string {
  return p.kind ? `${p.title} ${p.kind}` : p.title;
}

// Public projection. Full=true keeps every variant for the product page;
// list views drop per-variant arrays to stay lean.
function publicProduct(p: NBProduct, full = false) {
  const base = {
    id: p.id,
    handle: p.handle,
    title: p.title,
    kind: p.kind,
    tags: p.tags,
    productType: p.productType,
    drop: p.drop,
    priceMin: p.priceMin,
    priceMax: p.priceMax,
    colors: p.colors,
    sizes: p.sizes,
    image: p.images[0] ?? null,
    images: full ? p.images : p.images.slice(0, 1),
  };
  if (!full) return base;
  return {
    ...base,
    description: cleanDescription(p.description),
    colorImages: p.colorImages,
    variants: p.variants
      .filter((v) => v.is_enabled)
      .map((v) => ({
        id: v.id,
        color: v.color,
        colorHex: v.colorHex,
        size: v.size,
        price: v.price,
        image: v.image,
      })),
  };
}

function seededShuffle<T>(arr: T[], seed: number): T[] {
  const a = [...arr];
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...headers },
  });
}
