// English version (/en/), home language detection and en.json coverage.
// The assets binding is faked: "/" is a small Spanish page, "/404" a 404 page and
// "/i18n/en.json" the dictionary given to each test.
import { describe, it, expect, vi } from 'vitest';
import worker from '../src';
import { prefersEnglish, lookup } from '../src/i18n';
import indexHtml from '../../frontend/index.html?raw';
import notFoundHtml from '../../frontend/404.html?raw';
import en from '../../frontend/i18n/en.json';

const PAGE = `<!DOCTYPE html><html lang="es"><head>
<title data-i18n="meta.title">Juan Roa · Desarrollador</title>
<meta name="description" content="Hola" data-i18n-attr="content:meta.description">
<link rel="canonical" href="https://jroa.win/">
<meta property="og:url" content="https://jroa.win/">
<meta property="og:locale" content="es_ES">
<meta property="og:locale:alternate" content="en_US">
</head><body>
<a class="lang-switch"><span class="lang-switch__label" data-lang="es" data-current>ES</span><span class="lang-switch__label" data-lang="en">EN</span></a>
<h2 data-i18n="about.title">Sobre mí</h2>
<p data-i18n="about.missing">Texto sin traducir</p>
<img alt="Retrato" data-i18n-attr="alt:about.alt; aria-label:about.nope">
</body></html>`;

const NOT_FOUND = '<html lang="es"><body><h1 data-i18n="notFound.title">Página no encontrada</h1></body></html>';

const DICT = {
	meta: { title: 'Juan Roa · Developer', description: 'Hi' },
	about: { title: 'About <em>me</em>', alt: 'Portrait' },
	notFound: { title: 'Page not found' },
};

function makeEnv(dict = DICT) {
	const ASSETS = {
		fetch: vi.fn(async (input) => {
			const { pathname } = new URL(input.url ?? input);
			const html = { 'Content-Type': 'text/html; charset=utf-8', ETag: '"abc"' };
			if (pathname === '/') return new Response(PAGE, { headers: html });
			if (pathname === '/404') return new Response(NOT_FOUND, { headers: html });
			if (pathname === '/i18n/en.json') return Response.json(dict);
			return new Response('Not found', { status: 404 });
		}),
	};
	return { ASSETS };
}

const get = (path, headers = {}, env = makeEnv()) => worker.fetch(new Request(`https://jroa.win${path}`, { headers }), env, {});

describe('/en/', () => {
	it('serves index.html translated, with English page metadata', async () => {
		const res = await get('/en/');
		const html = await res.text();
		expect(res.status).toBe(200);
		expect(res.headers.get('ETag')).toBeNull();
		expect(html).toContain('<html lang="en">');
		expect(html).toContain('<title data-i18n="meta.title">Juan Roa · Developer</title>');
		expect(html).toContain('content="Hi"');
		expect(html).toContain('<link rel="canonical" href="https://jroa.win/en/">');
		expect(html).toContain('<meta property="og:url" content="https://jroa.win/en/">');
		expect(html).toContain('<meta property="og:locale" content="en_US">');
		expect(html).toContain('<meta property="og:locale:alternate" content="es_ES">');
		expect(html).toContain('<h2 data-i18n="about.title">About <em>me</em></h2>');
		expect(html).toContain('alt="Portrait"');
	});

	it('keeps the Spanish text when a key is missing', async () => {
		const html = await (await get('/en/')).text();
		expect(html).toContain('Texto sin traducir');
		expect(html).not.toContain('aria-label=');
	});

	it('marks English as the current language in the switch', async () => {
		const html = await (await get('/en/')).text();
		expect(html).toContain('<span class="lang-switch__label" data-lang="es">ES</span>');
		expect(html).toContain('<span class="lang-switch__label" data-lang="en" data-current="">EN</span>');
	});

	it('works with an empty or broken dictionary (Spanish texts)', async () => {
		const env = makeEnv();
		env.ASSETS.fetch.mockImplementation(async (input) =>
			new URL(input.url ?? input).pathname === '/' ? new Response(PAGE) : new Response('{oops', { status: 200 }),
		);
		const res = await get('/en/', {}, env);
		const html = await res.text();
		expect(res.status).toBe(200);
		expect(html).toContain('<html lang="en">');
		expect(html).toContain('Sobre mí');
	});

	it('/en redirects to /en/', async () => {
		const res = await get('/en?x=1');
		expect(res.status).toBe(301);
		expect(res.headers.get('Location')).toBe('https://jroa.win/en/?x=1');
	});

	it('unknown /en/ paths get the English 404', async () => {
		const res = await get('/en/nope');
		expect(res.status).toBe(404);
		expect(await res.text()).toContain('Page not found');
	});

	it('unknown Spanish paths keep the Spanish 404', async () => {
		const res = await get('/nope');
		expect(res.status).toBe(404);
		expect(await res.text()).toContain('Página no encontrada');
	});
});

