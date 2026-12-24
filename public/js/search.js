/* Nightly Build: catalog search (2026-12-21). Small enough to run in the browser over the
   whole catalog (about 180 products) on every keystroke. Every word typed must match the
   start of a word in the product's name, kind, type, drop or colours, so "git" finds the
   git commit designs and "hoodie" finds the hoodies. Matches in the name rank first. Shared with the tests (module.exports). */
(function (root) {
  "use strict";

  // Words people type for things the catalog names differently.
  var ALIASES = {
    shirt: ["tee"], shirts: ["tee"], tshirt: ["tee"], tees: ["tee"],
    sweatshirt: ["hoodie"], hoody: ["hoodie"], hoodies: ["hoodie"], sweater: ["hoodie"],
    cup: ["mug", "tumbler"], cups: ["mug", "tumbler"], coffee: ["mug", "tumbler"],
    bottle: ["tumbler"], travel: ["tumbler"],
  };

  function words(s) {
    return String(s || "").toLowerCase().replace(/['\u2019]/g, "").split(/[^a-z0-9]+/).filter(Boolean);
  }

  function expand(parts) {
    var w = words(parts.join(" "));
    // "T-Shirt" also reads as "tshirt"; "CTRL+Z" also as "ctrlz".
    parts.forEach(function (x) {
      var joined = String(x || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
      if (joined) w.push(joined);
    });
    return w;
  }

  /** The words to search, kept apart by where they come from so title hits can rank first. */
  function haystack(p) {
    return {
      title: expand([p.title]),
      other: expand([p.kind, p.productType, p.drop].concat((p.colors || []).map(function (c) { return c && c.name; }))),
    };
  }

  function hits(options, list) {
    return options.some(function (t) {
      return list.some(function (h) { return h.indexOf(t) === 0; });
    });
  }

  // How well one typed word matches: 3 in the design's name, 2 in its kind, type, drop or
  // colours, 1 only through an alias ("coffee" reaching every mug), 0 not at all.
  function termScore(term, hay) {
    var direct = [term];
    if (term.length > 3 && /s$/.test(term)) direct.push(term.replace(/e?s$/, ""), term.slice(0, -1));
    if (hits(direct, hay.title)) return 3;
    if (hits(direct, hay.other)) return 2;
    var alias = ALIASES[term] || [];
    if (hits(alias, hay.title) || hits(alias, hay.other)) return 1;
    return 0;
  }

  /**
   * The products matching every word of the query, best first: a design whose name has the
   * words comes before one that only matches on type, drop or an alias. Ties keep catalog
   * order. Empty query: every product, in catalog order. 2026-12-23.
   */
  function search(products, query) {
    var terms = words(query);
    if (!terms.length) return products.slice();
    var scored = [];
    products.forEach(function (p, i) {
      var hay = p._hay || haystack(p);
      var total = 0;
      for (var t = 0; t < terms.length; t++) {
        var s = termScore(terms[t], hay);
        if (!s) return;
        total += s;
      }
      scored.push({ p: p, s: total, i: i });
    });
    scored.sort(function (a, b) { return b.s - a.s || a.i - b.i; });
    return scored.map(function (x) { return x.p; });
  }

  var api = { search: search, words: words, haystack: haystack };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.NBSearch = api;
})(this);
