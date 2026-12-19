// The product page and Stripe Checkout promise the same US delivery time (2026-12-19).
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createCheckoutSession, US_DELIVERY_DAYS, INTL_DELIVERY_DAYS } from "../src/stripe.ts";

const env = { SITE_URL: "https://nightlybuild.courtrightco.com", STRIPE_SECRET_KEY: "sk_test_x" };
const line = { productId: "p1", variantId: 1, quantity: 1, unitAmount: 2900, name: "Tee", image: null, taxCode: "txcd_30011000" };

async function estimate(country) {
  const realFetch = globalThis.fetch;
  let form;
  globalThis.fetch = async (_url, init) => {
    form = new URLSearchParams(init.body);
    return new Response(JSON.stringify({ id: "cs_test_1", url: "https://checkout.stripe.com/x" }), { status: 200 });
  };
  try {
    await createCheckoutSession(env, [line], { country, amount: 0 });
  } finally {
    globalThis.fetch = realFetch;
  }
  const k = (end) => form.get(`shipping_options[0][shipping_rate_data][delivery_estimate][${end}][value]`);
  return { min: Number(k("minimum")), max: Number(k("maximum")) };
}

test("Checkout's US estimate is production plus transit: 4 to 10 business days", async () => {
  assert.deepEqual(US_DELIVERY_DAYS, { min: 4, max: 10 });
  assert.deepEqual(await estimate("US"), US_DELIVERY_DAYS);
  assert.deepEqual(await estimate("CA"), INTL_DELIVERY_DAYS);
});

test("the product page says the same days as Checkout", () => {
  const js = readFileSync(new URL("../public/js/product.js", import.meta.url), "utf8");
  assert.ok(js.includes(`about ${US_DELIVERY_DAYS.min} to ${US_DELIVERY_DAYS.max} business days in all`));
  assert.ok(!/ship in 2 to 5/.test(js), "the old production-only promise is gone");
});
