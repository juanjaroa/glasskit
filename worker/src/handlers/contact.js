// Contact form endpoint: POST /api/contact (JSON).
//
// Pipeline (cheapest checks first, so abuse costs as little as possible):
//   1. method / origin / content type / JSON
//   2. honeypot ("company") and minimum fill time ("elapsedMs"): bots get a
//      fake success (200 { ok: true }) so they don't learn anything
//   3. rate limit per IP (CONTACT_RATE_LIMITER binding, wrangler.jsonc)
//   4. field validation (same rules as the form)
//   5. Turnstile token, verified server side (TURNSTILE_SECRET + allowed
//      hostnames in TURNSTILE_HOSTNAMES); tokens are single use
//   6. CONTACT_DRY_RUN === "true": stop here (validated, nothing sent)
//   7. Brevo: email to the owner (required) + auto-reply to the visitor
//      (best effort: its failure doesn't fail the request)
//
// Responses: { ok: true } or { ok: false, error: <code> } with a generic code
// (validation, rate_limited, captcha, send_failed, forbidden, bad_request).
// Provider details (Brevo / Turnstile) only go to console.error (Worker
// logs), never to the client. Secrets come from env, never from code.

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';
const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const TURNSTILE_ACTION = 'contact';
const TEST_HOSTNAME = 'example.com'; // what Cloudflare's test keys report
const SENDER = { name: 'Juan Roa', email: 'contact@jroa.win' };
const OWNER_EMAIL = 'contact@jroa.win';

const MIN_FILL_MS = 3000; // faster than this is a bot
const PROVIDER_TIMEOUT_MS = 10_000;

const EMAIL_REGEX =
	/^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9]([a-zA-Z0-9\-]*[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9\-]*[a-zA-Z0-9])?)*\.[a-zA-Z]{2,}$/;

// Closed list: keys sent by the form's optional radio chips (name="reason")
const REASONS = {
	job: 'Oportunidad laboral',
	freelance: 'Proyecto freelance',
	collaboration: 'Colaboración',
	general: 'Consulta general',
};

const ALLOWED_ORIGIN_HOSTS = ['jroa.win', 'www.jroa.win'];
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]', '::1'];

/* ---------- Helpers ---------- */

function corsHeaders(origin) {
	return {
		'Access-Control-Allow-Origin': origin || '*',
		'Access-Control-Allow-Methods': 'POST, OPTIONS',
		'Access-Control-Allow-Headers': 'Content-Type',
		Vary: 'Origin',
	};
}

function json(body, status, origin) {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders(origin) },
	});
}

const fail = (error, status, origin, extra = {}) => json({ ok: false, error, ...extra }, status, origin);

function isOriginAllowed(origin) {
	// Same-origin requests and server-to-server calls may omit it
	if (!origin) return true;
	try {
		const { hostname } = new URL(origin);
		return LOCAL_HOSTS.includes(hostname) || ALLOWED_ORIGIN_HOSTS.includes(hostname);
	} catch {
		return false;
	}
}

