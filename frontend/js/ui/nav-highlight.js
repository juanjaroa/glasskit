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

function setActive(id) {
  navLinks.forEach((link) => {
    if (link.getAttribute("href") === `#${id}`) {
      link.setAttribute("aria-current", "true");
    } else {
      link.removeAttribute("aria-current");
    }
  });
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

if (navLinks.length && sections.length && "IntersectionObserver" in window) {
  observe();
  mobileQuery.addEventListener("change", observe);
}
