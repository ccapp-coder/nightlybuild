// Stripe Checkout (hosted) with real shipping and Stripe Tax, plus webhook verification.
import type { Env } from "./types.ts";

const STRIPE_API = "https://api.stripe.com/v1";

/** Tags our sessions. The Stripe account is shared with other stores (Butts and Guts,
 *  TinkerTaps), so the webhook only fulfils sessions carrying this. */
export const STORE_TAG = "nightlybuild";

/** The API version the session request is written for: the account's default and the
 *  webhook's version on 2026-12-18. Pinned so a change of account default can't
 *  silently drop the branding below. */
/** Business days from order to the door, shown on Checkout. US: Printify's production time
 *  for every blank we sell (2 to 5 days, its catalog API, 2026-12-19) plus its standard US
 *  transit (2 to 5 days, Printify help centre). The product page says the same
 *  (public/js/product.js; test/delivery.test.mjs keeps them in step). */
export const US_DELIVERY_DAYS = { min: 4, max: 10 };
export const INTL_DELIVERY_DAYS = { min: 7, max: 20 };

export const STRIPE_VERSION = "2026-04-22.dahlia";

/** How Checkout looks for this store. The Stripe account is shared, so without this the
 *  page shows the account's name and logo (Courtright Collective LLC). Billing is unchanged:
 *  the business name still appears on receipts and statements. Images are served by this
 *  site from public/brand/ (the mark and the header wordmark). */
export function brandingFields(siteUrl: string): Record<string, string> {
  return {
    "branding_settings[display_name]": "Nightly Build",
    "branding_settings[logo][type]": "url",
    "branding_settings[logo][url]": `${siteUrl}/brand/stripe-logo.png`,
    "branding_settings[icon][type]": "url",
    "branding_settings[icon][url]": `${siteUrl}/brand/stripe-icon.png`,
    "branding_settings[background_color]": "#0b0d10", // --bg
    // Stripe picks the button's text colour itself and puts WHITE on our green. White on
    // the site's #3ccf5e is 2.04:1 (fails WCAG AA), so Checkout gets a deeper green: white
    // on #1f7a37 is 5.39:1. Stripe has no text-colour setting; secondary text (white at
    // 60 to 65%) on #0b0d10 already measures 7.3 to 8.4:1. 2026-12-21.
    "branding_settings[button_color]": "#1f7a37",
  };
}

export interface CheckoutLine {
  productId: string;
  variantId: number;
  quantity: number;
  unitAmount: number; // cents, server-trusted
  name: string;
  image: string | null;
  taxCode: string;
}

export async function createCheckoutSession(
  env: Env,
  lines: CheckoutLine[],
  shipping: { country: string; amount: number }
): Promise<{ id: string; url: string }> {
  const form = new URLSearchParams();
  form.set("mode", "payment");
  form.set("success_url", `${env.SITE_URL}/success?session_id={CHECKOUT_SESSION_ID}`);
  form.set("cancel_url", `${env.SITE_URL}/cart`);
  form.set("billing_address_collection", "auto");
  form.set("phone_number_collection[enabled]", "true");

  // Ship only to the country the shipping was quoted for.
  form.append("shipping_address_collection[allowed_countries][]", shipping.country);

  lines.forEach((line, i) => {
    form.set(`line_items[${i}][quantity]`, String(line.quantity));
    form.set(`line_items[${i}][price_data][currency]`, "usd");
    form.set(`line_items[${i}][price_data][unit_amount]`, String(line.unitAmount));
    form.set(`line_items[${i}][price_data][tax_behavior]`, "exclusive");
    form.set(`line_items[${i}][price_data][product_data][name]`, line.name);
    form.set(`line_items[${i}][price_data][product_data][tax_code]`, line.taxCode);
    if (line.image) {
      form.set(`line_items[${i}][price_data][product_data][images][0]`, line.image);
    }
  });

  // Shipping as quoted: Printify's real cost, or the flat US rate when that is switched on.
  const us = shipping.country === "US";
  const days = us ? US_DELIVERY_DAYS : INTL_DELIVERY_DAYS;
  form.set("shipping_options[0][shipping_rate_data][type]", "fixed_amount");
  form.set(
    "shipping_options[0][shipping_rate_data][display_name]",
    shipping.amount === 0 ? "Free shipping" : "Standard shipping"
  );
  form.set("shipping_options[0][shipping_rate_data][fixed_amount][amount]", String(shipping.amount));
  form.set("shipping_options[0][shipping_rate_data][fixed_amount][currency]", "usd");
  form.set("shipping_options[0][shipping_rate_data][tax_behavior]", "exclusive");
  form.set("shipping_options[0][shipping_rate_data][tax_code]", "txcd_92010001");
  form.set("shipping_options[0][shipping_rate_data][delivery_estimate][minimum][unit]", "business_day");
  form.set("shipping_options[0][shipping_rate_data][delivery_estimate][minimum][value]", String(days.min));
  form.set("shipping_options[0][shipping_rate_data][delivery_estimate][maximum][unit]", "business_day");
  form.set("shipping_options[0][shipping_rate_data][delivery_estimate][maximum][value]", String(days.max));

  if (env.STRIPE_TAX === "on") form.set("automatic_tax[enabled]", "true");

  for (const [k, v] of Object.entries(brandingFields(env.SITE_URL))) form.set(k, v);

  // Compact cart snapshot for fulfillment: [[productId, variantId, qty], ...]
  const cart = lines.map((l) => [l.productId, l.variantId, l.quantity]);
  form.set("metadata[cart]", JSON.stringify(cart).slice(0, 490));
  form.set("metadata[store]", STORE_TAG);
  form.set("payment_intent_data[metadata][store]", STORE_TAG);

  const res = await fetch(`${STRIPE_API}/checkout/sessions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "Stripe-Version": STRIPE_VERSION,
    },
    body: form.toString(),
  });
  const json: any = await res.json();
  if (!res.ok) {
    throw new Error(`Stripe session failed (${res.status}): ${json?.error?.message ?? "unknown"}`);
  }
  return { id: json.id, url: json.url };
}

// Retrieve a session (with shipping details) for the success page / webhook.
export async function retrieveSession(env: Env, sessionId: string): Promise<any> {
  const res = await fetch(
    `${STRIPE_API}/checkout/sessions/${encodeURIComponent(sessionId)}`,
    { headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` } }
  );
  const json: any = await res.json();
  if (!res.ok) {
    throw new Error(`Stripe retrieve failed (${res.status}): ${json?.error?.message ?? "unknown"}`);
  }
  return json;
}

// Verify a Stripe webhook signature (t + v1 scheme) using Web Crypto.
// Returns the parsed event on success, or null on any verification failure.
export async function verifyWebhook(
  payload: string,
  sigHeader: string | null,
  secret: string,
  toleranceSeconds = 300,
  nowMs = Date.now()
): Promise<any | null> {
  if (!sigHeader) return null;
  let t = "";
  const v1: string[] = [];
  for (const part of sigHeader.split(",")) {
    const [k, val] = part.split("=");
    if (k === "t") t = val;
    else if (k === "v1") v1.push(val);
  }
  if (!t || v1.length === 0) return null;

  // Reject stale timestamps (replay protection).
  const ts = Number(t);
  if (!Number.isFinite(ts)) return null;
  if (Math.abs(nowMs / 1000 - ts) > toleranceSeconds) return null;

  const expected = await hmacSha256Hex(secret, `${t}.${payload}`);
  const ok = v1.some((sig) => timingSafeEqual(sig, expected));
  if (!ok) return null;

  try {
    return JSON.parse(payload);
  } catch {
    return null;
  }
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
