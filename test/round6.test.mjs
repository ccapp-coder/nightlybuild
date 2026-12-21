// Round 6 fixes (2026-12-21): no doubled quotes in descriptions, and Stripe Checkout text
// that meets WCAG AA. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanDescription } from "../src/printify.ts";
import { brandingFields } from "../src/stripe.ts";

const TAIL = "\n\nPart of Nightly Build.";

test("a title with its own quotes is not wrapped in a second pair", () => {
  assert.equal(cleanDescription('"GIT COMMIT -M "ONE MORE THING""' + TAIL), 'GIT COMMIT -M "ONE MORE THING"' + TAIL);
});

test("plain titles keep their quotes, and other text is left alone", () => {
  assert.equal(cleanDescription('"IT\'S NOT A BUG IT\'S UNSCOPED"' + TAIL), '"IT\'S NOT A BUG IT\'S UNSCOPED"' + TAIL);
  assert.equal(cleanDescription("Soft hoodie." + TAIL), "Soft hoodie." + TAIL);
  assert.equal(cleanDescription(""), "");
});

function lum(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

test("Checkout's Pay button: Stripe's white text on our button colour meets AA (4.5:1)", () => {
  const f = brandingFields("https://example.com");
  assert.ok(ratio(f["branding_settings[button_color]"], "#ffffff") >= 4.5);
});

test("Checkout's secondary text (white at 60%, Stripe's lowest) on our background meets AA", () => {
  const bg = brandingFields("https://example.com")["branding_settings[background_color]"];
  const mix = "#" + [1, 3, 5].map((i) => Math.round(0.6 * 255 + 0.4 * parseInt(bg.slice(i, i + 2), 16)).toString(16).padStart(2, "0")).join("");
  assert.ok(ratio(mix, bg) >= 4.5);
});
