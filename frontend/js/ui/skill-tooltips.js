// Skill level tooltips (technology tags + legend badges).
//
// A single floating tooltip appended to <body> with position: fixed.
// Living outside main's scroll area, it can never create horizontal
// scroll, and it is clamped to the viewport so it is never cut off.
//
// - Mouse: shows on hover.
// - Keyboard: shows while a legend badge has focus.
// - Touch / click: tap toggles it; tapping outside closes it.
// - Esc closes it (WCAG 1.4.13). Scroll and resize close it too.
//
// Screen readers don't rely on this element (aria-hidden): legend badges
// reference their visually hidden description via aria-describedby, and
// technology tags expose their level through CSS alt text (layout.css).

const TARGETS = ".tags li[data-level], .skill-legend > li";
const GAP = 8; // px between badge and tooltip, and min distance to viewport edges

const tip = document.createElement("div");
tip.className = "skill-tip";
tip.setAttribute("aria-hidden", "true");
document.body.append(tip);

const legend = document.querySelector(".skill-legend");

let current = null; // element the tooltip belongs to
let pinned = false; // opened by tap/click (stays until closed)

function textFor(target) {
  // Legend badge: its full description
  const description = target.querySelector(".tooltip");
  if (description) return description.textContent.trim();

  // Technology tag: the name of its level, taken from the legend
  const level = target.dataset.level;
  const badge = legend?.querySelector(`[data-level="${level}"] .level-badge`);
  return badge ? badge.textContent.trim() : "";
}

function position(target) {
  const badge = target.getBoundingClientRect();
  const { width, height } = tip.getBoundingClientRect();

  // Prefer above the badge; go below if there is no room
  let top = badge.top - height - GAP;
  if (top < GAP) top = badge.bottom + GAP;

  // Align with the badge's left edge, clamped inside the viewport
  const maxLeft = window.innerWidth - width - GAP;
  const left = Math.max(GAP, Math.min(badge.left, maxLeft));

  tip.style.top = `${Math.round(top)}px`;
  tip.style.left = `${Math.round(left)}px`;
}

function show(target, { pin = false } = {}) {
  const text = textFor(target);
  if (!text) return;
  current = target;
  pinned = pin;
  // Inside an open dialog (e.g. the visual kit) the tooltip must live in the
  // same top layer, or the dialog would paint over it
  const host = target.closest("dialog") || document.body;
  if (tip.parentElement !== host) host.append(tip);
  tip.textContent = text;
  tip.classList.add("is-visible");
  position(target);
}

function hide() {
  current = null;
  pinned = false;
  tip.classList.remove("is-visible");
}

const isInside = (el, node) => !!node && el.contains(node);

// ---------- Mouse hover ----------
document.addEventListener("pointerover", (event) => {
  if (event.pointerType !== "mouse") return;
  const target = event.target.closest(TARGETS);
  if (!target || pinned || target === current) return;
  if (isInside(target, event.relatedTarget)) return; // moving within the badge
  show(target);
});

document.addEventListener("pointerout", (event) => {
  if (event.pointerType !== "mouse" || pinned || !current) return;
  if (!current.contains(event.target)) return;
  if (isInside(current, event.relatedTarget)) return;
  hide();
});

// ---------- Keyboard focus (legend badges are buttons) ----------
document.addEventListener("focusin", (event) => {
  const target = event.target.closest(TARGETS);
  if (target && event.target.matches(":focus-visible")) show(target);
});

document.addEventListener("focusout", (event) => {
  if (!pinned && current && current.contains(event.target)) hide();
});

// ---------- Tap / click toggles ----------
document.addEventListener("click", (event) => {
  const target = event.target.closest(TARGETS);
  if (!target) {
    hide();
    return;
  }
  if (target === current && pinned) {
    hide();
  } else {
    show(target, { pin: true });
  }
});

// ---------- Esc, scroll, resize close it ----------
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") hide();
});

// capture: also catches scrolling inside main's content wrapper
window.addEventListener("scroll", hide, { capture: true, passive: true });
window.addEventListener("resize", hide, { passive: true });
