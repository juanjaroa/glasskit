// Bottom sheets (narrow screens): drag the handle down to close.
// The CV popup and the drawers become bottom sheets at <= 600px (their CSS);
// each one has a <span class="sheet-handle"> at the top (styled in popup.css).
// The drag only starts on the handle, so it never competes with the sheet's
// own scroll or with the experience drawer's horizontal swipe.
// Keyboard and screen readers keep Esc and the close button.

const sheetQuery = window.matchMedia("(max-width: 600px)");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

// Past this share of the sheet's height, or flicked faster than this, it closes
const CLOSE_RATIO = 0.25;
const CLOSE_SPEED = 0.6; // px per ms

function reset(dialog) {
  dialog.style.translate = "";
  dialog.style.transition = "";
}

document.querySelectorAll("dialog > .sheet-handle").forEach((handle) => {
  const dialog = handle.parentElement;
  let drag = null;

  handle.addEventListener("pointerdown", (event) => {
    if (!sheetQuery.matches || event.button !== 0) return;
    handle.setPointerCapture(event.pointerId);
    drag = { y: event.clientY, t: event.timeStamp, dy: 0, speed: 0 };
    dialog.style.transition = "none";
  });

  handle.addEventListener("pointermove", (event) => {
    if (!drag) return;
    const dy = Math.max(0, event.clientY - drag.y); // only downwards
    const dt = event.timeStamp - drag.t;
    if (dt > 0) drag.speed = (dy - drag.dy) / dt;
    drag.dy = dy;
    drag.t = event.timeStamp;
    dialog.style.translate = `0 ${dy}px`;
  });

  const end = (event) => {
    if (!drag) return;
    const { dy } = drag;
    // a pause before letting go is not a flick
    const speed = event.timeStamp - drag.t > 100 ? 0 : drag.speed;
    drag = null;
    if (dy > dialog.offsetHeight * CLOSE_RATIO || speed > CLOSE_SPEED) {
      dialog.close(); // "close" below clears the inline styles
      return;
    }
    // not far enough: back into place
    dialog.style.transition = reducedMotion.matches ? "none" : "translate 0.2s ease-out";
    dialog.style.translate = "";
  };
  handle.addEventListener("pointerup", end);
  handle.addEventListener("pointercancel", end);

  dialog.addEventListener("close", () => {
    drag = null;
    reset(dialog);
  });
});
