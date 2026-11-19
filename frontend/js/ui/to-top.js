// "Back to top" button: hidden while the intro is on screen, shown once the
// reader has scrolled past it.
//
// Desktop (> 900px): the content scrolls inside main > .content-wrapper.
// Mobile (<= 900px): the page scrolls (the intro sits below the avatar card).
// The link points to #intro so it still works without JS.

const button = document.querySelector(".to-top");
const wrapper = document.querySelector("main > .content-wrapper");
const intro = document.getElementById("intro");
const mobileQuery = window.matchMedia("(max-width: 900px)");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

let observer = null;

function observe() {
  observer?.disconnect();
  observer = new IntersectionObserver(
    ([entry]) => button.classList.toggle("is-visible", !entry.isIntersecting),
    { root: mobileQuery.matches ? document : wrapper, threshold: 0 },
  );
  observer.observe(intro);
}

function goToTop(event) {
  event.preventDefault();
  const scroller = mobileQuery.matches ? window : wrapper;
  scroller.scrollTo({ top: 0, behavior: reducedMotion.matches ? "auto" : "smooth" });

  // Keyboard users: the button hides on arrival, so hand focus to the intro
  intro.setAttribute("tabindex", "-1");
  intro.focus({ preventScroll: true });
}

if (button && wrapper && intro && "IntersectionObserver" in window) {
  observe();
  mobileQuery.addEventListener("change", observe);
  button.addEventListener("click", goToTop);
}
