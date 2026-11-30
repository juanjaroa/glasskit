// Pauses endless CSS animations while their element is off screen: the
// avatar card's hue shift (.glass-intense, styles/theme.css), the locked
// project slots and the current experience dot (styles/layout.css). Toggles
// .is-offscreen; the CSS sets animation-play-state: paused for it. Elements
// inside main's scroll area are clipped by it, so the viewport root works on
// desktop and mobile. (Hidden tabs are already throttled by the browser.)

const targets = document.querySelectorAll(
  ".glass-intense, .project[data-status=\"en-desarrollo\"], .timeline__item[data-type=\"exploration\"]"
);

if (targets.length && "IntersectionObserver" in window) {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      entry.target.classList.toggle("is-offscreen", !entry.isIntersecting);
    });
  });
  targets.forEach((target) => observer.observe(target));
}
