/* Home page: the Featured strip (its own small request, preloaded by index.html). */
(function () {
  "use strict";
  var featured = document.querySelector("[data-featured]");
  if (!featured) return;
  featured.innerHTML = NB.skeletonCards(6);

  NB.api("/api/featured")
    .then(function (res) {
      var list = (res && res.products) || [];
      // Featured sits below the first screen, so every card loads lazily.
      featured.innerHTML = NB.cards(list, 0);
      if (!list.length) featured.closest(".section").style.display = "none";
    })
    .catch(function () {
      featured.closest(".section").style.display = "none";
    });
})();
