/* Nightly Build: shared client core: catalog fetch, cart, drawer, toast.
   Vanilla JS, no deps. Loaded on every page. */
(function () {
  "use strict";

  var CART_KEY = "nb_cart_v1";
  var CATALOG_KEY = "nb_catalog_v1";
  var CATALOG_TTL = 5 * 60 * 1000;

  // ---------- utilities ----------
  function money(cents) {
    if (cents == null || isNaN(cents)) return "$0";
    var d = cents / 100;
    return "$" + (d % 1 === 0 ? d.toFixed(0) : d.toFixed(2));
  }
  function priceRange(p) {
    return p.priceMin === p.priceMax
      ? money(p.priceMin)
      : money(p.priceMin) + "–" + money(p.priceMax);
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  // ---------- images ----------
  // Printify mockups are 1200 px JPEGs (about 47 KB). Printify's image service resizes on
  // request with ?s=<width>, but only into three buckets: s<=200 gives 200 px (3 KB),
  // s<=400 gives 400 px (8 KB), anything larger gives the 1200 px original. So the srcset
  // names exactly those widths and the browser picks the smallest that fills its slot.
  // The zone has no Cloudflare Image Resizing, so no WebP/AVIF; see README "Performance".
  var IMG_WIDTHS = [200, 400, 1200];
  function sized(url, w) {
    if (!url || !/^https:\/\/images-api\.printify\.com\//.test(url)) return url;
    return url + (url.indexOf("?") === -1 ? "?" : "&") + "s=" + w;
  }
  function srcset(url, widths) {
    if (!/^https:\/\/images-api\.printify\.com\//.test(url || "")) return "";
    return (widths || IMG_WIDTHS).map(function (w) { return sized(url, w) + " " + w + "w"; }).join(", ");
  }
  /** <img> with srcset, sizes, intrinsic size (no layout shift) and loading priority. */
  function img(url, alt, o) {
    o = o || {};
    var set = srcset(url, o.widths);
    return '<img src="' + esc(sized(url, o.src || 400)) + '"' +
      (set ? ' srcset="' + esc(set) + '" sizes="' + esc(o.sizes || "100vw") + '"' : "") +
      ' alt="' + esc(alt || "") + '" width="' + (o.w || 600) + '" height="' + (o.h || 600) + '"' +
      (o.eager ? (o.high ? ' fetchpriority="high"' : "") : ' loading="lazy"') +
      ' decoding="async"' + (o.attrs ? " " + o.attrs : "") + ">";
  }

  function el(html) {
    var t = document.createElement("template");
    t.innerHTML = html.trim();
    return t.content.firstChild;
  }
  function api(path, opts) {
    return fetch(path, opts).then(function (r) {
      return r.json().then(function (body) {
        if (!r.ok) throw Object.assign(new Error(body.error || "request_failed"), { body: body });
        return body;
      });
    });
  }

  // ---------- catalog (sessionStorage cache) ----------
  function getCatalog(force) {
    if (!force) {
      try {
        var raw = sessionStorage.getItem(CATALOG_KEY);
        if (raw) {
          var c = JSON.parse(raw);
          if (Date.now() - c.t < CATALOG_TTL) return Promise.resolve(c.products);
        }
      } catch (e) {}
    }
    return api("/api/catalog").then(function (res) {
      try {
        sessionStorage.setItem(CATALOG_KEY, JSON.stringify({ t: Date.now(), products: res.products }));
      } catch (e) {}
      return res.products;
    });
  }

  // ---------- cart ----------
  function loadCart() {
    try {
      var raw = localStorage.getItem(CART_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }
  var items = loadCart();
  var listeners = [];

  function save() {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(items));
    } catch (e) {}
    listeners.forEach(function (fn) { fn(items); });
    renderChrome();
  }
  function onChange(fn) { listeners.push(fn); }

  function count() { return items.reduce(function (n, i) { return n + i.qty; }, 0); }
  function subtotal() { return items.reduce(function (n, i) { return n + i.price * i.qty; }, 0); }

  // A line is one variant of one product. Printify reuses variant ids across every product
  // on the same blank, so the variant id alone would merge two designs into one line.
  function keyOf(i) { return i.productId + ":" + i.variantId; }
  function byKey(key) { return items.find(function (i) { return keyOf(i) === key; }); }

  function add(item) {
    // item: {variantId, productId, title, color, size, price, thumb, handle}
    var found = byKey(keyOf(item));
    if (found) found.qty = Math.min(20, found.qty + (item.qty || 1));
    else items.push(Object.assign({}, item, { qty: item.qty || 1 }));
    save();
    toast("Added · " + item.title);
    openDrawer();
  }
  function setQty(key, qty) {
    var it = byKey(key);
    if (!it) return;
    it.qty = Math.max(1, Math.min(20, qty));
    save();
  }
  function remove(key) {
    items = items.filter(function (i) { return keyOf(i) !== key; });
    save();
  }
  function clear() { items = []; save(); }

  // Prices in the cart are what the server quoted, never what was stored at add time: a
  // price change after an item went into the cart shows before checkout, not at Stripe.
  function reprice(lines) {
    var changed = false;
    (lines || []).forEach(function (l) {
      var it = byKey(l.productId + ":" + l.variantId);
      if (it && typeof l.unitAmount === "number" && it.price !== l.unitAmount) { it.price = l.unitAmount; changed = true; }
    });
    if (changed) save();
    return changed;
  }
  function quote(country) {
    return api("/api/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        country: country || shipCountry() || "US",
        items: items.map(function (i) { return { productId: i.productId, variantId: i.variantId, quantity: i.qty }; }),
      }),
    }).then(function (q) { reprice(q.lines); return q; });
  }
  function checkout(btn) {
    if (!items.length) return;
    if (btn) { btn.disabled = true; btn.dataset.label = btn.textContent; btn.textContent = "Building your checkout…"; }
    api("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        country: shipCountry() || "US",
        items: items.map(function (i) { return { productId: i.productId, variantId: i.variantId, quantity: i.qty }; }),
      }),
    })
      .then(function (res) {
        if (res.url) window.location.href = res.url;
        else throw new Error("no_url");
      })
      .catch(function (err) {
        if (btn) { btn.disabled = false; btn.textContent = btn.dataset.label || "Checkout"; }
        toast(err && err.body && err.body.error === "no_shipping" ? "We can't ship that cart to that country yet." : "Checkout hiccup. Try again.", true);
        console.error(err);
      });
  }

  // ---------- free shipping progress (drawer and /cart page) ----------
  // One function decides what the free-shipping box says, from the server's quote, so the
  // drawer and the cart page can never disagree. freeOver is null for carts that can't ship
  // free (every country but the US), and then the box stays hidden.
  function freeShipping(q) {
    if (!q || q.freeOver == null || !(q.freeOver > 0)) return null;
    var gap = q.freeOver - q.subtotal;
    return {
      free: gap <= 0,
      gap: Math.max(0, gap),
      ratio: Math.max(0, Math.min(1, q.subtotal / q.freeOver)),
      note: gap > 0 ? "Add " + money(gap) + " more for free US shipping." : "You've got free US shipping.",
    };
  }
  // The one wording of the free-shipping rule. The server ships free when the US subtotal
  // is AT OR ABOVE US_FREE_SHIPPING_OVER_CENTS (src/shipping.ts), so $100 itself qualifies:
  // "or more", never "over". The top bar and the product page both use this line.
  function freeShippingLine(cents) {
    return "Free US shipping on orders of " + money(cents) + " or more";
  }
  // The top bar's static text is a fallback (npm test pins it to the config). Once the
  // server's threshold is known, repaint it from that, so the setting is the only source.
  var FREE_OVER_KEY = "nb_free_over_v1";
  function paintShipBars(cents) {
    var bars = document.querySelectorAll("[data-ship-bar]");
    for (var i = 0; i < bars.length; i++) {
      if (cents > 0) { bars[i].textContent = freeShippingLine(cents); bars[i].hidden = false; }
      else bars[i].hidden = true;
    }
  }
  function loadShipBar() {
    var cached = null;
    try { cached = sessionStorage.getItem(FREE_OVER_KEY); } catch (e) {}
    if (cached != null) return paintShipBars(Number(cached));
    fetch("/api/config")
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (cfg) {
        if (!cfg) return;
        var cents = Number(cfg.freeShippingOverUS) || 0;
        try { sessionStorage.setItem(FREE_OVER_KEY, String(cents)); } catch (e) {}
        paintShipBars(cents);
      })
      .catch(function () {});
  }
  loadShipBar();

  var FREE_SHIP_BOX =
    '<div class="free-ship" data-free hidden>' +
      '<p class="free-ship-note" data-free-note aria-live="polite"></p>' +
      '<div class="free-ship-track" aria-hidden="true"><span class="free-ship-fill" data-free-fill></span></div>' +
    "</div>";
  function paintFreeShipping(box, q) {
    if (!box) return;
    var f = freeShipping(q);
    box.hidden = !f;
    if (!f) return;
    box.querySelector("[data-free-note]").textContent = f.note;
    box.querySelector("[data-free-fill]").style.transform = "scaleX(" + f.ratio + ")";
    box.classList.toggle("is-free", f.free);
  }

  // ---------- ship-to country (drives the shipping quote + what Stripe allows) ----------
  var SHIP_KEY = "nb_ship_country";
  function shipCountry() {
    try { return localStorage.getItem(SHIP_KEY) || ""; } catch (e) { return ""; }
  }
  function setShipCountry(c) {
    try { localStorage.setItem(SHIP_KEY, c); } catch (e) {}
  }

  // ---------- chrome: header count, drawer, mobile bar, toast ----------
  var drawerEl, backdropEl, mobileBar, toastWrap;

  function ensureChrome() {
    if (toastWrap) return;
    toastWrap = el('<div class="toast-wrap" aria-live="polite" aria-atomic="true"></div>');
    document.body.appendChild(toastWrap);

    backdropEl = el('<div class="drawer-backdrop" hidden></div>');
    drawerEl = el(
      '<aside class="drawer" role="dialog" aria-label="Cart" aria-modal="true">' +
        '<div class="drawer-head"><span class="wordmark">cart<span class="cursor"></span></span>' +
        '<button class="drawer-close" aria-label="Close cart">×</button></div>' +
        '<div class="drawer-body"></div>' +
        '<div class="drawer-foot"></div>' +
      "</aside>"
    );
    document.body.appendChild(backdropEl);
    document.body.appendChild(drawerEl);
    backdropEl.addEventListener("click", closeDrawer);
    drawerEl.querySelector(".drawer-close").addEventListener("click", closeDrawer);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeDrawer(); });

    mobileBar = el(
      '<div class="mobile-cartbar" aria-hidden="true">' +
        '<span class="mono" data-mb-label>Cart</span>' +
        '<a class="btn btn-primary" href="/cart">View cart</a>' +
      "</div>"
    );
    document.body.appendChild(mobileBar);
  }

  function renderChrome() {
    ensureChrome();
    var n = count();
    // header counts
    document.querySelectorAll("[data-cart-count]").forEach(function (node) {
      node.textContent = n;
      node.setAttribute("data-empty", n === 0 ? "true" : "false");
    });
    // mobile bar (not on the cart page itself, which is where it leads)
    var onCartPage = /^\/cart(\.html)?\/?$/.test(location.pathname);
    if (n > 0 && !onCartPage) {
      mobileBar.classList.add("show");
      document.body.classList.add("has-cart");
      mobileBar.querySelector("[data-mb-label]").textContent = n + " item" + (n > 1 ? "s" : "") + " · " + money(subtotal());
      var mbBtn = mobileBar.querySelector(".btn");
      mbBtn.textContent = "View cart · " + money(subtotal());
    } else {
      mobileBar.classList.remove("show");
      document.body.classList.remove("has-cart");
    }
    if (drawerEl && drawerEl.classList.contains("open")) renderDrawer();
  }

  function renderDrawer() {
    var body = drawerEl.querySelector(".drawer-body");
    var foot = drawerEl.querySelector(".drawer-foot");
    if (!items.length) {
      body.innerHTML = '<div class="empty">Nothing here yet.<br>Go grab something built while you slept.</div>';
      foot.innerHTML = '<a class="btn btn-block" href="/shop">Browse the shop</a>';
      return;
    }
    body.innerHTML = items.map(lineHtml).join("");
    foot.innerHTML =
      '<div class="subtotal-row"><span class="muted">Subtotal</span><span class="price">' + money(subtotal()) + "</span></div>" +
      FREE_SHIP_BOX +
      '<p class="ship-microcopy">Shipped while you slept. Shipping &amp; tax calculated in your cart.</p>' +
      '<a class="btn btn-primary btn-block" href="/cart">Review cart &amp; checkout</a>';
    wireLineControls(body);
    drawerQuote();
  }

  // The drawer asks the server for the same quote the cart page uses. Until it answers, the
  // box keeps the last answer for this exact cart (no flicker on re-render), never a guess.
  var drawerQuoteSeq = 0, lastQuote = null, lastQuoteCart = "";
  function cartSignature() {
    return (shipCountry() || "US") + "|" + items.map(function (i) { return keyOf(i) + "x" + i.qty; }).join(",");
  }
  function drawerQuote() {
    var box = drawerEl.querySelector("[data-free]");
    var sig = cartSignature();
    if (lastQuote && lastQuoteCart === sig) paintFreeShipping(box, lastQuote);
    var seq = ++drawerQuoteSeq;
    quote().then(function (q) {
      lastQuote = q; lastQuoteCart = cartSignature();
      if (seq !== drawerQuoteSeq) return;
      paintFreeShipping(drawerEl.querySelector("[data-free]"), q);
    }).catch(function () {});
  }

  function lineHtml(i) {
    var variant = [i.color, i.size].filter(Boolean).join(" · ");
    return (
      '<div class="line" data-key="' + esc(keyOf(i)) + '">' +
        '<div class="line-thumb">' + (i.thumb ? img(i.thumb, "", { src: 200, widths: [200], sizes: "64px", w: 64, h: 64 }) : "") + "</div>" +
        '<div><div class="line-title">' + esc(i.title) + "</div>" +
          (variant ? '<div class="line-variant">' + esc(variant) + "</div>" : "") +
          '<button class="line-remove" data-remove>Remove</button></div>' +
        '<div class="line-right"><div class="qty">' +
          '<button data-dec aria-label="Decrease quantity">−</button>' +
          "<span>" + i.qty + "</span>" +
          '<button data-inc aria-label="Increase quantity">+</button></div>' +
          '<div class="price">' + money(i.price * i.qty) + "</div></div>" +
      "</div>"
    );
  }

  function wireLineControls(root) {
    root.querySelectorAll(".line").forEach(function (row) {
      var key = row.getAttribute("data-key");
      row.querySelector("[data-inc]").addEventListener("click", function () {
        setQty(key, qtyOf(key) + 1);
      });
      row.querySelector("[data-dec]").addEventListener("click", function () {
        setQty(key, qtyOf(key) - 1);
      });
      row.querySelector("[data-remove]").addEventListener("click", function () { remove(key); });
    });
  }
  function qtyOf(key) {
    var it = byKey(key);
    return it ? it.qty : 1;
  }

  function openDrawer() {
    ensureChrome();
    renderDrawer();
    backdropEl.hidden = false;
    requestAnimationFrame(function () {
      backdropEl.classList.add("open");
      drawerEl.classList.add("open");
    });
  }
  function closeDrawer() {
    if (!drawerEl) return;
    backdropEl.classList.remove("open");
    drawerEl.classList.remove("open");
    setTimeout(function () { if (backdropEl) backdropEl.hidden = true; }, 240);
  }

  var toastTimer;
  function toast(msg, isError) {
    ensureChrome();
    var t = el('<div class="toast">' + esc(msg) + "</div>");
    if (isError) t.style.borderColor = "var(--danger)";
    toastWrap.appendChild(t);
    // haptic-style micro feedback where supported
    if (!isError && navigator.vibrate) { try { navigator.vibrate(8); } catch (e) {} }
    requestAnimationFrame(function () { t.classList.add("show"); });
    setTimeout(function () {
      t.classList.remove("show");
      setTimeout(function () { t.remove(); }, 220);
    }, 2200);
  }

  // ---------- expose ----------
  window.NB = {
    money: money,
    priceRange: priceRange,
    sized: sized,
    srcset: srcset,
    img: img,
    esc: esc,
    el: el,
    api: api,
    getCatalog: getCatalog,
    freeShipping: freeShipping,
    freeShippingLine: freeShippingLine,
    freeShipBox: FREE_SHIP_BOX,
    paintFreeShipping: paintFreeShipping,
    cart: {
      items: function () { return items.slice(); },
      count: count,
      subtotal: subtotal,
      add: add,
      remove: remove,
      setQty: setQty,
      clear: clear,
      keyOf: keyOf,
      reprice: reprice,
      quote: quote,
      checkout: checkout,
      onChange: onChange,
      shipCountry: shipCountry,
      setShipCountry: setShipCountry,
      openDrawer: openDrawer,
    },
    toast: toast,
  };

  // Header cart button opens the drawer (progressive enhancement over the /cart link).
  document.addEventListener("DOMContentLoaded", function () {
    renderChrome();
    document.querySelectorAll("[data-open-cart]").forEach(function (b) {
      b.addEventListener("click", function (e) {
        // Only intercept on non-cart pages; keep it a real link for no-JS.
        if (location.pathname !== "/cart") { e.preventDefault(); openDrawer(); }
      });
    });
  });
})();
