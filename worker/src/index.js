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

// The site lives at jroa.win. The old subdomain and www answer with a permanent
// redirect that keeps path and query (the browser keeps the #hash, e.g. /#kit).
// Every request reaches the Worker first (assets.run_worker_first in wrangler.jsonc)
// so this also covers static files. Local hosts are not listed, so dev is unaffected.
const CANONICAL_ORIGIN = 'https://jroa.win';
const REDIRECT_HOSTS = ['www.jroa.win', 'glass-layout.jroa.win'];

function route(request, env, ctx) {
	const url = new URL(request.url);

	if (REDIRECT_HOSTS.includes(url.hostname)) {
		return Response.redirect(CANONICAL_ORIGIN + url.pathname + url.search, 301);
	}

	if (url.pathname.startsWith('/api/contact')) {
		return handleContactForm(request, env, ctx);
	}

	if (url.pathname === '/api/cv/refresh') {
		return handleCVRefresh(request, env, ctx);
	}

	if (url.pathname === '/api/cv') {
		return handleCV(request, env, ctx);
	}

	return serveAsset(request, url, env);
}

// Static files (frontend/), with their _headers rules. No matching file: styled 404.
async function serveAsset(request, url, env) {
	if (!url.pathname.startsWith('/api/') && env.ASSETS) {
		const asset = await env.ASSETS.fetch(request);
		if (asset.status !== 404) return asset;
	}
	return notFound(url, env);
}

// Unknown page: the styled frontend/404.html, requested as /404 (the assets'
// default html_handling redirects /404.html there). API paths, or no assets
// binding: plain text.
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
