// The free-shipping rule and its wording agree: $100 itself ships free, so every place says
// "$100 or more", never "over $100" (2026-12-20). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";
import { qualifiesForFreeShipping } from "../src/shipping.ts";

const toml = readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8");
const OVER = Number(toml.match(/^US_FREE_SHIPPING_OVER_CENTS = "(\d+)"/m)[1]);

test("the server ships free AT the threshold, not only above it", () => {
  const env = { US_FREE_SHIPPING_OVER_CENTS: String(OVER) };
  assert.equal(qualifiesForFreeShipping(env, "US", OVER), true, "exactly the threshold ships free");
  assert.equal(qualifiesForFreeShipping(env, "US", OVER - 1), false, "one cent under pays");
});

test("the one wording function says 'or more' for the configured threshold", () => {
  const src = readFileSync(new URL("../public/js/app.js", import.meta.url), "utf8");
  const win = { addEventListener() {}, location: { pathname: "/" } };
  const doc = { querySelectorAll: () => [], querySelector: () => null, addEventListener() {}, documentElement: { classList: { add() {}, remove() {} } }, body: null, readyState: "loading" };
  const ctx = {
    window: win, document: doc, location: win.location, console,
    localStorage: { getItem: () => null, setItem() {} },
    sessionStorage: { getItem: () => null, setItem() {} },
    fetch: () => new Promise(() => {}), setTimeout, clearTimeout,
    matchMedia: () => ({ matches: false, addEventListener() {} }),
  };
  win.window = win; Object.assign(win, ctx);
  try { vm.runInNewContext(src, ctx); } catch (e) { /* page wiring may need a real DOM */ }
  const NB = ctx.window.NB || ctx.NB;
  assert.ok(NB && NB.freeShippingLine, "app.js exposes NB.freeShippingLine");
  assert.equal(NB.freeShippingLine(OVER), `Free US shipping on orders of $${OVER / 100} or more`);
});

test("no page or script still says free shipping 'over' the threshold", () => {
  const dirs = ["../public/", "../public/js/"];
  for (const d of dirs) {
    for (const f of readdirSync(new URL(d, import.meta.url))) {
      if (!/\.(html|js)$/.test(f)) continue;
      const text = readFileSync(new URL(d + f, import.meta.url), "utf8");
      assert.ok(!/shipping (on orders )?over/i.test(text), `${d}${f} says "over"`);
    }
  }
});
