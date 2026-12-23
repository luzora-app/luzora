// Builds Luzora's docs from Markdown.
//
//   node scripts/build-docs.mjs
//
// Reads content/docs/_nav.json and content/docs/**/*.md, and writes:
//   docs/index.html, docs/<section>/<page>/index.html  (clean URLs, no rewrites)
//   docs/<path>.md                                     (raw page, for "Copy page")
//   docs/search.json                                   (search index)
//   llms.txt                                           (page list for AI tools)
//   sitemap.xml                                        (docs entries refreshed)
//
// Markdown extras (one level of nesting is enough for the docs):
//   :::steps         numbered steps; each "### Title" starts a step
//   :::tabs          "@tab Name" lines split the tabs
//   :::note|tip|warning [Title]
//   :::cards         "- [Title](/docs/x) One line about it." per card
//   :::download /path/file.png   an image with a Download button; the body is its caption
//   ```prompt        a prompt for an AI app, with a Copy prompt button
//   ```task          a sentence to type into Luzora, with a Copy button
//   ```copy          a one-line value with a Copy button
//   {{MCP_URL}}      Luzora's MCP address

import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { Marked } from "marked";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "content", "docs");
const OUT = join(ROOT, "docs");
const SITE = "https://www.luzora.app";
const VARS = { MCP_URL: "https://app.luzora.app/mcp" };
// Each asset link carries a hash of the file, so a change reaches browsers at once.
const ROOT_DIR = join(dirname(fileURLToPath(import.meta.url)), "..");
const stamp = (file) => createHash("sha256").update(readFileSync(join(ROOT_DIR, file))).digest("hex").slice(0, 10);

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const slugify = (s) => String(s).toLowerCase().replace(/<[^>]+>/g, "").replace(/&[a-z]+;/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const decode = (s) => s.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e) => e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENTITIES[e.toLowerCase()] ?? m);
const plain = (s) => decode(String(s).replace(/<\/(p|li|h\d|td|th|div|tr|pre)>|<br\s*\/?>/g, " ").replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();

const COPY_ICON = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M5 15V6a2 2 0 0 1 2-2h8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

// ---------- front matter ----------
function readPage(path) {
  const raw = readFileSync(join(SRC, path + ".md"), "utf8").replace(/\r\n/g, "\n");
  const m = /^---\n([\s\S]*?)\n---\n/.exec(raw);
  const meta = {};
  if (m) for (const line of m[1].split("\n")) { const i = line.indexOf(":"); if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim(); }
  const body = (m ? raw.slice(m[0].length) : raw).replace(/\{\{(\w+)\}\}/g, (_, k) => VARS[k] ?? _);
  return { meta, body };
}

// ---------- markdown ----------
function makeMarked(toc) {
  const marked = new Marked({ gfm: true });
  marked.use({
    renderer: {
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens);
        const id = slugify(html);
        if (toc && (depth === 2 || depth === 3)) toc.push({ depth, id, text: plain(html) });
        if (depth === 1) return `<h1>${html}</h1>\n`;
        return `<h${depth} id="${id}"><a class="dz-anchor" href="#${id}" aria-label="Link to this section">#</a>${html}</h${depth}>\n`;
      },
      code({ text, lang }) {
        if (lang === "task") return `<div class="dz-prompt"><div class="dz-prompt__head"><span>Type into Luzora</span><button class="dz-copy" type="button" data-copy-text>${COPY_ICON}<span>Copy</span></button></div><p class="dz-prompt__text">${esc(text)}</p></div>\n`;
        if (lang === "prompt") return `<div class="dz-prompt"><div class="dz-prompt__head"><span>Ask your AI</span><button class="dz-copy" type="button" data-copy-text>${COPY_ICON}<span>Copy prompt</span></button></div><p class="dz-prompt__text">${esc(text)}</p></div>\n`;
        if (lang === "copy") return `<div class="dz-field"><code>${esc(text)}</code><button class="dz-copy" type="button" data-copy-text>${COPY_ICON}<span>Copy</span></button></div>\n`;
        return `<div class="dz-code">${lang ? `<span class="dz-code__lang">${esc(lang)}</span>` : ""}<button class="dz-copy dz-copy--icon" type="button" data-copy-text aria-label="Copy code">${COPY_ICON}</button><pre><code>${esc(text)}</code></pre></div>\n`;
      },
      link({ href, title, tokens }) {
        const text = this.parser.parseInline(tokens);
        const ext = /^https?:\/\//.test(href) && !href.startsWith(SITE);
        return `<a href="${esc(href)}"${title ? ` title="${esc(title)}"` : ""}${ext ? ' target="_blank" rel="noopener noreferrer"' : ""}>${text}</a>`;
      },
      table(token) {
        const head = token.header.map((c) => `<th>${this.parser.parseInline(c.tokens)}</th>`).join("");
        const rows = token.rows.map((r) => `<tr>${r.map((c) => `<td>${this.parser.parseInline(c.tokens)}</td>`).join("")}</tr>`).join("");
        return `<div class="dz-table"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>\n`;
      },
    },
  });
  return marked;
}

