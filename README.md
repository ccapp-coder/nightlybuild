# nightly build

E-commerce storefront for **Nightly Build**, a Courtright Collective sub-brand.
Merch printed on demand by **Printify**, paid for with **Stripe**, served from a single
**Cloudflare Worker with static assets**. Lives at **nightlybuild.courtrightco.com**.

- Frontend: static HTML/CSS/vanilla JS in `public/` (no framework, no build step).
- Backend: one TypeScript Worker in `src/` serving `/api/*` (Printify catalog + Stripe).
- Product data source of truth: Printify shop **28049090** (read via API; we never use
  Printify's own storefront and never call any Printify publish endpoint).

---

## Architecture

```
Browser ──▶ Cloudflare Worker (src/worker.ts)
              ├─ /api/*  → catalog, product, suggest, checkout, stripe-webhook, session
              └─ else    → static assets from public/ (ASSETS binding)

/api/catalog ──▶ Printify products.json (paginated) ─▶ normalize ─▶ cache in CATALOG_KV (~10 min)
/api/checkout ─▶ re-price server-side ─▶ Stripe Checkout Session ─▶ hosted checkout
Stripe webhook ─▶ verify signature ─▶ create Printify order (idempotent via external_id)
```

Key files:

| File | Purpose |
|---|---|
| `src/worker.ts` | Router: `/api/*` + clean-URL routing (`/p/:handle` → product shell) |
| `src/printify.ts` | Fetch + normalize Printify products, KV cache with `?refresh=1` bypass |
| `src/stripe.ts` | Create Checkout Session, retrieve session, verify webhook signature |
| `src/fulfillment.ts` | Turn a paid session into a Printify order (idempotent) |
| `public/js/app.js` | Cart state (localStorage), drawer, toast, header count, mobile bar |
| `public/js/*.js` | Per-page controllers (home, shop, product, cart, success) |

---

## Environment variables

Secrets are **never** committed. Non-secret config lives in `[vars]` in `wrangler.toml`.

| Name | Where | Notes |
|---|---|---|
| `STRIPE_SECRET_KEY` | secret | Use `sk_test_…` while building |
| `STRIPE_WEBHOOK_SECRET` | secret | `whsec_…` from the webhook endpoint |
| `PRINTIFY_API_TOKEN` | secret | Printify personal access token |
| `STRIPE_PUBLISHABLE_KEY` | `[vars]` | `pk_test_…`; safe to expose to the browser |
| `PRINTIFY_SHOP_ID` | `[vars]` | `28049090` (the nightlybuild shop) |
| `SITE_URL` | `[vars]` | `https://nightlybuild.courtrightco.com` |

### Set the production secrets

```bash
wrangler secret put STRIPE_SECRET_KEY
wrangler secret put STRIPE_WEBHOOK_SECRET
wrangler secret put PRINTIFY_API_TOKEN
```

---

## Local development

```bash
npm install
cp .dev.vars.example .dev.vars     # then fill in TEST-mode keys + Printify token
wrangler kv namespace create CATALOG_KV          # paste id + preview_id into wrangler.toml
npm run dev                        # http://localhost:8787
```

`.dev.vars` holds your local secrets and is git-ignored. Never commit it.

Test the catalog: open `http://localhost:8787/api/catalog` (add `?refresh=1` to bypass the
KV cache). Products only appear here if the Printify token is valid and the shop has
products with **enabled** variants (drafts are fine, we read them via API).

### End-to-end test (Stripe test mode)

1. Run `npm run dev`.
2. In another terminal, forward Stripe test webhooks to the local Worker:
   ```bash
   stripe listen --forward-to localhost:8787/api/stripe-webhook
   ```
   Copy the `whsec_…` it prints into `.dev.vars` as `STRIPE_WEBHOOK_SECRET`, restart dev.
3. Add a product to the cart → Checkout → pay with test card `4242 4242 4242 4242`,
   any future expiry, any CVC, any ZIP.
4. On `checkout.session.completed`, the Worker creates a **Printify order** in shop 28049090
   (visible under Orders). If the shop's order approval is **Manual**, the order waits for
   your approval; we intentionally do not auto-submit it to production.

---

## Stripe webhook (production)

1. Stripe Dashboard → Developers → Webhooks → **Add endpoint**.
2. Endpoint URL: `https://nightlybuild.courtrightco.com/api/stripe-webhook`
3. Events to send: **`checkout.session.completed`**.
4. Copy the signing secret (`whsec_…`) and set it:
   `wrangler secret put STRIPE_WEBHOOK_SECRET`.

The Worker verifies the `Stripe-Signature` header (HMAC-SHA256, 5-min tolerance) before
acting, and dedupes retries using the Stripe session id as the Printify `external_id` plus a
KV marker, so a replayed webhook never creates a second order.

---

## Deploy (GitHub → Cloudflare auto-deploy)

This repo is `ccapp-coder/nightlybuild`. Like the other Courtright sites, it auto-deploys via
the **Cloudflare Workers & Pages GitHub App**:

- Push to `main` → Cloudflare builds and deploys within ~30–60 seconds.
- Custom domain `nightlybuild.courtrightco.com` is attached to the `nightlybuild` Worker.
- **Do not delete or rename `wrangler.toml`**: the Cloudflare build needs it.
- If pushes stop triggering builds, check the GitHub App's repo access
  (github.com/settings/installations) and confirm `nightlybuild` is in the list.

Before the first deploy, in the Cloudflare dashboard for the `nightlybuild` Worker:

1. Create the KV namespace and bind it as `CATALOG_KV` (id + preview_id in `wrangler.toml`).
2. Add the three secrets (Stripe secret + webhook + Printify token).
3. Add the custom domain `nightlybuild.courtrightco.com`.

Manual deploy (if ever needed): `npm run deploy`.

---

## API routes

| Route | Method | Purpose |
|---|---|---|
| `/api/catalog` | GET | Normalized product list (enabled variants only). `?refresh=1` bypasses cache. |
| `/api/product?handle=` | GET | One product with full variants for the product page. |
| `/api/suggest?product=ID` | GET | Up to 6 related products (same type or shared theme tag). |
| `/api/featured` | GET | Up to 12 products for the home page's Featured strip (tag a product `featured` in Printify to pin it). |
| `/api/quote` | POST | `{items, country}` → subtotal, shipping, total (cents), and `freeOver` when a free-shipping tier is on. |
| `/api/checkout` | POST | `{items:[{variantId,quantity}]}` → re-prices server-side, returns Stripe session URL. |
| `/api/stripe-webhook` | POST | Verifies signature, creates the Printify order. |
| `/api/session?id=` | GET | Safe order summary for the success page. |
| `/api/config` | GET | Public Stripe publishable key. |

---

## Prices and shipping

### Retail prices (one place)

`RETAIL_PRICES_CENTS` in `wrangler.toml` sets the price per product type:
hoodie $57, tee $29, mug $19, tumbler $49 (since 2026-12-16; before that the store charged
Printify's retail price on each variant: $53.50, $26.50, $16, $47). `src/pricing.ts`
applies it to the catalog on its way out of `getCatalog()`, so the product page, cards,
Featured, the cart quote, the Stripe line items (the order record of what was charged) and
the Product schema all read the same number. The browser never sends a price: checkout
re-prices every line from the catalog, and the cart replaces any stored price with the
quoted one. Nothing in Printify needs editing to change a price.

### Size upcharges follow real cost

"2XL should only increase if it costs more to make it" (Dillon, 2026-12-17). The catalog
reads each variant's production cost from the Printify API (`cost` on every product
variant; it stays server-side and never reaches the browser). The cheapest enabled size
pays the table price. A size that costs more pays the table price plus the difference,
rounded up to the next whole dollar. A size that costs the same pays the base price.
Printify's own retail price no longer plays any part.

Every product of a type has the same costs (read 2026-12-17, all 288 products):

| Type | Size | Printify cost | Price before | Price now |
|---|---|---|---|---|
| Hoodie | S, M, L, XL | $23.55 | $57 | $57 |
| Hoodie | 2XL | $25.80 (+$2.25) | $57 | **$60** |
| Tee | S, M, L, XL | $11.77 | $29 | $29 |
| Tee | 2XL | $14.38 (+$2.61) | $35 | **$32** |
| Mug | 11oz | $6.44 | $19 | $19 |
| Tumbler | 20oz (black, white) | $21.79 | $49 | $49 |

Before, the 2XL tee carried Printify's +$6 retail upcharge and the 2XL hoodie carried none.

The cached catalog lives in KV under `catalog:v4` (v3 added variant costs, v4 added photos
per colour). The first request after the v4 deploy serves the `catalog:v3` copy, at the same
prices, and builds v4 in the background.

### Photos match the colour

The product page shows only photos of the chosen colour. `colorImages` on each product maps
a colour to its own photos, using the `variant_ids` Printify puts on every image. If a
colour has no photos there, the page shows its one variant photo, never another colour's.

### Shipping

- **Break-even everywhere** (`SHIPPING_PRICING = "round_up"`): Printify's real cost plus the
  3% card fee, rounded up to the next whole dollar.
- **Free US shipping at $100** (`US_FREE_SHIPPING_OVER_CENTS = "10000"`): a US cart whose
  subtotal reaches $100.00 ships free and the store absorbs Printify's cost. $99.99 pays.
  Other countries never ship free. Shown in the top bar of every page, in the cart drawer and
  on the cart page (amount to go and a progress bar, both drawn by one function,
  `NB.paintFreeShipping` in `public/js/app.js`, from the server's quote) and under the
  price on product pages. The rule is "at or above", so the wording is "$100 or more",
  never "over $100", and it comes from one function, `NB.freeShippingLine` in
  `public/js/app.js`. The top bar repaints itself from `/api/config`; its static HTML is
  only the first paint, and `npm test` fails if it stops matching the config.

Printify's US costs, from the store's own Printify quotes (2026-12-16):

| Product | First item | Each extra |
|---|---|---|
| Hoodie (Gildan 18500, Monster Digital) | $7.99 | $2.09 |
| Tee | $4.49 | $2.09 |
| Mug 11oz | $6.69 | $2.99 |
| Tumbler 20oz | $10.99 | $4.50 |

Different products in one cart each pay their own first-item rate.

### Worst-case carts just over $100

Every cart from $100 to $119.99, worst profit first. Profit is subtotal minus Printify
base cost, the shipping we absorb, and Stripe's fee (2.9% + $0.30); sales tax passes
through. "Extra margin" is what the 2026-12-16 price rise adds to the same cart.

| Cart | Subtotal | Shipping we absorb | Extra margin from new prices | Net of the two | Printify base | Stripe fee | Profit | |
|---|---|---|---|---|---|---|---|---|
| 3 mugs + tumbler | $106.00 | $23.66 | $11.00 | -$12.66 | $41.11 | $3.37 | **$37.86** |  |
| hoodie + tumbler | $106.00 | $18.98 | $5.50 | -$13.48 | $45.34 | $3.37 | **$38.31** |  |
| 2 tees + tumbler | $107.00 | $17.57 | $7.00 | -$10.57 | $45.33 | $3.40 | **$40.70** |  |
| hoodie + tee + mug | $105.00 | $19.17 | $9.00 | -$10.17 | $41.76 | $3.34 | **$40.73** |  |
| tee + 2 mugs + tumbler | $116.00 | $25.16 | $10.50 | -$14.66 | $46.44 | $3.66 | **$40.74** |  |
| mug + 2 tumblers | $117.00 | $22.18 | $7.00 | -$15.18 | $50.02 | $3.69 | **$41.11** |  |
| tee + 4 mugs | $105.00 | $20.15 | $14.50 | -$5.65 | $37.53 | $3.34 | **$43.98** |  |
| 3 tees + mug | $106.00 | $15.36 | $10.50 | -$4.86 | $41.75 | $3.37 | **$45.52** |  |
| hoodie + 3 mugs | $114.00 | $20.66 | $12.50 | -$8.16 | $42.87 | $3.61 | **$46.86** |  |
| 2 tees + 3 mugs | $115.00 | $19.25 | $14.00 | -$5.25 | $42.86 | $3.64 | **$49.25** |  |
| hoodie + 2 tees | $115.00 | $14.57 | $8.50 | -$6.07 | $47.09 | $3.64 | **$49.70** |  |
| 6 mugs | $114.00 | $21.64 | $18.00 | -$3.64 | $38.64 | $3.61 | **$50.11** |  |
| 2 hoodies | $114.00 | $10.08 | $7.00 | -$3.08 | $47.10 | $3.61 | **$53.21** |  |
| 4 tees | $116.00 | $10.76 | $10.00 | -$0.76 | $47.08 | $3.66 | **$54.50** |  |

**No cart goes below $20 profit.** The worst is 3 mugs + tumbler at $37.86. In every cart
here the free shipping costs more than the price rise earns (the "Net" column), so free
shipping is paid for out of the old margin, not by the new prices.

Base costs are the Printify API's own (2026-12-17): hoodie $23.55, tee $11.77, mug $6.44,
tumbler $21.79, all at the base size. A 2XL in the cart costs more to make and is priced up
by more than that (rounded up), so it never makes a cart worse than this table.
Shipping is the store's own Printify quote. Printify's
public rate pages list these as Economy rates and show Standard a little higher
(hoodie $8.79, tee $4.95, mug $7.29), and orders go out as `shipping_method: 1`
(standard), so check one real order's shipping charge against this table.

---

## Performance

Lighthouse 12, mobile (Moto G Power emulation, simulated slow 4G), median of 5 runs,
measured 2026-12-16. "Live" is nightlybuild.courtrightco.com before this work. "Local"
is `wrangler dev --local` with the full 288-product catalog in KV, before and after.
Local numbers are the fair before/after comparison; live adds Cloudflare's network.

| Page | Run | Perf | LCP | CLS | FCP | Page weight |
|---|---|---|---|---|---|---|
| Home | live, before | 92 | 2.75 s | 0 | 2.68 s | 944 KB |
| Home | local, before | 81 | 2.40 s | 0.265 | 2.37 s | 934 KB |
| Home | local, after | **100** | **1.46 s** | **0** | 0.78 s | 202 KB |
| Shop | live, before | 87 | 3.41 s | 0 | 2.76 s | 778 KB |
| Shop | local, before | 73 | 2.66 s | 0.482 | 2.34 s | 768 KB |
| Shop | local, after | **99** | **2.01 s** | **0** | 0.78 s | 204 KB |
| Product | live, before | 92 | 2.79 s | 0 | 2.64 s | 957 KB |
| Product | local, before | 91 | 2.32 s | 0.126 | 2.32 s | 944 KB |
| Product | local, after | **100** | **1.37 s** | **0** | 0.77 s | 192 KB |

Live CLS read 0 before only because the page painted after the products arrived; run
locally (fast data) the same pages shifted. Shop LCP sits right on the 2 s line (runs
from 1.84 s to 2.08 s): the shop has to fetch the catalog before it knows which image
to show. Rendering the first row in the worker, as the product page does, would fix
that, but `/shop` is a static asset today.

What changed:

- **Font.** JetBrains Mono is self-hosted (`public/fonts/`, latin subset, one 31 KB
  variable woff2 covering 400 to 700) and preloaded. Fallback faces are metric-matched
  (size-adjust and ascent/descent overrides for Menlo, Consolas, DejaVu Sans Mono and
  Courier New) so the swap doesn't move text. No third-party font requests.
- **Images.** Printify's image service resizes with `?s=`, but only into three sizes:
  200 px (about 3 KB), 400 px (about 8 KB) and the 1200 px original (about 47 KB).
  Every `<img>` has a srcset of exactly those widths, real `sizes`, and width/height.
  Below-the-fold images are `loading="lazy"`; the first row is eager, the first two
  `fetchpriority="high"`. The logo is a 72 px PNG instead of the full-size file.
- **No WebP/AVIF.** The zone has no Cloudflare Image Resizing (`/cdn-cgi/image/`
  returns 404). Turning on Images transformations for courtrightco.com would allow
  `format=auto`; that is a dashboard setting and a cost decision, so it's not done.
- **First paint never waits on Printify.** The catalog is served from KV
  (stale-while-revalidate). The product page has its product JSON and an image preload
  injected by the worker, so it needs no API round trip. Home loads only Featured.
  Shop and home preload their one API call and preconnect to the image host.
- **No layout shift.** Placeholders are the same size as real cards; the shop's
  skeleton is in the HTML; product suggestions stay hidden until filled.
- **Less to run.** Removed the infinite glow animations; the scroll scene animates
  only transform and opacity; every external script is deferred.

To re-measure: `lighthouse <url> --only-categories=performance --form-factor=mobile`
five times per page and take the median.

---

## Designs

Every print is drawn in code in `designs/`: the system, the new designs, which originals
to keep or retire, mockups, and the Printify launch steps are in `designs/README.md`.

---

## Notes / decisions

- **Prices are always recomputed server-side** at checkout from the live catalog. Client cart
  prices are display-only and never trusted.
- **Product type** (Tee / Mug / Tumbler / Hoodie) is derived from the product title + tags.
  **Drops** come from a Printify tag of the form `drop: <name>`.
- **"Newest" sort** uses Printify's catalog order (the API returns most-recent first).
- The success and cart pages are `noindex`; `robots.txt` disallows `/cart`, `/success`, `/api/`.
- No paid third-party services are used. Ask Dillon before switching to live Stripe keys,
  changing Printify order-approval behavior, or adding any paid service.
