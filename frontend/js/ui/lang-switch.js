// Language switch (header): a single link that always points to the other
// language, so a click anywhere on it (even on the current label) switches.
//
// TEST: there is no English content yet, so a click doesn't navigate: it
// only makes the other language current and updates the link to point back.
//
// The current label comes first through CSS "order" (DOM order is fixed, so
// focus is never lost). The swap is animated with FLIP (measure → change →
// animate from the old position) using the Web Animations API instead of a
// View Transition, so the theme toggle's root transition
// (styles/theme-transition.css) isn't triggered. The labels trade places
// along a small arc (one over, one under), and the size change between
// current and other is part of the same motion.

// [href]: a link without href is the disabled switch (no English version yet,
// index.html): nothing is attached and every listener below is a no-op
const link = document.querySelector("a.lang-switch[href]");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

// current: hidden text for screen readers (the visible labels are aria-hidden),
// in .lang-switch__current / .lang-switch__invite, each with its own lang
// invite: tooltip + hidden text for switching to it, in its own language
const TEXTS = {
  es: { current: "Español (actual)", invite: "Ver en español" },
  en: { current: "English (current)", invite: "View in English" },
};

const DURATION = 750; // ms
const EASING = "cubic-bezier(0.2, 0.8, 0.2, 1)"; // same as the mobile nav entrance
const ARC = 6; // px: vertical lift of each label at the middle of the swap

function toggleLanguage() {
  const labels = [...link.querySelectorAll(".lang-switch__label")];
  const next = labels.find((label) => !label.hasAttribute("data-current"));
  if (!next) return;
  const first = new Map(labels.map((label) => [label, label.getBoundingClientRect()]));
  const firstColor = new Map(labels.map((label) => [label, getComputedStyle(label).color]));

  // The CSS color transition (hover) would override the color animation below
  // (transitions win in the cascade): off during the swap, restored at the end
  if (!reduceMotion.matches) labels.forEach((label) => (label.style.transition = "none"));

  // The chosen language becomes current; the link now points to the other one
  labels.forEach((label) => label.toggleAttribute("data-current", label === next));
  const current = next.dataset.lang;
  const other = labels.find((label) => label !== next).dataset.lang;
  link.href = `?lang=${other}`;
  link.hreflang = other;
  link.dataset.tooltip = TEXTS[other].invite;
  // hidden text: each part tagged with its own language (screen reader voice)
  const currentText = link.querySelector(".lang-switch__current");
  const inviteText = link.querySelector(".lang-switch__invite");
  if (currentText) {
    currentText.lang = current;
    currentText.textContent = `${TEXTS[current].current}.`;
  }
  if (inviteText) {
    inviteText.lang = other;
    inviteText.textContent = TEXTS[other].invite;
  }

  if (reduceMotion.matches) return;

  labels.forEach((label) => {
    const from = first.get(label);
    const to = label.getBoundingClientRect();
    const dx = from.left - to.left;
    const scale = from.width / to.width;
    const lift = label === next ? -ARC : ARC;
    label.animate(
      [
        { transform: `translate(${dx}px, 0) scale(${scale})` },
        { transform: `translate(${dx / 2}px, ${lift}px) scale(${(scale + 1) / 2})` },
        { transform: "none" },
      ],
      { duration: DURATION, easing: EASING }, // transform-origin: left bottom (styles.css)
    );
    // Color travels with the label: the outgoing one fades from the accent to
    // the muted tone (the "other" label's base look, never dimmer), the
    // incoming one brightens the opposite way
    const color = label.animate(
      [{ color: firstColor.get(label) }, { color: getComputedStyle(label).color }],
      { duration: DURATION, easing: EASING },
    );
    const restore = () => (label.style.transition = "");
    color.finished.then(restore, restore);
  });
}

link?.addEventListener("click", (event) => {
  event.preventDefault();
  // The pointer is still over the switch: without this, the hover highlight
  // would keep the outgoing label lit and hide its fade (styles.css)
  link.setAttribute("data-just-switched", "");
  toggleLanguage();
});

link?.addEventListener("pointerleave", () => link.removeAttribute("data-just-switched"));
