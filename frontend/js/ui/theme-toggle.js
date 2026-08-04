const toggle = document.getElementById("theme-toggle");
const STORAGE_KEY = "theme";

function getPreferredTheme() {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === "dark" || stored === "light") return stored;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyTheme() {
  document.documentElement.classList.toggle("dark", toggle.checked);
}

function animateGlass() {
  document.querySelectorAll(".glass").forEach((el) => {
    el.classList.remove("jump");
    void el.offsetWidth;
    el.classList.add("jump");
  });
}

const preferred = getPreferredTheme();
toggle.checked = preferred === "dark";
applyTheme();

toggle.addEventListener("change", () => {
  localStorage.setItem(STORAGE_KEY, toggle.checked ? "dark" : "light");
  const run = () => {
    applyTheme();
    animateGlass();
  };
  if (!document.startViewTransition) {
    run();
  } else {
    document.startViewTransition(run);
  }
});
