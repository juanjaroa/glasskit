document.querySelectorAll("dialog").forEach((dialog) => {
  const openBtn = document.querySelector(`[data-modal-open="${dialog.id}"]`);
  const closeBtn = dialog.querySelector(".close-btn");
  const iframe = dialog.querySelector("iframe[data-src]");

  if (openBtn) {
    openBtn.addEventListener("click", (e) => {
      e.preventDefault();
      if (iframe && !iframe.src) {
        iframe.src = iframe.dataset.src;
      }
      dialog.showModal();
    });
  }

  if (closeBtn) {
    closeBtn.addEventListener("click", () => dialog.close());
  }

  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });
});
