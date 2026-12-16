// Break-even shipping: Printify's cost plus the card fee, rounded up to a whole dollar. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { roundUpShippingCents, roundUpEnabled } from "../src/shipping.ts";

test("real Printify costs round up to the next whole dollar after the 3% fee", () => {
  assert.equal(roundUpShippingCents(799), 900);   // 1 hoodie: 7.99 * 1.03 = 8.23 -> 9.00
  assert.equal(roundUpShippingCents(449), 500);   // 1 tee: 4.62 -> 5.00
  assert.equal(roundUpShippingCents(669), 700);   // 1 mug: 6.89 -> 7.00
  assert.equal(roundUpShippingCents(1099), 1200); // 1 tumbler: 11.32 -> 12.00
  assert.equal(roundUpShippingCents(1008), 1100); // 2 hoodies: 7.99 + 2.09 = 10.08 -> 10.39 -> 11.00
});

test("never charges less than Printify plus the fee, and an exact dollar stays put", () => {
  for (let c = 1; c <= 5000; c++) {
    const charged = roundUpShippingCents(c);
    assert.ok(charged >= Math.ceil(c * 1.03), `at ${c}`);
    assert.equal(charged % 100, 0, `whole dollars at ${c}`);
    assert.ok(charged - c * 1.03 < 100, `never more than a dollar over at ${c}`);
  }
  assert.equal(roundUpShippingCents(500, 0), 500);
  assert.equal(roundUpShippingCents(0), 0);
});

test("only on when SHIPPING_PRICING is exactly round_up", () => {
  assert.equal(roundUpEnabled({ SHIPPING_PRICING: "round_up" }), true);
  assert.equal(roundUpEnabled({}), false);
  assert.equal(roundUpEnabled({ SHIPPING_PRICING: "flat" }), false);
});
