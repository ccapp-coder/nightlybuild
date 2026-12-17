// Render every design to print-ready transparent PNGs in designs/out/ (git-ignored):
//   <slug>_front_<colorway>.png   4500 x 5400   tees and hoodies (front)
//   <slug>_hoodiefront_<c>.png    4500 x 5400   hoodie front, left-chest marks (sits lower)
//   <slug>_back_<colorway>.png    4500 x 5400   hoodie back, word designs only
//   <slug>_mug_<colorway>.png     2700 x 1155   mugs and tumblers
// colorway: ondark (light ink, for black/navy/charcoal) or onlight (dark ink, for white/natural).
//
// Run: node designs/render.mjs [slug ...]
// Needs Playwright with Chromium (preinstalled in Claude cloud sessions; elsewhere
// `npm i -D playwright && npx playwright install chromium`).
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { DESIGNS, REFRESH, COLORWAYS, page } from "./designs.mjs";

const ALL = [...DESIGNS, ...REFRESH];

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const here = fileURLToPath(new URL(".", import.meta.url));
const out = here + "out/";
mkdirSync(out, { recursive: true });
const font = "data:font/woff2;base64," + readFileSync(here + "../public/fonts/jetbrains-mono-latin.woff2").toString("base64");

const only = process.argv.slice(2);
const list = only.length ? ALL.filter((d) => only.includes(d.slug)) : ALL;

const browser = await chromium.launch();
const ctx = await browser.newContext({ deviceScaleFactor: 3 });
const pg = await ctx.newPage();
let n = 0;
for (const d of list) {
  for (const side of ["front", "hoodiefront", "back", "mug"]) {
    if (side === "hoodiefront" ? d.placement !== "leftchest" : !d[side]) continue;
    for (const cw of Object.keys(COLORWAYS)) {
      const mug = side === "mug";
      await pg.setViewportSize(mug ? { width: 900, height: 385 } : { width: 1500, height: 1800 });
      await pg.setContent(page(d, side, cw, font), { waitUntil: "load" });
      await pg.evaluate(() => document.fonts.ready);
      await pg.screenshot({ path: `${out}${d.slug}_${side}_${cw}.png`, omitBackground: true });
      n++;
    }
  }
}
await browser.close();
// The list the mockup and upload scripts read.
writeFileSync(out + "designs.json", JSON.stringify(ALL.map(({ slug, title, replaces, kind, placement, tags, back }) => ({ slug, title, replaces: replaces ?? null, kind, placement, tags, back: Boolean(back) })), null, 2));
console.log(`rendered ${n} files for ${list.length} designs into designs/out/`);
