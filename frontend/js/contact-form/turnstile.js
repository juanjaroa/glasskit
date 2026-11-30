// Cloudflare Turnstile (anti-bot) for the contact form.
// - The script is only requested when this module loads, i.e. when the form
//   gets close to the viewport (js/main.js), never on the first paint.
// - Explicit render, "interaction-only": invisible unless Cloudflare needs
//   the visitor to click a checkbox.
// - Tokens are single use: reset() after every request.
// The site key is public. The secret lives only in the Worker
// (TURNSTILE_SECRET). Local dev uses Cloudflare's official test key, which
// always passes (pair it with the test secret in worker/.dev.vars).

const SITE_KEY = "0x4AAAAAAGU9_PJ_U2tK3vOK";
const TEST_SITE_KEY = "1x00000000000000000000AA"; // always passes
const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];
const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const ACTION = "contact"; // checked by the Worker
const TOKEN_WAIT_MS = 10_000;

let widgetId = null;
let token = "";
let waiters = [];
let loadPromise = null;

function loadScript() {
  loadPromise ??= new Promise((resolve, reject) => {
    if (window.turnstile) return resolve(window.turnstile);
    const script = document.createElement("script");
    script.src = SCRIPT_SRC;
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("turnstile missing")));
    script.onerror = () => reject(new Error("turnstile blocked"));
    document.head.append(script);
  });
  return loadPromise;
}

const settle = (value) => {
  token = value;
  waiters.forEach((resolve) => resolve(value));
  waiters = [];
};

/** Renders the widget into `container`. Resolves false if the script can't load. */
export async function initTurnstile(container) {
  try {
    const turnstile = await loadScript();
    const local = LOCAL_HOSTS.includes(location.hostname);
    widgetId = turnstile.render(container, {
      sitekey: local ? TEST_SITE_KEY : SITE_KEY,
      action: ACTION,
      appearance: "interaction-only",
      theme: document.documentElement.classList.contains("dark") ? "dark" : "light",
      language: "es",
      size: "flexible",
      callback: (value) => settle(value),
      "expired-callback": () => (token = ""),
      "error-callback": () => {
        settle("");
        return true; // handled: Turnstile keeps retrying on its own
      },
    });
    return true;
  } catch {
    return false;
  }
}

/** Current token, waiting a little for it if the challenge is still running. */
export function getToken() {
  if (token) return Promise.resolve(token);
  if (widgetId === null) return Promise.resolve("");
  return new Promise((resolve) => {
    waiters.push(resolve);
    setTimeout(() => resolve(token), TOKEN_WAIT_MS);
  });
}

/** Tokens are single use: get a fresh one for the next attempt. */
export function resetTurnstile() {
  token = "";
  if (widgetId !== null) window.turnstile?.reset(widgetId);
}
