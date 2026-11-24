// Loads the visual kit (#kit-dialog) on demand: its markup (partials/kit.html),
// styles (styles/kit.css) and behavior (kit.js) are ~140 KB that most visits
// never use, so they stay out of the initial page load.
// Called by modal.js on first open (and on hover/focus of the opener as a prefetch).

export const KIT_ID = "kit-dialog";

// Extensionless on purpose: Workers Assets redirects "/x.html" → "/x" (307),
// which would cost an extra round trip. The file is partials/kit.html.
const HTML_URL = new URL("../../partials/kit", import.meta.url);
const CSS_URL = new URL("../../styles/kit.css", import.meta.url);

let pending = null;

function loadStyles() {
  return new Promise((resolve, reject) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = CSS_URL;
    link.onload = resolve;
    link.onerror = () => {
      link.remove();
      reject(new Error("kit.css failed to load"));
    };
    // Same cascade position it had as a static <link> (after info-drawer.css,
    // before toggle/form/theme), so later sheets still win where they did
    const anchor = document.querySelector('link[href$="info-drawer.css"]');
    if (anchor) anchor.after(link);
    else document.head.append(link);
  });
}

async function loadMarkup() {
  const response = await fetch(HTML_URL);
  if (!response.ok) throw new Error(`HTTP error: ${response.status}`);
  return response.text();
}

export function loadKit() {
  pending ??= Promise.all([loadMarkup(), import("./kit.js"), loadStyles()])
    .then(([html, { initKit }]) => {
      // trusted, same-origin markup
      const template = document.createElement("template");
      template.innerHTML = html;
      const dialog = template.content.getElementById(KIT_ID);
      document.body.append(dialog);
      initKit(dialog);
      return dialog;
    })
    .catch((error) => {
      pending = null; // allow a retry on the next click
      throw error;
    });
  return pending;
}
