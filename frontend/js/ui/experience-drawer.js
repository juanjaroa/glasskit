// Experience drawer: shows the extended content of a timeline item.
// The content lives in each .timeline__item (single source); this script
// copies it into the shared <dialog id="exp-drawer">.
// Closing (button, backdrop click, Esc) is handled by modal.js / the browser.

const drawer = document.getElementById("exp-drawer");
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

    count.textContent = `${index + 1} / ${items.length}`;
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

  [prevBtn, nextBtn].forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = current + Number(btn.dataset.step);
      if (next >= 0 && next < items.length) render(next);
      // keep focus inside the drawer when a button becomes disabled
      if (btn.disabled) (btn === prevBtn ? nextBtn : prevBtn).focus();
    });
  });

  // After browsing with prev/next, return focus to the item last shown
  // (the browser would otherwise go back to the button that opened it)
  drawer.addEventListener("close", () => {
    if (current !== opened) items[current].querySelector(".exp-more")?.focus();
  });
}
