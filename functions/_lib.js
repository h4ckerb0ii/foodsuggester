// Shared helpers for the sync API. (No exports named onRequest*, so this file is not a route.)

export const MAX_BATCH         = 500;      // places per POST
export const MAX_BODY_BYTES    = 5_000_000;
export const MAX_ITEM_CHARS    = 10_000;   // serialized size of one place
export const MAX_ROWS_PER_USER = 20_000;
export const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

// Printable ASCII, 12–128 chars (matches the client's minimum).
const KEY_RE = /^[\x20-\x7e]{12,128}$/;

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

// The sync key *is* the identity. We store only a one-way hash of it. If the optional
// KEY_PEPPER secret is set, the hash is an HMAC, so a leaked database alone can't be
// brute-forced offline. (Changing the pepper later orphans existing data.)
export async function authenticate(request, env) {
  if (!env.DB) return { error: json({ error: 'Database is not configured' }, 500) };
  const key = request.headers.get('x-sync-key') || '';
  if (!KEY_RE.test(key)) return { error: json({ error: 'Invalid sync key' }, 401) };
  const enc = new TextEncoder();
  let digest;
  if (env.KEY_PEPPER) {
    const k = await crypto.subtle.importKey('raw', enc.encode(env.KEY_PEPPER), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    digest = await crypto.subtle.sign('HMAC', k, enc.encode(key));
  } else {
    digest = await crypto.subtle.digest('SHA-256', enc.encode(key));
  }
  return { userHash: hex(digest) };
}

export const serverError = (what, e) => {
  console.error(`${what} failed:`, e && e.message ? e.message : 'unknown'); // never log the key
  return json({ error: 'Server error' }, 500);
};
