// Easter egg: an intentional greeting for curious devs who open DevTools.
// TODO: replace the repo URL once it's public.
const REPO_URL = "https://github.com/juanjaroa";

const TEXT = {
  es: "¡Hola, curioso! ¿Revisando el código? Está abierto: ",
  en: "Hi there, curious one! Checking out the code? It's open: ",
}[document.documentElement.lang === "en" ? "en" : "es"];

console.log(TEXT + REPO_URL);

// Future visual easter egg: hook into the reserved slot in the info drawer.
// const slot = document.querySelector("[data-easter-egg]");
