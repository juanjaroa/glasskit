// Hero typed line: types and deletes phrases after a fixed prefix ("Con …").
// The line is aria-hidden; screen readers read a static sentence instead.
// Pauses when the intro is off screen or the tab is hidden.
// With prefers-reduced-motion it does nothing (first phrase stays).

const line = document.querySelector(".hero__typed-line");
const text = line?.querySelector(".hero__typed-text");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let phrases = [];
try {
  phrases = JSON.parse(line?.dataset.phrases ?? "[]");
} catch {
  phrases = [];
}

if (line && text && phrases.length > 1 && !reduceMotion) {
  const TYPE_MS = 55;
  const DELETE_MS = 30;
  const HOLD_MS = 2200;
  const GAP_MS = 400;
  const START_MS = 2500; // first phrase stays still a bit longer on load

  let index = 0;          // current phrase
  let shown = phrases[0]; // text currently on screen
  let deleting = true;    // the first phrase is already typed
  let timer = null;
  let inView = true;

  const schedule = (fn, ms) => {
    timer = setTimeout(fn, ms);
  };

  const step = () => {
    timer = null;
    if (!inView || document.hidden) return; // resumed by resume()

    const target = phrases[index];

    if (deleting) {
      line.classList.add("is-typing");
      shown = shown.slice(0, -1);
      text.textContent = shown;
      if (shown.length) return schedule(step, DELETE_MS);
      deleting = false;
      index = (index + 1) % phrases.length;
      line.classList.remove("is-typing");
      return schedule(step, GAP_MS);
    }

    line.classList.add("is-typing");
    shown = target.slice(0, shown.length + 1);
    text.textContent = shown;
    if (shown.length < target.length) {
      return schedule(step, TYPE_MS + Math.random() * 40);
    }
    deleting = true;
    line.classList.remove("is-typing");
    schedule(step, HOLD_MS);
  };

  const resume = () => {
    if (!timer && inView && !document.hidden) schedule(step, GAP_MS);
  };

  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    resume();
  }).observe(line);

  document.addEventListener("visibilitychange", resume);

  schedule(step, START_MS);
}
