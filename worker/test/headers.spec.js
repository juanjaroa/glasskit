// Security headers: the Worker and frontend/_headers must agree, and the CSP must
// allow exactly the inline scripts the pages have (by hash).
import { describe, it, expect } from 'vitest';
import worker, { SECURITY_HEADERS } from '../src';
import headersFile from '../../frontend/_headers?raw';
import indexHtml from '../../frontend/index.html?raw';
import notFoundHtml from '../../frontend/404.html?raw';

// Header lines of one block of _headers ("! Name" detaches, skipped here)
function block(path) {
	const lines = headersFile.replace(/\r/g, '').split('\n');
	const start = lines.indexOf(path);
	const out = {};
	for (const line of lines.slice(start + 1)) {
		if (!/^\s+\S/.test(line)) break;
		const m = line.trim().match(/^([\w-]+):\s*(.+)$/);
		if (m) out[m[1]] = m[2];
	}
	return out;
}

async function sha256(text) {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
	return `'sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}'`;
}

describe('security headers', () => {
	it('_headers (/*) and SECURITY_HEADERS have the same values', () => {
		expect(block('/*')).toEqual(SECURITY_HEADERS);
	});

	it('the CSP allows each inline script by its hash, and only those', async () => {
		const csp = SECURITY_HEADERS['Content-Security-Policy'];
		const allowed = csp.match(/'sha256-[^']+'/g);
		const needed = [];
		for (const html of [indexHtml, notFoundHtml]) {
			// the browser hashes the text with \n line ends; JSON-LD is data, the CSP doesn't apply to it
			const scripts = /<script(?: type="speculationrules")?>([\s\S]*?)<\/script>/g;
			for (const [, code] of html.replace(/\r\n?/g, '\n').matchAll(scripts)) needed.push(await sha256(code));
		}
		expect(needed.sort()).toEqual(allowed.sort());
		expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
	});

	it('no inline event handlers (the CSP would block them)', () => {
		for (const html of [indexHtml, notFoundHtml]) expect(html).not.toMatch(/\son[a-z]+="/);
	});

	it('the social preview image keeps its CORP exception', async () => {
		const env = {
			ASSETS: { fetch: async () => new Response('img', { headers: { 'Cross-Origin-Resource-Policy': 'cross-origin' } }) },
		};
		const res = await worker.fetch(new Request('https://jroa.win/img/jjr-avatar.png'), env, {});
		expect(res.headers.get('Cross-Origin-Resource-Policy')).toBe('cross-origin');
		expect(block('/img/jjr-avatar.png')['Cross-Origin-Resource-Policy']).toBe('cross-origin');
	});
});
