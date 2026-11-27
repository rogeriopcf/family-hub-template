const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

export function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data, null, 2), { status, headers: { ...JSON_HEADERS, ...extra } });
}

export async function readBody(request) {
  const len = Number(request.headers.get('Content-Length') || 0);
  if (len > 100_000) throw Object.assign(new Error('Body too large'), { status: 413 });
  const ct = request.headers.get('Content-Type') || '';
  if (!ct.includes('application/json')) throw Object.assign(new Error('Content-Type must be application/json'), { status: 415 });
  const text = await request.text();
  if (text.length > 100_000) throw Object.assign(new Error('Body too large'), { status: 413 });
  try { return JSON.parse(text || '{}'); } catch { throw Object.assign(new Error('Invalid JSON'), { status: 400 }); }
}
