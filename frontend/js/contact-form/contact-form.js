// Contact form: client validation, anti-bot (Turnstile + fill time +
// honeypot), sending, and one clear message per outcome.
// Loaded on demand by js/main.js when the form gets close to the viewport.
import { sendData } from "./contact-form-api.js";
import { initTurnstile, getToken, resetTurnstile } from "./turnstile.js";

const form = document.getElementById("contact-form");
const submitBtn = form.querySelector('button[type="submit"]');
const statusEl = form.querySelector(".form-status");
const turnstileEl = form.querySelector(".form-turnstile");
const charCountEl = form.querySelector("[data-char-count]");
const endpoint = "/api/contact";
const DIRECT_EMAIL = "contact@jroa.win";

// The Worker discards forms completed faster than a person could (bots)
const startedAt = performance.now();

// Page language: the Worker sets lang="en" on /en/ (worker/src/i18n.js).
// It is also sent with the form, so the auto-reply email uses it too.
const LANG = document.documentElement.lang === "en" ? "en" : "es";

// - labels: submit button
// - status: one message per outcome (data-state drives the look: success | error | info)
// - errors: inline field errors (in the page's language, instead of the
//   browser's bubbles in its own). Each one lives in a <small class="field-error">
//   created on demand after its field and linked with aria-describedby.
const TEXTS = {
  es: {
    labels: { idle: "Enviar mensaje", loading: "Enviando…" },
    status: {
      success: "¡Gracias! Tu mensaje se ha enviado. Te responderé lo antes posible.",
      dryRun: "Modo prueba: el mensaje es válido, pero no se ha enviado ningún correo.",
      validation: "Revisa los campos marcados.",
      rate_limited: "Has enviado varios mensajes seguidos. Espera un minuto e inténtalo de nuevo.",
      captcha: "No pudimos verificar que eres una persona. Inténtalo de nuevo.",
      turnstile_unavailable: `No se pudo cargar la verificación anti-spam (¿un bloqueador de contenido?). Desactívalo o escríbeme a ${DIRECT_EMAIL}.`,
      offline: "Parece que no tienes conexión. Revisa tu red e inténtalo de nuevo.",
      timeout: "El servidor está tardando demasiado en responder. Inténtalo de nuevo.",
      failed: `No se pudo enviar el mensaje. Inténtalo de nuevo en unos minutos o escríbeme a ${DIRECT_EMAIL}.`,
    },
    errors: {
      name: { valueMissing: "Escribe tu nombre.", tooShort: "El nombre debe tener al menos 2 caracteres." },
      email: {
        valueMissing: "Escribe tu correo electrónico.",
        typeMismatch: "Revisa el formato del correo (ej. tu@correo.com).",
        patternMismatch: "Revisa el formato del correo (ej. tu@correo.com).",
      },
      message: { valueMissing: "Escribe tu mensaje.", tooShort: "El mensaje debe tener al menos 10 caracteres." },
    },
    serverInvalid: "Revisa este campo.",
  },
  en: {
    labels: { idle: "Send message", loading: "Sending…" },
    status: {
      success: "Thanks! Your message has been sent. I'll get back to you as soon as I can.",
      dryRun: "Test mode: the message is valid, but no email was sent.",
      validation: "Please check the highlighted fields.",
      rate_limited: "You've sent several messages in a row. Please wait a minute and try again.",
      captcha: "We couldn't verify that you're a person. Please try again.",
      turnstile_unavailable: `The anti-spam check couldn't load (maybe a content blocker?). Turn it off or email me at ${DIRECT_EMAIL}.`,
      offline: "Looks like you're offline. Check your connection and try again.",
      timeout: "The server is taking too long to respond. Please try again.",
      failed: `Your message couldn't be sent. Try again in a few minutes or email me at ${DIRECT_EMAIL}.`,
    },
    errors: {
      name: { valueMissing: "Please enter your name.", tooShort: "Your name needs at least 2 characters." },
      email: {
        valueMissing: "Please enter your email.",
        typeMismatch: "Check the email format (e.g. you@email.com).",
        patternMismatch: "Check the email format (e.g. you@email.com).",
      },
      message: { valueMissing: "Please write your message.", tooShort: "Your message needs at least 10 characters." },
    },
    serverInvalid: "Please check this field.",
  },
};

const { labels: LABELS, errors: ERRORS, serverInvalid: SERVER_INVALID } = TEXTS[LANG];
const STATE = { success: "success", dryRun: "info" }; // anything else: "error"
const STATUS = Object.fromEntries(
  Object.entries(TEXTS[LANG].status).map(([key, text]) => [key, [STATE[key] ?? "error", text]]),
);

let submitted = false; // after a failed submit, empty required fields count as errors
const serverInvalid = new Set(); // fields rejected by the Worker, until edited

/* ---------- Turnstile ---------- */

let turnstileReady = turnstileEl ? initTurnstile(turnstileEl) : Promise.resolve(false);

/* ---------- Field errors ---------- */

function errorText(field) {
  if (serverInvalid.has(field.name)) return SERVER_INVALID;
  const messages = ERRORS[field.name] ?? {};
  const failed = Object.keys(messages).find((key) => field.validity[key]);
  return failed ? messages[failed] : field.validationMessage;
}

function errorElement(field) {
  const id = `${field.name}-error`;
  let el = document.getElementById(id);
  if (!el) {
    el = document.createElement("small");
    el.id = id;
    el.className = "field-error";
    el.hidden = true;
    field.after(el);
    const describedBy = field.getAttribute("aria-describedby");
    field.setAttribute("aria-describedby", describedBy ? `${describedBy} ${id}` : id);
  }
  return el;
}

