// Checkout shows Nightly Build, not the shared account's name and logo (2026-12-18).
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createCheckoutSession, STRIPE_VERSION } from "../src/stripe.ts";

const env = { SITE_URL: "https://nightlybuild.courtrightco.com", STRIPE_SECRET_KEY: "sk_test_x", STRIPE_TAX: "on" };
const line = { productId: "p1", variantId: 1, quantity: 2, unitAmount: 2900, name: "$ EXIT 0 · T-Shirt", image: null, taxCode: "txcd_30011000" };

async function capture() {
  const realFetch = globalThis.fetch;
  let sent;
  globalThis.fetch = async (url, init) => {
    sent = { url: String(url), headers: init.headers, form: new URLSearchParams(init.body) };
    return new Response(JSON.stringify({ id: "cs_test_1", url: "https://checkout.stripe.com/x" }), { status: 200 });
  };
  try {
    await createCheckoutSession(env, [line], { country: "US", amount: 0 });
  } finally {
    globalThis.fetch = realFetch;
  }
  return sent;
}

test("the Checkout Session carries Nightly Build's name, logo, icon and colours", async () => {
  const { form } = await capture();
  assert.equal(form.get("branding_settings[display_name]"), "Nightly Build");
  assert.equal(form.get("branding_settings[logo][type]"), "url");
  assert.equal(form.get("branding_settings[logo][url]"), "https://nightlybuild.courtrightco.com/brand/stripe-logo.png");
  assert.equal(form.get("branding_settings[icon][type]"), "url");
  assert.equal(form.get("branding_settings[icon][url]"), "https://nightlybuild.courtrightco.com/brand/stripe-icon.png");
  assert.match(form.get("branding_settings[background_color]"), /^#[0-9a-f]{6}$/i);
  assert.match(form.get("branding_settings[button_color]"), /^#[0-9a-f]{6}$/i);
});

test("the request pins the API version branding_settings was checked against", async () => {
  const { headers, url } = await capture();
  assert.equal(url, "https://api.stripe.com/v1/checkout/sessions");
  assert.equal(headers["Stripe-Version"], STRIPE_VERSION);
  assert.equal(STRIPE_VERSION, "2026-04-22.dahlia");
});

test("billing is unchanged: the same price, tax and store tag go to Stripe", async () => {
  const { form } = await capture();
  assert.equal(form.get("line_items[0][price_data][unit_amount]"), "2900");
  assert.equal(form.get("line_items[0][quantity]"), "2");
  assert.equal(form.get("automatic_tax[enabled]"), "true");
  assert.equal(form.get("metadata[store]"), "nightlybuild");
});

test("the brand images are in the site's static files", async () => {
  const { existsSync } = await import("node:fs");
  for (const f of ["stripe-logo.png", "stripe-icon.png"]) assert.ok(existsSync(new URL(`../public/brand/${f}`, import.meta.url)), f);
});
