function getCorsHeaders(origin) {
	return {
		'Access-Control-Allow-Origin': origin || '*',
		'Access-Control-Allow-Methods': 'POST, OPTIONS',
		'Access-Control-Allow-Headers': 'Content-Type',
	};
}

function isOriginAllowed(origin) {
	if (!origin) return true;

	try {
		const url = new URL(origin);
		const hostname = url.hostname;

		if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1') {
			return true;
		}

		const allowedHosts = [
			'glass-layout.jroa.win',
			'jroa.win',
			'www.jroa.win',
		];

		return allowedHosts.includes(hostname);
	} catch {
		return false;
	}
}

export async function handleContactForm(request, env, ctx) {
	const origin = request.headers.get('origin');

	if (request.method === 'OPTIONS') {
		return new Response(null, { headers: getCorsHeaders(origin) });
	}

	if (request.method !== 'POST') {
		return new Response('Method not allowed', { status: 405 });
	}

	if (!isOriginAllowed(origin)) {
		return new Response(JSON.stringify({ error: 'Forbidden' }), {
			status: 403,
			headers: { 'Content-Type': 'application/json', ...getCorsHeaders(origin) },
		});
	}

	const contentType = request.headers.get('content-type') || '';

	if (!contentType.includes('application/json')) {
		return new Response(JSON.stringify({ error: 'Invalid content type' }), {
			status: 400,
			headers: { 'Content-Type': 'application/json', ...getCorsHeaders(origin) },
		});
	}

	let body;

	// basic json validation
	try {
		body = await request.json();
	} catch {
		return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
			status: 400,
			headers: { 'Content-Type': 'application/json', ...getCorsHeaders(origin) },
		});
	}

	// Main logic
	try {
		const { name, email, reason, message, company } = body;

		if (company) {
			return new Response(null, { status: 200 });
		}

		function escapeHTML(str) {
			return str.replace(/[&<>"']/g, (char) => {
				const map = {
					'&': '&amp;',
					'<': '&lt;',
					'>': '&gt;',
					'"': '&quot;',
					"'": '&#039;',
				};
				return map[char];
			});
		}

		const EMAIL_REGEX =
			/^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9]([a-zA-Z0-9\-]*[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9\-]*[a-zA-Z0-9])?)*\.[a-zA-Z]{2,}$/;

		const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';

		// Closed list: keys sent by the form's <select name="reason">
		const REASONS = {
			job: 'Oportunidad laboral',
			freelance: 'Proyecto freelance',
			collaboration: 'Colaboración',
			general: 'Consulta general',
		};

		const trimmedName = typeof name === 'string' ? name.trim() : '';
		const trimmedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
		const trimmedMessage = typeof message === 'string' ? message.trim() : '';

		if (
			!trimmedName ||
			!trimmedEmail ||
			!trimmedMessage ||
			trimmedName.length < 2 ||
			trimmedMessage.length < 10 ||
			!EMAIL_REGEX.test(trimmedEmail)
		) {
			return new Response(JSON.stringify({ error: 'All fields are required' }), {
				status: 400,
				headers: { 'Content-Type': 'application/json', ...getCorsHeaders(origin) },
			});
		}

		if (typeof reason !== 'string' || !Object.hasOwn(REASONS, reason)) {
			return new Response(JSON.stringify({ error: 'Invalid contact reason' }), {
				status: 400,
				headers: { 'Content-Type': 'application/json', ...getCorsHeaders(origin) },
			});
		}

		const reasonLabel = REASONS[reason];

		if (trimmedName.length > 100) {
			return new Response(JSON.stringify({ error: 'Name is too long (max 100 characters)' }), {
				status: 400,
				headers: { 'Content-Type': 'application/json', ...getCorsHeaders(origin) },
			});
		}

		if (trimmedEmail.length > 254) {
			return new Response(JSON.stringify({ error: 'Email is too long (max 254 characters)' }), {
				status: 400,
				headers: { 'Content-Type': 'application/json', ...getCorsHeaders(origin) },
			});
		}

		if (trimmedMessage.length > 1000) {
			return new Response(JSON.stringify({ error: 'Message is too long (max 1000 characters)' }), {
				status: 400,
				headers: { 'Content-Type': 'application/json', ...getCorsHeaders(origin) },
			});
		}

		const safeName = escapeHTML(trimmedName);
		const safeEmail = escapeHTML(trimmedEmail);
		const safeMessage = escapeHTML(trimmedMessage);

		// Test mode (wrangler.jsonc → vars.CONTACT_DRY_RUN): everything above is
		// validated as usual, but no email is sent through Brevo.
		if (env.CONTACT_DRY_RUN === 'true') {
			return new Response(JSON.stringify({ ok: true, dryRun: true, message: 'Validación correcta (modo prueba: no se envió el email)' }), {
				status: 200,
				headers: { 'Content-Type': 'application/json', ...getCorsHeaders(origin) },
			});
		}

		// Email a Juan Roa
		const contactEmailResponse = await fetch(BREVO_URL, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				'api-key': env.BREVO_API_KEY,
			},
			body: JSON.stringify({
				sender: { name: 'Juan Roa', email: 'contact@jroa.win' },
				to: [{ email: 'contact@jroa.win' }],
				replyTo: { email: safeEmail, name: safeName },
				subject: `[${reasonLabel}] Nuevo mensaje de ${safeName}`,
				htmlContent: `
						<div style="
							font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
							line-height: 1.5;
							color: #222;
						">
							
							<h2 style="margin-bottom: 16px;">
							Nuevo mensaje desde el formulario
							</h2>
							
							<p><strong>Nombre:</strong><br>${safeName}</p>
							
							<p><strong>Email:</strong><br>
							<a href="mailto:${safeEmail}">${safeEmail}</a>
							</p>
							
							<p><strong>Motivo:</strong><br>${reasonLabel}</p>

							<p><strong>Mensaje:</strong><br>${safeMessage}</p>
							
							<hr style="margin: 24px 0;">
							
							<p style="font-size: 12px; color: #666;">
							Este mensaje fue enviado desde tu formulario web.
							</p>
							
						</div>
						`,
			}),
		});

		if (!contactEmailResponse.ok) {
			const err = await contactEmailResponse.json();
			console.error('Brevo error:', JSON.stringify(err));
			throw new Error(err.message || 'Error enviando email');
		}

		// Respuesta automática al visitante
		const autoReplyResponse = await fetch(BREVO_URL, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				'api-key': env.BREVO_API_KEY,
			},
			body: JSON.stringify({
				sender: { name: 'Juan Roa', email: 'contact@jroa.win' },
				to: [{ name: safeName, email: safeEmail }],
				subject: 'Thanks for reaching out!',
				htmlContent: `
						<div style="
							font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
							line-height: 1.6;
							color: #222;
						">
							
							<p>Hi ${safeName},</p>
							
							<p>
							Thanks for reaching out — I’ve received your message and I appreciate you taking the time to write.
							</p>
							
							<p>
							I’ll review it and get back to you as soon as possible.
							</p>
							
							<p>
							In the meantime, feel free to reply to this email if you’d like to add anything else.
							</p>
							
							<br/>
							
							<p>Best regards,</p>
							<p><strong>Juan Roa</strong></p>
							
						</div>
						`,
			}),
		});

		if (!autoReplyResponse.ok) {
			const err = await autoReplyResponse.json();
			console.error('Auto-reply error:', JSON.stringify(err));
			// No lanzamos error — el mensaje principal ya se envió
		}

		return new Response(JSON.stringify({ ok: true, message: 'Mensaje enviado' }), {
			status: 200,
			headers: { 'Content-Type': 'application/json', ...getCorsHeaders(origin) },
		});
	} catch (err) {
		return new Response(JSON.stringify({ error: err.message }), {
			status: 500,
			headers: { 'Content-Type': 'application/json', ...getCorsHeaders(origin) },
		});
	}
}
