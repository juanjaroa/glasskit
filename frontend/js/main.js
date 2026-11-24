// Single entry point. Each module keeps its own responsibility; index.html
// lists them as <link rel="modulepreload"> so they are all fetched in parallel
// from the first byte instead of one by one. Order matters only where noted.
import "./ui/theme-toggle.js"; // before kit/menu: syncs the switch state
import "./ui/cursor-toggle.js";
import "./ui/modal.js";
import "./ui/experience-drawer.js";
import "./ui/hero-typer.js";
import "./ui/menu-toggle.js";
import "./ui/lang-switch.js";
import "./ui/to-top.js";
import "./ui/nav-highlight.js";
import "./ui/tooltips.js";
import "./ui/edge-fade.js";
import "./ui/easter-egg.js";
import "./contact-form/contact-form.js";

// Re-enable CSS transitions once everything (stylesheets, fonts, images) has
// loaded and been painted. See .no-transitions in styles/reset.css.
function enableTransitions() {
  requestAnimationFrame(() => {
    requestAnimationFrame(() => document.documentElement.classList.remove("no-transitions"));
  });
}
if (document.readyState === "complete") enableTransitions();
else window.addEventListener("load", enableTransitions, { once: true });