describe('home language', () => {
	it('English browser -> 302 to /en/', async () => {
		const res = await get('/?a=1', { 'Accept-Language': 'en-US,en;q=0.9,es;q=0.5' });
		expect(res.status).toBe(302);
		expect(res.headers.get('Location')).toBe('/en/?a=1');
	});

	it('Spanish browser, or no header (crawlers) -> Spanish home', async () => {
		for (const headers of [{ 'Accept-Language': 'es-CO,es;q=0.9,en;q=0.8' }, {}]) {
			const res = await get('/', headers);
			expect(res.status).toBe(200);
			expect(await res.text()).toContain('<html lang="es">');
			expect(res.headers.get('Vary')).toContain('Accept-Language');
		}
	});

	it('the switch cookie wins over the browser language', async () => {
		const es = await get('/', { 'Accept-Language': 'en-US', Cookie: 'theme=dark; lang=es' });
		expect(es.status).toBe(200);
		const enChoice = await get('/', { 'Accept-Language': 'es', Cookie: 'lang=en' });
		expect(enChoice.status).toBe(302);
	});

	it('a prerender of / (language switch on /en/) is never redirected', async () => {
		const res = await get('/', { 'Sec-Purpose': 'prefetch;prerender', 'Accept-Language': 'en-US', Cookie: 'lang=en' });
		expect(res.status).toBe(200);
		expect(await res.text()).toContain('<html lang="es">');
		expect(res.headers.get('Vary')).toContain('Sec-Purpose');
	});

	it('/en/ never redirects back (no loop)', async () => {
		const res = await get('/en/', { 'Accept-Language': 'es', Cookie: 'lang=es' });
		expect(res.status).toBe(200);
	});

	it('prefersEnglish reads quality values and order', () => {
		expect(prefersEnglish('en')).toBe(true);
		expect(prefersEnglish('fr-FR,fr;q=0.9,en;q=0.8')).toBe(true);
		expect(prefersEnglish('es;q=0.5,en;q=0.9')).toBe(true);
		expect(prefersEnglish('es,en')).toBe(false);
		expect(prefersEnglish('de-DE,fr;q=0.8')).toBe(false);
		expect(prefersEnglish('en;q=0')).toBe(false);
		expect(prefersEnglish(undefined)).toBe(false);
	});
});

// Every key used in index.html and 404.html has its English text in en.json,
// and en.json has no leftovers. Fails while a section is half done, by design.
describe('en.json coverage', () => {
	const used = new Set();
	for (const html of [indexHtml, notFoundHtml]) {
		for (const [, key] of html.matchAll(/data-i18n="([^"]+)"/g)) used.add(key);
		for (const [, attrs] of html.matchAll(/data-i18n-attr="([^"]+)"/g)) {
			for (const pair of attrs.split(';')) used.add(pair.split(':')[1].trim());
		}
	}
	const defined = new Set();
	const walk = (node, prefix) => {
		for (const [k, v] of Object.entries(node)) {
			if (typeof v === 'string') defined.add(prefix + k);
			else walk(v, `${prefix}${k}.`);
		}
	};
	walk(en, '');

	it('every data-i18n key in index.html is translated', () => {
		expect([...used].filter((key) => lookup(en, key) === undefined)).toEqual([]);
	});

	it('en.json has no unused keys', () => {
		expect([...defined].filter((key) => !used.has(key))).toEqual([]);
	});
});
