import { json, authenticate, serverError } from '../_lib.js';

// GET /api/ping — health check. Without a key it only proves the function and the D1 binding work.
// With an X-Sync-Key header the key's format is validated too (used by the app's "Test" button).
export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: 'Database is not configured' }, 500);
  if (request.headers.has('x-sync-key')) {
    const auth = await authenticate(request, env);
    if (auth.error) return auth.error;
  }
  try {
    await env.DB.prepare('SELECT 1').first();
    return json({ ok: true, service: 'FoodMap Sync', version: 1 });
  } catch (e) {
    return serverError('ping', e);
  }
}
