/* Home page: the Featured strip (its own small request, preloaded by index.html). */
(function () {
  "use strict";
  var featured = document.querySelector("[data-featured]");
  if (!featured) return;
  featured.innerHTML = NB.skeletonCards(6);

  // Each card rises in as it enters the screen (opacity and transform only).
  function reveal(cards) {
    if (!("IntersectionObserver" in window)) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add("in");
        io.unobserve(e.target);
      });
    }, { rootMargin: "0px 0px -8% 0px" });
    cards.forEach(function (c, i) {
      c.classList.add("reveal");
      c.style.transitionDelay = (i % 4) * 60 + "ms";
      io.observe(c);
    });
  }

  NB.api("/api/featured")
    .then(function (res) {
      var list = (res && res.products) || [];
      // Featured sits below the first screen, so every card loads lazily.
      featured.innerHTML = NB.cards(list, 0);
      reveal(featured.querySelectorAll(".card"));
      if (!list.length) featured.closest(".section").style.display = "none";
    })
    .catch(function () {
      featured.closest(".section").style.display = "none";
    });
})();
