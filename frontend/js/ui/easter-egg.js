// Easter egg: an intentional greeting for curious devs who open DevTools.
// TODO: replace the repo URL once it's public.
const REPO_URL = "https://github.com/juanjaroa";

const TEXT = {
  es: { hello: "¡Hola, curioso! 👋", code: "¿Revisando el código? Está abierto: " },
  en: { hello: "Hi there, curious one! 👋", code: "Checking out the code? It's open: " },
}[document.documentElement.lang === "en" ? "en" : "es"];

console.log(
  `%c${TEXT.hello}%c\n${TEXT.code}${REPO_URL}`,
  "font: 600 16px 'JetBrains Mono', monospace; color: #00c2a8;",
  "font: 12px 'JetBrains Mono', monospace;"
);

// Future visual easter egg: hook into the reserved slot in the info drawer.
// const slot = document.querySelector("[data-easter-egg]");
