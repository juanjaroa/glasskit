import { handleContactForm } from './handlers/contact';
import { handleCV } from './handlers/cv';
import { handleCVRefresh } from './handlers/cv-refresh';

// Same basic security headers as frontend/_headers (which only covers static assets)
const SECURITY_HEADERS = {
	'X-Content-Type-Options': 'nosniff',
	'Referrer-Policy': 'strict-origin-when-cross-origin',
	'X-Frame-Options': 'SAMEORIGIN',
	'Content-Security-Policy': "frame-ancestors 'self'",
	'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

function withSecurityHeaders(response) {
	const secured = new Response(response.body, response);
	for (const [name, value] of Object.entries(SECURITY_HEADERS)) secured.headers.set(name, value);
	return secured;
}

function route(request, env, ctx) {
	const url = new URL(request.url);

	if (url.pathname.startsWith('/api/contact')) {
		return handleContactForm(request, env, ctx);
	}

	if (url.pathname === '/api/cv/refresh') {
		return handleCVRefresh(request, env, ctx);
	}

	if (url.pathname === '/api/cv') {
		return handleCV(request, env, ctx);
	}

	return notFound(url, env);
}

// Unknown page: the styled frontend/404.html, requested as /404 (the assets'
// default html_handling redirects /404.html there). Static assets reach the Worker
// only when no file matches. API paths, or no assets binding: plain text.
async function notFound(url, env) {
	if (!url.pathname.startsWith('/api/') && env.ASSETS) {
		const page = await env.ASSETS.fetch(new URL('/404', url));
		if (page.ok) return new Response(page.body, { status: 404, headers: page.headers });
	}
	return new Response('Not found', { status: 404 });
}

export default {
	async fetch(request, env, ctx) {
		return withSecurityHeaders(await route(request, env, ctx));
	},
};
