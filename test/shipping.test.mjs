// Flat US shipping rule. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { flatRule, flatShippingCents, shippingCents, chargedShippingCents } from "../src/shipping.ts";

test("no flat rule unless US_FLAT_SHIPPING_CENTS is set (checkout keeps Printify's cost)", () => {
  assert.equal(flatRule({}, "US"), null);
  assert.equal(flatRule({ US_FLAT_SHIPPING_CENTS: "" }, "US"), null);
  assert.equal(flatRule({ US_FLAT_SHIPPING_CENTS: "5.99" }, "US"), null, "dollars are refused, cents only");
});

test("flat rule applies to the US only", () => {
  const env = { US_FLAT_SHIPPING_CENTS: "599", US_FREE_SHIPPING_OVER_CENTS: "7500" };
  assert.deepEqual(flatRule(env, "US"), { flat: 599, freeOver: 7500 });
  for (const c of ["CA", "GB", "AU", "NZ", "IE"]) assert.equal(flatRule(env, c), null);
});

test("$5.99 flat, free at $75 and up", () => {
  const rule = { flat: 599, freeOver: 7500 };
  assert.equal(flatShippingCents(rule, 2650), 599); // one tee
  assert.equal(flatShippingCents(rule, 5350), 599); // one hoodie
  assert.equal(flatShippingCents(rule, 7499), 599);
  assert.equal(flatShippingCents(rule, 7500), 0);
  assert.equal(flatShippingCents(rule, 8000), 0); // hoodie + tee
});

test("flat rate with no free tier", () => {
  const rule = flatRule({ US_FLAT_SHIPPING_CENTS: "599" }, "US");
  assert.equal(flatShippingCents(rule, 100000), 599);
});

// Printify's profiles as the live store priced them on 2026-12-16.
function fakeEnv(vars = {}) {
  const profiles = {
    "ship:1:10": [
      { variant_ids: [34071], first_item: { cost: 3379, currency: "USD" }, additional_items: { cost: 1399, currency: "USD" }, countries: ["REST_OF_THE_WORLD"] },
      { variant_ids: [34071], first_item: { cost: 819, currency: "USD" }, additional_items: { cost: 0, currency: "USD" }, countries: ["GB"] },
    ],
    "ship:2:20": [
      { variant_ids: [18076], first_item: { cost: 449, currency: "USD" }, additional_items: { cost: 209, currency: "USD" }, countries: ["US"] },
    ],
  };
  return {
    ...vars,
    CATALOG_KV: { get: async (k) => profiles[k] ?? null, put: async () => {} },
  };
}
const hoodie = { product: { blueprint_id: 1, print_provider_id: 10 }, variantId: 34071, quantity: 1 };
const tee = { product: { blueprint_id: 2, print_provider_id: 20 }, variantId: 18076, quantity: 1 };

test("Printify cost: one hoodie to the US is billed at the rest-of-world rate", async () => {
  assert.equal(await shippingCents(fakeEnv(), [hoodie], "US"), 3379);
  assert.equal(await shippingCents(fakeEnv(), [{ ...hoodie, quantity: 2 }], "US"), 4778);
  assert.equal(await shippingCents(fakeEnv(), [tee], "US"), 449);
  assert.equal(await shippingCents(fakeEnv(), [{ ...tee, quantity: 2 }], "US"), 658);
  assert.equal(await shippingCents(fakeEnv(), [hoodie, tee], "US"), 3828);
});

test("charged shipping: unchanged without the vars, flat with them", async () => {
  const off = await chargedShippingCents(fakeEnv(), [hoodie], "US", 5350);
  assert.deepEqual(off, { charged: 3379, printify: 3379, flat: false });

  const vars = { US_FLAT_SHIPPING_CENTS: "599", US_FREE_SHIPPING_OVER_CENTS: "7500" };
  assert.deepEqual(await chargedShippingCents(fakeEnv(vars), [hoodie], "US", 5350), { charged: 599, printify: 3379, flat: true });
  assert.deepEqual(await chargedShippingCents(fakeEnv(vars), [hoodie, tee], "US", 8000), { charged: 0, printify: 3828, flat: true });
  // Abroad stays at Printify's cost.
  assert.deepEqual(await chargedShippingCents(fakeEnv(vars), [hoodie], "GB", 5350), { charged: 819, printify: 819, flat: false });
});

test("a cart Printify cannot ship still fails under a flat rate", async () => {
  const vars = { US_FLAT_SHIPPING_CENTS: "599" };
  const nowhere = { product: { blueprint_id: 0, print_provider_id: 0 }, variantId: 1, quantity: 1 };
  await assert.rejects(chargedShippingCents(fakeEnv(vars), [nowhere], "US", 1000), /no_shipping/);
});