function escapeHTML(str) {
	const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
	return str.replace(/[&<>"']/g, (char) => map[char]);
}

// Plain-text header value (subject, names): no line breaks, trimmed
const oneLine = (str) => str.replace(/[\r\n]+/g, ' ').trim();

/* ---------- Validation (same rules as the form) ---------- */

export function validate(body) {
	const name = typeof body.name === 'string' ? oneLine(body.name) : '';
	const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
	const message = typeof body.message === 'string' ? body.message.trim() : '';
	// optional: missing or empty = general; any other unknown key is still rejected
	const reason = body.reason == null || body.reason === '' ? 'general' : body.reason;
	// page language (the form sends it): only picks the auto-reply's language
	const lang = body.lang === 'en' ? 'en' : 'es';

	const fields = [];
	if (name.length < 2 || name.length > 100) fields.push('name');
	if (email.length > 254 || !EMAIL_REGEX.test(email)) fields.push('email');
	if (!Object.hasOwn(REASONS, reason)) fields.push('reason');
	if (message.length < 10 || message.length > 1000) fields.push('message');

	return { fields, data: { name, email, message, reason, lang } };
}

/* ---------- Turnstile ---------- */

async function verifyTurnstile(token, request, env) {
	const hostnames = new Set(
		(env.TURNSTILE_HOSTNAMES || '')
			.split(',')
			.map((h) => h.trim())
			.filter(Boolean),
	);
	if (typeof token !== 'string' || !token || token.length > 2048) return false;
	if (!env.TURNSTILE_SECRET || hostnames.size === 0) {
		console.error('[contact] Turnstile is not configured (TURNSTILE_SECRET / TURNSTILE_HOSTNAMES)');
		return false;
	}

	const form = new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token });
	const ip = request.headers.get('CF-Connecting-IP');
	if (ip) form.set('remoteip', ip);

	try {
		const res = await fetch(SITEVERIFY_URL, {
			method: 'POST',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
			body: form,
			signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
		});
		if (!res.ok) {
			console.error('[contact] siteverify HTTP', res.status);
			return false;
		}
		const result = await res.json();
		// Cloudflare's test secret answers without an action and with hostname
		// "example.com": accepted only if that hostname is allowed, which is
		// local dev only (TURNSTILE_HOSTNAMES in production never lists it).
		const actionOk =
			result.action === TURNSTILE_ACTION || (result.action === undefined && result.hostname === TEST_HOSTNAME);
		const ok = result.success === true && actionOk && hostnames.has(result.hostname);
		if (!ok) console.error('[contact] Turnstile rejected:', JSON.stringify(result['error-codes'] ?? []), result.action, result.hostname);
		return ok;
	} catch (error) {
		console.error('[contact] siteverify failed:', error.message);
		return false;
	}
}

/* ---------- Emails ---------- */

const WRAP = (inner) => `
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; line-height: 1.6; color: #222; max-width: 560px;">
${inner}
</div>`;

// Every email carries an HTML and a plain-text version (better deliverability
// and spam scores) and Brevo tags to filter the logs (Transactional → Logs).

function ownerEmail({ name, email, message, reason, lang }) {
	// Always in Spanish; a line flags messages sent from the English page
	const langLine = lang === 'en' ? 'Idioma: EN' : null;
	const safe = {
		name: escapeHTML(name),
		email: escapeHTML(email),
		message: escapeHTML(message).replace(/\r?\n/g, '<br>'),
	};
	return {
		sender: SENDER,
		to: [{ email: OWNER_EMAIL }],
		replyTo: { email, name },
		subject: `[${REASONS[reason]}] Nuevo mensaje de ${name}`,
		tags: ['contact-form', 'owner'],
		textContent: [
			'Nuevo mensaje desde el formulario',
			'',
			`Nombre: ${name}`,
			`Correo: ${email}`,
			`Motivo: ${REASONS[reason]}`,
			...(langLine ? [langLine] : []),
			'',
			'Mensaje:',
			message,
			'',
			'--',
			`Enviado desde el formulario de jroa.win. Responde a este correo para contestar a ${name}.`,
		].join('\n'),
		htmlContent: WRAP(`
<h2 style="margin: 0 0 16px;">Nuevo mensaje desde el formulario</h2>
<p><strong>Nombre:</strong><br>${safe.name}</p>
<p><strong>Correo:</strong><br><a href="mailto:${safe.email}">${safe.email}</a></p>
<p><strong>Motivo:</strong><br>${REASONS[reason]}</p>${langLine ? `\n<p><strong>Idioma:</strong><br>EN</p>` : ''}
<p><strong>Mensaje:</strong><br>${safe.message}</p>
<hr style="margin: 24px 0; border: 0; border-top: 1px solid #ddd;">
<p style="font-size: 12px; color: #666;">Enviado desde el formulario de jroa.win. Responde a este correo para contestar a ${safe.name}.</p>`),
	};
}

// Auto-reply texts, in the language of the page the visitor wrote from
const AUTO_REPLY = {
	es: {
		subject: 'Gracias por escribirme',
		greeting: (name) => `Hola, ${name}:`,
		lines: [
			'Gracias por escribirme. He recibido tu mensaje y te responderé lo antes posible.',
			'Si quieres añadir algo, puedes responder directamente a este correo.',
		],
		signoff: 'Un saludo,',
	},
	en: {
		subject: 'Thanks for getting in touch',
		greeting: (name) => `Hi ${name},`,
		lines: [
			"Thanks for writing to me. I got your message and I'll reply as soon as I can.",
			'If you want to add something, you can just reply to this email.',
		],
		signoff: 'Best regards,',
	},
};

