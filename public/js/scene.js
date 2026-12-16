/* Home scroll scene: dusk to 11 PM.
   Scroll progress through the tall .scene section (0 at the top, 1 when the sticky stage
   lets go) drives each layer's opacity and transform, nothing else, once per frame and
   only while the scene is on screen. With reduced motion this file does nothing and the
   CSS shows the final frame. */
(function () {
  "use strict";
  var scene = document.querySelector("[data-scene]");
  if (!scene) return;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (reduce.matches) { document.documentElement.classList.remove("js"); return; }

  function q(sel) { return scene.querySelector(sel); }
  var L = {
    dusk: q(".sky-dusk"), sun: q(".sun"), moon: q(".moon"), stars: q(".stars"),
    land: q(".scene-land"), lights: q(".city-lights"), lamp: q(".room-lamp"), laptop: q(".room-laptop"),
    intro: q(".beat-intro"), b2: q(".beat-2"), b3: q(".beat-3"), fin: q(".beat-final"),
    h: q(".odo-h"), m10: q(".odo-m10"), m1: q(".odo-m1"),
  };

  // 0 before a, 1 after b, eased in between.
  function ramp(p, a, b) {
    var t = Math.min(1, Math.max(0, (p - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }
  // In over [a, b], out over [c, d].
  function window4(p, a, b, c, d) { return ramp(p, a, b) * (1 - ramp(p, c, d)); }

  var START = 18 * 60 + 41; // 6:41 PM
  var END = 23 * 60 + 4;    // 11:04 PM
  var lastMinute = -1;

  function setClock(p) {
    // The clock runs a little ahead of the light, and stops at 11:04 just before the end.
    var minute = Math.round(START + (END - START) * ramp(p, 0.04, 0.86));
    if (minute === lastMinute) return;
    lastMinute = minute;
    var h12 = Math.floor(minute / 60) - 12; // 6..11
    var m = minute % 60;
    L.h.style.setProperty("--d", h12 - 6);
    L.m10.style.setProperty("--d", Math.floor(m / 10));
    L.m1.style.setProperty("--d", m % 10);
  }

  function fade(el, o, y) {
    el.style.opacity = o.toFixed(3);
    if (y !== undefined) el.style.transform = "translate3d(0," + y.toFixed(1) + "px,0)";
  }

  function draw(p) {
    fade(L.dusk, 1 - ramp(p, 0.06, 0.58));
    fade(L.sun, 1 - ramp(p, 0.18, 0.46), 140 * ramp(p, 0, 0.46));
    fade(L.moon, ramp(p, 0.42, 0.78), 40 * (1 - ramp(p, 0.42, 0.9)));
    fade(L.stars, ramp(p, 0.34, 0.76));
    L.land.style.transform = "translate3d(0," + (18 * (1 - p)).toFixed(1) + "px,0)";
    fade(L.lights, 1 - 0.86 * ramp(p, 0.36, 0.8));
    fade(L.lamp, ramp(p, 0.62, 0.68));
    fade(L.laptop, ramp(p, 0.7, 0.78));

    fade(L.intro, 1 - ramp(p, 0.1, 0.2), -24 * ramp(p, 0.1, 0.2));
    fade(L.b2, window4(p, 0.2, 0.27, 0.4, 0.47), 16 * (1 - ramp(p, 0.2, 0.27)));
    fade(L.b3, window4(p, 0.44, 0.51, 0.58, 0.64), 16 * (1 - ramp(p, 0.44, 0.51)));
    fade(L.fin, ramp(p, 0.76, 0.86), 16 * (1 - ramp(p, 0.76, 0.86)));
    // The final buttons only take clicks once they are visible.
    L.fin.style.pointerEvents = p > 0.8 ? "auto" : "none";
    setClock(p);
  }

  var top = 0, span = 1, ticking = false, onScreen = true;
  function measure() {
    var r = scene.getBoundingClientRect();
    top = r.top + window.scrollY;
    span = Math.max(1, scene.offsetHeight - window.innerHeight);
  }
  function frame() {
    ticking = false;
    var p = Math.min(1, Math.max(0, (window.scrollY - top) / span));
    draw(p);
  }
  function request() {
    if (!onScreen || ticking) return;
    ticking = true;
    requestAnimationFrame(frame);
  }

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      onScreen = entries[0].isIntersecting;
      if (onScreen) request();
    }).observe(scene);
  }
  measure();
  draw(0);
  frame();
  window.addEventListener("scroll", request, { passive: true });
  window.addEventListener("resize", function () { measure(); request(); }, { passive: true });
  window.addEventListener("load", function () { measure(); request(); });
  reduce.addEventListener && reduce.addEventListener("change", function () { location.reload(); });
})();
