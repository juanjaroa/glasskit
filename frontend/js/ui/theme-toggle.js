// The initial class on <html> is set by the inline script in index.html's
// <head> (before first paint, no flash); this module syncs the switch with it
// and handles changes. Storage access is guarded (private mode / blocked).
const toggle = document.getElementById("theme-toggle");
const STORAGE_KEY = "theme";

// Tooltip (js/ui/tooltips.js) on the switch's label: names the action, i.e. the next theme
const tipHost = toggle.closest("[data-tooltip]");

function updateTip() {
  tipHost?.setAttribute("data-tooltip", toggle.checked ? "Cambiar a tema claro" : "Cambiar a tema oscuro");
}

function applyTheme() {
  document.documentElement.classList.toggle("dark", toggle.checked);
}

// The circular reveal (styles/theme-transition.css) is skipped with reduced motion
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

toggle.checked = document.documentElement.classList.contains("dark");
updateTip();

toggle.addEventListener("change", () => {
  updateTip();
  try {
    localStorage.setItem(STORAGE_KEY, toggle.checked ? "dark" : "light");
  } catch {
    /* storage unavailable: the choice lasts for this visit only */
  }
  if (!document.startViewTransition || reduceMotion.matches) {
    applyTheme();
  } else {
    document.startViewTransition(applyTheme);
  }
});
