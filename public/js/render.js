/* Shared render helpers for product cards + suggestion rows. Depends on app.js (NB). */
(function () {
  "use strict";
  var esc = NB.esc, money = NB.money, priceRange = NB.priceRange;

  function dotsHtml(colors) {
    if (!colors || !colors.length) return "";
    var shown = colors.slice(0, 4).map(function (c) {
      return '<span class="dot" title="' + esc(c.name) + '" style="background:' + esc(c.hex || "#2a2f36") + '"></span>';
    }).join("");
    var extra = colors.length > 4 ? '<span class="more">+' + (colors.length - 4) + "</span>" : "";
    return '<span class="dots">' + shown + extra + "</span>";
  }

  // Card image slot: half the screen on phones (2 columns), a third on tablets, about
  // 290 px in the desktop grid.
  var CARD_SIZES = "(max-width: 640px) 50vw, (max-width: 1100px) 33vw, 290px";

  /** idx < eager loads at once (the first row); the first two get high fetch priority. */
  function cardHtml(p, idx, eager) {
    var first = typeof idx === "number" && typeof eager === "number" && idx < eager;
    var img = p.image
      ? NB.img(p.image, p.kind ? p.title + " " + p.kind : p.title, { sizes: CARD_SIZES, src: 400, eager: first, high: first && idx < 2 })
      : "";
    // The title is the design name alone, so the chip says what it is (and which drop).
    var kind = p.kind || p.productType;
    var chip = '<span class="tag-chip">' + esc(p.drop ? kind + " · " + p.drop : kind) + "</span>";
    return (
      '<a class="card" href="/p/' + esc(p.handle) + '">' +
        '<span class="card-media">' + img + "</span>" +
        '<span class="card-body">' +
          '<span class="card-title">' + esc(p.title) + "</span>" +
          '<span class="card-meta">' +
            '<span class="price">' + priceRange(p) + "</span>" +
            dotsHtml(p.colors) +
          "</span>" +
          chip +
        "</span>" +
      "</a>"
    );
  }

  // Same structure and classes as a real card (title, meta row, chip), so a placeholder is
  // exactly as tall as the card that replaces it. public/shop.html holds a static copy.
  function skeletonCards(n) {
    var one = '<div class="card skeleton-card" aria-hidden="true"><span class="card-media skeleton"></span><span class="card-body"><span class="card-title"><span class="skeleton sk-line"></span></span><span class="card-meta"><span class="price">&nbsp;</span></span><span class="tag-chip sk-chip">&nbsp;</span></span></div>';
    return new Array(n).fill(one).join("");
  }

  /**
   * The gallery for one colour: only photos of that colour. Products without colours (mugs)
   * show everything. Data from before colorImages existed falls back to the colour's one
   * variant photo, never to another colour's.
   */
  NB.photosFor = function (p, color) {
    if (!color) return p.images;
    var own = (p.colorImages || {})[color];
    if (own && own.length) return own;
    var v = p.variants.find(function (x) { return x.color === color && x.image; });
    return v ? [v.image] : [];
  };

  NB.cardHtml = function (p) { return cardHtml(p); };
  /** Cards for a list, the first `eager` of them loaded at once (above the fold). */
  NB.cards = function (list, eager) {
    return list.map(function (p, i) { return cardHtml(p, i, eager || 0); }).join("");
  };
  NB.dotsHtml = dotsHtml;
  NB.skeletonCards = skeletonCards;
})();
