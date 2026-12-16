// Language switch (header): a single link that always points to the other
// language ("/en/" on the Spanish page, "/" on the English one; the Worker
// swaps href, hreflang, tooltip and hidden texts on /en/), so a click anywhere
// on it (even on the current label) switches.
//
// A plain click saves the choice in the "lang" cookie (the home page then stops
// guessing from the browser language, worker/src/index.js), plays the label
// swap and navigates when it ends. Modified clicks (new tab, etc.) are left to
// the browser and save nothing.
//
// The other page is usually ready before the click: it's prerendered on hover
// (speculation rules in index.html), and the navigation ends with a short
// crossfade (@view-transition in styles.css). The new page arrives with the
// labels in the same place the swap leaves them, so the header doesn't jump.
//
// The current label comes first through CSS "order" (DOM order is fixed, so
// focus is never lost). The swap is animated with FLIP (measure → change →
// animate from the old position) using the Web Animations API instead of a
// View Transition, so the theme toggle's root transition
// (styles/theme-transition.css) isn't triggered. The labels trade places
// along a small arc (one over, one under), and the size change between
// current and other is part of the same motion.

const link = document.querySelector("a.lang-switch[href]");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const DURATION = 750; // ms
const EASING = "cubic-bezier(0.2, 0.8, 0.2, 1)"; // same as the mobile nav entrance
const ARC = 6; // px: vertical lift of each label at the middle of the swap
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // one year, in seconds

const labels = link ? [...link.querySelectorAll(".lang-switch__label")] : [];
const initialCurrent = labels.find((label) => label.hasAttribute("data-current"));

function saveChoice(lang) {
  document.cookie = `lang=${lang}; path=/; max-age=${COOKIE_MAX_AGE}; SameSite=Lax`;
}

// Swaps the labels with the FLIP animation; resolves when it ends
function playSwap() {
  const next = labels.find((label) => !label.hasAttribute("data-current"));
  if (!next) return Promise.resolve();
  const first = new Map(labels.map((label) => [label, label.getBoundingClientRect()]));
  const firstColor = new Map(labels.map((label) => [label, getComputedStyle(label).color]));

  // The CSS color transition (hover) would override the color animation below
  // (transitions win in the cascade): off during the swap
  if (!reduceMotion.matches) labels.forEach((label) => (label.style.transition = "none"));

  labels.forEach((label) => label.toggleAttribute("data-current", label === next));

  if (reduceMotion.matches) return Promise.resolve();

  const animations = labels.flatMap((label) => {
    const from = first.get(label);
    const to = label.getBoundingClientRect();
    const dx = from.left - to.left;
    const scale = from.width / to.width;
    const lift = label === next ? -ARC : ARC;
    return [
      label.animate(
        [
          { transform: `translate(${dx}px, 0) scale(${scale})` },
          { transform: `translate(${dx / 2}px, ${lift}px) scale(${(scale + 1) / 2})` },
          { transform: "none" },
        ],
        { duration: DURATION, easing: EASING }, // transform-origin: left bottom (styles.css)
      ),
      // Color travels with the label: the outgoing one fades from the accent to
      // the muted tone (the "other" label's base look, never dimmer), the
      // incoming one brightens the opposite way
      label.animate([{ color: firstColor.get(label) }, { color: getComputedStyle(label).color }], {
        duration: DURATION,
        easing: EASING,
      }),
    ];
  });
  return Promise.allSettled(animations.map((animation) => animation.finished));
}

link?.addEventListener("click", (event) => {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  saveChoice(link.hreflang);
  // The pointer is still over the switch: without this, the hover highlight
  // would keep the outgoing label lit and hide its fade (styles.css)
  link.setAttribute("data-just-switched", "");
  playSwap().then(() => location.assign(link.href));
});

link?.addEventListener("pointerleave", () => link.removeAttribute("data-just-switched"));

// Back button after switching: the page may come back from the back/forward
// cache with the labels already swapped. Put them as they were.
window.addEventListener("pageshow", (event) => {
  if (!event.persisted || !initialCurrent) return;
  labels.forEach((label) => {
    label.toggleAttribute("data-current", label === initialCurrent);
    label.style.transition = "";
  });
  link.removeAttribute("data-just-switched");
});
