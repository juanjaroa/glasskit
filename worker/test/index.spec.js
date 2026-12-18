// Contact endpoint: every success and failure path. The handler is called
// directly with a fake env; outbound fetch (Turnstile siteverify, Brevo) is
// mocked, so no real email is sent and no real secret is needed.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import worker, { SECURITY_HEADERS } from '../src';
import { handleContactForm } from '../src/handlers/contact';
import { docUrl } from '../src/handlers/cv';

const VALID = {
	name: 'Ada Lovelace',
	email: 'ada@example.com',
	reason: 'job',
	message: 'Hola, me gustaría hablar contigo.',
	company: '',
	elapsedMs: 8000,
	turnstileToken: 'token-ok',
};

const SITEVERIFY_OK = { success: true, action: 'contact', hostname: 'jroa.win' };

function makeEnv(overrides = {}) {
	return {
		CONTACT_DRY_RUN: 'false',
		BREVO_API_KEY: 'test-brevo-key',
		TURNSTILE_SECRET: 'test-turnstile-secret',
		TURNSTILE_HOSTNAMES: 'jroa.win,www.jroa.win',
		CONTACT_RATE_LIMITER: { limit: vi.fn(async () => ({ success: true })) },
		CV_DOC_ID: 'test-doc-id',
		...overrides,
	};
}

function post(body, headers = {}) {
	return new Request('https://jroa.win/api/contact', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Origin: 'https://jroa.win', 'CF-Connecting-IP': '203.0.113.7', ...headers },
		body: typeof body === 'string' ? body : JSON.stringify(body),
	});
}

// Routes outbound calls: siteverify -> `verify`, Brevo -> `brevo` (queue of responses)
function mockFetch({ verify = SITEVERIFY_OK, brevo = [] } = {}) {
	const brevoQueue = [...brevo];
	return vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
		const href = String(url);
		if (href.includes('siteverify')) {
			if (verify instanceof Error) throw verify;
			return Response.json(verify);
		}
		if (href.includes('api.brevo.com')) {
			const next = brevoQueue.shift() ?? { status: 201 };
			return new Response(next.body ?? '{"messageId":"x"}', { status: next.status });
		}
		throw new Error(`unexpected fetch: ${href}`);
	});
}

const brevoCalls = (spy) => spy.mock.calls.filter(([url]) => String(url).includes('api.brevo.com'));

async function call(request, env = makeEnv()) {
	const res = await handleContactForm(request, env);
	return { res, body: await res.json().catch(() => null) };
}

// (console.error isn't mocked: the Workers pool doesn't allow spying on console)
afterEach(() => vi.restoreAllMocks());

describe('routing', () => {
	it('unknown paths return 404', async () => {
		const res = await worker.fetch(new Request('https://jroa.win/nope'), makeEnv(), {});
		expect(res.status).toBe(404);
	});

	it('unknown page -> styled 404.html from the assets, still status 404', async () => {
		// Fake assets: only /404 exists
		const ASSETS = {
			fetch: vi.fn(async (input) =>
				new URL(input.url ?? input).pathname === '/404'
					? new Response('<h1>404</h1>', { headers: { 'Content-Type': 'text/html' } })
					: new Response('Not found', { status: 404 }),
			),
		};
		const res = await worker.fetch(new Request('https://jroa.win/a/b'), makeEnv({ ASSETS }), {});
		expect(res.status).toBe(404);
		expect(res.headers.get('Content-Type')).toBe('text/html');
		expect(await res.text()).toBe('<h1>404</h1>');
		expect(String(ASSETS.fetch.mock.calls[1][0])).toBe('https://jroa.win/404');
	});

	it('existing files are served from the assets', async () => {
		const ASSETS = { fetch: vi.fn(async () => new Response('<h1>Portfolio</h1>', { headers: { 'Content-Type': 'text/html' } })) };
		const res = await worker.fetch(new Request('https://jroa.win/'), makeEnv({ ASSETS }), {});
		expect(res.status).toBe(200);
		expect(await res.text()).toBe('<h1>Portfolio</h1>');
		expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
	});

	it('www and the old subdomain redirect to jroa.win, keeping path and query', async () => {
		const ASSETS = { fetch: vi.fn() };
		for (const host of ['www.jroa.win', 'glass-layout.jroa.win']) {
			for (const path of ['/', '/styles/styles.css?v=2', '/api/cv']) {
				const res = await worker.fetch(new Request(`https://${host}${path}`), makeEnv({ ASSETS }), {});
				expect(res.status).toBe(301);
				expect(res.headers.get('Location')).toBe(`https://jroa.win${path}`);
			}
		}
		expect(ASSETS.fetch).not.toHaveBeenCalled();
	});

	it('local hosts are not redirected', async () => {
		const ASSETS = { fetch: vi.fn(async () => new Response('ok')) };
		const res = await worker.fetch(new Request('http://localhost:8787/'), makeEnv({ ASSETS }), {});
		expect(res.status).toBe(200);
	});

	it('unknown API path -> plain-text 404, assets not used', async () => {
		const ASSETS = { fetch: vi.fn() };
		const res = await worker.fetch(new Request('https://jroa.win/api/nope'), makeEnv({ ASSETS }), {});
		expect(res.status).toBe(404);
		expect(await res.text()).toBe('Not found');
		expect(ASSETS.fetch).not.toHaveBeenCalled();
	});
});

