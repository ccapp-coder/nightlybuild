/* Home page: featured strip + collection grid. */
(function () {
  "use strict";
  var featured = document.querySelector("[data-featured]");
  var grid = document.querySelector("[data-grid]");
  if (featured) featured.innerHTML = NB.skeletonCards(6);
  if (grid) grid.innerHTML = NB.skeletonCards(8);

  // Featured asks for its own small list (up to 12), so it fills without waiting on the
  // full catalog. index.html preloads /api/featured, so this request is usually done
  // before this script runs.
  if (featured) {
    NB.api("/api/featured")
      .then(function (res) {
        var list = (res && res.products) || [];
        featured.innerHTML = list.map(NB.cardHtml).join("");
        if (!list.length) featured.closest(".section").style.display = "none";
      })
      .catch(function () {
        featured.closest(".section").style.display = "none";
      });
  }

  NB.getCatalog()
    .then(function (products) {
      if (!products.length) {
        if (grid) grid.innerHTML = '<p class="muted">The shelves are being stocked. Check back soon.</p>';
        return;
      }
      if (grid) grid.innerHTML = products.map(NB.cardHtml).join("");
    })
    .catch(function () {
      if (grid) grid.innerHTML = '<p class="muted">Could not load the catalog. Refresh to retry.</p>';
    });
})();
