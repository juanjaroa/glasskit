// Content-aware edge fades for main's scroll area (desktop only).
//
// .content-wrapper fades its content out over the top and bottom edges
// (mask in layout.css, zone height = --fade-size). Full-bleed blocks marked
// [data-edge-flush] (e.g. the Projects band) must always look clean, never
// faded: as soon as such a block TOUCHES an edge's fade zone (any overlap),
// that edge's fade is turned off; when it no longer overlaps the zone, the
// fade comes back. Both transitions are animated in CSS.
//
//   top fade off    → block.top < zoneBottom (area.top + zone) && block.bottom > area.top
//   bottom fade off → block.bottom > zoneTop (area.bottom - zone) && block.top < area.bottom
//
// Trade-off: while the block's edge crosses a zone, the content right next
// to it passes that zone without a fade. Keeping the block clean wins.
//
// Scroll + requestAnimationFrame: one measurement per frame (2 rects per
// block), cheap and exact.

const wrapper = document.querySelector("main > .content-wrapper");
const desktop = window.matchMedia("(min-width: 901px)");

let frame = 0;

function setFade(edge, on) {
  const attr = `data-fade-${edge}`;
  if (on) {
    wrapper.removeAttribute(attr);
  } else if (wrapper.getAttribute(attr) !== "off") {
    wrapper.setAttribute(attr, "off");
  }
}

function measure() {
  frame = 0;

  // Mobile: no mask (page scroll), nothing to manage
  if (!desktop.matches) {
    setFade("top", true);
    setFade("bottom", true);
    return;
  }

  const area = wrapper.getBoundingClientRect();
  // Fade zone height, resolved in px (--fade-size is registered as <length>)
  const zone = parseFloat(getComputedStyle(wrapper).getPropertyValue("--fade-size")) || 0;

  let topTouched = false;
  let bottomTouched = false;

  wrapper.querySelectorAll("[data-edge-flush]").forEach((block) => {
    const rect = block.getBoundingClientRect();
    if (rect.top < area.top + zone && rect.bottom > area.top) topTouched = true;
    if (rect.bottom > area.bottom - zone && rect.top < area.bottom) bottomTouched = true;
  });

  setFade("top", !topTouched);
  setFade("bottom", !bottomTouched);
}

function schedule() {
  if (!frame) frame = requestAnimationFrame(measure);
}

// Expose the real scrollbar width as a CSS variable. The mask uses it to
// keep the scrollbar lane (and only that lane) unfaded. Varies by
// browser/OS; 0 with overlay scrollbars. Set on the root so the wrapper
// inherits it and the back-to-top button (outside main) can avoid it too.
function syncScrollbarWidth() {
  document.documentElement.style.setProperty("--scrollbar-w", `${wrapper.offsetWidth - wrapper.clientWidth}px`);
}

if (wrapper) {
  syncScrollbarWidth();
  window.addEventListener("resize", syncScrollbarWidth, { passive: true });
  wrapper.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule, { passive: true });
  desktop.addEventListener("change", schedule);
  measure();
}
