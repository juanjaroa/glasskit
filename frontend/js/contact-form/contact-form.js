import { sendData } from "./contact-form-api.js";

const form = document.getElementById("contact-form");
const submitBtn = form.querySelector('button[type="submit"]');
const statusEl = form.querySelector(".form-status");
const endpoint = "/api/contact";

const LABELS = {
  idle: "Enviar mensaje",
  loading: "Enviando…",
};

const MESSAGES = {
  success: "¡Gracias! Tu mensaje se ha enviado. Te responderé lo antes posible.",
  error: "No se pudo enviar el mensaje. Inténtalo de nuevo en unos minutos.",
};

function validateForm(form) {
  if (!form.checkValidity()) {
    form.reportValidity();
    return false;
  }
  return true;
}

function getFormData(form) {
  const formData = new FormData(form);
  return {
    name: formData.get("name").trim(),
    email: formData.get("email").trim(),
    reason: formData.get("reason") || "",
    message: formData.get("message").trim(),
    company: formData.get("company") || "",
  };
}

function setLoading(isLoading) {
  submitBtn.disabled = isLoading;
  submitBtn.textContent = isLoading ? LABELS.loading : LABELS.idle;
}

function setStatus(state) {
  if (!statusEl) return;
  if (!state) {
    statusEl.textContent = "";
    delete statusEl.dataset.state;
    return;
  }
  statusEl.dataset.state = state;
  statusEl.textContent = MESSAGES[state];
}

// Mirror the visual error state (non-empty and invalid) for screen readers
function syncInvalid(field) {
  if (!field.required) return;
  field.setAttribute("aria-invalid", String(field.value !== "" && !field.checkValidity()));
}

function clearInvalid() {
  form.querySelectorAll("[aria-invalid]").forEach((field) => field.removeAttribute("aria-invalid"));
}

form.addEventListener("submit", handleSubmit);

form.addEventListener("input", (e) => {
  syncInvalid(e.target);
  // Clear the previous result as soon as the visitor edits the form again
  if (statusEl?.dataset.state) setStatus(null);
});

form.addEventListener("focusout", (e) => syncInvalid(e.target));

async function handleSubmit(e) {
  e.preventDefault();

  if (submitBtn.disabled) return;

  setStatus(null);

  if (!validateForm(form)) return;

  const data = getFormData(form);
  setLoading(true);

  try {
    await sendData(endpoint, data);
    form.reset();
    clearInvalid();
    setStatus("success");
  } catch (err) {
    console.error(err);
    setStatus("error");
  } finally {
    setLoading(false);
  }
}
