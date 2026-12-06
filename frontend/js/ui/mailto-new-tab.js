// mailto: links always open in a new tab, so the portfolio is never replaced.
// Why JS: Firefox ignores target="_blank" on mailto: when the handler is a
// web service (e.g. Gmail set in Settings → Applications) and loads it in
// the current tab. window.open() does get a new tab there.
// - webmail handler: the compose screen loads in the new tab;
// - desktop app (Outlook, Mail): the app gets the address (browsers usually
//   close the empty tab themselves; if one stays, the visitor closes it).
// The tab is never closed from here (webmails can take a while to load).
// If the browser blocks it, the link's own target="_blank" applies.
// Delegated: also covers mailto links added later.

document.addEventListener("click", (event) => {
  const link = event.target.closest('a[href^="mailto:"]');
  if (!link || event.defaultPrevented || event.button !== 0) return;
  // modifier keys: let the browser do what the visitor asked for
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

  // No "noopener" feature: with it window.open always returns null and a
  // blocked tab couldn't be told apart (the link would then open twice).
  const tab = window.open(link.href, "_blank");
  if (!tab) return; // blocked: fall back to the link itself
  event.preventDefault();
  tab.opener = null; // same protection as rel="noopener"
});
