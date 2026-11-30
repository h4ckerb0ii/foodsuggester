import { json, authenticate, serverError } from '../../_lib.js';

// DELETE /api/places/:id — writes a tombstone so other devices learn about the deletion.
// Always scoped to the caller's own rows (user_hash is part of the primary key).
export async function onRequestDelete({ request, env, params }) {
  const auth = await authenticate(request, env);
  if (auth.error) return auth.error;

  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  if (typeof id !== 'string' || id.length === 0 || id.length > 200) {
    return json({ error: 'Invalid id' }, 400);
  }
  try {
    await env.DB
      .prepare(
        `INSERT INTO sync_places (user_hash, id, data, updated_at, deleted) VALUES (?, ?, '{}', ?, 1)
         ON CONFLICT (user_hash, id) DO UPDATE SET data = '{}', updated_at = excluded.updated_at, deleted = 1`
      )
      .bind(auth.userHash, id, Date.now())
      .run();
    return json({ ok: true });
  } catch (e) {
    return serverError('DELETE /api/places/:id', e);
  }
}
