// Experimental custom cursor set (styles/cursors.css), opt-in from the info drawer.
// Preference persisted like the theme (theme-toggle.js).
const toggle = document.getElementById("cursor-toggle");
const STORAGE_KEY = "custom-cursors";
const CLASS_NAME = "custom-cursors";

function readPreference() {
  try {
    return localStorage.getItem(STORAGE_KEY) === "on";
  } catch {
    return false;
  }
}

function apply(enabled) {
  document.documentElement.classList.toggle(CLASS_NAME, enabled);
}

if (toggle) {
  toggle.checked = readPreference();
  apply(toggle.checked);

  toggle.addEventListener("change", () => {
    apply(toggle.checked);
    try {
      localStorage.setItem(STORAGE_KEY, toggle.checked ? "on" : "off");
    } catch {
      /* storage unavailable: the choice lasts for this visit only */
    }
  });
}
