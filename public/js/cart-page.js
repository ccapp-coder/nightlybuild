/* Full cart page: line items, steppers, remove, ship-to country, live shipping quote, checkout. */
(function () {
  "use strict";
  var root = document.querySelector("[data-cart-root]");
  if (!root) return;

  var COUNTRIES = [["US", "United States"], ["CA", "Canada"], ["GB", "United Kingdom"], ["AU", "Australia"], ["NZ", "New Zealand"], ["IE", "Ireland"]];
  var quoteSeq = 0;

  function money(c) { return NB.money(c); }

  function render() {
    var items = NB.cart.items();
    if (!items.length) {
      root.innerHTML =
        '<div class="empty"><p>Your cart is empty.</p>' +
        '<a class="btn btn-primary" href="/shop" style="margin-top:12px">Browse the shop</a></div>';
      return;
    }
    var country = NB.cart.shipCountry() || "US";
    root.innerHTML =
      '<div class="cart-lines">' + items.map(lineHtml).join("") + "</div>" +
      '<aside class="cart-summary">' +
        '<label class="muted mono" for="ship-to" style="display:block;margin-bottom:6px">Ship to</label>' +
        '<select class="select" id="ship-to" data-ship style="width:100%;margin-bottom:14px">' +
          COUNTRIES.map(function (c) { return '<option value="' + c[0] + '"' + (c[0] === country ? " selected" : "") + ">" + c[1] + "</option>"; }).join("") +
        "</select>" +
        '<div class="subtotal-row"><span class="muted">Subtotal</span><span class="price">' + money(NB.cart.subtotal()) + "</span></div>" +
        '<div class="subtotal-row"><span class="muted">Shipping</span><span class="price" data-shipping>…</span></div>' +
        '<div class="free-ship" data-free hidden>' +
          '<p class="free-ship-note" data-free-note></p>' +
          '<div class="free-ship-track" aria-hidden="true"><span class="free-ship-fill" data-free-fill></span></div>' +
        "</div>" +
        '<div class="subtotal-row"><span class="muted">Tax</span><span class="muted">At checkout</span></div>' +
        '<div class="subtotal-row"><span>Total</span><span class="price" data-total>…</span></div>' +
        '<button class="btn btn-primary btn-block" data-checkout style="margin-top:12px">Checkout</button>' +
        '<a class="btn btn-ghost btn-block" href="/shop" style="margin-top:10px">Keep browsing</a>' +
      "</aside>";
    wire();
    quote();
  }

  function lineHtml(i) {
    var variant = [i.color, i.size].filter(Boolean).join(" · ");
    return (
      '<div class="line" data-key="' + NB.esc(NB.cart.keyOf(i)) + '">' +
        '<a class="line-thumb" href="/p/' + NB.esc(i.handle || "") + '">' + (i.thumb ? NB.img(i.thumb, "", { src: 200, widths: [200], sizes: "64px", w: 64, h: 64 }) : "") + "</a>" +
        '<div><div class="line-title">' + NB.esc(i.title) + "</div>" +
          (variant ? '<div class="line-variant">' + NB.esc(variant) + "</div>" : "") +
          '<button class="line-remove" data-remove>Remove</button></div>' +
        '<div class="line-right"><div class="qty">' +
          '<button data-dec aria-label="Decrease quantity">−</button><span>' + i.qty + "</span>" +
          '<button data-inc aria-label="Increase quantity">+</button></div>' +
          '<div class="price">' + money(i.price * i.qty) + "</div></div>" +
      "</div>"
    );
  }

  function quote() {
    var seq = ++quoteSeq;
    var shipEl = root.querySelector("[data-shipping]");
    var totalEl = root.querySelector("[data-total]");
    var btn = root.querySelector("[data-checkout]");
    btn.disabled = true;
    // NB.cart.quote() also corrects any stored price to the server's; if one changed, the
    // cart re-renders and quotes again, so every number on screen is the charged one.
    NB.cart.quote()
      .then(function (q) {
        if (seq !== quoteSeq) return;
        shipEl.textContent = q.shipping === 0 ? "Free" : money(q.shipping);
        var box = root.querySelector("[data-free]");
        if (box) {
          // Only US carts have a threshold (freeOver is null elsewhere).
          var on = q.freeOver != null;
          box.hidden = !on;
          if (on) {
            var gap = q.freeOver - q.subtotal;
            box.querySelector("[data-free-note]").textContent = gap > 0
              ? "Add " + money(gap) + " more for free US shipping."
              : "You've got free US shipping.";
            box.querySelector("[data-free-fill]").style.transform = "scaleX(" + Math.min(1, q.subtotal / q.freeOver) + ")";
            box.classList.toggle("is-free", gap <= 0);
          }
        }
        totalEl.textContent = money(q.total) + " + tax";
        btn.disabled = false;
      })
      .catch(function (err) {
        if (seq !== quoteSeq) return;
        shipEl.textContent = "n/a";
        totalEl.textContent = "n/a";
        NB.toast(err && err.body && err.body.error === "no_shipping" ? "We can't ship that cart to that country yet." : "Couldn't price shipping. Refresh to retry.", true);
      });
  }

  function wire() {
    root.querySelectorAll(".line").forEach(function (row) {
      var key = row.getAttribute("data-key");
      var q = NB.cart.items().find(function (i) { return NB.cart.keyOf(i) === key; });
      row.querySelector("[data-inc]").addEventListener("click", function () { NB.cart.setQty(key, q.qty + 1); });
      row.querySelector("[data-dec]").addEventListener("click", function () { NB.cart.setQty(key, q.qty - 1); });
      row.querySelector("[data-remove]").addEventListener("click", function () { NB.cart.remove(key); });
    });
    root.querySelector("[data-ship]").addEventListener("change", function () {
      NB.cart.setShipCountry(this.value);
      quote();
    });
    var co = root.querySelector("[data-checkout]");
    if (co) co.addEventListener("click", function () { NB.cart.checkout(this); });
  }

  if (!NB.cart.shipCountry()) {
    var lang = (navigator.language || "").toUpperCase();
    var guess = COUNTRIES.map(function (c) { return c[0]; }).find(function (c) { return lang.endsWith("-" + c); });
    NB.cart.setShipCountry(guess || "US");
  }
  NB.cart.onChange(render);
  render();
})();