// Splits the body into plain Markdown and ::: containers, rendering each.
function render(md, marked, state) {
  const lines = md.split("\n");
  let out = "", buf = [];
  const flush = () => { if (buf.length) { out += marked.parse(buf.join("\n")); buf = []; } };
  for (let i = 0; i < lines.length; i++) {
    const open = /^:::(\w+)\s*(.*)$/.exec(lines[i]);
    if (!open) { buf.push(lines[i]); continue; }
    flush();
    let depth = 1, j = i + 1;
    const inner = [];
    for (; j < lines.length; j++) {
      if (/^:::\w+/.test(lines[j])) depth++;
      else if (/^:::\s*$/.test(lines[j]) && --depth === 0) break;
      inner.push(lines[j]);
    }
    if (depth !== 0) throw new Error(`Unclosed :::${open[1]} in ${state.path}`);
    out += container(open[1], open[2].trim(), inner.join("\n"), marked, state);
    i = j;
  }
  flush();
  return out;
}


// ---------- icons (24px outline, drawn with currentColor) ----------
const ICON_PATHS = {
  "Get started": '<path d="M5 21V4M5 4h12l-2.5 4.5L17 13H5"/>',
  "Tasks": '<circle cx="12" cy="12" r="9"/><path d="M8.5 12.5l2.4 2.4 4.6-5"/>',
  "Browser extension": '<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><path d="M3 9h18M6.5 6.8h.01M9 6.8h.01"/>',
  "Schedules": '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4M8 14h3"/>',
  "The Hive": '<path d="M12 2.8l8 4.6v9.2l-8 4.6-8-4.6V7.4z"/><path d="M12 8.2l3.3 1.9v3.8L12 15.8l-3.3-1.9v-3.8z"/>',
  "Stream": '<path d="M3 12h4l2.5-6 5 12 2.5-6h4"/>',
  "Luzora MCP": '<path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9-1.9 5.1-1.9-5.1-5.1-1.9 5.1-1.9z"/><path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
  "Account": '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>',
  "Help": '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.6M12 16.8h.01"/>',
  note: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6h.01"/>',
  tip: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
  warning: '<path d="M12 4l9 15.5H3z"/><path d="M12 10v4.5M12 17.3h.01"/>',
};
const icon = (name, size = 18, cls = "dz-ico") => ICON_PATHS[name]
  ? `<svg class="${cls}" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[name]}</svg>`
  : "";