describe('request checks', () => {
	it('OPTIONS answers the CORS preflight', async () => {
		const req = new Request('https://jroa.win/api/contact', { method: 'OPTIONS', headers: { Origin: 'https://jroa.win' } });
		const res = await handleContactForm(req, makeEnv());
		expect(res.status).toBe(204);
		expect(res.headers.get('Access-Control-Allow-Origin')).toBe('https://jroa.win');
	});

	it('GET is not allowed', async () => {
		const { res } = await call(new Request('https://jroa.win/api/contact'));
		expect(res.status).toBe(405);
	});

	it('foreign origin is forbidden', async () => {
		const { res, body } = await call(post(VALID, { Origin: 'https://evil.example' }));
		expect(res.status).toBe(403);
		expect(body.error).toBe('forbidden');
	});

	it('non-JSON content type is rejected', async () => {
		const { res, body } = await call(post('name=x', { 'Content-Type': 'application/x-www-form-urlencoded' }));
		expect(res.status).toBe(400);
		expect(body.error).toBe('bad_request');
	});

	it('malformed JSON is rejected', async () => {
		const { res, body } = await call(post('{nope'));
		expect(res.status).toBe(400);
		expect(body.error).toBe('bad_request');
	});
});

describe('bot traps (fake success, nothing sent)', () => {
	it('honeypot filled', async () => {
		const spy = mockFetch();
		const { res, body } = await call(post({ ...VALID, company: 'ACME' }));
		expect(res.status).toBe(200);
		expect(body).toEqual({ ok: true });
		expect(spy).not.toHaveBeenCalled();
	});

	it('form filled too fast', async () => {
		const spy = mockFetch();
		const { body } = await call(post({ ...VALID, elapsedMs: 500 }));
		expect(body).toEqual({ ok: true });
		expect(spy).not.toHaveBeenCalled();
	});

	it('missing fill time', async () => {
		const spy = mockFetch();
		const { elapsedMs, ...rest } = VALID;
		const { body } = await call(post(rest));
		expect(body).toEqual({ ok: true });
		expect(spy).not.toHaveBeenCalled();
	});
});

describe('rate limit', () => {
	it('over the limit -> 429, keyed by IP', async () => {
		const spy = mockFetch();
		const env = makeEnv({ CONTACT_RATE_LIMITER: { limit: vi.fn(async () => ({ success: false })) } });
		const { res, body } = await call(post(VALID), env);
		expect(res.status).toBe(429);
		expect(body.error).toBe('rate_limited');
		expect(env.CONTACT_RATE_LIMITER.limit).toHaveBeenCalledWith({ key: '203.0.113.7' });
		expect(spy).not.toHaveBeenCalled();
	});
});

describe('validation', () => {
	it.each([
		['name', { name: 'A' }],
		['name', { name: 'x'.repeat(101) }],
		['email', { email: 'not-an-email' }],
		['email', { email: `${'a'.repeat(250)}@x.com` }],
		['reason', { reason: 'other' }],
		['message', { message: 'corto' }],
		['message', { message: 'x'.repeat(1001) }],
	])('invalid %s -> 400 with the field listed', async (field, patch) => {
		const spy = mockFetch();
		const { res, body } = await call(post({ ...VALID, ...patch }));
		expect(res.status).toBe(400);
		expect(body.error).toBe('validation');
		expect(body.fields).toContain(field);
		expect(spy).not.toHaveBeenCalled();
	});
});

