// Trigger the staggered hero reveal once the page is painted.
(function () {
  "use strict";

  var NEWSLETTER_ENDPOINT = "/api/newsletter";
  var GOOGLE_ANALYTICS_ID = "G-37LW505XXR";
  var ANALYTICS_CHOICE_KEY = "luzora-analytics-choice";
  var VERCEL_ANALYTICS_SCRIPT_PATH = "/_vercel/insights/script.js";

  function initAuthRedirectFallback() {
    var path = window.location.pathname.replace(/\/+$/, "").toLowerCase();
    var isHome = path === "" || path === "/index.html";
    var hash = window.location.hash || "";
    var search = window.location.search || "";
    var raw = hash ? hash.slice(1) : search.slice(1);

    if (!isHome || !raw) return false;

    var params = new URLSearchParams(raw);
    var hasAuthPayload =
      params.has("access_token") ||
      params.has("refresh_token") ||
      params.has("error") ||
      params.has("error_code") ||
      params.has("error_description");

    if (!hasAuthPayload) return false;

    var type = (params.get("type") || "").toLowerCase();
    var target = "/email-verified";

    if (params.has("error") || params.has("error_code") || params.has("error_description")) {
      target = "/link-expired";
    } else if (type === "recovery") {
      target = "/reset-password";
    }

    window.location.replace(target + (hash || search));
    return true;
  }

  function renderNav() {
    var mount = document.querySelector("[data-site-nav]");
    if (!mount) return;

    var path = window.location.pathname.replace(/\/+$/, "").toLowerCase();
    var isHome = path === "" || path === "/index.html";
    var homeHref = isHome ? "#hero" : "/#hero";
    var onPricing = path === "/pricing" || path === "/pricing.html";
    var pricingHref = "/pricing";

    var APP = "https://app.luzora.app";
    var ext = '<img src="/assets/icons/External-link-Black.svg" width="16" height="16" alt="" aria-hidden="true" />';
    var links =
      '<a href="' + APP + '/schedules">Schedules</a>' +
      '<a href="/download">Download</a>' +
      '<a href="/blog">Blog</a>' +
      '<a href="/docs">Docs</a>' +
      '<a href="' + pricingHref + '"' + (onPricing ? ' aria-current="page"' : '') + '>Pricing</a>' +
      '<a class="nav__external" href="https://hive.luzora.app/" target="_blank" rel="noopener noreferrer">The Hive' + ext + '</a>';

    mount.outerHTML =
      '<header class="nav" id="nav">' +
        '<div class="nav__inner">' +
          '<a class="nav__logo" href="' + homeHref + '" aria-label="Luzora home">' +
            '<img src="/assets/icons/Logo.svg" width="151" height="40" alt="Luzora" />' +
          '</a>' +
          '<nav class="nav__links" aria-label="Primary">' + links + '</nav>' +
          '<div class="nav__actions">' +
            '<a class="nav__signin" href="' + APP + '/signin">Sign in</a>' +
            '<a class="nav__cta lz-btn lz-btn--primary lz-btn--mode-brand lz-btn--md" href="' + APP + '/signin">Start free</a>' +
          '</div>' +
          '<button class="nav__toggle lz-btn lz-btn--tertiary lz-btn--mode-primary lz-btn--md lz-btn--icon" type="button" aria-label="Toggle menu" aria-expanded="false" aria-controls="nav-menu">' +
            '<span class="nav__toggle-bar"></span>' +
            '<span class="nav__toggle-bar"></span>' +
            '<span class="nav__toggle-bar"></span>' +
          '</button>' +
        '</div>' +
        '<div class="nav__menu" id="nav-menu">' + links +
          '<a href="' + APP + '/signin">Sign in</a>' +
          '<a class="nav__cta nav__cta--menu lz-btn lz-btn--primary lz-btn--mode-brand lz-btn--md" href="' + APP + '/signin">Start free</a>' +
        '</div>' +
      '</header>';
  }

  function initWordReveal() {
    var title = document.querySelector(".what-luzora__title");
    if (!title || title.dataset.wordsSplit === "1") return;

    var words = title.textContent.trim().split(/\s+/);
    title.textContent = "";
    words.forEach(function (word, i) {
      var span = document.createElement("span");
      span.className = "wl-word";
      span.style.setProperty("--wi", i);
      span.textContent = word;
      title.appendChild(span);
      if (i < words.length - 1) {
        title.appendChild(document.createTextNode(" "));
      }
    });
    title.dataset.wordsSplit = "1";
  }

  function initScrollReveal() {
    var items = document.querySelectorAll("[data-reveal-scroll]");
    if (!items.length) return;

    if (!("IntersectionObserver" in window)) {
      items.forEach(function (el) {
        el.classList.add("in-view");
      });
      return;
    }

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("in-view");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15, rootMargin: "0px 0px -10% 0px" }
    );

    items.forEach(function (el) {
      observer.observe(el);
    });
  }

  function initFaq() {
    var items = document.querySelectorAll(".faq-item");
    items.forEach(function (item) {
      var head = item.querySelector(".faq-item__head");
      if (!head) return;
      head.addEventListener("click", function () {
        var isOpen = item.classList.toggle("open");
        head.setAttribute("aria-expanded", isOpen ? "true" : "false");
      });
    });
  }

  function initCopy() {
    var buttons = document.querySelectorAll("[data-copy]");
    buttons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var text = btn.getAttribute("data-copy") || "";
        var defaultLabel = btn.getAttribute("aria-label") || "Copy email address";

        function flash() {
          btn.classList.add("copied");
          btn.setAttribute("aria-label", "Copied " + text);
          setTimeout(function () {
            btn.classList.remove("copied");
            btn.setAttribute("aria-label", defaultLabel);
          }, 3000);
        }

        function copyWithTextarea() {
          var ta = document.createElement("textarea");
          ta.value = text;
          ta.style.position = "fixed";
          ta.style.left = "-9999px";
          ta.style.opacity = "0";
          ta.setAttribute("readonly", "");
          document.body.appendChild(ta);
          ta.select();
          try { document.execCommand("copy"); } catch (e) {}
          document.body.removeChild(ta);
          flash();
        }

        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(flash, copyWithTextarea);
        } else {
          copyWithTextarea();
        }
      });
    });
  }

  function initEmailCopyFallbacks() {
    var mailLinks = document.querySelectorAll('a[href^="mailto:"]');
    mailLinks.forEach(function (link) {
      var parent = link.parentElement;
      if (link.hasAttribute("data-no-copy")) return;
      var existingCopyButton = link.nextElementSibling;
      if (!parent || (existingCopyButton && existingCopyButton.matches("button[data-copy]"))) return;

      var mailto = link.getAttribute("href") || "";
      var email = mailto.slice(7).split("?")[0];
      try { email = decodeURIComponent(email); } catch (error) {}
      if (!email) return;

      var wrapper = document.createElement("span");
      wrapper.className = "email-link-with-copy";

      var button = document.createElement("button");
      button.className = "faq__copy email-copy-button lz-btn lz-btn--tertiary lz-btn--mode-primary lz-btn--sm lz-btn--icon";
      button.type = "button";
      button.setAttribute("data-copy", email);
      button.setAttribute("aria-label", "Copy " + email);
      button.innerHTML =
        '<svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true">' +
          '<rect x="6.75" y="6.75" width="9" height="9" rx="2" fill="none" stroke="currentColor" stroke-width="1.125"/>' +
          '<path d="M11.25 6.75V4.5a2 2 0 0 0-2-2H4.5a2 2 0 0 0-2 2v4.75a2 2 0 0 0 2 2h2.25" fill="none" stroke="currentColor" stroke-width="1.125"/>' +
        '</svg>' +
        '<span class="faq__copied" role="status" aria-live="polite">Copied!</span>';

      parent.insertBefore(wrapper, link);
      wrapper.appendChild(link);
      wrapper.appendChild(button);
    });
  }

  function initNewsletter() {
    var form = document.querySelector(".newsletter__form");
    if (!form) return;
    var note = document.querySelector(".newsletter__note");
    var input = form.querySelector(".newsletter__input");
    var button = form.querySelector(".newsletter__btn");
    var defaultNote = note ? note.textContent : "";

    function setLoading(isLoading) {
      if (!button) return;
      button.disabled = isLoading;
      button.setAttribute("aria-busy", String(isLoading));
      button.textContent = isLoading ? "Subscribing..." : "Subscribe";
    }

    async function saveSubscriber(email) {
      var response = await fetch(NEWSLETTER_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          email: email,
          source: "website",
          page_url: window.location.href,
          referrer: document.referrer || null,
          user_agent: navigator.userAgent || null
        })
      });

      var data = null;
      try {
        data = await response.json();
      } catch (error) {}

      if (response.ok && data && data.ok) {
        return { ok: true, duplicate: Boolean(data.duplicate) };
      }

      var message = data && (data.message || data.details || data.hint || data.code) || "";
      throw new Error(message || "Could not subscribe right now.");
    }

    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      var value = (input && input.value ? input.value : "").trim();
      var valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

      if (!note) return;
      if (!valid) {
        note.textContent = "Please enter a valid email address.";
        note.classList.remove("is-success");
        if (input) input.focus();
        return;
      }

      setLoading(true);
      note.textContent = "Subscribing...";
      note.classList.remove("is-success");

      try {
        var result = await saveSubscriber(value);
        note.textContent = result.duplicate
          ? "You're already on the list."
          : "Thanks for subscribing!";
        note.classList.add("is-success");
        form.reset();

        setTimeout(function () {
          note.textContent = defaultNote;
          note.classList.remove("is-success");
        }, 4000);
      } catch (error) {
        if (window.console && console.error) {
          console.error("Newsletter subscription failed:", error);
        }
        note.textContent = "Subscription failed. Please try again.";
        note.classList.remove("is-success");
      } finally {
        setLoading(false);
      }
    });
  }

  function initInstallComingSoon() {
    var triggers = document.querySelectorAll("[data-install-coming-soon]");
    if (!triggers.length) return;

    var lastTrigger = null;
    var modal = document.createElement("div");
    modal.className = "install-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "install-modal-title");
    modal.setAttribute("aria-hidden", "true");
    modal.innerHTML =
      '<div class="install-modal__backdrop" data-install-modal-close></div>' +
      '<div class="install-modal__panel" role="document">' +
        '<button class="install-modal__close lz-btn lz-btn--tertiary lz-btn--mode-primary lz-btn--md lz-btn--icon" type="button" aria-label="Close" data-install-modal-close>' +
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
        '</button>' +
        '<span class="install-modal__badge" aria-hidden="true">' +
          '<img src="/assets/icons/Logo Icon.svg" alt="" />' +
        '</span>' +
        '<div class="install-modal__copy">' +
          '<h2 class="install-modal__title" id="install-modal-title">Installation is coming soon.</h2>' +
          '<p class="install-modal__text">Luzora is almost ready for the Chrome, Edge and Opera web stores. We are finishing the listings so installation is smooth when you arrive.</p>' +
          '<p class="install-modal__text">Want a note the moment it is live? <a class="install-modal__link" href="#newsletter" data-install-subscribe>Subscribe</a> to the newsletter and we will let you know first.</p>' +
        '</div>' +
        '<div class="install-modal__actions">' +
          '<a class="install-modal__primary lz-btn lz-btn--primary lz-btn--mode-brand lz-btn--md" href="#newsletter" data-install-subscribe>Subscribe</a>' +
          '<button class="install-modal__secondary lz-btn lz-btn--secondary lz-btn--mode-primary lz-btn--md" type="button" data-install-modal-close>Not now</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(modal);

    function openModal(trigger) {
      lastTrigger = trigger;
      modal.setAttribute("aria-hidden", "false");
      document.body.classList.add("install-modal-open");
      var closeButton = modal.querySelector(".install-modal__close");
      if (closeButton) closeButton.focus();
    }

    function closeModal() {
      modal.setAttribute("aria-hidden", "true");
      document.body.classList.remove("install-modal-open");
      if (lastTrigger && lastTrigger.focus) lastTrigger.focus();
    }

    function goToNewsletter(e) {
      e.preventDefault();
      modal.setAttribute("aria-hidden", "true");
      document.body.classList.remove("install-modal-open");

      var newsletter = document.getElementById("newsletter");
      if (!newsletter) {
        window.location.href = "/#newsletter";
        return;
      }

      newsletter.scrollIntoView({ behavior: "smooth", block: "start" });
      setTimeout(function () {
        var input = newsletter.querySelector(".newsletter__input");
        if (input) input.focus();
      }, 450);
    }

    triggers.forEach(function (trigger) {
      trigger.addEventListener("click", function (e) {
        e.preventDefault();
        openModal(trigger);
      });
    });

    modal.querySelectorAll("[data-install-modal-close]").forEach(function (button) {
      button.addEventListener("click", closeModal);
    });

    modal.querySelectorAll("[data-install-subscribe]").forEach(function (link) {
      link.addEventListener("click", goToNewsletter);
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && modal.getAttribute("aria-hidden") === "false") {
        closeModal();
      }
    });
  }

  // Account pages can carry one-time tokens in their address: never track them.
  var ANALYTICS_EXCLUDED_PATHS = /^\/(reset-password|email-verified|link-expired|data-deletion|delete-confirmed)(\.html)?\/?$/i;

  // The address without its hash or query, except campaign tags.
  function analyticsSafeUrl(value) {
    try {
      var url = new URL(value);
      var kept = new URLSearchParams();
      url.searchParams.forEach(function (paramValue, key) {
        if (/^(utm_[a-z_]+|gclid)$/i.test(key)) kept.append(key, paramValue);
      });
      var query = kept.toString();
      return url.origin + url.pathname + (query ? "?" + query : "");
    } catch (_) {
      return "";
    }
  }

  function initGoogleAnalytics() {
    var tagId = GOOGLE_ANALYTICS_ID;
    var hasRealTagId = /^G-[A-Z0-9]+$/i.test(tagId) && tagId !== "G-XXXXXXXXXX";
    var host = window.location.hostname;
    var isLive = host === "luzora.app" || host === "www.luzora.app";
    if (!hasRealTagId || !isLive) return;

    window["ga-disable-" + tagId] = false;
    if (window.__luzoraGoogleAnalyticsLoaded) return;
    window.__luzoraGoogleAnalyticsLoaded = true;

    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function () {
      window.dataLayer.push(arguments);
    };

    window.gtag("consent", "default", {
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
      analytics_storage: "granted"
    });

    window.gtag("js", new Date());
    window.gtag("config", tagId, {
      anonymize_ip: true,
      page_location: analyticsSafeUrl(window.location.href),
      page_referrer: analyticsSafeUrl(document.referrer),
      send_page_view: true
    });

    var script = document.createElement("script");
    script.async = true;
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(tagId);
    document.head.appendChild(script);
  }

  function readAnalyticsChoice() {
    try {
      var choice = window.localStorage.getItem(ANALYTICS_CHOICE_KEY);
      return choice === "allowed" || choice === "declined" ? choice : "";
    } catch (_) {
      return "";
    }
  }

  function clearGoogleAnalyticsCookies() {
    document.cookie.split(";").forEach(function (part) {
      var name = part.split("=")[0].trim();
      if (!/^_ga(_|$)/.test(name)) return;
      ["", "; domain=.luzora.app", "; domain=" + window.location.hostname].forEach(function (domain) {
        document.cookie = name + "=; path=/; max-age=0" + domain;
      });
    });
  }

  function saveAnalyticsChoice(choice) {
    try { window.localStorage.setItem(ANALYTICS_CHOICE_KEY, choice); } catch (_) { /* asked again next visit */ }
    if (choice === "allowed") {
      if (!ANALYTICS_EXCLUDED_PATHS.test(window.location.pathname)) initGoogleAnalytics();
      return;
    }
    window["ga-disable-" + GOOGLE_ANALYTICS_ID] = true;
    clearGoogleAnalyticsCookies();
  }

  function showAnalyticsChoice(returnFocusTo) {
    if (document.querySelector(".cookie-choice")) return;

    var card = document.createElement("section");
    card.className = "cookie-choice";
    card.setAttribute("aria-labelledby", "cookie-choice-title");
    card.innerHTML =
      '<h2 class="cookie-choice__title" id="cookie-choice-title" tabindex="-1">Can we count your visit?</h2>' +
      '<p class="cookie-choice__text">Google Analytics shows us which pages people find useful. It only sets cookies if you allow it. <a href="/privacy#cookies">Privacy Policy</a></p>' +
      '<div class="cookie-choice__actions">' +
      '<button class="lz-btn lz-btn--primary lz-btn--mode-white lz-btn--md" type="button" data-choice="declined">No thanks</button>' +
      '<button class="lz-btn lz-btn--primary lz-btn--mode-brand lz-btn--md" type="button" data-choice="allowed">Allow</button>' +
      '</div>';

    card.addEventListener("click", function (event) {
      var button = event.target.closest("[data-choice]");
      if (!button) return;
      saveAnalyticsChoice(button.getAttribute("data-choice"));
      card.remove();
      if (returnFocusTo) returnFocusTo.focus();
    });

    document.body.appendChild(card);
    if (returnFocusTo) card.querySelector(".cookie-choice__title").focus();
  }

  // Google Analytics loads only after someone allows it.
  function initAnalyticsChoice() {
    var privacyLink = document.querySelector('.footer__link[href="/privacy"]');
    if (privacyLink) {
      var link = document.createElement("a");
      link.href = "/privacy#cookies";
      link.className = "footer__link";
      link.setAttribute("data-cookie-choices", "");
      link.textContent = "Cookie choices";
      privacyLink.insertAdjacentElement("afterend", link);
    }

    document.addEventListener("click", function (event) {
      var opener = event.target.closest("[data-cookie-choices]");
      if (!opener) return;
      event.preventDefault();
      showAnalyticsChoice(opener);
    });

    // Invite pages already ask their own referral question.
    if (ANALYTICS_EXCLUDED_PATHS.test(window.location.pathname) ||
      document.getElementById("invite-consent-wrap")) return;

    var choice = readAnalyticsChoice();
    if (choice === "allowed") initGoogleAnalytics();
    // A browser-wide "do not track me" signal counts as a no.
    else if (!choice && !window.navigator.globalPrivacyControl) showAnalyticsChoice();
  }

  function initVercelAnalytics() {
    var host = window.location.hostname || "";
    var isHosted = host === "luzora.app" ||
      host.endsWith(".luzora.app") ||
      host.endsWith(".vercel.app");

    if (!isHosted || window.__luzoraVercelAnalyticsLoaded) return;
    window.__luzoraVercelAnalyticsLoaded = true;

    window.va = window.va || function () {
      (window.vaq = window.vaq || []).push(arguments);
    };

    var script = document.createElement("script");
    script.defer = true;
    script.src = VERCEL_ANALYTICS_SCRIPT_PATH;
    document.head.appendChild(script);
  }

  function initPreferredSourcesBadge() {
    var footerBrand = document.querySelector(".footer__brand");
    if (!footerBrand || document.querySelector("[google-add-preferred-source-btn]")) return;

    var wrapper = document.createElement("div");
    wrapper.className = "footer__preferred-source";
    wrapper.setAttribute("aria-label", "Add Luzora as a preferred source on Google");

    var badge = document.createElement("div");
    badge.setAttribute("google-add-preferred-source-btn", "");
    badge.setAttribute("data-theme", "light");
    wrapper.appendChild(badge);

    var fallback = document.createElement("a");
    fallback.className = "footer__preferred-source-fallback lz-btn lz-btn--secondary lz-btn--mode-white lz-btn--sm";
    fallback.href = "https://www.google.com/preferences/source?q=www.luzora.app";
    fallback.target = "_blank";
    fallback.rel = "noopener noreferrer";
    fallback.textContent = "Add Luzora as a preferred source";
    wrapper.appendChild(fallback);
    footerBrand.appendChild(wrapper);

    function syncPreferredSourcesBadge() {
      var isRendered = badge.getAttribute("data-initialized") === "true" && badge.querySelector("iframe");
      wrapper.classList.toggle("is-google-rendered", Boolean(isRendered));
    }

    var observer = new MutationObserver(syncPreferredSourcesBadge);
    observer.observe(badge, { attributes: true, childList: true, subtree: true });
    syncPreferredSourcesBadge();

    // Google's badge script is not loaded: the site CSP blocks it, so the
    // plain link below the badge is what people see and use.
  }

  function initNav() {
    var nav = document.getElementById("nav");
    if (!nav) return;
    var toggle = nav.querySelector(".nav__toggle");
    var menu = nav.querySelector(".nav__menu");

    // shrink/raise on scroll
    function onScroll() {
      if (window.scrollY > 10) nav.classList.add("is-scrolled");
      else nav.classList.remove("is-scrolled");
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    function closeMenu() {
      nav.classList.remove("is-open");
      if (toggle) toggle.setAttribute("aria-expanded", "false");
    }

    if (toggle) {
      toggle.addEventListener("click", function () {
        var open = nav.classList.toggle("is-open");
        toggle.setAttribute("aria-expanded", open ? "true" : "false");
      });
    }

    // close after choosing a link
    if (menu) {
      menu.querySelectorAll("a").forEach(function (a) {
        a.addEventListener("click", closeMenu);
      });
    }

    // close on outside click / escape
    document.addEventListener("click", function (e) {
      if (nav.classList.contains("is-open") && !nav.contains(e.target)) closeMenu();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeMenu();
    });
  }

  // Blocks right-click and drag on images. Two listeners on the document
  // cover every image, including ones added later, with no inline handlers
  // (the CSP blocks those) and no per-image work.
  function initImageProtection() {
    function canProtectImage(img) {
      return !img.closest("[data-downloadable-image]");
    }

    document.addEventListener("dragstart", function (e) {
      var img = e.target && e.target.closest && e.target.closest("img");
      if (img && canProtectImage(img)) {
        e.preventDefault();
      }
    }, true);

    document.addEventListener("contextmenu", function (e) {
      var img = e.target && e.target.closest && e.target.closest("img");
      if (img && canProtectImage(img)) {
        e.preventDefault();
      }
    }, true);
  }

  function initBeeCursor() {
    if (document.documentElement.dataset.beeCursor === "off") return;
    if (!window.matchMedia) return;

    var isCoarsePointer = window.matchMedia("(pointer: coarse)").matches;
    var isHoverless = window.matchMedia("(hover: none)").matches;
    var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (isCoarsePointer || isHoverless) return;

    var root = document.documentElement;
    var canvas = document.createElement("canvas");
    var cursor = document.createElement("div");
    var ctx = canvas.getContext("2d");
    if (!ctx) return;
    var assetBase = window.location.protocol === "file:"
      ? "assets/icons/bee-cursor/"
      : "/assets/icons/bee-cursor/";

    canvas.className = "bee-cursor-trail";
    canvas.setAttribute("aria-hidden", "true");

    cursor.className = "bee-cursor";
    cursor.setAttribute("aria-hidden", "true");
    cursor.style.display = "none";

    document.body.appendChild(canvas);
    document.body.appendChild(cursor);
    root.classList.add("has-bee-cursor");

    var dpr = 1;
    var targetX = -100;
    var targetY = -100;
    var currentX = -100;
    var currentY = -100;
    var lastX = -100;
    var lastY = -100;
    var angle = 0;
    var renderedAngle = 0;
    var frame = 0;
    var trailFrame = 0;
    var idleTimer = 0;
    var idleStartedAt = 0;
    var clickBlinkUntil = 0;
    var clickBlinkFrame = 0;
    var points = [];
    var trailDuration = reducedMotion ? 900 : 1400;
    var isCursorVisible = false;
    var isCursorSuspended = false;
    var isCursorIdle = false;
    var cursorImages = {
      moving: loadCursorImage("bee-cursor-moving.svg"),
      staticBody: loadCursorImage("Bee-cursor-static-body.svg"),
      eyeOpen: loadCursorImage("bee-eye-open.svg"),
      eyeClosed: loadCursorImage("bee-eye-closed.svg")
    };

    function loadCursorImage(filename) {
      var image = new Image();
      image.ready = false;
      image.onload = function () {
        image.ready = true;
        requestTrailUpdate();
      };
      image.onerror = function () {
        image.ready = false;
        requestTrailUpdate();
      };
      image.src = assetBase + filename;
      return image;
    }

    function resizeCanvas() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.ceil(window.innerWidth * dpr);
      canvas.height = Math.ceil(window.innerHeight * dpr);
      canvas.style.width = "100vw";
      canvas.style.height = "100vh";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function isTypingTarget(target) {
      return target && target.closest && target.closest("input, textarea, select, [contenteditable='true']");
    }

    function setVisible(isVisible) {
      isCursorVisible = isVisible;
      cursor.classList.toggle("is-visible", isVisible);
      if (isVisible) requestTrailUpdate();
    }

    function setIdle(isIdle) {
      if (isIdle && !isCursorIdle) idleStartedAt = performance.now();
      isCursorIdle = isIdle;
      cursor.classList.toggle("is-idle", isIdle);
      requestTrailUpdate();
    }

    function smoothAngle(current, target, amount) {
      var delta = ((target - current + 540) % 360) - 180;
      return current + delta * amount;
    }

    function updateCursor() {
      frame = 0;
      currentX += (targetX - currentX) * (reducedMotion ? 1 : 0.26);
      currentY += (targetY - currentY) * (reducedMotion ? 1 : 0.26);
      renderedAngle = smoothAngle(renderedAngle, angle, reducedMotion ? 1 : 0.18);

      if (
        Math.abs(targetX - currentX) > 0.15 ||
        Math.abs(targetY - currentY) > 0.15 ||
        Math.abs(((angle - renderedAngle + 540) % 360) - 180) > 0.35
      ) {
        frame = requestAnimationFrame(updateCursor);
      }
    }

    function requestCursorUpdate() {
      if (!frame) frame = requestAnimationFrame(updateCursor);
    }

    function drawTrail() {
      trailFrame = 0;
      var now = performance.now();
      points = points.filter(function (point) {
        return now - point.time < trailDuration;
      });

      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      if (points.length > 1) {
        drawSmoothDashedTrail(now);
      }

      if (isCursorVisible && !isCursorSuspended) {
        drawCanvasCursor();
      }

      if (points.length || isCursorVisible) trailFrame = requestAnimationFrame(drawTrail);
    }

    function drawSmoothDashedTrail(now) {
      var first = points[0];
      var last = points[points.length - 1];
      var gradient = ctx.createLinearGradient(first.x, first.y, last.x, last.y);
      var alpha = reducedMotion ? 0.34 : 0.52;

      gradient.addColorStop(0, "rgba(21, 20, 17, 0)");
      gradient.addColorStop(0.24, "rgba(21, 20, 17, " + (alpha * 0.55) + ")");
      gradient.addColorStop(1, "rgba(21, 20, 17, " + alpha + ")");

      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.setLineDash([10, 16]);
      ctx.lineDashOffset = 0;
      ctx.strokeStyle = gradient;
      ctx.lineWidth = reducedMotion ? 4 : 5.2;
      ctx.beginPath();
      ctx.moveTo(first.x, first.y);

      if (points.length === 2) {
        ctx.lineTo(last.x, last.y);
      } else {
        for (var i = 1; i < points.length - 1; i += 1) {
          var current = points[i];
          var next = points[i + 1];
          var midX = (current.x + next.x) / 2;
          var midY = (current.y + next.y) / 2;
          ctx.quadraticCurveTo(current.x, current.y, midX, midY);
        }
        ctx.quadraticCurveTo(points[points.length - 2].x, points[points.length - 2].y, last.x, last.y);
      }

      ctx.stroke();
      ctx.restore();
    }

    function drawCanvasCursor() {
      var x = currentX;
      var y = currentY;
      if (x < -50 || y < -50) return;

      var now = performance.now();
      var isClickBlinking = now < clickBlinkUntil;
      var shouldDrawStatic = isCursorIdle || isClickBlinking;
      var idleRamp = isCursorIdle && !reducedMotion ? Math.min(1, (now - idleStartedAt) / 420) : 0;
      var hoverY = idleRamp ? Math.sin(now / 280) * 12 * idleRamp : 0;
      var hoverX = idleRamp ? Math.sin(now / 680) * 3.2 * idleRamp : 0;
      var hoverTilt = idleRamp ? Math.sin(now / 520) * 0.22 * idleRamp : 0;
      var hoverScale = idleRamp ? 1 + Math.sin(now / 390) * 0.045 * idleRamp : 1;

      ctx.save();
      ctx.translate(x + hoverX, y + hoverY);
      ctx.rotate(shouldDrawStatic ? hoverTilt : (renderedAngle + 90) * Math.PI / 180);
      ctx.scale(hoverScale, hoverScale);

      if (shouldDrawStatic && drawStaticCursorImage(now, isClickBlinking)) {
        ctx.restore();
        return;
      }

      if (!isCursorIdle && cursorImages.moving.ready) {
        ctx.drawImage(cursorImages.moving, -21, -20, 42, 40);
        ctx.restore();
        return;
      }

      ctx.rotate(-0.18);
      ctx.shadowColor = "rgba(122, 100, 12, 0.28)";
      ctx.shadowBlur = 9;
      ctx.shadowOffsetY = 3;

      ctx.fillStyle = "rgba(255, 255, 255, 0.82)";
      ctx.strokeStyle = "rgba(21, 20, 17, 0.42)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(-13, -2, 9, 13, -0.78, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(13, -2, 9, 13, 0.78, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.fillStyle = "#FFD52B";
      ctx.strokeStyle = "#151411";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 1, 13, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#151411";
      ctx.fillRect(-8, -5, 16, 3);
      ctx.fillRect(-8, 4, 16, 3);

      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-5, -15);
      ctx.quadraticCurveTo(-9, -24, -14, -20);
      ctx.moveTo(5, -15);
      ctx.quadraticCurveTo(9, -24, 14, -20);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-14, -20, 2.2, 0, Math.PI * 2);
      ctx.arc(14, -20, 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    function drawStaticCursorImage(now, isClickBlinking) {
      if (!cursorImages.staticBody.ready) return false;

      ctx.shadowColor = "rgba(122, 100, 12, 0.26)";
      ctx.shadowBlur = 7;
      ctx.shadowOffsetY = 3;
      ctx.drawImage(cursorImages.staticBody, -21, -20, 42, 40);
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;

      var blinkPhase = Math.floor(now / 1400) % 5;
      var eyeImage = isClickBlinking || blinkPhase === 4 ? cursorImages.eyeClosed : cursorImages.eyeOpen;
      if (eyeImage.ready) {
        ctx.drawImage(eyeImage, -7, -13, 14, 10);
      }

      return true;
    }

    function requestTrailUpdate() {
      if (!trailFrame) trailFrame = requestAnimationFrame(drawTrail);
    }

    function blinkOnPress(event) {
      if (event.pointerType && event.pointerType !== "mouse") return;
      if (!isCursorVisible || isCursorSuspended) return;

      clickBlinkUntil = performance.now() + 150;
      requestTrailUpdate();

      if (clickBlinkFrame) window.clearTimeout(clickBlinkFrame);
      clickBlinkFrame = window.setTimeout(function () {
        clickBlinkFrame = 0;
        requestTrailUpdate();
      }, 170);
    }

    function suspendCursor() {
      isCursorSuspended = true;
      cursor.classList.add("is-suspended");
      setIdle(true);
    }

    function resumeCursor() {
      isCursorSuspended = false;
      cursor.classList.remove("is-suspended");
    }

    function onPointerMove(event) {
      if (event.pointerType && event.pointerType !== "mouse") return;

      if (isTypingTarget(event.target)) {
        suspendCursor();
        return;
      }

      resumeCursor();
      setVisible(true);
      setIdle(false);

      targetX = event.clientX;
      targetY = event.clientY;

      var dx = targetX - lastX;
      var dy = targetY - lastY;
      if (Math.abs(dx) + Math.abs(dy) > 0.5) {
        angle = Math.atan2(dy, dx) * 180 / Math.PI;
        lastX = targetX;
        lastY = targetY;
        points.push({ x: targetX, y: targetY, time: performance.now() });
        if (points.length > 80) points.shift();
        requestTrailUpdate();
      }

      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(function () {
        setIdle(true);
      }, 190);
      requestCursorUpdate();
    }

    function onPointerLeave() {
      setVisible(false);
    }

    function onPointerEnter() {
      setVisible(true);
    }

    resizeCanvas();
    window.addEventListener("resize", resizeCanvas, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", blinkOnPress, { passive: true });
    document.addEventListener("pointerleave", onPointerLeave);
    document.addEventListener("pointerenter", onPointerEnter);

    // Turning the cursor off has to stop the work, not just hide the bee, so
    // every frame, timer, listener and element created above is released here.
    return function destroy() {
      if (frame) window.cancelAnimationFrame(frame);
      if (trailFrame) window.cancelAnimationFrame(trailFrame);
      window.clearTimeout(clickBlinkFrame);
      window.clearTimeout(idleTimer);
      window.removeEventListener("resize", resizeCanvas);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", blinkOnPress);
      document.removeEventListener("pointerleave", onPointerLeave);
      document.removeEventListener("pointerenter", onPointerEnter);
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      if (cursor.parentNode) cursor.parentNode.removeChild(cursor);
      root.classList.remove("has-bee-cursor");
    };
  }

  // The bee cursor is decorative, and on a low powered machine its trail can
  // cost more than it gives. The preference is remembered per browser.
  var BEE_CURSOR_STORAGE_KEY = "luzora:bee-cursor";
  var beeCursorTeardown = null;

  function readBeeCursorPreference() {
    if (document.documentElement.dataset.beeCursor === "off") return false;
    try {
      // Opt in, not opt out. A first visit gets the plain cursor, so nothing
      // loads the canvas, the SVGs, or the pointer loop until someone asks.
      return window.localStorage.getItem(BEE_CURSOR_STORAGE_KEY) === "on";
    } catch (error) {
      // Private browsing can block storage. The plain cursor is the safe miss.
      return false;
    }
  }

  function writeBeeCursorPreference(isOn) {
    try {
      window.localStorage.setItem(BEE_CURSOR_STORAGE_KEY, isOn ? "on" : "off");
    } catch (error) {
      // A blocked store only costs the memory of the choice, not the choice.
    }
  }

  function setBeeCursorEnabled(isOn) {
    if (isOn && !beeCursorTeardown) beeCursorTeardown = initBeeCursor() || null;
    else if (!isOn && beeCursorTeardown) {
      beeCursorTeardown();
      beeCursorTeardown = null;
    }
  }

  function initBeeCursorToggle() {
    if (!window.matchMedia) return;
    // There is no custom cursor to switch off on touch, so no switch is shown.
    if (window.matchMedia("(pointer: coarse)").matches || window.matchMedia("(hover: none)").matches) return;
    if (document.documentElement.dataset.beeCursor === "off") return;
    if (document.querySelector("[data-bee-toggle]")) return;

    var base = document.body.dataset.assetBase === "relative"
      ? "assets/icons/bee-cursor/"
      : "/assets/icons/bee-cursor/";
    var icons = {
      on: base + encodeURIComponent("Bee Mouse - Static - Active bee.svg"),
      off: base + encodeURIComponent("Bee Mouse - Static - turned off.svg")
    };

    var isOn = readBeeCursorPreference();
    var button = document.createElement("button");
    button.type = "button";
    button.className = "bee-toggle lz-btn lz-btn--secondary lz-btn--mode-white lz-btn--md lz-btn--icon";
    button.setAttribute("data-bee-toggle", "");

    var icon = document.createElement("img");
    icon.className = "bee-toggle__bee";
    icon.alt = "";
    icon.setAttribute("aria-hidden", "true");
    button.appendChild(icon);

    var label = document.createElement("span");
    label.className = "bee-toggle__label";
    button.appendChild(label);

    function paint() {
      icon.src = isOn ? icons.on : icons.off;
      button.setAttribute("aria-pressed", isOn ? "true" : "false");
      var text = isOn ? "Bee cursor on. Turn it off" : "Bee cursor off. Turn it on";
      button.setAttribute("aria-label", text);
      button.title = text;
      label.textContent = text;
      button.classList.toggle("is-off", !isOn);
    }

    button.addEventListener("click", function () {
      isOn = !isOn;
      writeBeeCursorPreference(isOn);
      setBeeCursorEnabled(isOn);
      paint();
    });

    paint();
    document.body.appendChild(button);
  }

  function start() {
    if (initAuthRedirectFallback()) return;

    renderNav();
    initAnalyticsChoice();
    initVercelAnalytics();
    initPreferredSourcesBadge();

    // Next frame so initial styles are committed before animating.
    requestAnimationFrame(function () {
      document.body.classList.add("is-ready");
    });
    initWordReveal();
    initScrollReveal();
    initFaq();
    initEmailCopyFallbacks();
    initCopy();
    initNewsletter();
    initNav();
    initInstallComingSoon();
    initImageProtection();
    setBeeCursorEnabled(readBeeCursorPreference());
    initBeeCursorToggle();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
