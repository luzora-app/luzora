// Luzora Docs: theme, menu, sidebar groups, tabs, copy buttons, "On this page",
// search (Ctrl K) and the "Was this helpful?" answer. No inline scripts: the
// site's Content-Security-Policy only allows files from this origin.
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var root = document.documentElement;

  /* ---------- old single-page links, like /docs#mcp ---------- */
  if (location.pathname.replace(/\/$/, "") === "/docs" && location.hash) {
    var old = {
      "#mcp": "/docs/mcp/connect", "#connect": "/docs/mcp/connect", "#address": "/docs/mcp/connect",
      "#can-do": "/docs/mcp/what-ai-can-do", "#drafts": "/docs/mcp/drafts", "#ask": "/docs/mcp/prompts",
      "#plans": "/docs/get-started/plans", "#privacy": "/docs/account/privacy", "#help": "/docs/help/troubleshooting"
    }[location.hash];
    if (old) { location.replace(old); return; }
  }

  /* ---------- theme ---------- */
  var media = window.matchMedia ? matchMedia("(prefers-color-scheme: dark)") : null;
  function applyTheme(pref) {
    var dark = pref === "dark" || (pref === "system" && media && media.matches);
    root.setAttribute("data-theme", dark ? "dark" : "light");
    root.setAttribute("data-theme-pref", pref);
    $$("[data-theme-set]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-theme-set") === pref)); });
  }
  applyTheme(root.getAttribute("data-theme-pref") || "system");
  $$("[data-theme-set]").forEach(function (b) {
    b.addEventListener("click", function () {
      var pref = b.getAttribute("data-theme-set");
      try { localStorage.setItem("luzora-docs-theme", pref); } catch (e) {}
      applyTheme(pref);
    });
  });
  if (media && media.addEventListener) media.addEventListener("change", function () {
    if (root.getAttribute("data-theme-pref") === "system") applyTheme("system");
  });

  /* ---------- phone menu ---------- */
  var menuBtn = $("[data-menu]"), scrim = $("[data-scrim]"), side = $("#dz-side");
  function setMenu(open) {
    document.body.classList.toggle("dz-menu-open", open);
    if (menuBtn) menuBtn.setAttribute("aria-expanded", String(open));
    if (scrim) scrim.hidden = !open;
    if (open && side) { var cur = $("[aria-current=page]", side); if (cur) cur.focus(); }
  }
  if (menuBtn) menuBtn.addEventListener("click", function () { setMenu(!document.body.classList.contains("dz-menu-open")); });
  if (scrim) scrim.addEventListener("click", function () { setMenu(false); });

  /* ---------- sidebar groups ---------- */
  $$(".dz-nav__head").forEach(function (head) {
    head.addEventListener("click", function () {
      var open = head.getAttribute("aria-expanded") !== "true";
      head.setAttribute("aria-expanded", String(open));
    });
  });
  var current = side && $("[aria-current=page]", side);
  if (current && side.scrollHeight > side.clientHeight) {
    var top = current.offsetTop - side.clientHeight / 3;
    if (top > 0) side.scrollTop = top;
  }

  /* ---------- tabs (the choice follows you across the page and pages) ---------- */
  var TAB_KEY = "luzora-docs-tab";
  function selectTab(group, btn, focus) {
    $$("[role=tab]", group).forEach(function (b) {
      var on = b === btn;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
      var panel = document.getElementById(b.getAttribute("aria-controls"));
      if (panel) panel.hidden = !on;
    });
    if (focus) btn.focus();
  }
  function selectByName(name) {
    $$("[data-tabs]").forEach(function (g) {
      var match = $$("[role=tab]", g).filter(function (b) { return b.getAttribute("data-tab") === name; })[0];
      if (match) selectTab(g, match, false);
    });
  }
  $$("[data-tabs]").forEach(function (group) {
    var tabs = $$("[role=tab]", group);
    tabs.forEach(function (btn, i) {
      btn.addEventListener("click", function () {
        selectByName(btn.getAttribute("data-tab"));
        try { localStorage.setItem(TAB_KEY, btn.getAttribute("data-tab")); } catch (e) {}
      });
      btn.addEventListener("keydown", function (e) {
        var k = e.key, n = null;
        if (k === "ArrowRight") n = tabs[(i + 1) % tabs.length];
        else if (k === "ArrowLeft") n = tabs[(i - 1 + tabs.length) % tabs.length];
        else if (k === "Home") n = tabs[0];
        else if (k === "End") n = tabs[tabs.length - 1];
        if (n) { e.preventDefault(); selectTab(group, n, true); }
      });
    });
  });
  try { var saved = localStorage.getItem(TAB_KEY); if (saved) selectByName(saved); } catch (e) {}

  /* ---------- copy ---------- */
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand("copy"); } catch (e) {}
      document.body.removeChild(ta);
      ok ? resolve() : reject();
    });
  }
  function flash(btn, ok) {
    var label = $("span", btn);
    var before = label ? label.textContent : null;
    btn.classList.add(ok ? "is-copied" : "is-failed");
    if (label) label.textContent = ok ? "Copied" : "Couldn't copy";
    else btn.setAttribute("aria-label", ok ? "Copied" : "Couldn't copy");
    setTimeout(function () {
      btn.classList.remove("is-copied", "is-failed");
      if (label) label.textContent = before;
      else btn.setAttribute("aria-label", "Copy code");
    }, 1600);
  }
  $$("[data-copy-text]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var box = btn.closest(".dz-prompt, .dz-field, .dz-code");
      var src = box && (box.querySelector(".dz-prompt__text, code"));
      copyText(src ? src.textContent : "").then(function () { flash(btn, true); }, function () { flash(btn, false); });
    });
  });
  $$("[data-copy-page]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      fetch(btn.getAttribute("data-copy-page"))
        .then(function (r) { if (!r.ok) throw new Error(); return r.text(); })
        .then(copyText)
        .then(function () { flash(btn, true); }, function () { flash(btn, false); });
    });
  });

  /* ---------- On this page ---------- */
  var tocLinks = $$(".dz-toc a");
  if (tocLinks.length && "IntersectionObserver" in window) {
    var targets = tocLinks.map(function (a) { return document.getElementById(decodeURIComponent(a.hash.slice(1))); }).filter(Boolean);
    var visible = {};
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { visible[e.target.id] = e.isIntersecting; });
      var firstVisible = targets.filter(function (t) { return visible[t.id]; })[0];
      if (!firstVisible) {
        var above = targets.filter(function (t) { return t.getBoundingClientRect().top < 120; });
        firstVisible = above[above.length - 1] || targets[0];
      }
      tocLinks.forEach(function (a) { a.classList.toggle("is-active", a.hash.slice(1) === firstVisible.id); });
    }, { rootMargin: "-90px 0px -60% 0px" });
    targets.forEach(function (t) { io.observe(t); });
  }

  /* ---------- search ---------- */
  var search = $("[data-search]"), input = $("[data-search-input]"), list = $("[data-search-results]");
  var index = null, results = [], active = 0, lastFocus = null;
  function loadIndex() {
    if (index) return Promise.resolve(index);
    return fetch("/docs/search.json").then(function (r) { return r.json(); }).then(function (d) { index = d; return d; });
  }
  function escapeHtml(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function score(page, words) {
    var t = page.title.toLowerCase(), d = page.description.toLowerCase(), body = page.text.toLowerCase(), s = 0;
    for (var i = 0; i < words.length; i++) {
      var w = words[i], hit = false;
      if (t.indexOf(w) >= 0) { s += 10; hit = true; }
      if (d.indexOf(w) >= 0) { s += 4; hit = true; }
      page.headings.forEach(function (h) { if (h.text.toLowerCase().indexOf(w) >= 0) { s += 3; hit = true; } });
      if (body.indexOf(w) >= 0) { s += 1; hit = true; }
      if (!hit) return 0;
    }
    return s;
  }
  function snippet(page, words) {
    var body = page.text, low = body.toLowerCase(), at = low.indexOf(words[0]);
    if (at < 0) return escapeHtml(page.description);
    var start = Math.max(0, at - 50), piece = (start ? "…" : "") + body.slice(start, at + 110) + "…";
    var html = escapeHtml(piece);
    words.forEach(function (w) {
      if (w.length < 2) return;
      html = html.replace(new RegExp("(" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "ig"), "<mark>$1</mark>");
    });
    return html;
  }
  function headingFor(page, words) {
    for (var i = 0; i < page.headings.length; i++) {
      var h = page.headings[i].text.toLowerCase();
      if (words.every(function (w) { return h.indexOf(w) >= 0; })) return page.headings[i];
    }
    return null;
  }
  function draw() {
    var q = input.value.trim().toLowerCase();
    var words = q.split(/\s+/).filter(Boolean);
    if (!index) { list.innerHTML = ""; return; }
    if (!words.length) {
      results = index.filter(function (p) { return /quick-start|one-sentence|connect|install/.test(p.url); }).map(function (p) { return { page: p, url: p.url }; });
    } else {
      results = index.map(function (p) { return { page: p, s: score(p, words) }; })
        .filter(function (r) { return r.s > 0; })
        .sort(function (a, b) { return b.s - a.s; })
        .slice(0, 8)
        .map(function (r) { var h = headingFor(r.page, words); return { page: r.page, url: r.page.url + (h ? "#" + h.id : ""), heading: h }; });
    }
    active = 0;
    if (!results.length) { list.innerHTML = '<li class="dz-search__empty">No pages match “' + escapeHtml(input.value.trim()) + '”. Try fewer words.</li>'; return; }
    list.innerHTML = (words.length ? "" : '<li class="dz-search__label">Popular</li>') + results.map(function (r, i) {
      return '<li role="option" id="dz-r' + i + '" aria-selected="' + (i === 0) + '"><a href="' + r.url + '"><small>' + escapeHtml(r.page.group) + (r.heading ? " · " + escapeHtml(r.heading.text) : "") + "</small><b>" + escapeHtml(r.page.title) + "</b><span>" + (words.length ? snippet(r.page, words) : escapeHtml(r.page.description)) + "</span></a></li>";
    }).join("");
    input.setAttribute("aria-activedescendant", "dz-r0");
  }
  function move(step) {
    var items = $$("[role=option]", list);
    if (!items.length) return;
    active = (active + step + items.length) % items.length;
    items.forEach(function (li, i) { li.setAttribute("aria-selected", String(i === active)); });
    input.setAttribute("aria-activedescendant", items[active].id);
    items[active].scrollIntoView({ block: "nearest" });
  }
  function openSearch() {
    if (!search || !search.hidden) return;
    lastFocus = document.activeElement;
    search.hidden = false;
    document.body.classList.add("dz-search-open");
    input.value = "";
    input.focus();
    loadIndex().then(draw, function () { list.innerHTML = '<li class="dz-search__empty">Search couldn\'t load. Check your connection.</li>'; });
  }
  function closeSearch() {
    if (!search || search.hidden) return;
    search.hidden = true;
    document.body.classList.remove("dz-search-open");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  $$("[data-search-open]").forEach(function (b) { b.addEventListener("click", openSearch); });
  if (search) {
    search.addEventListener("click", function (e) { if (e.target === search) closeSearch(); });
    input.addEventListener("input", draw);
    input.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
      else if (e.key === "Enter") { var r = results[active]; if (r) { e.preventDefault(); location.href = r.url; } }
      else if (e.key === "Tab") { e.preventDefault(); }
    });
  }
  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K")) { e.preventDefault(); search.hidden ? openSearch() : closeSearch(); }
    else if (e.key === "/" && !/input|textarea|select/i.test((document.activeElement || {}).tagName || "") && search.hidden) { e.preventDefault(); openSearch(); }
    else if (e.key === "Escape") { if (!search.hidden) closeSearch(); else if (document.body.classList.contains("dz-menu-open")) setMenu(false); }
  });
  var kbd = $(".dz-search-btn kbd");
  if (kbd && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)) kbd.textContent = "⌘ K";

  /* ---------- helpful ---------- */
  var helpful = $("[data-helpful]");
  if (helpful) $$("[data-helpful-answer]", helpful).forEach(function (b) {
    b.addEventListener("click", function () {
      var yes = b.getAttribute("data-helpful-answer") === "yes";
      if (typeof window.gtag === "function") window.gtag("event", "docs_feedback", { page_path: location.pathname, helpful: yes ? "yes" : "no" });
      helpful.innerHTML = yes
        ? "<span>Thanks for letting us know.</span>"
        : '<span>Sorry about that. Tell us what was missing at <a href="mailto:hello@luzora.app">hello@luzora.app</a>.</span>';
    });
  });
})();
