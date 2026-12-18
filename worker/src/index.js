import { handleContactForm } from './handlers/contact';
import { handleCV } from './handlers/cv';
import { handleCVRefresh } from './handlers/cv-refresh';
import { isEnglishPath, loadDictionary, translate, prefersEnglish, getCookie } from './i18n';

// Same security headers as the /* block of frontend/_headers (a test keeps them equal).
// CSP: scripts only from this origin and Turnstile, plus the inline scripts
// by hash (theme in index.html and 404.html, speculation rules in index.html: edit one
// and its hash must change, a test says which). Inline styles stay allowed (the kit uses them).
export const SECURITY_HEADERS = {
	'X-Content-Type-Options': 'nosniff',
	'Referrer-Policy': 'strict-origin-when-cross-origin',
	'X-Frame-Options': 'SAMEORIGIN',
	'Content-Security-Policy': "default-src 'self'; script-src 'self' https://challenges.cloudflare.com 'sha256-VTpQK4ylVbRwAcWxN+5qqkWaDIcFrMaY9LgI82hZZj0=' 'sha256-cAtsQoVjdJdvh5KSZ2ckq9bIrBuHzPchaYMwM1KwfaM=' 'sha256-iRrXOswrWENn3bLwvnP52V0SURz/2635oCCM0ALnZnE='; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' https://dev.iconly.io; connect-src 'self'; frame-src 'self' https://challenges.cloudflare.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'",
	'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
	'Cross-Origin-Opener-Policy': 'same-origin',
	'Cross-Origin-Resource-Policy': 'same-origin',
};

// A value already set wins: static assets bring theirs from _headers, where a
// file can have an exception (e.g. the social preview image, readable cross-origin).
function withSecurityHeaders(response) {
	const secured = new Response(response.body, response);
	for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
		if (!secured.headers.has(name)) secured.headers.set(name, value);
	}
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

	if (isEnglishPath(url.pathname)) {
		return serveEnglish(request, url, env);
	}

	if (url.pathname === '/') {
		return serveHome(request, url, env);
	}

	return serveAsset(request, url, env);
}

// Home: Spanish, unless the visitor's language says otherwise. A choice made with
// the language switch (cookie "lang", set by js/ui/lang-switch.js) always wins;
// without one, Accept-Language decides. Crawlers send none: they get Spanish.
async function serveHome(request, url, env) {
	// Prefetch/prerender (Sec-Purpose): only the language switch on /en/ asks for "/",
	// to go to Spanish. Its cookie is saved on click, after the prerender, so neither
	// the cookie nor the browser language must turn it into a redirect back to /en/.
	const isPrefetch = (request.headers.get('Sec-Purpose') ?? '').includes('prefetch');
	const choice = getCookie(request, 'lang');
	const wantsEnglish =
		!isPrefetch && (choice === 'en' || (choice !== 'es' && prefersEnglish(request.headers.get('Accept-Language'))));
	const vary = 'Accept-Language, Cookie, Sec-Purpose';
	if (wantsEnglish) {
		return new Response(null, { status: 302, headers: { Location: `/en/${url.search}`, Vary: vary } });
	}
	const page = await serveAsset(request, url, env);
	const response = new Response(page.body, page);
	response.headers.append('Vary', vary);
	return response;
}

// English: /en/ is index.html translated (src/i18n.js); any other /en/… path is the
// English 404. Assets keep their own paths (index.html uses root-absolute URLs).
async function serveEnglish(request, url, env) {
	if (url.pathname === '/en') return Response.redirect(new URL(`/en/${url.search}`, url), 301);
	if (url.pathname !== '/en/' || !env.ASSETS) return notFound(url, env);
	// no conditional headers: a 304 from the Spanish file must not answer for /en/
	const page = await env.ASSETS.fetch(new URL('/', url));
	if (!page.ok) return notFound(url, env);
	return translate(page, await loadDictionary(env, url));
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
		if (page.ok) {
			const response = new Response(page.body, { status: 404, headers: page.headers });
			return isEnglishPath(url.pathname) ? translate(response, await loadDictionary(env, url)) : response;
		}
	}
	return new Response('Not found', { status: 404 });
}

export default {
	async fetch(request, env, ctx) {
		return withSecurityHeaders(await route(request, env, ctx));
	},
};