// Error state for screen readers + inline text: a non-empty invalid field,
// any invalid field once a submit has failed, or a field the Worker rejected
function syncInvalid(field) {
  if (!field.required) return;
  const invalid = serverInvalid.has(field.name) || (!field.checkValidity() && (submitted || field.value !== ""));
  field.setAttribute("aria-invalid", String(invalid));
  if (!invalid && !document.getElementById(`${field.name}-error`)) return;
  const el = errorElement(field);
  el.textContent = invalid ? errorText(field) : "";
  el.hidden = !invalid;
}

const requiredFields = () => [...form.querySelectorAll("[required]")];

function validateForm() {
  submitted = true;
  const fields = requiredFields();
  fields.forEach(syncInvalid);
  const firstInvalid = fields.find((field) => field.getAttribute("aria-invalid") === "true");
  // the focused field reads its name, state and error text
  firstInvalid?.focus();
  return !firstInvalid;
}

function clearInvalid() {
  submitted = false;
  serverInvalid.clear();
  form.querySelectorAll("[aria-invalid]").forEach((field) => field.removeAttribute("aria-invalid"));
  form.querySelectorAll(".field-error").forEach((el) => {
    el.textContent = "";
    el.hidden = true;
  });
}

/* ---------- Character counter ---------- */

function updateCharCount() {
  if (charCountEl) charCountEl.textContent = String(form.elements.message.value.length);
}

/* ---------- Status + loading ---------- */

function setStatus(key) {
  if (!statusEl) return;
  if (!key) {
    statusEl.textContent = "";
    delete statusEl.dataset.state;
    return;
  }
  const [state, text] = STATUS[key] ?? STATUS.failed;
  statusEl.dataset.state = state;
  statusEl.textContent = text;
}

function setLoading(isLoading) {
  submitBtn.disabled = isLoading;
  submitBtn.setAttribute("aria-busy", String(isLoading));
  submitBtn.textContent = isLoading ? LABELS.loading : LABELS.idle;
}

function getFormData() {
  const formData = new FormData(form);
  return {
    name: formData.get("name").trim(),
    email: formData.get("email").trim(),
    reason: formData.get("reason") || "general", // optional chips: none chosen = general
    message: formData.get("message").trim(),
    company: formData.get("company") || "",
    elapsedMs: Math.round(performance.now() - startedAt),
    lang: LANG,
  };
}

/* ---------- Submit ---------- */

async function handleSubmit(event) {
  event.preventDefault();
  if (submitBtn.disabled) return;

  setStatus(null);
  if (!validateForm()) return;

  setLoading(true);
  try {
    if (!(await turnstileReady)) {
      // retry once (e.g. a blocker was just turned off), then give up
      turnstileReady = initTurnstile(turnstileEl);
      if (!(await turnstileReady)) return setStatus("turnstile_unavailable");
    }
    const turnstileToken = await getToken();
    if (!turnstileToken) return setStatus("captcha");

    const result = await sendData(endpoint, { ...getFormData(), turnstileToken });

    if (result.ok) {
      form.reset();
      clearInvalid();
      updateCharCount();
      setStatus(result.dryRun ? "dryRun" : "success");
      statusEl?.focus(); // the form was just emptied: announce the outcome from here
      return;
    }

    if (result.error === "validation" && Array.isArray(result.fields)) {
      result.fields.forEach((name) => serverInvalid.add(name));
      validateForm();
    }
    // The visitor's text is kept on every failure
    setStatus(
      ["validation", "rate_limited", "captcha", "offline", "timeout"].includes(result.error) ? result.error : "failed",
    );
  } finally {
    resetTurnstile(); // single-use token: fresh one for the next attempt
    setLoading(false);
  }
}

form.addEventListener("submit", handleSubmit);

// the form loads lazily: the visitor may have typed already
updateCharCount();

form.addEventListener("input", (event) => {
  if (event.target.name === "message") updateCharCount();
  serverInvalid.delete(event.target.name);
  syncInvalid(event.target);
  // Clear the previous result as soon as the visitor edits the form again
  if (statusEl?.dataset.state) setStatus(null);
});

form.addEventListener("focusout", (event) => syncInvalid(event.target));

/* ---------- Reason chips: optional radios that can be unchecked ---------- */

const isReason = (el) => el instanceof HTMLInputElement && el.name === "reason";

function uncheckReason(radio) {
  radio.checked = false;
  radio.dispatchEvent(new Event("input", { bubbles: true })); // clears the status like any edit
}

// Remember the state before the click checks it (the label forwards its click to the radio)
let reasonWasChecked = false;
form.addEventListener("pointerdown", (event) => {
  const radio = event.target.closest(".chip")?.querySelector('input[name="reason"]');
  reasonWasChecked = Boolean(radio?.checked);
});
form.addEventListener("click", (event) => {
  if (!isReason(event.target)) return;
  if (reasonWasChecked) uncheckReason(event.target);
  reasonWasChecked = false;
});
// Space on the checked chip unchecks it (arrows keep the native behavior)
form.addEventListener("keydown", (event) => {
  if (event.key !== " " || !isReason(event.target) || !event.target.checked) return;
  event.preventDefault();
  uncheckReason(event.target);
});
// select fires "change" (not always "input") in some browsers
form.addEventListener("change", (event) => {
  serverInvalid.delete(event.target.name);
  syncInvalid(event.target);
});
