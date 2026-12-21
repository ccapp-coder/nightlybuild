/* Nightly Build: catalog search (2026-12-21). Small enough to run in the browser over the
   whole catalog (about 180 products) on every keystroke. Every word typed must match the
   start of a word in the product's name, kind, type, drop or colours, so "git" finds the
   git commit designs and "hoodie" finds the hoodies. Shared with the tests (module.exports). */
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

  function haystack(p) {
    var parts = [p.title, p.kind, p.productType, p.drop]
      .concat((p.colors || []).map(function (c) { return c && c.name; }));
    var w = words(parts.join(" "));
    // "T-Shirt" also reads as "tshirt"; "CTRL+Z" also as "ctrlz".
    parts.forEach(function (x) {
      var joined = String(x || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
      if (joined) w.push(joined);
    });
    return w;
  }

  function termMatches(term, hay) {
    var options = [term].concat(ALIASES[term] || []);
    if (term.length > 3 && /s$/.test(term)) options.push(term.replace(/e?s$/, ""), term.slice(0, -1));
    return options.some(function (t) {
      return hay.some(function (h) { return h.indexOf(t) === 0; });
    });
  }

  /** The products matching every word of the query, in catalog order. Empty query: all. */
  function search(products, query) {
    var terms = words(query);
    if (!terms.length) return products.slice();
    return products.filter(function (p) {
      var hay = p._hay || haystack(p);
      return terms.every(function (t) { return termMatches(t, hay); });
    });
  }

  var api = { search: search, words: words, haystack: haystack };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.NBSearch = api;
})(this);
