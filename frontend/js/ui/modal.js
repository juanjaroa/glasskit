document.querySelectorAll("dialog").forEach((dialog) => {
  // A dialog can have several openers (e.g. the visual kit re-opens the
  // popups and drawers it documents)
  const openBtns = document.querySelectorAll(`[data-modal-open="${dialog.id}"]`);
  // direct child (or the CV modal header): demo close buttons inside the visual kit don't count
  const closeBtn = dialog.querySelector(":scope > .close-btn, .modal-header > .close-btn");
  const iframe = dialog.querySelector("iframe[data-src]");

  openBtns.forEach((openBtn) => {
    openBtn.addEventListener("click", (e) => {
      e.preventDefault();
      if (iframe && !iframe.src) {
        iframe.src = iframe.dataset.src;
      }
      // already open (e.g. under the visual kit): reopen so it lands on top
      if (dialog.open) dialog.close();
      dialog.showModal();
    });
  });

  if (closeBtn) {
    closeBtn.addEventListener("click", () => dialog.close());
  }

  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });
});
