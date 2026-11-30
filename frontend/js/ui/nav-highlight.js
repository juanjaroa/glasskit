// Highlights the header nav link of the section currently being read.
//
// Desktop (> 900px): the content scrolls inside main > .content-wrapper,
// so that element is the IntersectionObserver root.
// Mobile (<= 900px): the content uses the page scroll, so the root is the viewport.

const navLinks = [...document.querySelectorAll('.layout > header nav a[href^="#"]')];
const contentWrapper = document.querySelector("main > .content-wrapper");
const sections = contentWrapper
  ? [...contentWrapper.querySelectorAll(":scope > section[id]")]
  : [];
const mobileQuery = window.matchMedia("(max-width: 900px)");

// A thin horizontal band near the top third of the scroll area:
// the section crossing it is considered the current one.
const BAND = "-25% 0px -70% 0px";

let observer = null;

// The URL hash follows the current section (shareable, and a reload lands on
// the same section). replaceState: no history entries, no jump. Only after the
// visitor's first scroll, so the observer's initial callback can't wipe the
// hash the page was opened with. Never while a dialog is open (#kit is the
// visual kit's own hash, see modal.js).
let userScrolled = false;
const markScrolled = () => (userScrolled = true);
contentWrapper?.addEventListener("scroll", markScrolled, { once: true, passive: true });
window.addEventListener("scroll", markScrolled, { once: true, passive: true });

let lastId = null; // last section seen as current (also while a dialog was open)

function syncHash(id) {
  lastId = id;
  if (!userScrolled || location.hash === "#kit" || document.querySelector("dialog[open]")) return;
  const linked = navLinks.some((link) => link.getAttribute("href") === `#${id}`);
  const hash = linked ? `#${id}` : "";
  if (location.hash === hash) return;
  history.replaceState(history.state, "", hash || location.pathname + location.search);
}

function setActive(id) {
  navLinks.forEach((link) => {
    if (link.getAttribute("href") === `#${id}`) {
      link.setAttribute("aria-current", "location");
    } else {
      link.removeAttribute("aria-current");
    }
  });
  syncHash(id);
}

function handleIntersect(entries) {
  entries.forEach((entry) => {
    // Sections without a nav link (intro, style reference) clear the highlight
    if (entry.isIntersecting) setActive(entry.target.id);
  });
}

function observe() {
  observer?.disconnect();
  observer = new IntersectionObserver(handleIntersect, {
    // `document` (not null) = this document's own viewport, so rootMargin
    // always applies, even if the page is ever embedded in an iframe.
    root: mobileQuery.matches ? document : contentWrapper,
    rootMargin: BAND,
    threshold: 0,
  });
  sections.forEach((section) => observer.observe(section));
}

// Back at the very top (e.g. a jump that skips every section, or mobile,
// where the avatar card covers the band at scroll 0): nothing is current.
function onScroll() {
  const scroller = mobileQuery.matches ? document.scrollingElement : contentWrapper;
  if (scroller.scrollTop <= 0) setActive("intro");
}

if (navLinks.length && sections.length && "IntersectionObserver" in window) {
  observe();
  mobileQuery.addEventListener("change", observe);
  contentWrapper.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("scroll", onScroll, { passive: true });

  // Catch up with sections read while a dialog was open. "close" doesn't
  // bubble (capture phase); the visual kit's close goes back in history
  // first (modal.js), so its catch-up happens on the popstate that follows.
  const catchUp = () => lastId && syncHash(lastId);
  document.addEventListener("close", () => setTimeout(catchUp), true);
  window.addEventListener("popstate", catchUp);
}
