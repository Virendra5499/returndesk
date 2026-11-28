// Tiny browser-side fetch wrapper: throws an Error whose message is the
// server's explanation, so UI code never swallows server refusals.
export async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  let body = null;
  try { body = await res.json(); } catch { /* no JSON body */ }
  if (!res.ok) {
    const err = (body && body.error) || { code: 'UNKNOWN', message: `Request failed (${res.status})` };
    const detail = Array.isArray(err.details) ? err.details.join(', ') : err.message;
    const e = new Error(detail);
    e.code = err.code;
    e.details = err.details;
    throw e;
  }
  return body;
}