describe('turnstile', () => {
	it('missing token -> 403 captcha', async () => {
		mockFetch();
		const { res, body } = await call(post({ ...VALID, turnstileToken: '' }));
		expect(res.status).toBe(403);
		expect(body.error).toBe('captcha');
	});

	it('rejected token -> 403 captcha', async () => {
		mockFetch({ verify: { success: false, 'error-codes': ['invalid-input-response'] } });
		const { body } = await call(post(VALID));
		expect(body.error).toBe('captcha');
	});

	it('wrong action -> 403 captcha', async () => {
		mockFetch({ verify: { ...SITEVERIFY_OK, action: 'signup' } });
		const { body } = await call(post(VALID));
		expect(body.error).toBe('captcha');
	});

	it('hostname not allowed -> 403 captcha', async () => {
		mockFetch({ verify: { ...SITEVERIFY_OK, hostname: 'evil.example' } });
		const { body } = await call(post(VALID));
		expect(body.error).toBe('captcha');
	});

	it('test-key answer (no action, example.com) only passes if example.com is allowed', async () => {
		const testAnswer = { success: true, hostname: 'example.com' };
		mockFetch({ verify: testAnswer });
		expect((await call(post(VALID))).body.error).toBe('captcha'); // production hostnames
		vi.restoreAllMocks();
		mockFetch({ verify: testAnswer });
		const dev = makeEnv({ CONTACT_DRY_RUN: 'true', TURNSTILE_HOSTNAMES: 'example.com,localhost' });
		expect((await call(post(VALID), dev)).body).toEqual({ ok: true, dryRun: true });
	});

	it('missing action from a real hostname -> 403 captcha', async () => {
		mockFetch({ verify: { success: true, hostname: 'jroa.win' } });
		expect((await call(post(VALID))).body.error).toBe('captcha');
	});

	it('siteverify unreachable -> 403 captcha', async () => {
		mockFetch({ verify: new Error('network down') });
		const { body } = await call(post(VALID));
		expect(body.error).toBe('captcha');
	});

	it('secret not configured -> 403 captcha', async () => {
		const spy = mockFetch();
		const { body } = await call(post(VALID), makeEnv({ TURNSTILE_SECRET: undefined }));
		expect(body.error).toBe('captcha');
		expect(spy).not.toHaveBeenCalled();
	});

	it('sends secret, token and visitor IP to siteverify', async () => {
		const spy = mockFetch();
		await call(post(VALID), makeEnv({ CONTACT_DRY_RUN: 'true' }));
		const [, init] = spy.mock.calls.find(([url]) => String(url).includes('siteverify'));
		const params = new URLSearchParams(init.body);
		expect(params.get('secret')).toBe('test-turnstile-secret');
		expect(params.get('response')).toBe('token-ok');
		expect(params.get('remoteip')).toBe('203.0.113.7');
	});
});

