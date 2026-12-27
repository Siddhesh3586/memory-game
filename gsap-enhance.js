/* MemoryMatch — "Playing-Card Table" motion (uniqueness pass).
   Animation personality: card-deal. Panels, stat cards and chips
   are dealt in from the top-left with a rotation settle
   (back.out, slight overshoot), staggered like a dealer laying
   cards on the felt — no generic fade-up.
   Safe by design:
   - No GSAP (CDN fail / offline)  -> does nothing, site works as before.
   - prefers-reduced-motion        -> does nothing.
   - Never hides content via CSS; initial states come from gsap.from only.
   - Transform/opacity only. NEVER animates the game board cards
     (.board / .card-btn / .card-inner / .card-face — flip mechanics
     own those transforms) or inputs; containers/hero/panels only.
   - Safety timer force-clears any leftover hidden state in view.
   - Idempotent: a second run is a no-op. */
(function () {
  "use strict";
  if (typeof window === "undefined") return;
  if (window.__gsapEnhanceDone) return;
  window.__gsapEnhanceDone = true;

  var gsap = window.gsap;
  if (!gsap) return; // CDN failed: leave the page exactly as it was.
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  var hasST = typeof window.ScrollTrigger !== "undefined";
  if (hasST) gsap.registerPlugin(window.ScrollTrigger);

  var animated = []; // every element we touch, for the safety timer

  /* One deal: slide in from the top-left corner of the table,
     tilted as if flicked by the dealer, then settle flat with a
     slight back.out overshoot. Tilt direction alternates so the
     deal feels hand-dealt rather than stamped. */
  function dealIn(targets, opts) {
    opts = opts || {};
    var list = (targets || []).filter(function (el) { return !!el; });
    if (!list.length) return;
    list.forEach(function (el) { animated.push(el); });
    gsap.from(list, {
      x: -52,
      y: -38,
      rotation: function (i) { return i % 2 ? 4.5 : -6; },
      scale: 0.94,
      autoAlpha: 0,
      transformOrigin: "left top",
      duration: opts.duration || 0.62,
      stagger: opts.stagger != null ? opts.stagger : 0.09,
      delay: opts.delay || 0,
      ease: "back.out(1.4)",
      overwrite: "auto",
      clearProps: "transform,opacity,visibility",
      scrollTrigger: opts.scrollTrigger || undefined
    });
  }

  function visible(el) {
    if (!el) return false;
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }
  function pick(sel) {
    return Array.prototype.slice.call(document.querySelectorAll(sel)).filter(visible);
  }

  function run() {
    /* 1. The burgundy rail is dealt first. */
    dealIn([document.querySelector(".topbar")], { duration: 0.55 });

    /* 2. Hero: eyebrow, heading, sub — then the three stat
       mini-cards dealt one after another. */
    dealIn(pick(".hero .eyebrow, .hero h1, .hero .sub"), { delay: 0.1, stagger: 0.11, duration: 0.66 });
    dealIn(pick(".hero-stats .hstat"), { delay: 0.4, stagger: 0.1 });

    /* 3. Settings card dealt onto the table. */
    dealIn(pick("main > .panel:not(.how)"), { delay: 0.55, stagger: 0.1, duration: 0.68 });

    /* 4. The game table and everything below it is dealt in on
       scroll. Containers only — the board and its cards are
       never targeted. */
    var below = pick(".game, .grid-2 .panel, .panel.how, footer");
    if (hasST && below.length) {
      below.forEach(function (el) {
        dealIn([el], {
          duration: 0.68,
          scrollTrigger: { trigger: el, start: "top 94%", once: true }
        });
      });
    } else {
      dealIn(below, { delay: 0.7, stagger: 0.1 });
    }

    /* Safety net: nothing in view may stay hidden. Force-clear
       any touched element still at opacity 0 inside the viewport
       after 3.5s (below-fold items keep their scroll deal-in). */
    setTimeout(function () {
      animated.forEach(function (el) {
        var r = el.getBoundingClientRect();
        var inView = r.bottom > 0 && r.top < window.innerHeight;
        if (inView && gsap.getProperty(el, "opacity") === 0) {
          gsap.set(el, { clearProps: "transform,opacity,visibility" });
        }
      });
    }, 3500);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", run);
  } else {
    run();
  }
})();
