// Static guards for the pages: the scroll scene stays cheap, and nothing shifts layout.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const pages = readdirSync(new URL("../public/", import.meta.url)).filter((f) => f.endsWith(".html"));

test("the scroll scene only ever changes opacity and transform", () => {
  const js = read("public/js/scene.js");
  const writes = [...js.matchAll(/\.style\.([a-zA-Z]+)\s*=/g)].map((m) => m[1]);
  assert.ok(writes.length > 0);
  for (const w of writes) assert.ok(["opacity", "transform", "pointerEvents"].includes(w), `scene.js sets style.${w}`);
  // The clock digits move through --d, which the CSS only uses inside transform.
  for (const m of js.matchAll(/setProperty\("([^"]+)"/g)) assert.equal(m[1], "--d");
  const css = read("public/css/style.css");
  assert.match(css, /\.odo-strip \{[^}]*transform: translate3d\(0, calc\(var\(--d\) \* -1em\), 0\)/);
});

test("reduced motion gets the final lit frame and no tall scroll section", () => {
  const css = read("public/css/style.css");
  const block = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce) {\n  .js .scene"));
  assert.match(block, /\.js \.scene \{ height: auto; \}/);
  assert.match(block, /\.js \.room-lamp, \.js \.room-laptop, \.js \.beat-final \{ opacity: 1; \}/);
  assert.match(read("public/js/scene.js"), /prefers-reduced-motion: reduce/);
});

test("every image in the HTML has a width and a height", () => {
  for (const page of pages) {
    for (const tag of read("public/" + page).match(/<img\b[^>]*>/g) ?? []) {
      assert.match(tag, /\bwidth="\d+"/, `${page}: ${tag}`);
      assert.match(tag, /\bheight="\d+"/, `${page}: ${tag}`);
    }
  }
});

test("no third-party font or stylesheet requests", () => {
  for (const page of pages) {
    const html = read("public/" + page);
    assert.doesNotMatch(html, /fonts\.(googleapis|gstatic)\.com/, page);
    assert.match(html, /<link rel="preload" href="\/fonts\/jetbrains-mono-latin\.woff2" as="font" type="font\/woff2" crossorigin>/, page);
  }
});

test("no em dashes in pages, scripts, styles or source", () => {
  const files = [
    ...pages.map((p) => "public/" + p),
    ...readdirSync(new URL("../public/js/", import.meta.url)).map((f) => "public/js/" + f),
    "public/css/style.css",
    ...readdirSync(new URL("../src/", import.meta.url)).map((f) => "src/" + f),
  ];
  for (const f of files) assert.ok(!read(f).includes("\u2014"), f);
});
