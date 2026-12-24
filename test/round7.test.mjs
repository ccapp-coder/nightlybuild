// Round 7 fixes (2026-12-21): store 404 page, /shipping and /returns, search, meta
// descriptions, buttons inside prose. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";
import worker, { sentences, POLICY_REDIRECTS } from "../src/worker.ts";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const NOT_FOUND_HTML = read("../public/404.html");
globalThis.HTMLRewriter ??= class { on() { return this; } transform(res) { return res; } };

// The asset store: /404 is the template, /about exists, anything else is missing.
const env = {
  ASSETS: {
    fetch: async (req) => {
      const path = new URL(req.url).pathname;
      if (path === "/404") return new Response(NOT_FOUND_HTML, { headers: { "content-type": "text/html" } });
      if (path === "/about") return new Response("<p>about</p>", { headers: { "content-type": "text/html" } });
      return new Response(null, { status: 404 });
    },
  },
};
const get = (path, method = "GET") =>
  worker.fetch(new Request("https://nightlybuild.courtrightco.com" + path, { method, redirect: "manual" }), env, { waitUntil() {} });

test("a wrong address gets the store's 404 page, header and shop link included, with a 404 status", async () => {
  for (const path of ["/nope", "/shop/old-thing", "/hoodies.html"]) {
    const res = await get(path);
    assert.equal(res.status, 404, path);
    const html = await res.text();
    assert.match(html, /class="site-header"/, `${path} has the header`);
    assert.match(html, /href="\/shop"/, `${path} links to the shop`);
    assert.match(html, /noindex/);
  }
  assert.equal((await get("/404")).status, 404, "the template's own address is a 404 too");
});

test("real pages still come straight from the asset store", async () => {
  const res = await get("/about");
  assert.equal(res.status, 200);
  assert.equal(await res.text(), "<p>about</p>");
});

test("/shipping and /returns redirect to their sections of Terms, and Terms has those anchors", async () => {
  const terms = read("../public/terms.html");
  for (const [from, to] of Object.entries(POLICY_REDIRECTS)) {
    for (const path of [from, from + "/"]) {
      const res = await get(path);
      assert.equal(res.status, 301, path);
      assert.equal(res.headers.get("location"), "https://nightlybuild.courtrightco.com" + to);
    }
    assert.ok(terms.includes(`id="${to.split("#")[1]}"`), `terms.html has #${to.split("#")[1]}`);
  }
});

test("every page's footer links Shipping and Returns", () => {
  for (const f of readdirSync(new URL("../public/", import.meta.url)).filter((f) => f.endsWith(".html"))) {
    const footer = read("../public/" + f).split('aria-label="Footer"')[1] || "";
    assert.ok(/href="\/shipping"/.test(footer) && /href="\/returns"/.test(footer), f);
  }
});

test("meta descriptions put a full stop between the design name and the copy", () => {
  assert.equal(
    sentences('GIT COMMIT -M "ONE MORE THING"\n\nPart of Nightly Build, the line.\n\nPrinted on demand.'),
    'GIT COMMIT -M "ONE MORE THING". Part of Nightly Build, the line. Printed on demand.'
  );
  assert.equal(sentences('"SHIP IT"\n\nCopy.'), '"SHIP IT". Copy.');
  assert.equal(sentences("Already done!\nNext"), "Already done! Next.");
  assert.equal(sentences(""), "");
});

test("buttons inside prose keep their own text colour (no green on green)", () => {
  const css = read("../public/css/style.css");
  assert.match(css, /\.prose a\.btn-primary,[\s\S]*?\.prose a\.btn-primary:hover,[\s\S]*?\.prose a\.btn-primary:focus-visible,[\s\S]*?\{ color: #06210f; \}/);
});

// ---- search, over a snapshot of the live catalog (180 products, 2026-12-21) ----
const ctx = { module: { exports: {} } };
vm.runInNewContext(read("../public/js/search.js"), ctx);
const { search } = ctx.module.exports;
const CATALOG = JSON.parse(read("./fixtures/catalog-2026-12-21.json"));

test("search: 'git' finds the git commit designs and nothing unrelated", () => {
  const hits = search(CATALOG, "git");
  assert.equal(hits.length, 4);
  assert.ok(hits.every((p) => /\bGIT\b/.test(p.title)));
});

test("search: 'hoodie' (and 'hoodies') finds every hoodie and only hoodies", () => {
  const hoodies = CATALOG.filter((p) => p.productType === "Hoodie").length;
  for (const q of ["hoodie", "Hoodies", "  HOODIE "]) {
    const hits = search(CATALOG, q);
    assert.equal(hits.length, hoodies, q);
    assert.ok(hits.every((p) => p.productType === "Hoodie"), q);
  }
});

test("search: words combine, everyday words map to the catalog's, nonsense finds nothing", () => {
  assert.equal(search(CATALOG, "git hoodie").length, 1);
  assert.ok(search(CATALOG, "shirt").every((p) => p.productType === "Tee"));
  assert.ok(search(CATALOG, "shirt").length > 0);
  assert.ok(search(CATALOG, "cup").every((p) => p.productType === "Mug" || p.productType === "Tumbler"));
  assert.equal(search(CATALOG, "zzzqqq").length, 0);
  assert.equal(search(CATALOG, "").length, CATALOG.length);
});

// ---- 2026-12-23 (Cowork round 8): name matches rank first ----

test("search: 'coffee' puts both coffee designs above the mugs and tumblers it reaches by alias", () => {
  const hits = search(CATALOG, "coffee");
  const named = CATALOG.filter((p) => /\bCOFFEE\b/.test(p.title)).length;
  assert.equal(named, 8);
  assert.ok(hits.slice(0, named).every((p) => /\bCOFFEE\b/.test(p.title)), hits.slice(0, named).map((p) => p.title).join(" / "));
  assert.ok(hits.length > named, "the mugs and tumblers still follow");
});

test("search: a name match beats a type match, and ties keep catalog order", () => {
  const hits = search(CATALOG, "hoodie");
  assert.deepEqual([...hits].map((p) => p.handle), CATALOG.filter((p) => p.productType === "Hoodie").map((p) => p.handle));
  const mixed = search(CATALOG, "coffee mug");
  assert.ok(/COFFEE/.test(mixed[0].title) && mixed[0].productType === "Mug", mixed[0].title);
});
