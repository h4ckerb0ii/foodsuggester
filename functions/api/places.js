import {
  json, authenticate, serverError,
  MAX_BATCH, MAX_BODY_BYTES, MAX_ITEM_CHARS, MAX_ROWS_PER_USER, MAX_CLOCK_SKEW_MS,
} from '../_lib.js';

// GET /api/places — everything stored under the caller's key (including tombstones).
export async function onRequestGet({ request, env }) {
  const auth = await authenticate(request, env);
  if (auth.error) return auth.error;
  try {
    const { results } = await env.DB
      .prepare('SELECT id, data, updated_at, deleted FROM sync_places WHERE user_hash = ? ORDER BY updated_at')
      .bind(auth.userHash)
      .all();
    return json({ places: results });
  } catch (e) {
    return serverError('GET /api/places', e);
  }
}

// POST /api/places — body: JSON array of places. Upserts; an older write never overwrites a newer one.
export async function onRequestPost({ request, env }) {
  const auth = await authenticate(request, env);
  if (auth.error) return auth.error;

  if (Number(request.headers.get('content-length') || 0) > MAX_BODY_BYTES) {
    return json({ error: 'Payload too large' }, 413);
  }
  let body;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return json({ error: 'Payload too large' }, 413);
    body = JSON.parse(text);
  } catch {
    return json({ error: 'Invalid JSON' }, 400);
  }
  if (!Array.isArray(body) || body.length === 0 || body.length > MAX_BATCH) {
    return json({ error: `Send between 1 and ${MAX_BATCH} places per request` }, 400);
  }

  const now = Date.now();
  const rows = [];
  for (const p of body) {
    if (!p || typeof p !== 'object') continue;
    if (typeof p.id !== 'string' || p.id.length === 0 || p.id.length > 200) continue;
    if (typeof p.name !== 'string' || !p.name.trim()) continue;
    const data = JSON.stringify(p);
    if (data.length > MAX_ITEM_CHARS) continue;
    let ts = Number(p.updatedAt);
    if (!Number.isFinite(ts) || ts <= 0) ts = now;
    ts = Math.min(Math.floor(ts), now + MAX_CLOCK_SKEW_MS); // a far-future clock can't win forever
    rows.push([p.id, data, ts]);
  }

  try {
    const count = await env.DB
      .prepare('SELECT COUNT(*) AS n FROM sync_places WHERE user_hash = ?')
      .bind(auth.userHash)
      .first();
    if ((count?.n || 0) + rows.length > MAX_ROWS_PER_USER) {
      return json({ error: 'Storage limit reached' }, 413);
    }

    const stmt = env.DB.prepare(
      `INSERT INTO sync_places (user_hash, id, data, updated_at, deleted) VALUES (?, ?, ?, ?, 0)
       ON CONFLICT (user_hash, id) DO UPDATE
         SET data = excluded.data, updated_at = excluded.updated_at, deleted = 0
         WHERE excluded.updated_at >= sync_places.updated_at`
    );
    for (let i = 0; i < rows.length; i += 50) {
      await env.DB.batch(rows.slice(i, i + 50).map(([id, data, ts]) => stmt.bind(auth.userHash, id, data, ts)));
    }
    return json({ ok: true, received: body.length, stored: rows.length });
  } catch (e) {
    return serverError('POST /api/places', e);
  }
}
