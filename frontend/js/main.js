// Single entry point. Each module keeps its own responsibility; index.html
// lists the eager ones as <link rel="modulepreload"> so they are all fetched in
// parallel from the first byte instead of one by one. Order matters only where
// noted. The contact form and the easter egg load on demand (end of file).
// Non-blocking stylesheets (index.html): media="print" until now
document.querySelectorAll("link[data-async]").forEach((link) => (link.media = "all"));

import "./ui/theme-toggle.js"; // before kit/menu: syncs the switch state
import "./ui/cursor-toggle.js";
import "./ui/modal.js";
import "./ui/experience-drawer.js";
import "./ui/sheet-drag.js";
import "./ui/hero-typer.js";
import "./ui/menu-toggle.js";
import "./ui/lang-switch.js";
import "./ui/to-top.js";
import "./ui/nav-highlight.js";
import "./ui/tooltips.js";
import "./ui/edge-fade.js";
import "./ui/offscreen-pause.js";
import "./ui/copy-text.js";
import "./ui/mailto-new-tab.js";
import "./ui/project-flip.js";

// Contact form: loaded when the form gets close to the viewport, or on focus
// (keyboard users jumping straight to it), whichever comes first.
const contactForm = document.getElementById("contact-form");
if (contactForm) {
  let loading = null; // import promise
  let ready = false;
  const loadContactForm = () => {
    if (loading) return loading;
    observer?.disconnect();
    contactForm.removeEventListener("focusin", loadContactForm);
    loading = import("./contact-form/contact-form.js")
      .then(() => (ready = true))
      .catch((error) => console.error("Contact form could not be loaded:", error));
    return loading;
  };
  // A submit before the module is ready must never fall back to the native
  // GET submit (it would put the visitor's data in the URL): hold it, load
  // the module, then submit again through its handler.
  contactForm.addEventListener("submit", (event) => {
    if (ready) return;
    event.preventDefault();
    loadContactForm().then(() => {
      if (ready) contactForm.requestSubmit();
    });
  });
  const observer = "IntersectionObserver" in window
    ? new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadContactForm();
      }, { rootMargin: "600px 0px" })
    : null;
  if (observer) observer.observe(contactForm);
  else loadContactForm();
  contactForm.addEventListener("focusin", loadContactForm);
}

// Easter egg (a console greeting): whenever the browser is idle
const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 2000));
idle(() => import("./ui/easter-egg.js"));

// Re-enable CSS transitions once everything (stylesheets, fonts, images) has
// loaded and been painted. See .no-transitions in styles/reset.css.
function enableTransitions() {
  requestAnimationFrame(() => {
    requestAnimationFrame(() => document.documentElement.classList.remove("no-transitions"));
  });
}
if (document.readyState === "complete") enableTransitions();
else window.addEventListener("load", enableTransitions, { once: true });