// The section a /docs link points into, so a card can wear that section's icon.
const groupOfHref = (href) => {
  const m = /^\/docs(?:\/([^#?]*))?/.exec(href);
  if (!m) return null;
  const path = (m[1] || "index").replace(/\/$/, "") || "index";
  return groupOf[path] || null;
};

// Logos for tabs named after a browser.
const TAB_LOGOS = {
  Chrome: "/assets/icons/Google%20Chrome.svg",
  Firefox: "/assets/icons/Firefox.svg",
  Edge: "/assets/icons/Microsoft%20Edge.svg",
};

function container(kind, arg, md, marked, state) {
  const inner = (s) => render(s, marked, state);
  if (kind === "note" || kind === "tip" || kind === "warning") {
    const label = arg || { note: "Note", tip: "Tip", warning: "Careful" }[kind];
    return `<aside class="dz-callout dz-callout--${kind}"><p class="dz-callout__title">${icon(kind, 18)}${esc(label)}</p>${inner(md)}</aside>\n`;
  }
  if (kind === "steps") {
    const parts = md.split(/^### /m).filter((p) => p.trim());
    const items = parts.map((p) => {
      const nl = p.indexOf("\n");
      const title = (nl < 0 ? p : p.slice(0, nl)).trim();
      const rest = nl < 0 ? "" : p.slice(nl + 1);
      return `<li class="dz-step"><h3 class="dz-step__title">${marked.parseInline(title)}</h3>${inner(rest)}</li>`;
    });
    return `<ol class="dz-steps">${items.join("")}</ol>\n`;
  }
  if (kind === "tabs") {
    const parts = md.split(/^@tab /m).filter((p) => p.trim());
    const id = `tabs-${++state.tabs}`;
    const tabs = parts.map((p) => { const nl = p.indexOf("\n"); return { name: p.slice(0, nl).trim(), body: p.slice(nl + 1) }; });
    const btns = tabs.map((t, k) => `<button type="button" role="tab" id="${id}-t${k}" aria-controls="${id}-p${k}" aria-selected="${k === 0}" tabindex="${k === 0 ? 0 : -1}" data-tab="${esc(t.name)}">${TAB_LOGOS[t.name] ? `<img src="${TAB_LOGOS[t.name]}" width="18" height="18" alt="">` : ""}${esc(t.name)}</button>`).join("");
    const panels = tabs.map((t, k) => `<div class="dz-tabs__panel" role="tabpanel" id="${id}-p${k}" aria-labelledby="${id}-t${k}"${k ? " hidden" : ""}>${inner(t.body)}</div>`).join("");
    return `<div class="dz-tabs" data-tabs><div class="dz-tabs__list" role="tablist">${btns}</div>${panels}</div>\n`;
  }
  if (kind === "cards") {
    const cards = md.split("\n").filter((l) => l.trim().startsWith("- ")).map((l) => {
      const m = /^- \[(.+?)\]\((.+?)\)\s*(.*)$/.exec(l.trim());
      if (!m) throw new Error(`Bad card line in ${state.path}: ${l}`);
      const g = groupOfHref(m[2]);
      return `<a class="dz-card" href="${esc(m[2])}">${g ? `<span class="dz-card__icon">${icon(g, 18)}</span>` : ""}<span class="dz-card__title">${marked.parseInline(m[1])}</span><span class="dz-card__text">${marked.parseInline(m[3])}</span></a>`;
    });
    return `<div class="dz-cards${arg === "wide" ? " dz-cards--wide" : ""}">${cards.join("")}</div>\n`;
  }
  if (kind === "download") {
    if (!arg.startsWith("/")) throw new Error(`:::download needs a file path in ${state.path}`);
    const file = arg.split("/").pop();
    return `<figure class="dz-download"><img class="dz-download__img" src="${esc(arg)}" width="64" height="64" alt=""><figcaption class="dz-download__text">${marked.parseInline(md.trim())}</figcaption><a class="lz-btn lz-btn--secondary lz-btn--mode-brand lz-btn--sm dz-download__btn" href="${esc(arg)}" download="${esc(file)}">Download logo</a></figure>\n`;
  }
  throw new Error(`Unknown container :::${kind} in ${state.path}`);
}

// ---------- layout ----------
const urlOf = (path) => (path === "index" ? "/docs" : `/docs/${path}`);
const mdUrlOf = (path) => (path === "index" ? "/docs/index.md" : `/docs/${path}.md`);

function sidebar(nav, pages, current) {
  return nav.map((g) => {
    const open = g.pages.includes(current);
    const links = g.pages.map((p) => `<li><a href="${urlOf(p)}"${p === current ? ' aria-current="page"' : ""}>${esc(pages[p].meta.nav || pages[p].meta.title)}</a></li>`).join("");
    return `<li class="dz-nav__group${open ? " is-open" : ""}"><button class="dz-nav__head" type="button" aria-expanded="${open || g.open !== false}"><span class="dz-nav__label">${icon(g.group, 17)}${esc(g.group)}</span><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M5 6l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button><ul>${links}</ul></li>`;
  }).join("");
}

function pageHtml({ path, meta, html, toc, group, prev, next, nav, pages }) {
  const url = SITE + urlOf(path);
  const title = path === "index" ? "Luzora Docs" : `${meta.title} · Luzora Docs`;
  const tocHtml = toc.length > 1
    ? `<nav class="dz-toc" aria-label="On this page"><p class="dz-toc__title">On this page</p><ul>${toc.map((t) => `<li class="dz-toc__d${t.depth}"><a href="#${t.id}">${esc(t.text)}</a></li>`).join("")}</ul></nav>`
    : "";
  const pager = `<nav class="dz-pager" aria-label="Previous and next page">${prev ? `<a class="dz-pager__prev" href="${urlOf(prev)}"><small>Previous</small>${esc(pages[prev].meta.title)}</a>` : "<span></span>"}${next ? `<a class="dz-pager__next" href="${urlOf(next)}"><small>Next</small>${esc(pages[next].meta.title)}</a>` : ""}</nav>`;
  return `<!DOCTYPE html>
<html lang="en" data-weighted-scroll="off" data-bee-cursor="off">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(meta.description || "")}">
  <link rel="canonical" href="${url}">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="Luzora">
  <meta property="og:title" content="${esc(meta.title)}">
  <meta property="og:description" content="${esc(meta.description || "")}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${SITE}/assets/images/og-image.png">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="/assets/icons/Logo Icon.svg" type="image/svg+xml">
  <link rel="alternate" type="text/markdown" href="${mdUrlOf(path)}">
  <script src="/js/docs-theme.js?v=${stamp("js/docs-theme.js")}"></script>
  <link rel="stylesheet" href="/css/styles.css?v=20261213-home">
  <link rel="stylesheet" href="/css/buttons.css?v=20260929-primary-shadow">
  <link rel="stylesheet" href="/css/button-layout.css?v=20260902-buttons">
  <link rel="stylesheet" href="/css/docs.css?v=${stamp("css/docs.css")}">
</head>
<body class="dz-body">
  <a class="dz-skip" href="#dz-main">Skip to content</a>
  <header class="dz-top">
    <button class="dz-top__menu" type="button" aria-label="Open the docs menu" aria-expanded="false" aria-controls="dz-side" data-menu><span></span><span></span><span></span></button>
    <a class="dz-top__logo" href="/docs" aria-label="Luzora Docs home"><img class="dz-logo dz-logo--light" src="/assets/icons/Logo.svg" height="30" alt="Luzora"><img class="dz-logo dz-logo--dark" src="/assets/brand-kit/logos/wordmark/luzora-wordmark-white.svg" height="30" alt="Luzora"><span>Docs</span></a>
    <button class="dz-search-btn" type="button" data-search-open><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M16 16l4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg><span>Search the docs</span><kbd>Ctrl K</kbd></button>
    <nav class="dz-top__links" aria-label="Luzora">
      <a href="/">Home</a><a href="/blog">Blog</a><a href="/pricing">Pricing</a>
    </nav>
    <div class="dz-theme" role="group" aria-label="Theme">
      <button type="button" data-theme-set="system" aria-label="Match my system"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 20h8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>
      <button type="button" data-theme-set="light" aria-label="Light theme"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>
      <button type="button" data-theme-set="dark" aria-label="Dark theme"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg></button>
    </div>
    <a class="lz-btn lz-btn--primary lz-btn--mode-brand lz-btn--md dz-top__cta" href="https://app.luzora.app/signin">Open Luzora</a>
  </header>
  <div class="dz-scrim" data-scrim hidden></div>
  <div class="dz-shell">
    <aside class="dz-side" id="dz-side" aria-label="Docs pages">
      <nav class="dz-nav"><ul>${sidebar(nav, pages, path)}</ul></nav>
      <div class="dz-side__foot"><a href="mailto:hello@luzora.app" data-no-copy>Email support</a><a href="/download">Get the extension</a></div>
    </aside>
    <main class="dz-main" id="dz-main">
      <article class="dz-article">
        <div class="dz-article__head">
          <p class="dz-eyebrow">${icon(group, 16)}${esc(group)}</p>
          <button class="dz-copy-page" type="button" data-copy-page="${mdUrlOf(path)}">${COPY_ICON}<span>Copy page</span></button>
        </div>
        ${html}
        <div class="dz-helpful" data-helpful><span>Was this page helpful?</span><button type="button" data-helpful-answer="yes">Yes</button><button type="button" data-helpful-answer="no">No</button></div>
        ${pager}
      </article>
      ${tocHtml}
    </main>
  </div>
  <div class="dz-search" data-search hidden>
    <div class="dz-search__box" role="dialog" aria-modal="true" aria-label="Search the docs">
      <div class="dz-search__field"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M16 16l4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg><input type="search" placeholder="Search the docs" aria-label="Search the docs" autocomplete="off" data-search-input><kbd>Esc</kbd></div>
      <ul class="dz-search__results" role="listbox" data-search-results></ul>
    </div>
  </div>
  <script src="/js/main.js?v=20261223-consent"></script>
  <script src="/js/docs.js?v=${stamp("js/docs.js")}" defer></script>
</body>
</html>
`;
}

// ---------- build ----------
const nav = JSON.parse(readFileSync(join(SRC, "_nav.json"), "utf8"));
const order = nav.flatMap((g) => g.pages);
const groupOf = Object.fromEntries(nav.flatMap((g) => g.pages.map((p) => [p, g.group])));
const pages = {};
for (const p of order) pages[p] = readPage(p);

// Every .md under content/docs must be in the nav, and every nav page must exist.
const walk = (dir) => readdirSync(dir).flatMap((f) => { const full = join(dir, f); return statSync(full).isDirectory() ? walk(full) : f.endsWith(".md") ? [relative(SRC, full).replace(/\\/g, "/").replace(/\.md$/, "")] : []; });
const orphans = walk(SRC).filter((p) => !order.includes(p));
if (orphans.length) throw new Error(`Not in _nav.json: ${orphans.join(", ")}`);

if (existsSync(OUT)) rmSync(OUT, { recursive: true });
const index = [];
const known = new Set(order.map(urlOf));
const badLinks = [];

order.forEach((path, i) => {
  const { meta, body } = pages[path];
  if (!meta.title || !meta.description) throw new Error(`${path}.md needs a title and description`);
  const toc = [];
  const state = { path, tabs: 0 };
  const html = render(`# ${meta.title}\n\n<p class="dz-lede">${esc(meta.description)}</p>\n\n${body}`, makeMarked(toc), state);
  for (const m of html.matchAll(/href="(\/docs[^"#]*)(#[^"]*)?"/g)) if (!known.has(m[1].replace(/\/$/, "") || "/docs")) badLinks.push(`${path} -> ${m[1]}`);
  const file = path === "index" ? join(OUT, "index.html") : join(OUT, path, "index.html");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, pageHtml({ path, meta, html, toc, group: groupOf[path], prev: order[i - 1], next: order[i + 1], nav, pages }));
  const mdFile = join(OUT, (path === "index" ? "index" : path) + ".md");
  mkdirSync(dirname(mdFile), { recursive: true });
  writeFileSync(mdFile, `# ${meta.title}\n\n${meta.description}\n\n${body.trim()}\n\nSource: ${SITE}${urlOf(path)}\n`);
  const text = plain(html.replace(/<h1>[\s\S]*?<\/h1>|<p class="dz-lede">[\s\S]*?<\/p>|<a class="dz-anchor"[^>]*>#<\/a>|<button[\s\S]*?<\/button>/g, " "));
  index.push({ url: urlOf(path), title: meta.title, group: groupOf[path], description: meta.description, headings: toc.map((t) => ({ id: t.id, text: t.text })), text: text.slice(0, 4000) });
});
if (badLinks.length) throw new Error(`Broken docs links:\n  ${badLinks.join("\n  ")}`);

writeFileSync(join(OUT, "search.json"), JSON.stringify(index));

const llms = [
  "# Luzora",
  "",
  "> Luzora turns the websites you visit into daily routines. Write a task in one sentence, and Luzora brings you back to the right page at the right time. It runs as a browser extension and a web app, and connects to AI apps over MCP.",
  "",
  ...nav.flatMap((g) => [`## ${g.group}`, "", ...g.pages.map((p) => `- [${pages[p].meta.title}](${SITE}${mdUrlOf(p)}): ${pages[p].meta.description}`), ""]),
  "",
].join("\n");
writeFileSync(join(ROOT, "llms.txt"), llms);

// Refresh the docs entries in sitemap.xml.
const smPath = join(ROOT, "sitemap.xml");
const today = new Date().toISOString().slice(0, 10);
let sm = readFileSync(smPath, "utf8").replace(/\r\n/g, "\n");
sm = sm.replace(/\s*<url>\s*<loc>https:\/\/www\.luzora\.app\/docs[^<]*<\/loc>[\s\S]*?<\/url>/g, "");
const entries = order.map((p) => `  <url>\n    <loc>${SITE}${urlOf(p)}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>${p === "index" ? "0.8" : "0.6"}</priority>\n  </url>`).join("\n");
sm = sm.replace(/\n?<\/urlset>\s*$/, `\n${entries}\n</urlset>\n`);
writeFileSync(smPath, sm);

console.log(`Built ${order.length} docs pages into docs/`);
