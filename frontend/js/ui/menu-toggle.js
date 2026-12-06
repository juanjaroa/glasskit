const menuToggle = document.getElementById("menu-toggle");
const menuIcon = menuToggle.querySelector("i");
const header = document.querySelector("header");
const navLinks = document.querySelectorAll("nav a");
const themeToggle = document.getElementById("theme-toggle");

// in the page's language (lang="en" on /en/, set by the Worker)
const LABELS = {
  es: { open: "Abrir menú", close: "Cerrar menú" },
  en: { open: "Open menu", close: "Close menu" },
}[document.documentElement.lang === "en" ? "en" : "es"];

function setMenu(open) {
  header.classList.toggle("menu-open", open);
  menuToggle.setAttribute("aria-expanded", String(open));
  menuToggle.setAttribute("aria-label", open ? LABELS.close : LABELS.open);
  menuIcon.classList.toggle("icon-bars", !open);
  menuIcon.classList.toggle("icon-xmark", open);
}

const closeMenu = () => setMenu(false);

menuToggle.addEventListener("click", () => {
  setMenu(!header.classList.contains("menu-open"));
});

navLinks.forEach(link => {
  link.addEventListener("click", closeMenu);
});

themeToggle.addEventListener("change", closeMenu);

// Esc closes the menu and returns focus to the toggle
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && header.classList.contains("menu-open")) {
    closeMenu();
    menuToggle.focus();
  }
});

// On mobile the avatar is only visible inside the open menu: close it before the drawer opens
document.querySelector(".avatar-btn")?.addEventListener("click", closeMenu);
