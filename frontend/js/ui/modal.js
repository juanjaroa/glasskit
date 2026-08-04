document.querySelectorAll("dialog").forEach((dialog) => {
  const openBtn = document.querySelector(`[data-modal-open="${dialog.id}"]`);
  const closeBtn = dialog.querySelector(".close-btn");

  if (openBtn) {
    openBtn.addEventListener("click", () => dialog.showModal());
  }

  if (closeBtn) {
    closeBtn.addEventListener("click", () => dialog.close());
  }

  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });
});
