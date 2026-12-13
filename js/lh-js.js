/* Marks the page as script-enabled before it paints, so home.css can hide
   reveal items until they scroll in. Its own file: the site CSP blocks inline scripts. */
document.documentElement.classList.add("lh-js");