describe('sending', () => {
	it('dry run: validated, nothing sent', async () => {
		const spy = mockFetch();
		const { res, body } = await call(post(VALID), makeEnv({ CONTACT_DRY_RUN: 'true' }));
		expect(res.status).toBe(200);
		expect(body).toEqual({ ok: true, dryRun: true });
		expect(brevoCalls(spy)).toHaveLength(0);
	});

	it('success: owner email + auto-reply, generic response', async () => {
		const spy = mockFetch();
		const { res, body } = await call(post(VALID));
		expect(res.status).toBe(200);
		expect(body).toEqual({ ok: true });
		const calls = brevoCalls(spy);
		expect(calls).toHaveLength(2);
		const [owner, reply] = calls.map(([, init]) => JSON.parse(init.body));
		expect(calls[0][1].headers['api-key']).toBe('test-brevo-key');
		expect(owner.to).toEqual([{ email: 'contact@jroa.win' }]);
		expect(owner.replyTo.email).toBe('ada@example.com');
		expect(owner.subject).toBe('[Oportunidad laboral] Nuevo mensaje de Ada Lovelace');
		expect(reply.to).toEqual([{ email: 'ada@example.com', name: 'Ada Lovelace' }]);
		expect(reply.subject).toBe('Gracias por escribirme');
	});

	it('both emails carry a plain-text version and Brevo tags; auto-reply is marked Auto-Submitted', async () => {
		const spy = mockFetch();
		await call(post({ ...VALID, message: 'Primera línea\nSegunda <b>línea</b>' }));
		const [owner, reply] = brevoCalls(spy).map(([, init]) => JSON.parse(init.body));
		expect(owner.tags).toEqual(['contact-form', 'owner']);
		expect(owner.textContent).toContain('Primera línea\nSegunda <b>línea</b>'); // plain text: not escaped
		expect(owner.textContent).toContain('Motivo: Oportunidad laboral');
		expect(owner.headers).toBeUndefined();
		expect(reply.tags).toEqual(['contact-form', 'auto-reply']);
		expect(reply.headers).toEqual({ 'Auto-Submitted': 'auto-replied' });
		expect(reply.textContent).toContain('Hola, Ada Lovelace:');
		expect(owner.textContent).not.toContain('Idioma');
	});

	it('lang=en: English auto-reply; owner email stays Spanish and flags it', async () => {
		const spy = mockFetch();
		await call(post({ ...VALID, name: 'Eve <b>', lang: 'en' }));
		const [owner, reply] = brevoCalls(spy).map(([, init]) => JSON.parse(init.body));
		expect(reply.subject).toBe('Thanks for getting in touch');
		expect(reply.textContent).toContain('Hi Eve <b>,');
		expect(reply.textContent).toContain('Best regards,\nJuan Roa');
		expect(reply.htmlContent).toContain('<p>Hi Eve &lt;b&gt;,</p>');
		expect(owner.subject).toBe('[Oportunidad laboral] Nuevo mensaje de Eve <b>');
		expect(owner.textContent).toContain('Motivo: Oportunidad laboral\nIdioma: EN');
		expect(owner.htmlContent).toContain('<strong>Idioma:</strong><br>EN');
	});

	it('unknown lang -> Spanish auto-reply, not a validation error', async () => {
		const spy = mockFetch();
		const { res } = await call(post({ ...VALID, lang: 'fr' }));
		expect(res.status).toBe(200);
		const reply = JSON.parse(brevoCalls(spy)[1][1].body);
		expect(reply.subject).toBe('Gracias por escribirme');
	});

	it.each([['missing', undefined], ['empty', '']])('reason %s -> sent as Consulta general', async (_, reason) => {
		const spy = mockFetch();
		const { res } = await call(post({ ...VALID, reason }));
		expect(res.status).toBe(200);
		const owner = JSON.parse(brevoCalls(spy)[0][1].body);
		expect(owner.subject).toBe('[Consulta general] Nuevo mensaje de Ada Lovelace');
	});

	it('escapes HTML and keeps line breaks; subject is plain text', async () => {
		const spy = mockFetch();
		await call(post({ ...VALID, name: 'Eve <b>x</b>', message: '<script>alert(1)</script>\nSegunda línea' }));
		const owner = JSON.parse(brevoCalls(spy)[0][1].body);
		expect(owner.htmlContent).not.toContain('<script>');
		expect(owner.htmlContent).toContain('&lt;script&gt;');
		expect(owner.htmlContent).toContain('<br>Segunda línea');
		expect(owner.subject).toBe('[Oportunidad laboral] Nuevo mensaje de Eve <b>x</b>');
	});

	it('owner email fails -> 502 send_failed, provider detail not exposed', async () => {
		mockFetch({ brevo: [{ status: 401, body: '{"message":"Key not found","code":"unauthorized"}' }] });
		const { res, body } = await call(post(VALID));
		expect(res.status).toBe(502);
		expect(body).toEqual({ ok: false, error: 'send_failed' });
		expect(JSON.stringify(body)).not.toContain('Key not found');
	});

	it('only the auto-reply fails -> still success', async () => {
		mockFetch({ brevo: [{ status: 201 }, { status: 500 }] });
		const { res, body } = await call(post(VALID));
		expect(res.status).toBe(200);
		expect(body).toEqual({ ok: true });
	});

	it('Brevo key missing -> 500 send_failed', async () => {
		mockFetch();
		const { res, body } = await call(post(VALID), makeEnv({ BREVO_API_KEY: undefined }));
		expect(res.status).toBe(500);
		expect(body.error).toBe('send_failed');
	});
});

