/* Home page motion: typing headings, scroll reveals, feature tabs,
   product loops, bees on the testimonials and the latest blog posts.
   Everything here is decoration on top of HTML that already reads on
   its own; with reduced motion the end states are shown at once. */
(function () {
  "use strict";

  var root = document.documentElement;
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var hasIO = "IntersectionObserver" in window;

  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  /* Runs `onIn` when the element scrolls into view and `onOut` when it leaves. */
  function watch(el, onIn, onOut, opts) {
    if (!el) return;
    if (!hasIO) { onIn(el); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) onIn(e.target);
        else if (onOut) onOut(e.target);
      });
    }, opts || { threshold: 0.25 });
    io.observe(el);
    return io;
  }
  function once(el, fn, opts) {
    if (!el) return;
    if (!hasIO) { fn(el); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        fn(e.target);
      });
    }, opts || { threshold: 0.25 });
    io.observe(el);
  }

  /* A loop that only runs while its section is on screen. */
  function visibleLoop(el, step) {
    var running = false, token = 0;
    function run() {
      var my = ++token;
      (function next() {
        if (!running || my !== token) return;
        Promise.resolve(step(function () { return running && my === token; })).then(function () {
          if (running && my === token) setTimeout(next, 50);
        });
      })();
    }
    watch(el, function () { if (!running) { running = true; run(); } }, function () { running = false; token++; }, { threshold: 0.2 });
  }

  /* ---------------- typing headings ---------------- */
  function splitHeading(h) {
    var label = h.textContent.replace(/\s+/g, " ").trim();
    h.setAttribute("aria-label", label);
    var chars = [];
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (child) {
        if (child.nodeType === 3) {
          var frag = document.createDocumentFragment();
          child.textContent.split(/(\s+)/).forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(" ")); return; }
            var word = document.createElement("span");
            word.style.whiteSpace = "nowrap";
            word.setAttribute("aria-hidden", "true");
            for (var i = 0; i < part.length; i++) {
              var c = document.createElement("span");
              c.className = "lh-ch";
              c.textContent = part[i];
              word.appendChild(c);
              chars.push(c);
            }
            frag.appendChild(word);
          });
          child.parentNode.replaceChild(frag, child);
        } else if (child.nodeType === 1) {
          walk(child);
        }
      });
    })(h);
    h.classList.add("is-split");
    return chars;
  }

  // The caret sits right after the last letter typed, then blinks and goes.
  function typeHeading(h, chars) {
    var per = Math.max(14, Math.min(42, 1500 / chars.length));
    var i = 0;
    var caret = document.createElement("span");
    caret.className = "lh-caret";
    caret.setAttribute("aria-hidden", "true");
    if (chars[0]) chars[0].parentNode.insertBefore(caret, chars[0]);
    h.classList.add("is-typing");
    return new Promise(function (resolve) {
      (function tick() {
        if (i >= chars.length) {
          h.classList.remove("is-typing");
          h.classList.add("is-typed");
          setTimeout(function () { if (caret.parentNode) caret.parentNode.removeChild(caret); }, 1700);
          resolve();
          return;
        }
        var ch = chars[i++];
        ch.classList.add("on");
        ch.parentNode.insertBefore(caret, ch.nextSibling);
        setTimeout(tick, per + (Math.random() * per * 0.6));
      })();
    });
  }

  function initTyping() {
    var phone = window.matchMedia("(max-width: 899px)").matches;
    $$("[data-type]").forEach(function (h) {
      if (reduce) { h.classList.add("is-split", "is-typed"); return; }
      // On a phone the hero headline rises in from CSS (home.css) so it is on
      // screen at once; typing it out held the page's load time back ~3s.
      if (phone && h.getAttribute("data-type") === "hero") return;
      var chars = splitHeading(h);
      if (h.getAttribute("data-type") === "hero") {
        setTimeout(function () { typeHeading(h, chars); }, 250);
      } else {
        once(h, function () { typeHeading(h, chars); }, { threshold: 0.6 });
      }
    });
  }

  /* Types plain text into an element, e.g. a search box or chat input. */
  function typeText(el, text, alive, speed) {
    el.textContent = "";
    el.classList.add("is-typing");
    var i = 0;
    return new Promise(function (resolve) {
      (function tick() {
        if (alive && !alive()) { el.classList.remove("is-typing"); resolve(false); return; }
        if (i >= text.length) { el.classList.remove("is-typing"); resolve(true); return; }
        el.textContent += text[i++];
        setTimeout(tick, (speed || 38) + Math.random() * 30);
      })();
    });
  }

  /* ---------------- reveals ----------------
     Every block below the hero rises into view as you scroll: headings,
     text, cards, images and buttons. Hand-placed [data-rv] keep their own
     timing; everything else is picked here. Things that enter together
     follow each other in reading order, a beat apart. */
  var AUTO_PICK = "h2, h3, h4, p, blockquote, figure, img, article, li, .lz-btn, [class*='card'], [class*='__head'], [class*='__actions']";
  var AUTO_SKIP = "#hero, .lh-shelf, nav, header.nav, .lh-panel, [data-tabs], .lh-tabs, [data-heat], [data-stats], .faq, footer, [data-no-rv]";
  // A row that scrolls sideways (the bee ranks on a phone) keeps cards off
  // screen that never cross the viewport, so they would stay hidden.
  function inSideScroller(el, section) {
    for (var p = el.parentElement; p && p !== section; p = p.parentElement) {
      var ox = getComputedStyle(p).overflowX;
      if ((ox === "auto" || ox === "scroll") && p.scrollWidth > p.clientWidth + 1) return true;
    }
    return false;
  }
  // Picks one section's reveals. Measures every element first, then marks:
  // marking changes style, so measuring after each mark made the browser lay
  // out the page again for every element.
  function pickIn(section) {
    var fits = [];
    $$(AUTO_PICK, section).forEach(function (el) {
      if (el.closest(AUTO_SKIP) || el.closest("[data-rv]")) return;
      var cs = getComputedStyle(el);
      if (cs.position === "absolute" || cs.position === "fixed" || cs.display === "none") return;
      if (cs.animationName !== "none") return;            // already moves on its own
      if (el.closest("[aria-hidden='true']") && el.tagName === "LI") return;
      var r = el.getBoundingClientRect();
      if (r.width < 8 || r.height < 8) return;
      if (inSideScroller(el, section)) return;
      fits.push(el);
    });
    // Document order, so a block is marked before anything inside it.
    var picked = [];
    fits.forEach(function (el) {
      if (el.closest("[data-rv-auto]")) return;
      el.setAttribute("data-rv-auto", "");
      picked.push(el);
    });
    return picked;
  }
  function revealSections() {
    return $$("main section").filter(function (s) { return !s.matches(AUTO_SKIP); });
  }
  /* ---------------- parallax ----------------
     In sections laid out left and right, the two sides drift a little in
     opposite directions as you scroll past, for a sense of depth. Uses the
     separate `translate` property so it never fights the reveal transform. */
  function initParallax() {
    if (reduce) return;
    var pairs = [];
    $$(".lh-split, .lh-ai__grid").forEach(function (row) {
      if (!row.closest("main") || row.closest(".lh-panel")) return;
      var kids = Array.prototype.filter.call(row.children, function (k) { return getComputedStyle(k).position !== "absolute"; });
      if (kids.length < 2) return;
      pairs.push({ row: row, a: kids[0], b: kids[kids.length - 1] });
    });
    if (!pairs.length) return;
    var wide = window.matchMedia("(min-width: 900px)");
    var ticking = false;
    function update() {
      ticking = false;
      var vh = window.innerHeight;
      pairs.forEach(function (p) {
        if (!wide.matches) { p.a.style.translate = ""; p.b.style.translate = ""; return; }
        var r = p.row.getBoundingClientRect();
        if (r.bottom < -200 || r.top > vh + 200) return;
        // -1 when the row's centre is at the bottom of the screen, +1 at the top.
        var t = Math.max(-1, Math.min(1, ((vh / 2) - (r.top + r.height / 2)) / (vh / 2 + r.height / 2)));
        p.a.style.translate = "0 " + (t * 28).toFixed(1) + "px";
        p.b.style.translate = "0 " + (t * -36).toFixed(1) + "px";
      });
    }
    function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    update();
  }

  function initReveal() {
    // Reduced motion still gets the reveal, as a plain fade (see home.css).
    var narrow = window.matchMedia("(max-width: 899px)").matches;
    var hand = $$("[data-rv], .faq [data-reveal-scroll]");
    if (!hasIO) {
      revealSections().forEach(function (s) { hand = hand.concat(pickIn(s)); });
      hand.forEach(function (el) { el.classList.add("in", "in-view"); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      var batch = entries.filter(function (e) { return e.isIntersecting; }).map(function (e) { return e.target; });
      batch.sort(function (a, b) {
        var ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
        return Math.abs(ra.top - rb.top) > 24 ? ra.top - rb.top : ra.left - rb.left;
      });
      batch.forEach(function (el, i) {
        if (el.hasAttribute("data-rv-auto")) el.style.setProperty("--d", Math.min(i * 0.07, 0.42).toFixed(2) + "s");
        el.classList.add("in", "in-view");
        io.unobserve(el);
        // Once settled, drop the blur and transition so nothing lingers.
        if (el.hasAttribute("data-rv-auto")) setTimeout(function () { el.classList.add("rv-done"); }, 1400 + i * 70);
      });
    }, narrow
      // On a phone, wait until the item is well up the screen so the rise
      // happens where the eye is, not under the thumb at the bottom edge.
      ? { threshold: 0.2, rootMargin: "0px 0px -14% 0px" }
      : { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    hand.forEach(function (el) { io.observe(el); });
    // Each section picks its reveals a screen before it arrives. Sections
    // further down are not laid out at load (content-visibility in
    // home.css), and measuring them all up front would undo that.
    var near = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        near.unobserve(e.target);
        pickIn(e.target).forEach(function (el) { io.observe(el); });
      });
    }, { rootMargin: "100% 0px" });
    revealSections().forEach(function (s) { near.observe(s); });
  }

  /* ---------------- hero: the app, page by page ---------------- */
  var APP_MS = 6000;
  function initHeroApp() {
    var app = $("[data-app]");
    if (!app) return;
    var shots = $$("[data-app-shot]", app);
    var current = 0, timer = null, inView = false;
    app.style.setProperty("--hold", APP_MS + "ms");

    function show(i) {
      current = (i + shots.length) % shots.length;
      shots.forEach(function (s, n) {
        if (n === current && s.loading === "lazy") s.loading = "eager";
        s.classList.toggle("is-on", n === current);
      });
    }
    // Restarts the countdown bar under the shown page, then moves on.
    function schedule() {
      clearTimeout(timer);
      app.classList.remove("is-auto");
      if (reduce || !inView) return;
      void app.offsetWidth;
      app.classList.add("is-auto");
      timer = setTimeout(function () { show(current + 1); schedule(); }, APP_MS);
    }
    // Load the other pages once the first is in, so switching never flashes.
    window.addEventListener("load", function () { shots.forEach(function (s) { s.loading = "eager"; }); });
    watch(app, function () { inView = true; schedule(); }, function () { inView = false; schedule(); }, { threshold: 0.3 });
  }

  /* ---------------- tabs (dark sections) ---------------- */
  function initTabs() {
    $$("[data-tabs]").forEach(function (list) {
      var tabs = $$("[role=tab]", list);
      var stage = list.nextElementSibling;
      var current = 0, timer = null, touched = false, inView = false;

      function show(i, focus) {
        current = (i + tabs.length) % tabs.length;
        tabs.forEach(function (t, n) {
          var on = n === current;
          t.setAttribute("aria-selected", on ? "true" : "false");
          t.tabIndex = on ? 0 : -1;
          var panel = document.getElementById(t.getAttribute("aria-controls"));
          if (!panel) return;
          panel.hidden = !on;
          panel.classList.toggle("is-active", on);
          if (on) playPanel(panel);
        });
        if (focus) tabs[current].focus();
      }
      // The line over the shown tab fills up until the next one takes over.
      function schedule() {
        clearTimeout(timer);
        list.classList.remove("is-auto");
        if (touched || reduce || !inView) return;
        var panel = document.getElementById(tabs[current].getAttribute("aria-controls"));
        var hold = panel && panel.querySelector("[data-autoreturn]") ? 17500 : 6500;
        list.style.setProperty("--hold", hold + "ms");
        void list.offsetWidth;
        list.classList.add("is-auto");
        timer = setTimeout(function () { show(current + 1); schedule(); }, hold);
      }
      tabs.forEach(function (t, n) {
        t.addEventListener("click", function () { touched = true; show(n); schedule(); });
        t.addEventListener("keydown", function (e) {
          var k = e.key;
          if (k === "ArrowRight" || k === "ArrowLeft" || k === "Home" || k === "End") {
            e.preventDefault();
            touched = true;
            show(k === "Home" ? 0 : k === "End" ? tabs.length - 1 : current + (k === "ArrowRight" ? 1 : -1), true);
            schedule();
          }
        });
      });
      watch(stage, function () { inView = true; playPanel($(".lh-panel.is-active", stage)); schedule(); },
        function () { inView = false; schedule(); }, { threshold: 0.3 });
    });
  }

  function playPanel(panel) {
    if (!panel) return;
    var ar = $("[data-autoreturn]", panel);
    if (ar) playAutoReturn(ar, panel);
    var typed = $("[data-loop-type]", panel);
    if (typed) {
      if (reduce) typed.textContent = typed.getAttribute("data-loop-type");
      else typeText(typed, typed.getAttribute("data-loop-type"), function () { return !panel.hidden; }, 70);
    }
    var heat = $("[data-heat]", panel);
    if (heat) { heat.classList.remove("is-on"); requestAnimationFrame(function () { heat.classList.add("is-on"); }); }
    // Restart CSS animations inside the panel.
    $$(".lh-mini, .lh-remind, .lh-steps li, .lh-bubble, .lh-ext-shot", panel).forEach(function (el) {
      el.style.animation = "none";
      void el.offsetWidth;
      el.style.animation = "";
    });
  }

  /* Auto Return: the extension's popup counts down from 10 and its yellow
     ring drains with it (same path and maths as src/auto-return.js), then
     the tab switches to the task's page. Loops while the tab is shown. */
  var AR_MS = 10000;
  function playAutoReturn(ar, panel) {
    var token = (ar._token || 0) + 1;
    ar._token = token;
    var count = $(".lh-ar__count", ar);
    var value = $(".lh-ar__value", ar);
    var len = value.getTotalLength();
    value.setAttribute("stroke-dasharray", len + " " + len);
    function alive() { return ar._token === token && !panel.hidden && document.body.contains(ar); }
    function set(remaining) {
      count.textContent = String(Math.max(0, Math.ceil(remaining / 1000)));
      value.style.strokeDashoffset = String(len * (1 - Math.min(1, remaining / AR_MS)));
    }
    if (reduce) { set(AR_MS); ar.classList.add("is-showing"); return; }

    (function cycle() {
      if (!alive()) return;
      ar.classList.remove("is-showing", "is-back", "is-go");
      set(AR_MS);
      wait(1600).then(function () {
        if (!alive()) return;
        ar.classList.add("is-showing");
        var start = performance.now() + 300;
        (function tick(now) {
          if (!alive()) return;
          var remaining = AR_MS - Math.max(0, now - start);
          set(remaining);
          if (remaining > 0) { requestAnimationFrame(tick); return; }
          ar.classList.add("is-go");
          wait(260)
            .then(function () { if (alive()) { ar.classList.remove("is-showing"); ar.classList.add("is-back"); } return wait(4200); })
            .then(cycle);
        })(performance.now());
      });
    })();
  }

  /* ---------------- heatmaps ---------------- */
  function initHeat() {
    $$("[data-heat]").forEach(function (el, k) {
      var cols = el.classList.contains("lh-heat--sm") ? 20 : 18;
      var html = "";
      var seed = 7 + k * 13;
      function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
      for (var c = 0; c < cols * 7; c++) {
        var col = c % cols;
        var growth = col / cols;            // later weeks get busier
        var r = rnd() + growth * 0.55;
        var l = r > 1.1 ? 3 : r > 0.8 ? 2 : r > 0.5 ? 1 : 0;
        html += '<i data-l="' + l + '" style="--i:' + c + '"></i>';
      }
      el.innerHTML = html;
      if (!el.closest(".lh-panel")) once(el, function () { el.classList.add("is-on"); }, { threshold: 0.4 });
    });
    initLiveStats();
  }

  /* Analytics card: every few seconds the heatmap glitches, a few spots heat up
     or cool down, and the hours chart shifts with them (8 PM stays the peak). */
  function initLiveStats() {
    var box = $("[data-stats]");
    if (!box) return;
    var heat = $("[data-heat-live]", box), hours = $("[data-hours]", box), note = $("[data-heat-note]", box);
    var cells = $$("i", heat), COLS = 20, ROWS = 7;
    // A calm base, so hot and cool spots stand out instead of the map drifting dark.
    var calm = cells.map(function (cell) { return Math.min(1, +cell.getAttribute("data-l")); });
    var HOURS = 18, PEAK = 14; // 6 AM .. 11 PM
    var sug = $("[data-suggest]"), sugText = $("[data-suggest-text]"), sugBtn = $("[data-suggest-btn]");
    var peakLabel = $("[data-hours-peak]", box);
    // Each insight comes with the hour pattern behind it.
    var INSIGHTS = [
      { peak: 14, label: "8 PM", text: "You usually do Spanish at 8 PM. Move it?", btn: "Move" },
      { peak: 1, label: "7 AM", text: "Your runs happen before 8 AM. Lock in 7 AM?", btn: "Set it" },
      { peak: 7, label: "1 PM", text: "Client replies pile up after lunch. Split the task in two?", btn: "Split" }
    ];
    var ins = 0;
    function shape(peak) {
      var out = [];
      for (var i = 0; i < HOURS; i++) {
        var d = Math.abs(i - peak);
        out.push(Math.max(8, 92 - d * d * 2.2));
      }
      out[peak] = 100;
      return out;
    }
    var base = shape(PEAK), html = "";
    for (var i = 0; i < HOURS; i++) html += "<i></i>";
    hours.innerHTML = html;
    var bars = $$("i", hours);
    function paint(vals) {
      bars.forEach(function (b, n) {
        b.style.setProperty("--v", vals[n].toFixed(0));
        b.classList.toggle("is-peak", n === PEAK);
        b.classList.toggle("is-mid", n !== PEAK && vals[n] > 55);
      });
    }
    paint(base.map(function () { return 0; }));
    once(hours, function () { setTimeout(function () { paint(base); }, 300); }, { threshold: 0.4 });
    if (reduce) return;

    function burst() {
      heat.classList.add("is-live");
      heat.classList.remove("is-glitch"); hours.classList.remove("is-glitch");
      void heat.offsetWidth;
      heat.classList.add("is-glitch"); hours.classList.add("is-glitch");
      // Three hot spots and one cool patch land somewhere new each time,
      // spreading out from their centres.
      var spots = [], tries = 0;
      while (spots.length < 4 && tries++ < 60) {
        var sx = 1 + Math.floor(Math.random() * (COLS - 2)), sy = Math.floor(Math.random() * ROWS);
        if (spots.every(function (s) { return Math.abs(s.x - sx) + Math.abs(s.y - sy) > 5; })) spots.push({ x: sx, y: sy, hot: spots.length < 3 });
      }
      cells.forEach(function (cell, n) {
        var x = n % COLS, y = Math.floor(n / COLS), l = calm[n], near = 99;
        spots.forEach(function (s) {
          var d = Math.abs(x - s.x) + Math.abs(y - s.y) * 1.3;
          if (s.hot) { if (d < 1) l = 3; else if (d < 2.4) l = Math.max(l, 2); else if (d < 3.4) l = Math.max(l, 1); }
          else if (d < 2.4) l = 0;
          near = Math.min(near, d);
        });
        cell.style.transitionDelay = (near < 4 ? near * 70 : 0) + "ms";
        if (l === +cell.getAttribute("data-l")) { cell.classList.remove("is-changed"); return; }
        cell.setAttribute("data-l", l);
        cell.classList.remove("is-changed");
        if (near < 1) { void cell.offsetWidth; cell.classList.add("is-changed"); }
      });
      // Next insight: the hours chart moves its peak to match.
      ins = (ins + 1) % INSIGHTS.length;
      var it = INSIGHTS[ins];
      PEAK = it.peak; base = shape(PEAK);
      paint(base.map(function (v, n) { return n === PEAK ? 100 : Math.max(6, Math.min(90, v + (Math.random() - 0.5) * 24)); }));
      if (peakLabel) peakLabel.textContent = it.label;
      if (sug) {
        sug.classList.add("is-swap");
        setTimeout(function () { sugText.textContent = it.text; sugBtn.textContent = it.btn; sug.classList.remove("is-swap"); }, 300);
      }
      note.textContent = "Updated just now";
      setTimeout(function () { heat.classList.remove("is-glitch"); hours.classList.remove("is-glitch"); }, 450);
    }
    visibleLoop(box, function (alive) {
      return wait(3400).then(function () { if (alive()) burst(); return wait(800); });
    });
  }

  /* ---------------- light-section bits ---------------- */
  function initLists() {
    var list = $("[data-scroll-list] ul");
    if (list) list.innerHTML += list.innerHTML.replace(/<li>/g, '<li aria-hidden="true">');

    var track = $(".lh-shelf__track");
    if (track) {
      $$(".lh-sched", track).forEach(function (a) {
        var clone = a.cloneNode(true);
        clone.setAttribute("aria-hidden", "true");
        clone.tabIndex = -1;
        track.appendChild(clone);
      });
    }
  }

  function initChat() {
    var chat = $("[data-chat]");
    if (!chat) return;
    var lines = $$("p", chat);
    if (reduce) { lines.forEach(function (p) { p.classList.add("on"); }); return; }
    visibleLoop(chat, function (alive) {
      lines.forEach(function (p) { p.classList.remove("on"); });
      var chain = wait(400);
      lines.forEach(function (p) {
        chain = chain.then(function () { if (alive()) p.classList.add("on"); return wait(900); });
      });
      return chain.then(function () { return wait(4000); });
    });
  }

  /* Your day: a now-line walks the day, web tasks open their page, each one
     gets checked off for Hive Points, and the finished day grows the streak. */
  function initTimeline() {
    var board = $("[data-dayboard]");
    if (!board) return;
    var tl = $("[data-timeline]", board);
    var rows = $$("li:not(.lh-now)", tl), now = $(".lh-now", tl);
    var clock = $("[data-clock]", board), doneEl = $("[data-done]", board), points = $("[data-points]", board);
    var streak = $("[data-streak]", board), today = $("[data-today]", board);
    var from = +streak.getAttribute("data-from"), to = +streak.getAttribute("data-to");

    function label(t) {
      var m = /^(\d+):(\d+)$/.exec(t), h = +m[1];
      return (h % 12 || 12) + ":" + m[2] + (h < 12 ? " AM" : " PM");
    }
    function moveTo(li) {
      now.style.setProperty("--y", (li.offsetTop + li.offsetHeight / 2) + "px");
      clock.textContent = label($("time", li).textContent);
    }
    function reset() {
      rows.forEach(function (li) { li.classList.remove("is-now", "is-opening", "is-done"); });
      board.classList.remove("is-streak");
      tl.classList.remove("is-live");
      today.classList.remove("is-on");
      doneEl.textContent = "0"; points.textContent = "0"; streak.textContent = from;
      moveTo(rows[0]);
    }
    if (reduce) {
      rows.forEach(function (li) { li.classList.add("is-done"); });
      doneEl.textContent = rows.length; points.textContent = rows.length * 10; streak.textContent = to;
      today.classList.add("is-on");
      return;
    }
    visibleLoop(board, function (alive) {
      reset();
      var chain = wait(600).then(function () { if (alive()) tl.classList.add("is-live"); });
      rows.forEach(function (li, i) {
        chain = chain
          .then(function () { if (!alive()) return; rows.forEach(function (r) { r.classList.remove("is-now", "is-opening"); }); moveTo(li); li.classList.add("is-now"); return wait(900); })
          .then(function () { if (alive() && li.hasAttribute("data-opens")) { li.classList.add("is-opening"); return wait(1300); } return wait(500); })
          .then(function () {
            if (!alive()) return;
            li.classList.remove("is-opening");
            li.classList.add("is-done");
            doneEl.textContent = i + 1;
            points.textContent = (i + 1) * 10;
            return wait(500);
          });
      });
      return chain
        .then(function () { if (!alive()) return; rows.forEach(function (r) { r.classList.remove("is-now"); }); tl.classList.remove("is-live"); return wait(300); })
        .then(function () { if (!alive()) return; board.classList.add("is-streak"); streak.textContent = to; today.classList.add("is-on"); return wait(3800); });
    });
  }


  function initCapture() {
    var box = $("[data-capture]");
    if (!box) return;
    var out = $("[data-capture-text]", box);
    var text = out.getAttribute("data-capture-text");
    if (reduce) { out.textContent = text; box.classList.add("is-split"); return; }
    visibleLoop(box, function (alive) {
      box.classList.remove("is-split");
      return wait(500)
        .then(function () { return typeText(out, text, alive, 22); })
        .then(function (ok) { if (ok) box.classList.add("is-split"); return wait(5200); });
    });
  }

  function initAssign() {
    var a = $(".lh-assign");
    if (!a) return;
    if (reduce) { a.setAttribute("data-step", "3"); return; }
    visibleLoop(a, function (alive) {
      a.setAttribute("data-step", "0");
      return wait(700)
        .then(function () { if (alive()) a.setAttribute("data-step", "1"); return wait(1200); })
        .then(function () { if (alive()) a.setAttribute("data-step", "2"); return wait(1200); })
        .then(function () { if (alive()) a.setAttribute("data-step", "3"); return wait(2600); });
    });
  }

  /* ---------------- meetings: type a line, check it, send it ---------------- */
  function initMeet() {
    var box = $("[data-meet]");
    if (!box) return;
    var now = new Date();
    function put(sel, opts) {
      $$(sel, box).forEach(function (el) { el.textContent = now.toLocaleDateString("en-US", opts); });
    }
    put("[data-meet-day]", { weekday: "short", month: "short", day: "numeric" });
    put("[data-meet-date]", { month: "2-digit", day: "2-digit", year: "numeric" });
    put("[data-meet-month]", { month: "short" });
    put("[data-meet-num]", { day: "numeric" });
    put("[data-meet-week]", { weekday: "long" });
    // Reduced motion: how it ends, with nothing moving.
    if (reduce) { box.classList.add("is-added", "is-mail"); return; }

    var STEPS = ["is-writing", "is-pill", "is-read", "is-dialog", "is-added", "is-mail", "is-cursor", "is-fading"];
    var a = $("[data-meet-a]", box), b = $("[data-meet-b]", box), c = $("[data-meet-c]", box);
    var go = $("[data-meet-go]", box), send = $("[data-meet-send]", box), cursor = $(".lh-meet__cursor", box);

    function clearText() { a.textContent = b.textContent = c.textContent = ""; }
    function type(el, text, alive) {
      var i = 0;
      return new Promise(function (done) {
        (function tick() {
          if (!alive() || i >= text.length) { done(); return; }
          el.textContent += text[i++];
          setTimeout(tick, 34 + Math.random() * 34);
        })();
      });
    }
    // Offsets, not screen positions: the pop-up may still be scaling in.
    function moveTo(el) {
      var x = el.offsetWidth * 0.6, y = el.offsetHeight * 0.55;
      for (var p = el; p && p !== box; p = p.offsetParent) { x += p.offsetLeft; y += p.offsetTop; }
      var d = el.closest(".lh-meet__dialog");
      if (d) { x -= d.offsetWidth / 2; y -= d.offsetHeight / 2; }
      cursor.style.transform = "translate(" + Math.round(x - 5) + "px," + Math.round(y - 3) + "px)";
    }
    function press(el) {
      el.classList.add("is-down");
      return wait(170).then(function () { el.classList.remove("is-down"); return wait(110); });
    }

    visibleLoop(box, function (alive) {
      box.classList.add("is-jump");
      STEPS.forEach(function (s) { if (s !== "is-fading") box.classList.remove(s); });
      go.classList.remove("is-down"); send.classList.remove("is-down");
      clearText();
      cursor.style.transform = "translate(" + Math.round(box.clientWidth * 0.55) + "px," + Math.round(box.clientHeight * 0.5) + "px)";
      void box.offsetWidth;
      box.classList.remove("is-jump");
      box.classList.remove("is-fading");
      // Each beat only runs while the section is still on screen.
      var chain = Promise.resolve();
      function beat(ms, fn) {
        chain = chain.then(function () { return alive() ? wait(ms) : 0; }).then(function () { return alive() && fn ? fn() : 0; });
      }
      function on(name) { return function () { box.classList.add(name); }; }
      beat(900, on("is-writing"));
      beat(200, function () { return type(a, "Launch plan: Google Meet with ", alive); });
      beat(0, function () { return type(b, "ada@example.com", alive); });
      beat(120, function () { box.classList.add("is-pill"); return type(c, " today at 7pm", alive); });
      beat(250, on("is-read"));
      beat(700, function () { box.classList.add("is-cursor"); moveTo(go); });
      beat(1050, function () { return press(go); });
      beat(0, on("is-dialog"));
      beat(1500, function () { moveTo(send); });
      beat(1050, function () { return press(send); });
      beat(250, function () { box.classList.remove("is-dialog", "is-cursor", "is-writing", "is-pill", "is-read"); clearText(); });
      beat(450, on("is-added"));
      beat(1300, on("is-mail"));
      beat(4200, on("is-fading"));
      beat(450);
      return chain;
    });
  }

  function initAI() {
    var box = $("[data-aichat]");
    if (!box) return;
    var me = $("[data-ai-text]", box);
    var text = me.getAttribute("data-ai-text");
    if (reduce) { me.textContent = text; box.classList.add("is-replied", "is-drafted", "is-approved"); return; }
    visibleLoop(box, function (alive) {
      box.classList.remove("is-thinking", "is-replied", "is-drafted", "is-approved");
      me.textContent = "";
      return wait(500)
        .then(function () { return typeText(me, text, alive, 45); })
        .then(function () { if (alive()) box.classList.add("is-thinking"); return wait(1400); })
        .then(function () { if (alive()) { box.classList.remove("is-thinking"); box.classList.add("is-replied"); } return wait(900); })
        .then(function () { if (alive()) box.classList.add("is-drafted"); return wait(1400); })
        .then(function () { if (alive()) box.classList.add("is-approved"); return wait(3200); });
    });
  }

  /* ---------------- bees ---------------- */
  /* ---------------- Your circle: the people around you ---------------- */
  function initOrbit() {
    var wrap = $("[data-orbit-wrap]");
    if (!wrap) return;
    var stage = $(".lh-orbit__stage", wrap), hex = $("[data-orbit-hex]", wrap);
    var you = $("[data-orbit-you]", wrap), bubble = $("[data-orbit-bubble]", wrap);
    var C = 280;
    var inner = $$('[data-orbit="in"]', wrap), outer = $$('[data-orbit="out"]', wrap);
    var angle = 0, speed = 1, target = 1, raf = 0, last = 0, running = false;

    function place() {
      hex.setAttribute("transform", "rotate(" + angle.toFixed(2) + " " + C + " " + C + ")");
      inner.forEach(function (b, i) {
        var a = (angle - 90 + i * 60) * Math.PI / 180;
        b.style.transform = "translate(" + (C + 150 * Math.cos(a)).toFixed(1) + "px," + (C + 150 * Math.sin(a)).toFixed(1) + "px)";
      });
      outer.forEach(function (b, i) {
        var a = (-angle * 0.6 - 90 + i * (360 / outer.length) + 20) * Math.PI / 180;
        b.style.transform = "translate(" + (C + 245 * Math.cos(a)).toFixed(1) + "px," + (C + 245 * Math.sin(a)).toFixed(1) + "px)";
      });
    }
    function frame(now) {
      if (!running) { raf = 0; return; }
      var dt = last ? Math.min(50, now - last) : 16; last = now;
      speed += (target - speed) * 0.05;
      angle = (angle + dt * 0.012 * speed) % 360;
      place();
      raf = requestAnimationFrame(frame);
    }
    place();
    if (!reduce) {
      watch(wrap, function () { running = true; last = 0; if (!raf) raf = requestAnimationFrame(frame); },
        function () { running = false; }, { threshold: 0.05 });
      wrap.addEventListener("pointerenter", function () { target = 0.15; });
      wrap.addEventListener("pointerleave", function () { target = 1; });
    }

    // Tap someone: a nudge travels to you, and you feel it.
    var bt = 0;
    $$("[data-orbit]", wrap).forEach(function (b) {
      b.addEventListener("click", function () {
        var m = /translate\(([-\d.]+)px,([-\d.]+)px\)/.exec(b.style.transform) || [0, C, C];
        function land() {
          you.classList.remove("is-shiver"); void you.offsetWidth; you.classList.add("is-shiver");
          bubble.textContent = b.getAttribute("data-name") + " nudged you";
          bubble.classList.add("is-on");
          clearTimeout(bt);
          bt = setTimeout(function () { bubble.classList.remove("is-on"); }, 1800);
        }
        if (reduce || !stage.animate) { land(); return; }
        var dot = document.createElement("span");
        dot.className = "lh-nudge";
        stage.appendChild(dot);
        var anim = dot.animate([
          { transform: "translate(" + m[1] + "px," + m[2] + "px) scale(1)" },
          { transform: "translate(" + C + "px," + C + "px) scale(0.6)" }
        ], { duration: 520, easing: "cubic-bezier(.5,0,.75,0)" });
        anim.onfinish = function () { dot.remove(); land(); };
      });
    });
  }

  /* ---------------- final CTA: the next 30 days ---------------- */
  function initCalendar() {
    var cal = $("[data-cal]");
    if (!cal) return;
    var grid = $("[data-cal-grid]", cal), done = $("[data-cal-done]", cal), range = $("[data-cal-range]", cal);
    var start = new Date(); start.setHours(12, 0, 0, 0); start.setDate(start.getDate() + 1);
    var wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    var mo = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    var html = "", end;
    for (var i = 0; i < 30; i++) {
      var d = new Date(start); d.setDate(start.getDate() + i); end = d;
      var first = i === 0 || d.getDate() === 1;
      html += '<li class="' + (i === 0 ? "is-first " : "") + (first ? "is-month" : "") + '"><small>' + (first ? mo[d.getMonth()] : wd[d.getDay()]) + "</small><b>" + d.getDate() + "</b></li>";
    }
    grid.innerHTML = html;
    range.textContent = mo[start.getMonth()] + " " + start.getDate() + " – " + mo[end.getMonth()] + " " + end.getDate();
    var days = $$("li", grid);
    if (reduce) { days.forEach(function (li) { li.classList.add("is-on"); }); done.textContent = 30; return; }
    visibleLoop(cal, function (alive) {
      days.forEach(function (li) { li.classList.remove("is-on", "is-pop"); });
      done.textContent = "0";
      var chain = wait(700);
      days.forEach(function (li, i) {
        chain = chain.then(function () {
          if (!alive()) return;
          li.classList.add("is-on", "is-pop");
          done.textContent = i + 1;
          return wait(i < 3 ? 260 : 90);
        });
      });
      return chain.then(function () { return wait(4000); });
    });
  }

  /* ---------------- review cards: tilt, drag, collide ---------------- */
  function initCardPhysics() {
    var wall = $("[data-bees]");
    if (!wall || reduce) return;
    var fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    var cards = $$("[data-flower]", wall).map(function (el) {
      return {
        el: el,
        x: 0, y: 0, r: 0, rx: 0, ry: 0,      // current
        vx: 0, vy: 0, vr: 0,                   // velocity
        tx: 0, ty: 0, tr: 0, trx: 0, try_: 0,  // target
        live: false
      };
    });
    var grab = null, raf = 0;

    function rectOf(k) { return k.el.getBoundingClientRect(); }
    function wake() { if (!raf) raf = requestAnimationFrame(step); }

    function step() {
      raf = 0;
      var moving = false;

      // A dragged card pushes any card it overlaps, and tips it over a little.
      cards.forEach(function (k) {
        if (k === grab) return;
        k.tx = 0; k.ty = 0; k.tr = 0;
        k.el.classList.remove("is-hit");
      });
      if (grab) {
        var g = rectOf(grab);
        cards.forEach(function (k) {
          if (k === grab) return;
          var o = rectOf(k);
          var ox = Math.min(g.right, o.right) - Math.max(g.left, o.left);
          var oy = Math.min(g.bottom, o.bottom) - Math.max(g.top, o.top);
          if (ox <= 0 || oy <= 0) return;
          var dx = (o.left + o.width / 2) - (g.left + g.width / 2);
          var dy = (o.top + o.height / 2) - (g.top + g.height / 2);
          var len = Math.hypot(dx, dy) || 1;
          var push = Math.min(ox, oy) * 0.55;
          k.tx = dx / len * push;
          k.ty = dy / len * push;
          k.tr = Math.max(-9, Math.min(9, (dx / len) * push * 0.12 + grab.vx * 0.3));
          k.el.classList.add("is-hit");
        });
      }

      cards.forEach(function (k) {
        if (k === grab) {
          // Swing with the drag, like a card held at the top.
          k.tr = Math.max(-14, Math.min(14, k.vx * 0.9));
          k.r += (k.tr - k.r) * 0.2;
        } else {
          // Springy return, a touch of overshoot.
          k.vx = (k.vx + (k.tx - k.x) * 0.09) * 0.8;
          k.vy = (k.vy + (k.ty - k.y) * 0.09) * 0.8;
          k.vr = (k.vr + (k.tr - k.r) * 0.1) * 0.78;
          k.x += k.vx; k.y += k.vy; k.r += k.vr;
        }
        k.rx += (k.trx - k.rx) * 0.12;
        k.ry += (k.try_ - k.ry) * 0.12;
        var busy = k === grab || Math.abs(k.x - k.tx) + Math.abs(k.y - k.ty) > 0.3 ||
          Math.abs(k.vx) + Math.abs(k.vy) > 0.05 || Math.abs(k.r - k.tr) > 0.05 ||
          Math.abs(k.rx - k.trx) + Math.abs(k.ry - k.try_) > 0.05;
        if (busy) moving = true;
        if (!busy && k !== grab) { k.x = k.y = k.r = k.rx = k.ry = 0; k.el.style.transform = ""; return; }
        k.el.style.transform = "translate(" + k.x.toFixed(2) + "px," + k.y.toFixed(2) + "px) rotate(" + k.r.toFixed(2) + "deg) rotateX(" + k.rx.toFixed(2) + "deg) rotateY(" + k.ry.toFixed(2) + "deg)";
      });
      if (moving) wake();
    }

    cards.forEach(function (k) {
      var el = k.el;
      // Wait until the reveal is done before taking over the transform.
      once(el, function () {
        setTimeout(function () {
          k.live = true;
          el.classList.add("is-phys");
          if (fine) el.classList.add("can-drag");
        }, 1100);
      });
      if (!fine) return;

      el.addEventListener("pointermove", function (e) {
        if (!k.live) return;
        if (grab === k) {
          var nx = e.clientX - k.sx, ny = e.clientY - k.sy;
          k.vx = nx - k.x; k.vy = ny - k.y;
          k.x = nx; k.y = ny;
          k.trx = 0; k.try_ = 0;
          wake();
          return;
        }
        if (grab) return;
        var r = el.getBoundingClientRect();
        var px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
        k.try_ = px * 12;
        k.trx = -py * 10;
        wake();
      });
      el.addEventListener("pointerleave", function () {
        if (grab === k) return;
        k.trx = 0; k.try_ = 0;
        wake();
      });
      el.addEventListener("pointerdown", function (e) {
        if (!k.live || e.button !== 0) return;
        e.preventDefault();
        grab = k;
        k.sx = e.clientX - k.x; k.sy = e.clientY - k.y;
        k.vx = 0; k.vy = 0;
        el.setPointerCapture(e.pointerId);
        el.classList.add("is-grabbed");
        el.dispatchEvent(new CustomEvent("lh:grab"));
        wake();
      });
      function release() {
        if (grab !== k) return;
        grab = null;
        el.classList.remove("is-grabbed");
        k.tx = 0; k.ty = 0; k.tr = 0; k.trx = 0; k.try_ = 0;
        wake();
      }
      el.addEventListener("pointerup", release);
      el.addEventListener("pointercancel", release);
      el.addEventListener("lostpointercapture", release);
    });
  }

  function initBees() {
    var wall = $("[data-bees]");
    if (!wall) return;
    var cards = $$("[data-flower]", wall);
    var bees = $$("[data-bee]", wall).map(function (el, i) {
      return { el: el, x: -60, y: 40 + i * 120, angle: 90, rest: 0, card: null, state: "idle", t0: 0, from: null, to: null, ctrl: null, dur: 0, restUntil: 0, phase: Math.random() * 6 };
    });
    if (!cards.length || !bees.length) return;

    var W = 38, H = 37;
    // The bee is drawn nose up; turn it toward where it's heading, the short way round.
    function turn(from, to, k) {
      var d = ((to - from + 540) % 360) - 180;
      return from + d * k;
    }

    function landingSpot(card) {
      var wr = wall.getBoundingClientRect();
      var cr = card.getBoundingClientRect();
      var x = cr.left - wr.left + 24 + Math.random() * Math.max(10, cr.width - 48 - W);
      var y = cr.top - wr.top - H * 0.55;
      return { x: x, y: y, ox: x - (cr.left - wr.left), oy: y - (cr.top - wr.top) };
    }
    function busy(card) { return bees.some(function (b) { return b.card === card && b.state !== "idle"; }); }
    function pickCard(bee) {
      var free = cards.filter(function (c) { return c !== bee.card && !busy(c); });
      var pool = free.length ? free : cards.filter(function (c) { return c !== bee.card; });
      return pool[Math.floor(Math.random() * pool.length)];
    }
    function flyTo(bee, card, now) {
      if (bee.card && bee.card !== card) bee.card.classList.remove("is-visited");
      bee.card = card;
      bee.state = "fly";
      bee.el.classList.remove("is-resting");
      bee.from = { x: bee.x, y: bee.y };
      bee.to = landingSpot(card);
      var dx = bee.to.x - bee.from.x, dy = bee.to.y - bee.from.y;
      var dist = Math.sqrt(dx * dx + dy * dy);
      // Arc up and to one side, so the path reads as flight, not a slide.
      bee.ctrl = {
        x: (bee.from.x + bee.to.x) / 2 + (Math.random() - 0.5) * 240,
        y: Math.min(bee.from.y, bee.to.y) - 80 - Math.random() * 120
      };
      bee.dur = Math.max(1400, Math.min(3200, dist * 4.2));
      bee.rest = (Math.random() - 0.5) * 40;
      bee.t0 = now;
    }
    function place(bee, wobble) {
      bee.el.style.transform = "translate(" + bee.x.toFixed(1) + "px," + (bee.y + wobble).toFixed(1) + "px) rotate(" + bee.angle.toFixed(1) + "deg)";
    }

    if (reduce) {
      bees.forEach(function (bee, i) {
        var card = cards[i % cards.length];
        var s = landingSpot(card);
        bee.x = s.x; bee.y = s.y; bee.state = "rest"; bee.angle = (i % 2 ? 1 : -1) * 12;
        bee.el.classList.add("is-resting");
        place(bee, 0);
      });
      return;
    }

    var running = false, raf = 0;
    function frame(now) {
      if (!running) return;
      bees.forEach(function (bee) {
        if (bee.state === "idle") { flyTo(bee, pickCard(bee), now + Math.random() * 600); }
        if (bee.state === "fly") {
          var t = Math.max(0, Math.min(1, (now - bee.t0) / bee.dur));
          var e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
          var u = 1 - e;
          var nx = u * u * bee.from.x + 2 * u * e * bee.ctrl.x + e * e * bee.to.x;
          var ny = u * u * bee.from.y + 2 * u * e * bee.ctrl.y + e * e * bee.to.y;
          var vx = nx - bee.x, vy = ny - bee.y;
          // Near the end it settles to its resting angle instead of diving nose-first.
          var head = Math.atan2(vy, vx) * 180 / Math.PI + 90;
          if (Math.abs(vx) + Math.abs(vy) > 0.4) bee.angle = turn(bee.angle, t > 0.88 ? bee.rest : head, t > 0.88 ? 0.12 : 0.18);
          bee.x = nx; bee.y = ny;
          place(bee, Math.sin(now / 140 + bee.phase) * 5 * (1 - e * e));
          if (t >= 1) {
            bee.state = "rest";
            bee.restUntil = now + 2600 + Math.random() * 3400;
            bee.el.classList.add("is-resting");
            bee.card.classList.add("is-visited");
          }
        } else if (bee.state === "rest") {
          // Ride along if the card is being moved.
          var wr2 = wall.getBoundingClientRect(), cr2 = bee.card.getBoundingClientRect();
          bee.x += (cr2.left - wr2.left + bee.to.ox - bee.x) * 0.5;
          bee.y += (cr2.top - wr2.top + bee.to.oy - bee.y) * 0.5;
          // Small shuffles while resting on the card's edge.
          bee.angle = turn(bee.angle, bee.rest + Math.sin(now / 900 + bee.phase) * 4, 0.08);
          place(bee, Math.sin(now / 600 + bee.phase) * 0.8);
          if (now > bee.restUntil) { bee.card.classList.remove("is-visited"); flyTo(bee, pickCard(bee), now); }
        }
      });
      raf = requestAnimationFrame(frame);
    }

    // Grabbing a card startles the bees sitting on it.
    cards.forEach(function (card) {
      card.addEventListener("lh:grab", function () {
        var now = performance.now();
        bees.forEach(function (b) {
          if (b.card === card) { b.card.classList.remove("is-visited"); flyTo(b, pickCard(b), now); }
        });
      });
    });

    // Hovering a review calls the nearest bee over to it.
    cards.forEach(function (card) {
      card.addEventListener("mouseenter", function () {
        if (card.classList.contains("is-grabbed")) return;
        if (busy(card)) return;
        var wr = wall.getBoundingClientRect(), cr = card.getBoundingClientRect();
        var cx = cr.left - wr.left + cr.width / 2, cy = cr.top - wr.top;
        var best = null, bestD = Infinity;
        bees.forEach(function (b) {
          var d = Math.hypot(b.x - cx, b.y - cy);
          if (d < bestD) { bestD = d; best = b; }
        });
        if (best) flyTo(best, card, performance.now());
      });
    });

    watch(wall, function () {
      if (running) return;
      running = true;
      raf = requestAnimationFrame(frame);
    }, function () {
      running = false;
      cancelAnimationFrame(raf);
    }, { threshold: 0.05 });

    // Landing spots move with the layout; send resting bees to fresh ones.
    var rt;
    window.addEventListener("resize", function () {
      clearTimeout(rt);
      rt = setTimeout(function () {
        bees.forEach(function (b) { if (b.card) flyTo(b, b.card, performance.now()); });
      }, 200);
    });
  }

  /* ---------------- dotted ground on dark sections ---------------- */
  function initGrid() {
    var fine = window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    $$(".lh-dark").forEach(function (sec) {
      var grid = document.createElement("div");
      grid.className = "lh-grid";
      grid.setAttribute("aria-hidden", "true");
      sec.insertBefore(grid, sec.firstChild);
      if (!fine || reduce) return;
      // The glow trails the pointer: it eases toward it rather than sitting under it.
      var raf = 0, tx = 0, ty = 0, x = 0, y = 0, placed = false;
      function tick() {
        raf = 0;
        x += (tx - x) * 0.06; y += (ty - y) * 0.06;
        grid.style.setProperty("--mx", x.toFixed(1) + "px");
        grid.style.setProperty("--my", y.toFixed(1) + "px");
        if (Math.abs(tx - x) + Math.abs(ty - y) > 0.5) raf = requestAnimationFrame(tick);
      }
      sec.addEventListener("pointermove", function (e) {
        var r = sec.getBoundingClientRect();
        tx = e.clientX - r.left; ty = e.clientY - r.top;
        if (!placed) { x = tx; y = ty; placed = true; }
        if (!raf) raf = requestAnimationFrame(tick);
      });
      sec.addEventListener("pointerenter", function () { sec.classList.add("is-pointer"); });
      sec.addEventListener("pointerleave", function () { sec.classList.toggle("is-pointer", false); placed = false; });
    });
  }

  /* ---------------- latest blog posts ---------------- */
  function initBlog() {
    var mount = $("[data-blog-latest]");
    if (!mount) return;
    var n = +mount.getAttribute("data-blog-latest") || 3;
    var ghosts = "";
    for (var i = 0; i < n; i++) ghosts += '<div class="lh-post lh-post--ghost" aria-hidden="true"></div>';
    mount.innerHTML = ghosts;

    function esc(s) {
      return String(s || "").replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
    }
    function render() {
      var list = (window.LuzoraArticles || []).slice().sort(function (a, b) {
        return (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0);
      }).slice(0, n);
      if (!list.length) { mount.closest("section").hidden = true; return; }
      mount.innerHTML = list.map(function (a) {
        return '<a class="lh-post" data-rv href="/blog/' + encodeURIComponent(a.slug) + '">' +
          '<span class="lh-post__img"><img loading="lazy" src="' + esc(a.cardImage) + '" alt="' + esc(a.cardImageAlt || "") + '"></span>' +
          '<span class="lh-post__body">' +
            '<span class="lh-post__cat">' + esc(a.category) + '</span>' +
            '<h3>' + esc(a.title) + '</h3>' +
            '<span class="lh-post__meta">' + esc(a.date) + ' · ' + esc(a.readTime) + '</span>' +
          '</span></a>';
      }).join("");
      $$("[data-rv]", mount).forEach(function (el, k) {
        el.style.setProperty("--d", (k * 0.08) + "s");
        requestAnimationFrame(function () { el.classList.add("in"); });
      });
    }
    function load() {
      if (window.LuzoraArticles) { render(); return; }
      var s = document.createElement("script");
      s.src = "/js/blog.js?v=20261213";
      s.async = true;
      s.onload = render;
      s.onerror = function () { mount.closest("section").hidden = true; };
      document.body.appendChild(s);
    }
    once(mount, load, { rootMargin: "800px 0px" });
  }

  /* ---------------- browser-aware install button ---------------- */
  function initBrowserButton() {
    var ua = navigator.userAgent;
    var name = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : navigator.brave ? "Brave" : /Chrome\//.test(ua) ? "Chrome" : "";
    if (!name) {
      $$("[data-add-browser]").forEach(function (a) { a.textContent = "Get the extension"; });
      return;
    }
    $$("[data-add-browser]").forEach(function (a) { a.textContent = "Add to " + name; });
  }

  /* ---------------- top bar follows the section under it ---------------- */
  function initNavTone() {
    var nav = document.getElementById("nav");
    // main.js draws the nav on DOMContentLoaded, which comes after this deferred script.
    if (!nav) {
      if (!initNavTone.waited) { initNavTone.waited = true; document.addEventListener("DOMContentLoaded", initNavTone); }
      return;
    }
    var logo = nav.querySelector(".nav__logo img");
    var LIGHT = "/assets/icons/Logo.svg", DARK = "/assets/brand-kit/logos/wordmark/luzora-wordmark-white.svg";
    new Image().src = DARK;
    var darks = $$(".lh-dark"), raf = 0, on = null;
    function check() {
      raf = 0;
      var r = nav.getBoundingClientRect(), mid = r.top + r.height / 2;
      var dark = darks.some(function (s) { var b = s.getBoundingClientRect(); return b.top <= mid && b.bottom >= mid; });
      if (dark === on) return;
      on = dark;
      nav.classList.toggle("is-dark", dark);
      if (logo) logo.src = dark ? DARK : LIGHT;
    }
    function queue() { if (!raf) raf = requestAnimationFrame(check); }
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    check();
  }

  /* ---------------- pause what you can't see ----------------
     Looping decorations (bobbing bees, marquees, the FAQ hexagons) keep the
     GPU busy even off screen. Sections out of view get .is-away, which pauses
     every CSS animation inside them until they come back. */
  function initPauseAway() {
    if (!hasIO) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { e.target.classList.toggle("is-away", !e.isIntersecting); });
    }, { rootMargin: "200px 0px" });
    $$("main > section, footer").forEach(function (s) { io.observe(s); });
  }

  /* ---------------- links to a section (/#pricing) ----------------
     Sections off screen are not laid out until they come near
     (content-visibility in home.css), so their heights settle only after the
     browser has jumped to the linked section. Jump again once they have. */
  function initHashLanding() {
    var id = location.hash.slice(1);
    var el = id && document.getElementById(id);
    if (!el) return;
    var left = 4;
    function land() {
      el.scrollIntoView({ block: "start", behavior: "instant" });
      if (--left > 0) requestAnimationFrame(function () { requestAnimationFrame(land); });
    }
    if (document.readyState === "complete") land();
    else window.addEventListener("load", land, { once: true });
  }

  function start() {
    initNavTone();
    initGrid();
    initTyping();
    initReveal();
    initParallax();
    initPauseAway();
    initHashLanding();
    initHeroApp();
    initHeat();
    initTabs();
    initLists();
    initChat();
    initTimeline();
    initCardPhysics();
    initCalendar();
    initOrbit();
    var ranks = $("[data-ranks]");
    if (ranks) once(ranks, function () { ranks.classList.add("is-in"); }, { threshold: 0.25 });
    initCapture();
    initAssign();
    initMeet();
    initAI();
    initBees();
    initBlog();
    initBrowserButton();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
