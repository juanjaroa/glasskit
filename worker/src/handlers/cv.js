// Google Doc exported as PDF. The doc ID lives in the CV_DOC_ID secret (not in the
// public repo: with it anyone can open the whole doc). The doc must be shared as
// "anyone with the link: viewer".
export const docUrl = (id) => `https://docs.google.com/document/d/${id}/export?format=pdf`;

export function getCacheKey(request) {
	const url = new URL(request.url);
	url.search = '';
	return new Request(url.toString());
}

export async function handleCV(request, env, ctx) {
	if (request.method !== 'GET') {
		return new Response('Method not allowed', { status: 405 });
	}

	const cache = caches.default;
	const cacheKey = getCacheKey(request);

	const cachedResponse = await cache.match(cacheKey);

	if (cachedResponse) {
		console.log('[CV] cache HIT');

		const response = new Response(cachedResponse.body, {
			status: cachedResponse.status,
			headers: cachedResponse.headers,
		});
		response.headers.set('X-Cache', 'HIT');

		return response;
	}

	if (!env.CV_DOC_ID) {
		console.error('[CV] CV_DOC_ID is not configured');
		return new Response('CV not available', { status: 502 });
	}

	try {
		const response = await fetch(docUrl(env.CV_DOC_ID));

		// A doc that isn't shared as "anyone with the link" redirects to Google's
		// login page: 200 with HTML. Never cache that as the CV.
		const type = response.headers.get('content-type') || '';
		if (!response.ok || !type.includes('application/pdf')) {
			console.error(`[CV] unexpected response from Google Docs: ${response.status} ${type}`);
			return new Response('CV not available', { status: 502 });
		}

		const buffer = await response.arrayBuffer();

		const newResponse = new Response(buffer, {
			status: 200,
			headers: {
				'Content-Type': 'application/pdf',
				'Content-Disposition': 'inline; filename="CV-Juan-Roa.pdf"',
				'Cache-Control': 'public, max-age=3600, s-maxage=3600',
				'X-Cache': 'MISS',
				'X-Source': 'google-docs',
			},
		});

		ctx.waitUntil(cache.put(cacheKey, newResponse.clone()));

		console.log('[CV] cache MISS - fetched from Google Docs');
		return newResponse;
	} catch (error) {
		console.error('[CV] fetch failed:', error);
		return new Response('CV not available', { status: 502 });
	}
}
