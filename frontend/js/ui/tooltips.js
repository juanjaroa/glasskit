// Site-wide tooltips: one floating glass bubble (.tip) for every hint.
//
// A single element appended to <body> with position: fixed. Living outside
// main's scroll area, it can never create horizontal scroll, and it is
// clamped to the viewport so it is never cut off.
//
// Sources (first match wins):
// - Legend badge (.skill-legend > li): its visually hidden .tooltip text.
// - Technology tag (.tags li[data-level]): the name of its level.
// - [data-tooltip="text"]: that text.
// - [data-tooltip] (empty): the element's aria-label.
// - abbr[title]: its title (the native tooltip is suppressed while shown).
//
// Behaviour:
// - Mouse: shows on hover; the bubble itself can be hovered (WCAG 1.4.13).
// - Keyboard: shows while a target has :focus-visible.
// - Touch / click: tap toggles it on non-actionable targets (tags, legend,
//   abbr); tapping outside closes it. Links and buttons keep their action.
// - Esc closes it (WCAG 1.4.13). Scroll and resize close it too.
//
// Screen readers don't rely on this element (aria-hidden): every target
// must carry its meaning in the DOM. Icon-only controls use aria-label
// (and an empty data-tooltip to repeat it visually); legend badges use
// aria-describedby; technology tags expose their level through CSS alt
// text (layout.css); abbr keeps its title.

const PINNABLE = ".tags li[data-level], .skill-legend > li, abbr[title]";
const TARGETS = `${PINNABLE}, [data-tooltip]`;
const GAP = 8; // px between target and tooltip, and min distance to viewport edges
const HIDE_DELAY = 120; // ms grace to move the pointer from the target onto the tooltip

const tip = document.createElement("div");
tip.className = "tip";
tip.setAttribute("aria-hidden", "true");
document.body.append(tip);

const legend = document.querySelector(".skill-legend");

let current = null; // element the tooltip belongs to
let pinned = false; // opened by tap/click (stays until closed)
let hideTimer = 0;

function textFor(target) {
  // Legend badge: its full description
  const description = target.querySelector(".tooltip");
  if (description) return description.textContent.trim();

  // Technology tag: the name of its level, taken from the legend
  if (target.matches(".tags li[data-level]")) {
    const level = target.dataset.level;
    const badge = legend?.querySelector(`[data-level="${level}"] .level-badge`);
    return badge ? badge.textContent.trim() : "";
  }

  return (
    target.dataset.tooltip?.trim() ||
    target.getAttribute("aria-label")?.trim() ||
    target.getAttribute("title")?.trim() ||
    ""
  );
}

function position(target) {
  const box = target.getBoundingClientRect();
  const { width, height } = tip.getBoundingClientRect();

  // Prefer above the target; go below if there is no room
  let top = box.top - height - GAP;
  if (top < GAP) top = box.bottom + GAP;

  // Centered on the target, clamped inside the viewport
  const maxLeft = window.innerWidth - width - GAP;
  const left = Math.max(GAP, Math.min(box.left + (box.width - width) / 2, maxLeft));

  tip.style.top = `${Math.round(top)}px`;
  tip.style.left = `${Math.round(left)}px`;
}

// abbr[title]: move the title aside while ours is shown, so the browser
// doesn't paint its native tooltip on top. Restored on hide.
function muteTitle(target) {
  const title = target.getAttribute("title");
  if (title === null) return;
  target.dataset.tipTitle = title;
  target.removeAttribute("title");
}

function restoreTitle(target) {
  if (target?.dataset.tipTitle === undefined) return;
  target.setAttribute("title", target.dataset.tipTitle);
  delete target.dataset.tipTitle;
}

function show(target, { pin = false } = {}) {
  clearTimeout(hideTimer);
  const text = textFor(target);
  if (!text) return;
  if (current && current !== target) restoreTitle(current);
  current = target;
  pinned = pin;
  muteTitle(target);
  // Inside an open dialog (e.g. the visual kit) the tooltip must live in the
  // same top layer, or the dialog would paint over it
  const host = target.closest("dialog") || document.body;
  if (tip.parentElement !== host) host.append(tip);
  tip.textContent = text;
  tip.classList.add("is-visible");
  position(target);
}

function hide() {
  clearTimeout(hideTimer);
  restoreTitle(current);
  current = null;
  pinned = false;
  tip.classList.remove("is-visible");
}

function scheduleHide() {
  clearTimeout(hideTimer);
  hideTimer = setTimeout(hide, HIDE_DELAY);
}

const isInside = (el, node) => !!el && !!node && el.contains(node);

// ---------- Mouse hover (target and the tooltip itself) ----------
document.addEventListener("pointerover", (event) => {
  if (event.pointerType !== "mouse" || pinned) return;
  if (isInside(tip, event.target)) {
    clearTimeout(hideTimer);
    return;
  }
  const target = event.target.closest(TARGETS);
  if (!target) return;
  if (target === current) {
    clearTimeout(hideTimer);
    return;
  }
  show(target);
});

document.addEventListener("pointerout", (event) => {
  if (event.pointerType !== "mouse" || pinned || !current) return;
  if (!isInside(current, event.target) && !isInside(tip, event.target)) return;
  const to = event.relatedTarget;
  if (isInside(current, to) || isInside(tip, to)) return;
  scheduleHide();
});

// ---------- Keyboard focus ----------
document.addEventListener("focusin", (event) => {
  const target = event.target.closest(TARGETS);
  if (target && event.target.matches(":focus-visible")) show(target);
});

document.addEventListener("focusout", (event) => {
  if (!pinned && isInside(current, event.target)) hide();
});

// ---------- Tap / click toggles (non-actionable targets only) ----------
document.addEventListener("click", (event) => {
  const target = event.target.closest(PINNABLE);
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
// Esc with a tooltip open only dismisses the tooltip (WCAG 1.4.13): capture
// phase + preventDefault, so an open dialog (or the mobile menu) stays open.
// A second Esc then closes the dialog as usual.
document.addEventListener(
  "keydown",
  (event) => {
    if (event.key !== "Escape" || !current) return;
    event.preventDefault();
    event.stopPropagation();
    hide();
  },
  true,
);

// capture: also catches scrolling inside main's content wrapper
window.addEventListener("scroll", hide, { capture: true, passive: true });
window.addEventListener("resize", hide, { passive: true });
