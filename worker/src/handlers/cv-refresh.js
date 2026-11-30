import { getCacheKey } from './cv';

// Constant-time comparison (timingSafeEqual needs equal lengths, checked first)
function safeEqual(a, b) {
	const enc = new TextEncoder();
	const x = enc.encode(a);
	const y = enc.encode(b);
	return x.byteLength === y.byteLength && crypto.subtle.timingSafeEqual(x, y);
}

// Empties the cached CV. Note: the Cache API is per data center, so this only
// clears the copy in the data center that handles this request; the others keep
// serving theirs until it expires (max 1 h, see cv.js).
export async function handleCVRefresh(request, env, ctx) {
	if (request.method !== 'POST') {
		return new Response('Method not allowed', { status: 405 });
	}

	const authHeader = request.headers.get('authorization') || '';

	// No secret configured → endpoint closed (otherwise "Bearer undefined" would pass)
	if (!env.CV_REFRESH_SECRET || !safeEqual(authHeader, `Bearer ${env.CV_REFRESH_SECRET}`)) {
		return new Response('Unauthorized', { status: 401 });
	}

	const cache = caches.default;

	const url = new URL(request.url);
	url.pathname = '/api/cv';
	url.search = '';

	const fakeRequest = new Request(url.toString());

	const cacheKey = getCacheKey(fakeRequest);

	const deleted = await cache.delete(cacheKey);

	console.log('[CV] cache cleared via refresh endpoint');

	return new Response(JSON.stringify({ ok: true, deleted }), {
		headers: { 'Content-Type': 'application/json' },
	});
}