// CV endpoint: Google Docs export and the edge cache are mocked (the real cache
// storage trips miniflare's isolated storage on Windows).
describe('cv', () => {
	const CV_URL = 'https://jroa.win/api/cv';
	const ctx = () => ({ waitUntil: vi.fn() });
	let cache;

	beforeEach(() => {
		cache = {
			match: vi.spyOn(caches.default, 'match').mockResolvedValue(undefined),
			put: vi.spyOn(caches.default, 'put').mockResolvedValue(undefined),
			delete: vi.spyOn(caches.default, 'delete').mockResolvedValue(true),
		};
	});

	function mockGoogle(body, type) {
		return vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(body, { headers: { 'Content-Type': type } }));
	}

	it('serves the doc exported as PDF', async () => {
		const spy = mockGoogle('%PDF-1.4', 'application/pdf');
		const res = await worker.fetch(new Request(CV_URL), makeEnv(), ctx());
		expect(res.status).toBe(200);
		expect(res.headers.get('Content-Type')).toBe('application/pdf');
		expect(res.headers.get('Content-Disposition')).toContain('filename=');
		expect(String(spy.mock.calls[0][0])).toBe(docUrl('test-doc-id'));
		expect(docUrl('abc')).toBe('https://docs.google.com/document/d/abc/export?format=pdf');
		expect(cache.put).toHaveBeenCalledOnce();
	});

	it('CV_DOC_ID not configured -> 502, Google not called', async () => {
		const spy = vi.spyOn(globalThis, 'fetch');
		const res = await worker.fetch(new Request(CV_URL), makeEnv({ CV_DOC_ID: undefined }), ctx());
		expect(res.status).toBe(502);
		expect(spy).not.toHaveBeenCalled();
	});

	it('every Worker response carries the security headers', async () => {
		mockGoogle('%PDF-1.4', 'application/pdf');
		const responses = [
			await worker.fetch(new Request(CV_URL), makeEnv(), ctx()),
			await worker.fetch(new Request('https://jroa.win/api/contact', { method: 'GET' }), makeEnv(), ctx()),
			await worker.fetch(new Request('https://jroa.win/nope'), makeEnv(), ctx()),
		];
		for (const res of responses) {
			expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
			expect(res.headers.get('X-Frame-Options')).toBe('SAMEORIGIN');
			expect(res.headers.get('Content-Security-Policy')).toBe(SECURITY_HEADERS['Content-Security-Policy']);
			expect(res.headers.get('Cross-Origin-Opener-Policy')).toBe('same-origin');
			expect(res.headers.get('Cross-Origin-Resource-Policy')).toBe('same-origin');
			expect(res.headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
		}
		// handler headers are kept
		expect(responses[0].headers.get('Content-Type')).toBe('application/pdf');
	});

	it('cache hit: served without calling Google', async () => {
		cache.match.mockResolvedValue(new Response('%PDF-1.4', { headers: { 'Content-Type': 'application/pdf' } }));
		const spy = vi.spyOn(globalThis, 'fetch');
		const res = await worker.fetch(new Request(CV_URL), makeEnv(), ctx());
		expect(res.headers.get('X-Cache')).toBe('HIT');
		expect(spy).not.toHaveBeenCalled();
	});

	it('doc not public (Google login HTML) -> 502, not cached', async () => {
		mockGoogle('<html>login</html>', 'text/html; charset=utf-8');
		const c = ctx();
		const res = await worker.fetch(new Request(CV_URL), makeEnv(), c);
		expect(res.status).toBe(502);
		expect(c.waitUntil).not.toHaveBeenCalled();
		expect(cache.put).not.toHaveBeenCalled();
	});

	it('Google unreachable -> 502', async () => {
		vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('network'));
		const res = await worker.fetch(new Request(CV_URL), makeEnv(), ctx());
		expect(res.status).toBe(502);
	});

	it('non-GET -> 405', async () => {
		const res = await worker.fetch(new Request(CV_URL, { method: 'POST' }), makeEnv(), ctx());
		expect(res.status).toBe(405);
	});

	it('refresh without a configured secret -> 401, even with "Bearer undefined"', async () => {
		const req = new Request(`${CV_URL}/refresh`, { method: 'POST', headers: { Authorization: 'Bearer undefined' } });
		const res = await worker.fetch(req, makeEnv(), ctx());
		expect(res.status).toBe(401);
		expect(cache.delete).not.toHaveBeenCalled();
	});

	it('refresh with a wrong token -> 401, with the right one -> ok', async () => {
		const env = makeEnv({ CV_REFRESH_SECRET: 's3cret' });
		const bad = new Request(`${CV_URL}/refresh`, { method: 'POST', headers: { Authorization: 'Bearer nope' } });
		expect((await worker.fetch(bad, env, ctx())).status).toBe(401);
		const good = new Request(`${CV_URL}/refresh`, { method: 'POST', headers: { Authorization: 'Bearer s3cret' } });
		const res = await worker.fetch(good, env, ctx());
		expect(res.status).toBe(200);
		expect((await res.json()).ok).toBe(true);
		expect(String(cache.delete.mock.calls[0][0].url)).toBe(CV_URL);
	});
});
