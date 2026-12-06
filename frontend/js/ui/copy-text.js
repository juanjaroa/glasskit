// Copy buttons: [data-copy="text"] copies that text to the clipboard.
// Hidden in the HTML and revealed only where the Clipboard API exists
// (secure contexts), so there's never a button that can't work.
// Feedback like the kit's copy button (js/ui/kit.js): the label changes for
// a moment; aria-live on the button announces it to screen readers.

// in the page's language (lang="en" on /en/, set by the Worker)
const LABELS = {
  es: { idle: "Copiar", done: "¡Copiado!", failed: "No se pudo copiar" },
  en: { idle: "Copy", done: "Copied!", failed: "Couldn't copy" },
}[document.documentElement.lang === "en" ? "en" : "es"];
const RESET_MS = 2000;

if (navigator.clipboard) {
  document.querySelectorAll("[data-copy]").forEach((button) => (button.hidden = false));

  document.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-copy]");
    if (!button) return;
    try {
      await navigator.clipboard.writeText(button.dataset.copy);
      button.textContent = LABELS.done;
    } catch {
      button.textContent = LABELS.failed;
    }
    clearTimeout(button.copyTimer);
    button.copyTimer = setTimeout(() => (button.textContent = LABELS.idle), RESET_MS);
  });
}
