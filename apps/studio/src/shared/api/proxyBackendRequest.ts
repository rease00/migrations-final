export async function proxyBackendRequest(
  request: Request,
  pathSegments: string[],
): Promise<Response> {
  const path = pathSegments.map(encodeURIComponent).join('/');
  const API_BASE = (typeof process !== 'undefined' && process.env.VITE_API_BASE_URL)
    || 'https://v-flow-ai-api.1wasim9851229685.workers.dev';
  const url = new URL(`${API_BASE}/${path}`);

  const reqUrl = new URL(request.url);
  reqUrl.searchParams.forEach((value, key) => {
    url.searchParams.set(key, value);
  });

  let body: string | undefined;
  const method = request.method;
  if (method !== 'GET' && method !== 'HEAD') {
    try {
      body = await request.clone().text();
    } catch {
      body = undefined;
    }
  }

  return fetch(url.toString(), {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...Object.fromEntries(request.headers.entries()),
    },
    body: body ?? null,
  });
}
