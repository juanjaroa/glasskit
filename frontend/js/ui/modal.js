// Opens and closes every <dialog> through event delegation, so openers added
// later (e.g. inside the visual kit, loaded on demand) work too.
// - [data-modal-open="id"] opens a dialog (several openers per dialog are fine)
// - a direct .close-btn child closes it; demo close buttons nested deeper
//   inside the visual kit don't count
// - clicking the backdrop closes it
// The visual kit (#kit-dialog) is not in the page: it is fetched on first use.
// It is mirrored in the URL as "#kit": the link /#kit opens it (shareable) and
// the browser's back button closes it, without leaving the page.
import { loadKit, KIT_ID } from "./kit-loader.js";

const KIT_HASH = "#kit";

async function open(id, opener) {
  let dialog = document.getElementById(id);

  if (!dialog && id === KIT_ID) {
    opener?.setAttribute("aria-busy", "true");
    try {
      dialog = await loadKit();
    } catch (error) {
      console.error("Visual kit could not be loaded:", error);
      return;
    } finally {
      opener?.removeAttribute("aria-busy");
    }
  }
  if (!dialog) return;

  const iframe = dialog.querySelector("iframe[data-src]");
  if (iframe && !iframe.src) iframe.src = iframe.dataset.src;

  // already open (e.g. under the visual kit): reopen so it lands on top
  if (dialog.open) dialog.close();
  dialog.showModal();

  // pushState: one history entry for "back" to undo, and no jump (unlike location.hash)
  if (id === KIT_ID && location.hash !== KIT_HASH) history.pushState({ kit: true }, "", KIT_HASH);
}

document.addEventListener("click", (event) => {
  const opener = event.target.closest("[data-modal-open]");
  if (opener) {
    event.preventDefault();
    open(opener.dataset.modalOpen, opener);
    return;
  }

  const closeBtn = event.target.closest(".close-btn");
  if (closeBtn && closeBtn.matches("dialog > .close-btn")) {
    closeBtn.closest("dialog").close();
    return;
  }

  // Backdrop: a click whose target is the dialog itself can also land on its
  // own padding, so only close when it falls outside the dialog's box.
  // (Keyboard "clicks" have no coordinates: 0,0 is ignored.)
  if (event.target instanceof HTMLDialogElement && (event.clientX || event.clientY)) {
    const box = event.target.getBoundingClientRect();
    const outside =
      event.clientX < box.left || event.clientX > box.right ||
      event.clientY < box.top || event.clientY > box.bottom;
    if (outside) event.target.close();
  }
});

// Start fetching the kit / the CV as soon as the visitor shows intent.
// The CV is prefetched into the HTTP cache, which the iframe then reuses.
let cvPrefetched = false;
const prefetch = (event) => {
  if (event.target.closest?.(`[data-modal-open="${KIT_ID}"]`)) loadKit().catch(() => {});
  if (!cvPrefetched && event.target.closest?.('[data-modal-open="modal"]')) {
    cvPrefetched = true;
    const link = document.createElement("link");
    link.rel = "prefetch";
    link.href = "/api/cv";
    document.head.append(link);
  }
};
document.addEventListener("pointerover", prefetch, { passive: true });
document.addEventListener("focusin", prefetch);

/* ---------- "#kit" in the URL ---------- */

// Kit closed in any way (Esc, close button, backdrop): drop "#kit".
// "close" doesn't bubble, so it is caught in the capture phase.
document.addEventListener(
  "close",
  (event) => {
    if (event.target.id !== KIT_ID || location.hash !== KIT_HASH) return;
    // Our own entry: undo it, so "back" doesn't reopen the kit.
    // Arrived through the /#kit link: just clean the URL, so "back" doesn't leave the site.
    if (history.state?.kit) history.back();
    else history.replaceState(history.state, "", location.pathname + location.search);
  },
  true,
);

// Back / forward (or a hand-edited hash) opens or closes the kit to match the URL
function syncKitWithUrl() {
  const dialog = document.getElementById(KIT_ID);
  const wanted = location.hash === KIT_HASH;
  if (wanted && !dialog?.open) open(KIT_ID);
  else if (!wanted && dialog?.open) dialog.close();
}
window.addEventListener("popstate", syncKitWithUrl);
syncKitWithUrl();
