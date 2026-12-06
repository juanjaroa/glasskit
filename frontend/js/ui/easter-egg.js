// Easter egg: an intentional greeting for curious devs who open DevTools.
// TODO: replace the repo URL once it's public.
const REPO_URL = "https://github.com/juanjaroa";

console.log(
  "%c¡Hola, curioso! 👋%c\n¿Revisando el código? Está abierto: " + REPO_URL,
  "font: 600 16px 'JetBrains Mono', monospace; color: #00c2a8;",
  "font: 12px 'JetBrains Mono', monospace;"
);

// Future visual easter egg: hook into the reserved slot in the info drawer.
// const slot = document.querySelector("[data-easter-egg]");
