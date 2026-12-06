// POST to the contact endpoint. Never throws: every outcome becomes
// { ok, error, ... } so the form can show the right message.
// error: "offline" | "timeout" | "network" | server codes (validation,
// rate_limited, captcha, send_failed, forbidden, bad_request) | "server".

const TIMEOUT_MS = 15_000;

export async function sendData(endpoint, data) {
  if (navigator.onLine === false) return { ok: false, error: "offline" };

  let response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    if (error.name === "TimeoutError") return { ok: false, error: "timeout" };
    return { ok: false, error: navigator.onLine === false ? "offline" : "network" };
  }

  let body = null;
  try {
    body = await response.json();
  } catch {
    /* not JSON (e.g. a proxy error page) */
  }

  if (response.ok && body?.ok) return body;
  return { ok: false, error: body?.error || "server", ...body, status: response.status };
}
