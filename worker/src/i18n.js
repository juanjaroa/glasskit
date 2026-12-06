// English version of the site at /en/. There is a single page (frontend/index.html,
// in Spanish); for /en/ the Worker takes it from the assets and swaps its texts on
// the fly with HTMLRewriter, using frontend/i18n/en.json:
//   data-i18n="about.p1"                         → inner HTML = en.json about.p1
//   data-i18n-attr="aria-label:nav.label; alt:x" → each attribute = its key
// A key missing from en.json leaves the Spanish text: the page never breaks.
// Page-level values (lang, canonical, og:url, og:locale, current language in the
// switch) are set here, not in the JSON.

export const ORIGIN = 'https://jroa.win';
export const EN_PREFIX = '/en';

const PAGE_EN = { lang: 'en', url: `${ORIGIN}/en/`, locale: 'en_US', altLocale: 'es_ES' };

// "/en" and "/en/…" are English; anything else is Spanish
export function isEnglishPath(pathname) {
	return pathname === EN_PREFIX || pathname.startsWith(`${EN_PREFIX}/`);
}

// en.json from the assets. Read on each English page (an in-process assets fetch):
// no stale copy after editing it, in dev or after a deploy. Missing or invalid: {}.
export async function loadDictionary(env, url) {
	try {
		const response = await env.ASSETS.fetch(new URL('/i18n/en.json', url));
		return response.ok ? await response.json() : {};
	} catch {
		return {};
	}
}

// "a.b.c" → dict.a.b.c, only if it is a string
export function lookup(dict, key) {
	const value = key.split('.').reduce((node, part) => (node && typeof node === 'object' ? node[part] : undefined), dict);
	return typeof value === 'string' ? value : undefined;
}

// Spanish page response → English page response
export function translate(response, dict) {
	const headers = new Headers(response.headers);
	// The Spanish file's ETag would let the browser keep an outdated English page
	// (a 304 for /en/ after en.json changes): the English page has none.
	headers.delete('ETag');
	headers.delete('Content-Length');

	const rewriter = new HTMLRewriter()
		.on('html', { element: (el) => el.setAttribute('lang', PAGE_EN.lang) })
		.on('link[rel="canonical"]', { element: (el) => el.setAttribute('href', PAGE_EN.url) })
		.on('meta[property="og:url"]', { element: (el) => el.setAttribute('content', PAGE_EN.url) })
		.on('meta[property="og:locale"]', { element: (el) => el.setAttribute('content', PAGE_EN.locale) })
		.on('meta[property="og:locale:alternate"]', { element: (el) => el.setAttribute('content', PAGE_EN.altLocale) })
		// language switch: English is the current label
		.on('.lang-switch__label[data-lang]', {
			element: (el) => {
				if (el.getAttribute('data-lang') === PAGE_EN.lang) el.setAttribute('data-current', '');
				else el.removeAttribute('data-current');
			},
		})
		.on('[data-i18n]', {
			element: (el) => {
				const value = lookup(dict, el.getAttribute('data-i18n'));
				if (value !== undefined) el.setInnerContent(value, { html: true });
			},
		})
		.on('[data-i18n-attr]', {
			element: (el) => {
				for (const pair of el.getAttribute('data-i18n-attr').split(';')) {
					const [name, key] = pair.split(':').map((part) => part.trim());
					if (!name || !key) continue;
					const value = lookup(dict, key);
					if (value !== undefined) el.setAttribute(name, value);
				}
			},
		});

	return rewriter.transform(new Response(response.body, { status: response.status, headers }));
}

// Accept-Language: does the visitor prefer English over Spanish?
// "en-US,en;q=0.9,es;q=0.8" → true; "es-CO,es;q=0.9,en;q=0.8" → false;
// no header, or neither language listed → false (Spanish, the default).
export function prefersEnglish(header) {
	if (!header) return false;
	const ranked = header
		.split(',')
		.map((part, index) => {
			const [tag, ...params] = part.trim().toLowerCase().split(';');
			const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
			return { lang: tag.split('-')[0], q: q ? Number(q.slice(2)) : 1, index };
		})
		.filter((entry) => (entry.lang === 'en' || entry.lang === 'es') && entry.q > 0)
		.sort((a, b) => b.q - a.q || a.index - b.index);
	return ranked[0]?.lang === 'en';
}

// Value of a cookie, or undefined
export function getCookie(request, name) {
	const header = request.headers.get('Cookie') || '';
	for (const part of header.split(';')) {
		const [key, ...rest] = part.trim().split('=');
		if (key === name) return rest.join('=');
	}
	return undefined;
}
