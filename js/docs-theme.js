// Sets the docs theme before the page paints, so dark mode never flashes light.
(function () {
  var pref = "system";
  try { pref = localStorage.getItem("luzora-docs-theme") || "system"; } catch (e) {}
  var dark = pref === "dark" || (pref === "system" && window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
  document.documentElement.setAttribute("data-theme-pref", pref);
})();
