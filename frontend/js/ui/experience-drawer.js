// Experience drawer: shows the extended content of a timeline item.
// The content lives in each .timeline__item (single source); this script
// copies it into the shared <dialog id="exp-drawer">.
// Closing (button, backdrop click, Esc) is handled by modal.js / the browser.

const drawer = document.getElementById("exp-drawer");
// The page's language (the Worker sets lang="en" on /en/)
const OF = document.documentElement.lang === "en" ? "of" : "de";
const items = [...document.querySelectorAll(".timeline__item")].filter((item) =>
  item.querySelector(".timeline__more")
);

if (drawer && items.length) {
  const inner = drawer.querySelector(".exp-drawer__inner");
  const period = drawer.querySelector(".exp-drawer__period");
  const org = drawer.querySelector(".exp-drawer__org");
  const role = drawer.querySelector(".exp-drawer__role");
  const body = drawer.querySelector(".exp-drawer__body");
  const count = drawer.querySelector(".exp-drawer__count");
  const [prevBtn, nextBtn] = drawer.querySelectorAll(".exp-drawer__step");

  let current = 0;
  let opened = 0;

  // Copies the child nodes of `from` into `to` (static, trusted markup)
  const copy = (from, to) => {
    to.replaceChildren(...[...(from?.childNodes ?? [])].map((n) => n.cloneNode(true)));
  };

  const render = (index) => {
    current = index;
    const item = items[index];

    copy(item.querySelector(".timeline__period"), period);
    copy(item.querySelector(".timeline__org"), org);
    copy(item.querySelector(".timeline__role"), role);

    // full text lives in .timeline__more (the timeline only shows a short summary)
    const paragraphs = [...item.querySelector(".timeline__more").children];
    body.replaceChildren(...paragraphs.map((n) => n.cloneNode(true)));

    // visual "1 / 6"; screen readers (aria-live) hear "1 de 6" / "1 of 6", not "1 slash 6"
    const visual = document.createElement("span");
    visual.setAttribute("aria-hidden", "true");
    visual.textContent = `${index + 1} / ${items.length}`;
    const spoken = document.createElement("span");
    spoken.className = "visually-hidden";
    spoken.textContent = `${index + 1} ${OF} ${items.length}`;
    count.replaceChildren(visual, spoken);
    prevBtn.disabled = index === 0;
    nextBtn.disabled = index === items.length - 1;
    inner.scrollTop = 0;
  };

  items.forEach((item, index) => {
    const btn = item.querySelector(".exp-more");
    if (!btn) return;
    const name = item.querySelector(".timeline__org")?.textContent.trim();
    if (name) btn.setAttribute("aria-label", `${btn.textContent.trim()}: ${name}`);

    btn.addEventListener("click", () => {
      opened = index;
      render(index);
      drawer.showModal();
    });
  });

  // Moves to the previous (-1) / next (1) item; false at either end
  const step = (delta) => {
    const next = current + delta;
    if (next < 0 || next >= items.length) return false;
    render(next);
    // keep focus inside the drawer when the focused button becomes disabled
    if (document.activeElement?.disabled) (prevBtn.disabled ? nextBtn : prevBtn).focus();
    return true;
  };

  [prevBtn, nextBtn].forEach((btn) => {
    btn.addEventListener("click", () => step(Number(btn.dataset.step)));
  });

  // Keyboard: ← / → browse, like the buttons
  drawer.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const delta = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (delta && step(delta)) event.preventDefault();
  });

  // Touch: a clearly horizontal swipe browses (vertical scroll stays native)
  let swipe = null;
  inner.addEventListener("pointerdown", (event) => {
    swipe = event.pointerType === "touch" ? { x: event.clientX, y: event.clientY } : null;
  }, { passive: true });
  inner.addEventListener("pointerup", (event) => {
    if (!swipe) return;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
  });
  // the browser took over the gesture (vertical scroll): not a swipe
  inner.addEventListener("pointercancel", () => (swipe = null));

  // After browsing with prev/next, return focus to the item last shown
  // (the browser would otherwise go back to the button that opened it)
  drawer.addEventListener("close", () => {
    if (current !== opened) items[current].querySelector(".exp-more")?.focus();
  });
}
