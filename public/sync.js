// ===== FOODMAP CLOUD SYNC =====
// Two-way sync between local IndexedDB and Cloudflare D1 via Pages Functions.
// Sync key acts as the user identity — same key on every device = shared data.

const SYNC_KEY_LS  = 'foodmap_sync_key';
const LAST_SYNC_LS = 'foodmap_last_sync';

let _syncStatus = 'idle'; // idle | syncing | synced | error | offline | no-key
let _syncInProgress = false;

// ---- Key storage ----

function getSyncKey() { return localStorage.getItem(SYNC_KEY_LS) || ''; }
function storeSyncKey(k) {
  k ? localStorage.setItem(SYNC_KEY_LS, k.trim())
    : localStorage.removeItem(SYNC_KEY_LS);
}
function getLastSync() { return parseInt(localStorage.getItem(LAST_SYNC_LS) || '0'); }
function setLastSync(ts) { localStorage.setItem(LAST_SYNC_LS, String(ts)); }
function formatLastSync() {
  const ts = getLastSync();
  if (!ts) return 'Never synced';
  const d = new Date(ts);
  const now = new Date();
  if (now - d < 60000) return 'Just now';
  if (now - d < 3600000) return `${Math.floor((now - d) / 60000)} min ago`;
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// ---- Status broadcasting ----

function setSyncStatus(s) {
  _syncStatus = s;
  document.dispatchEvent(new CustomEvent('sync-status', { detail: s }));
}
function getSyncStatus() { return _syncStatus; }

// ---- Low-level API helpers ----

async function apiFetch(path, opts = {}) {
  const key = getSyncKey();
  if (!key) throw new Error('no-key');
  return fetch(path, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      'X-Sync-Key': key,
      ...(opts.headers || {}),
    },
  });
}

async function fetchServerPlaces() {
  const res = await apiFetch('/api/places');
  if (res.status === 401) throw new Error('Invalid sync key');
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(typeof err.error === 'string' ? err.error.slice(0, 200) : `Server error ${res.status}`);
  }
  const data = await res.json();
  return Array.isArray(data && data.places) ? data.places : [];
}

async function pushPlaces(places) {
  // The server accepts at most 500 places per request, so send in chunks
  for (let i = 0; i < places.length; i += 200) {
    const res = await apiFetch('/api/places', {
      method: 'POST',
      body: JSON.stringify(places.slice(i, i + 200)),
    });
    if (res.status === 401) throw new Error('Invalid sync key');
    if (!res.ok) throw new Error(`Push failed: HTTP ${res.status}`);
  }
}

// Best-effort delete. Failures are surfaced via the sync status dot (not silently
// swallowed); a full sync reconciles. `key` lets callers target a previous key.
async function pushDelete(id, key = getSyncKey()) {
  if (!key) return false;
  try {
    const res = await fetch(`/api/places/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { 'X-Sync-Key': key },
    });
    if (!res.ok) { setSyncStatus('error'); return false; }
    return true;
  } catch {
    setSyncStatus(navigator.onLine ? 'error' : 'offline');
    return false;
  }
}

// Remove the cloud copy stored under a (previous / weak) key.
async function purgeCloudCopy(key) {
  if (!key) return 0;
  const res = await fetch('/api/places', {
    headers: { 'X-Sync-Key': key, 'Content-Type': 'application/json' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  const entries = Array.isArray(data.places) ? data.places : [];
  let removed = 0;
  for (const e of entries) {
    if (e && typeof e.id === 'string' && !e.deleted && await pushDelete(e.id, key)) removed++;
  }
  return removed;
}

// Low-level DB write that preserves the caller's updatedAt value exactly
async function rawPutPlace(place) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('places', 'readwrite');
    tx.objectStore('places').put(place);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// ---- Full two-way sync ----

async function syncWithServer() {
  const key = getSyncKey();
  if (!key) { setSyncStatus('no-key'); return { ok: false, reason: 'no-key' }; }
  if (!navigator.onLine) { setSyncStatus('offline'); return { ok: false, reason: 'offline' }; }
  if (_syncInProgress) return { ok: false, reason: 'in-progress' };

  _syncInProgress = true;
  setSyncStatus('syncing');

  try {
    const [serverEntries, localPlaces] = await Promise.all([
      fetchServerPlaces(),
      getAllPlaces(),
    ]);

    // Server data is untrusted: drop malformed envelopes before using them
    const validEntries = serverEntries.filter(e =>
      e && typeof e === 'object' && typeof e.id === 'string' && e.id.length > 0 &&
      e.id.length <= 200 && Number.isFinite(e.updated_at));

    const localMap  = new Map(localPlaces.map(p => [p.id, p]));
    const serverMap = new Map(validEntries.map(e => [e.id, e]));

    // --- Server → Local ---
    let pulled = 0;
    for (const entry of validEntries) {
      if (entry.deleted) {
        if (localMap.has(entry.id)) {
          await deletePlace(entry.id);
          pulled++;
        }
        continue;
      }
      let parsed;
      try { parsed = JSON.parse(entry.data); } catch { continue; }
      // Whitelist/coerce every field, and force the record key to the envelope id so a
      // crafted payload can't overwrite a different local record.
      const serverPlace = sanitizePlace(parsed, entry.id);
      if (!serverPlace.name) continue;
      serverPlace.updatedAt = entry.updated_at;

      const local = localMap.get(entry.id);
      if (!local || entry.updated_at > (local.updatedAt || 0)) {
        await rawPutPlace(serverPlace);
        pulled++;
      }
    }

    // --- Local → Server ---
    const toPush = localPlaces.filter(p => {
      const serverEntry = serverMap.get(p.id);
      return !serverEntry || (p.updatedAt || 0) > serverEntry.updated_at;
    });
    await pushPlaces(toPush);

    setLastSync(Date.now());
    setSyncStatus('synced');
    return { ok: true, pulled, pushed: toPush.length };

  } catch (err) {
    setSyncStatus(navigator.onLine ? 'error' : 'offline');
    return { ok: false, reason: err.message };
  } finally {
    _syncInProgress = false;
  }
}

// Push a single change immediately after a user action (best-effort)
async function pushSingleChange(place) {
  if (!getSyncKey() || !navigator.onLine) return;
  try {
    await pushPlaces([place]);
  } catch (err) {
    // Not silent: flag it so the user sees the red sync dot; a full sync reconciles.
    setSyncStatus('error');
  }
}

// Validate a key by pinging the server
async function testSyncConnection(key) {
  if (typeof key !== 'string' || key.length < MIN_SYNC_KEY_LEN) return false;
  try {
    const res = await fetch('/api/ping', {
      headers: { 'X-Sync-Key': key, 'Content-Type': 'application/json' },
    });
    return res.ok;
  } catch {
    return false;
  }
}

// Auto-sync on page focus (after coming back to the tab)
function initSync() {
  if (!getSyncKey()) return;
  syncWithServer();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && getSyncKey()) {
      // Only re-sync if it's been > 2 minutes since last sync
      if (Date.now() - getLastSync() > 2 * 60 * 1000) syncWithServer();
    }
  });
}