function autoReply({ name, email, lang }) {
	const t = AUTO_REPLY[lang] ?? AUTO_REPLY.es;
	return {
		sender: SENDER,
		to: [{ email, name }],
		replyTo: { email: OWNER_EMAIL, name: SENDER.name },
		subject: t.subject,
		tags: ['contact-form', 'auto-reply'],
		// RFC 3834: marks it as an automatic reply, so other autoresponders
		// (e.g. "out of office") don't answer it back in a loop
		headers: { 'Auto-Submitted': 'auto-replied' },
		textContent: [t.greeting(name), '', ...t.lines, '', t.signoff, 'Juan Roa'].join('\n'),
		htmlContent: WRAP(`
<p>${t.greeting(escapeHTML(name))}</p>
${t.lines.map((line) => `<p>${line}</p>`).join('\n')}
<p style="margin-top: 24px;">${t.signoff}<br><strong>Juan Roa</strong></p>`),
	};
}

async function sendBrevo(payload, env) {
	const res = await fetch(BREVO_URL, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', accept: 'application/json', 'api-key': env.BREVO_API_KEY },
		body: JSON.stringify(payload),
		signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
	});
	if (!res.ok) {
		const detail = await res.text().catch(() => '');
		throw new Error(`Brevo HTTP ${res.status}: ${detail.slice(0, 300)}`);
	}
	// messageId: lets a specific send be traced in Brevo's logs (no personal data logged)
	const { messageId } = await res.json().catch(() => ({}));
	console.log(`[contact] Brevo accepted (${payload.tags?.at(-1) ?? 'email'}): ${messageId ?? 'no messageId'}`);
	return messageId;
}

/* ---------- Handler ---------- */

export async function handleContactForm(request, env, ctx) {
	const origin = request.headers.get('origin');

	if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) });
	if (request.method !== 'POST') return fail('method_not_allowed', 405, origin);
	if (!isOriginAllowed(origin)) return fail('forbidden', 403, origin);
	if (!(request.headers.get('content-type') || '').includes('application/json')) return fail('bad_request', 400, origin);

	let body;
	try {
		body = await request.json();
	} catch {
		return fail('bad_request', 400, origin);
	}
	if (!body || typeof body !== 'object') return fail('bad_request', 400, origin);

	// 2. Bots: honeypot filled or form completed impossibly fast → fake success
	const elapsed = Number(body.elapsedMs);
	if (body.company || !Number.isFinite(elapsed) || elapsed < MIN_FILL_MS) {
		return json({ ok: true }, 200, origin);
	}

	// 3. Rate limit per IP (binding absent = not configured: skip, logged)
	if (env.CONTACT_RATE_LIMITER) {
		const key = request.headers.get('CF-Connecting-IP') || 'unknown';
		const { success } = await env.CONTACT_RATE_LIMITER.limit({ key });
		if (!success) return fail('rate_limited', 429, origin);
	} else {
		console.error('[contact] CONTACT_RATE_LIMITER binding missing');
	}

	// 4. Validation
	const { fields, data } = validate(body);
	if (fields.length) return fail('validation', 400, origin, { fields });

	// 5. Turnstile
	if (!(await verifyTurnstile(body.turnstileToken, request, env))) return fail('captcha', 403, origin);

	// 6. Test mode: validated, nothing sent
	if (env.CONTACT_DRY_RUN === 'true') return json({ ok: true, dryRun: true }, 200, origin);

	if (!env.BREVO_API_KEY) {
		console.error('[contact] BREVO_API_KEY is not set');
		return fail('send_failed', 500, origin);
	}

	// 7. Email to the owner (required)
	try {
		await sendBrevo(ownerEmail(data), env);
	} catch (error) {
		console.error('[contact] owner email failed:', error.message);
		return fail('send_failed', 502, origin);
	}

	// Auto-reply: best effort, doesn't delay the response
	const reply = sendBrevo(autoReply(data), env).catch((error) =>
		console.error('[contact] auto-reply failed:', error.message),
	);
	if (ctx?.waitUntil) ctx.waitUntil(reply);
	else await reply;

	return json({ ok: true }, 200, origin);
}
