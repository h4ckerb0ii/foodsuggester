let allPlaces = [];
let currentView = 'grid';
let activeFilters = { country: 'all', category: 'all', priceLevel: 'all', sort: 'name-asc', search: '', tab: 'all' };
let editingPlace = null;
let pendingPersonalRating = 0;
let geocodingActive = false;
let geocodingCancelled = false;
let enrichActive = false;
let enrichCancelled = false;

const STAR_LABELS = ['', 'Disappointing', 'Average', 'Good', 'Great', 'Excellent'];

const PRICE_LABELS = { '-1': 'Unknown', '1': '$', '2': '$$', '3': '$$$', '4': '$$$$' };
const PRICE_DISPLAY = {
  '-1': '<span class="price-unknown">?</span>',
  '1':  '<span class="price-1">$</span>',
  '2':  '<span class="price-2">$$</span>',
  '3':  '<span class="price-3">$$$</span>',
  '4':  '<span class="price-4">$$$$</span>',
};

// Google Places API (New) v1 price level → our 1-4 scale
const GOOGLE_PRICE_MAP = {
  'PRICE_LEVEL_FREE': 1,
  'PRICE_LEVEL_INEXPENSIVE': 1,
  'PRICE_LEVEL_MODERATE': 2,
  'PRICE_LEVEL_EXPENSIVE': 3,
  'PRICE_LEVEL_VERY_EXPENSIVE': 4,
};

// ===== INIT =====

async function init() {
  initTheme();
  await initDB();
  await loadPlaces();
  setupEventListeners();
  await updateStats();
  document.addEventListener('sync-status', handleSyncStatus);
  initSync();
}

// ===== THEME =====

function initTheme() {
  const saved = localStorage.getItem('foodmap_theme') || 'dark';
  applyTheme(saved);
}

function applyTheme(theme) {
  if (theme === 'light') {
    document.documentElement.dataset.theme = 'light';
  } else {
    delete document.documentElement.dataset.theme;
  }
  const icon = document.querySelector('#btn-theme i');
  if (icon) icon.className = theme === 'light' ? 'fas fa-sun' : 'fas fa-moon';
}

function toggleTheme() {
  const isLight = document.documentElement.dataset.theme === 'light';
  const next = isLight ? 'dark' : 'light';
  localStorage.setItem('foodmap_theme', next);
  applyTheme(next);
}

async function loadPlaces() {
  // Defense in depth: re-validate every record before it reaches the UI, so legacy or
  // tampered IndexedDB data (from older imports/syncs) can never inject markup or URLs.
  allPlaces = (await getAllPlaces())
    .filter(p => p && typeof p.id === 'string')
    .map(p => sanitizePlace(p, p.id));
  renderFilters();
  applyAndRender();
}

// ===== FILTER / SORT =====

function getFilteredSorted() {
  let places = [...allPlaces];
  if (activeFilters.search) {
    const q = activeFilters.search.toLowerCase();
    places = places.filter(p =>
      (p.name || '').toLowerCase().includes(q) ||
      (p.address || '').toLowerCase().includes(q) ||
      (p.category || '').toLowerCase().includes(q) ||
      (p.country || '').toLowerCase().includes(q)
    );
  }
  if (activeFilters.tab === 'tried')      places = places.filter(p => p.tried);
  if (activeFilters.country !== 'all')    places = places.filter(p => p.country === activeFilters.country);
  if (activeFilters.category !== 'all')   places = places.filter(p => p.category === activeFilters.category);
  if (activeFilters.priceLevel !== 'all') places = places.filter(p => String(p.priceLevel) === activeFilters.priceLevel);

  switch (activeFilters.sort) {
    case 'name-asc':        places.sort((a, b) => (a.name || '').localeCompare(b.name || '')); break;
    case 'name-desc':       places.sort((a, b) => (b.name || '').localeCompare(a.name || '')); break;
    case 'rating-desc':     places.sort((a, b) => b.rating - a.rating); break;
    case 'rating-asc':      places.sort((a, b) => a.rating - b.rating); break;
    case 'price-asc':       places.sort((a, b) => (a.priceLevel < 0 ? 999 : a.priceLevel) - (b.priceLevel < 0 ? 999 : b.priceLevel)); break;
    case 'price-desc':      places.sort((a, b) => (b.priceLevel < 0 ? -1 : b.priceLevel) - (a.priceLevel < 0 ? -1 : a.priceLevel)); break;
    case 'country-asc':     places.sort((a, b) => (a.country || '').localeCompare(b.country || '')); break;
    case 'date-desc':       places.sort((a, b) => new Date(b.savedDate) - new Date(a.savedDate)); break;
    case 'date-asc':        places.sort((a, b) => new Date(a.savedDate) - new Date(b.savedDate)); break;
    case 'my-rating-desc':  places.sort((a, b) => (b.personalRating || 0) - (a.personalRating || 0)); break;
    case 'my-rating-asc':   places.sort((a, b) => (a.personalRating || 0) - (b.personalRating || 0)); break;
  }
  return places;
}

function applyAndRender() {
  const filtered = getFilteredSorted();
  document.getElementById('result-count').textContent = `${filtered.length} place${filtered.length !== 1 ? 's' : ''}`;
  if (currentView === 'map') {
    const count = showPlacesOnMap(filtered, (place) => openDetailModal(place));
    document.getElementById('map-no-coords').style.display = count === 0 ? 'flex' : 'none';
  } else {
    renderCards(filtered);
  }
}

// ===== RENDER =====

function renderCards(places) {
  const grid = document.getElementById('places-grid');
  if (places.length === 0) {
    const isTried = activeFilters.tab === 'tried';
    grid.innerHTML = `<div class="empty-state">
      <div class="empty-icon">${isTried ? '⭐' : '🍽️'}</div>
      <p>${isTried ? 'No tried places yet' : 'No places found'}</p>
      <span>${isTried ? 'Open a place and tap "Mark as Tried" to log your visits' : 'Try adjusting your filters or importing a file'}</span>
    </div>`;
    return;
  }
  grid.innerHTML = places.map(p => createCard(p)).join('');
}

function createCard(p) {
  const priceHtml = PRICE_DISPLAY[String(p.priceLevel)] || PRICE_DISPLAY['-1'];
  const stars = p.rating > 0 ? renderStars(p.rating, p.ratingCount) : '<span class="no-rating">No rating</span>';
  const hasCoords = p.latitude != null && p.longitude != null;
  const locationLine = p.address || p.country || 'No location';
  const geocodedBadge = !hasCoords ? `<span class="no-coords-badge" title="No coordinates — use Geocode to fetch">📍?</span>` : '';
  const triedBadge = p.tried ? `<span class="tried-badge"><i class="fas fa-circle-check"></i> Tried</span>` : '';
  const myRating = p.personalRating > 0
    ? `<div class="card-my-rating"><span class="my-label">My:</span> ${'★'.repeat(p.personalRating)}${'☆'.repeat(5 - p.personalRating)} <span class="my-label">${STAR_LABELS[p.personalRating]}</span></div>`
    : '';
  const myReview = p.personalReview
    ? `<p class="card-my-review"><i class="fas fa-quote-left"></i> ${escapeHtml(p.personalReview.substring(0, 80))}${p.personalReview.length > 80 ? '…' : ''}</p>`
    : '';
  return `
  <div class="place-card${p.tried ? ' is-tried' : ''}" data-id="${escapeAttr(p.id)}">
    <div class="card-header">
      <div class="card-header-left">
        <span class="category-badge" data-category="${escapeAttr(p.category)}">${escapeHtml(p.category)}</span>
        ${triedBadge}
      </div>
      <div class="card-actions">
        ${hasCoords ? `<button class="btn-icon" data-action="map" data-id="${escapeAttr(p.id)}" title="View on map"><i class="fas fa-map-marker-alt"></i></button>` : ''}
        <button class="btn-icon${p.tried ? ' btn-tried-active' : ''}" data-action="tried" data-id="${escapeAttr(p.id)}" title="${p.tried ? 'Unmark as tried' : 'Mark as tried'}"><i class="fas fa-circle-check"></i></button>
        <button class="btn-icon btn-delete" data-action="delete" data-id="${escapeAttr(p.id)}" title="Delete"><i class="fas fa-trash"></i></button>
      </div>
    </div>
    <h3 class="card-name">${escapeHtml(p.name)} ${geocodedBadge}</h3>
    <p class="card-address"><i class="fas fa-location-dot"></i> ${escapeHtml(locationLine)}</p>
    <div class="card-meta">
      <span class="card-country"><i class="fas fa-globe"></i> ${escapeHtml(p.country || 'Unknown')}</span>
      <div class="card-price">${priceHtml}</div>
    </div>
    <div class="card-rating">${stars}</div>
    ${myRating}
    ${myReview}
    ${p.notes && !myReview ? `<p class="card-notes">${escapeHtml(p.notes.substring(0, 80))}${p.notes.length > 80 ? '…' : ''}</p>` : ''}
  </div>`;
}

function renderStars(rating, ratingCount) {
  rating = Number.isFinite(Number(rating)) ? Number(rating) : 0;
  ratingCount = Number.isFinite(Number(ratingCount)) ? Number(ratingCount) : 0;
  const clamped = Math.max(0, Math.min(5, rating));
  const full = Math.floor(clamped);
  const half = clamped % 1 >= 0.5 ? 1 : 0;
  const empty = Math.max(0, 5 - full - half);
  const countHtml = ratingCount > 0
    ? `<span class="rating-count">(${ratingCount.toLocaleString()})</span>`
    : '';
  return `<span class="stars">${'★'.repeat(full)}${half ? '½' : ''}${'☆'.repeat(empty)}<span class="rating-num">${rating.toFixed(1)}</span>${countHtml}</span>`;
}

function renderFilters() {
  const countries   = [...new Set(allPlaces.map(p => p.country).filter(Boolean))].sort();
  const categories  = [...new Set(allPlaces.map(p => p.category).filter(Boolean))].sort();
  const priceLevels = [...new Set(
    allPlaces.map(p => String(p.priceLevel)).filter(p => p !== 'undefined' && p !== 'NaN')
  )];

  const preserve = (el, fn) => { const v = el.value; fn(); el.value = v; };

  preserve(document.getElementById('filter-country'), () => {
    document.getElementById('filter-country').innerHTML = '<option value="all">All Countries</option>' +
      countries.map(c => `<option value="${escapeAttr(c)}">${escapeHtml(c)}</option>`).join('');
  });
  preserve(document.getElementById('filter-category'), () => {
    document.getElementById('filter-category').innerHTML = '<option value="all">All Cuisines</option>' +
      categories.map(c => `<option value="${escapeAttr(c)}">${escapeHtml(c)}</option>`).join('');
  });
  preserve(document.getElementById('filter-price'), () => {
    document.getElementById('filter-price').innerHTML = '<option value="all">All Prices</option>' +
      ['-1','1','2','3','4'].filter(p => priceLevels.includes(p))
        .map(p => `<option value="${p}">${PRICE_LABELS[p]}</option>`).join('');
  });
}

async function updateStats() {
  const stats = await getStats();
  document.getElementById('stat-total').textContent = stats.total;
  document.getElementById('stat-countries').textContent = stats.countries;
  document.getElementById('stat-categories').textContent = stats.categories;

  const noCoords = allPlaces.filter(p => p.latitude == null || p.longitude == null).length;
  const geocodeBtn = document.getElementById('btn-geocode');
  geocodeBtn.style.display = noCoords > 0 ? 'flex' : 'none';
  geocodeBtn.querySelector('.geocode-count').textContent = noCoords;

  // Show Enrich button whenever an API key is set and there are places
  document.getElementById('btn-enrich').style.display =
    (loadApiKey() && allPlaces.length > 0) ? 'flex' : 'none';

  // Update tried tab count badge
  const triedCount = allPlaces.filter(p => p.tried).length;
  document.getElementById('tried-count').textContent = triedCount;
}

// ===== EVENT LISTENERS =====

function setupEventListeners() {
  document.getElementById('filter-country').addEventListener('change', e => { activeFilters.country = e.target.value; applyAndRender(); });
  document.getElementById('filter-category').addEventListener('change', e => { activeFilters.category = e.target.value; applyAndRender(); });
  document.getElementById('filter-price').addEventListener('change', e => { activeFilters.priceLevel = e.target.value; applyAndRender(); });
  document.getElementById('filter-sort').addEventListener('change', e => { activeFilters.sort = e.target.value; applyAndRender(); });
  document.getElementById('search-input').addEventListener('input', e => { activeFilters.search = e.target.value; applyAndRender(); });

  document.getElementById('btn-grid').addEventListener('click', () => setView('grid'));
  document.getElementById('btn-list').addEventListener('click', () => setView('list'));
  document.getElementById('btn-map').addEventListener('click', () => setView('map'));

  const dropzone = document.getElementById('dropzone');
  // (replaces inline onclick handlers so CSP can forbid inline scripts)
  dropzone.addEventListener('click', () => document.getElementById('file-input').click());
  dropzone.addEventListener('dragover', e => { e.preventDefault(); dropzone.classList.add('drag-over'); });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('drag-over'));
  dropzone.addEventListener('drop', e => { e.preventDefault(); dropzone.classList.remove('drag-over'); handleFiles(e.dataTransfer.files); });
  document.getElementById('file-input').addEventListener('change', e => handleFiles(e.target.files));

  document.getElementById('btn-clear-all').addEventListener('click', confirmClearAll);
  document.getElementById('btn-add-manual').addEventListener('click', openAddModal);
  document.getElementById('btn-geocode').addEventListener('click', startGeocoding);
  document.getElementById('btn-geocode-cancel').addEventListener('click', cancelGeocoding);
  document.getElementById('btn-enrich').addEventListener('click', enrichAllPlaces);
  document.getElementById('btn-enrich-cancel').addEventListener('click', () => { enrichCancelled = true; });
  document.getElementById('btn-theme').addEventListener('click', toggleTheme);
  document.getElementById('btn-settings').addEventListener('click', openSettingsModal);

  // Settings modal handlers
  document.getElementById('btn-save-settings').addEventListener('click', async () => {
    const googleKey = document.getElementById('api-key-input').value.trim();
    const syncKey   = document.getElementById('sync-key-input').value.trim();
    const prevSyncKey = getSyncKey();
    const keyChanged = syncKey !== prevSyncKey;

    // A new sync key must be strong enough to act as a credential
    if (syncKey && keyChanged && syncKey.length < MIN_SYNC_KEY_LEN) {
      showToast(`Sync key must be at least ${MIN_SYNC_KEY_LEN} characters — click Generate for a strong one`, 'warning');
      return;
    }
    // Switching keys would upload this device's places into the NEW key's cloud account
    const switching = !!(syncKey && prevSyncKey && keyChanged);
    if (switching && !confirm('You are switching sync keys.\n\nThe places on this device will be uploaded to the cloud account of the NEW key, and merged with anything already there.\n\nContinue?')) {
      return;
    }

    saveApiKey(googleKey);
    saveEnrichSettings({
      overwritePrice:  document.getElementById('overwrite-price').checked,
      overwriteRating: document.getElementById('overwrite-rating').checked,
    });
    storeSyncKey(syncKey);
    if (keyChanged) setLastSync(0);
    document.getElementById('settings-modal').classList.remove('open');
    updateStats();
    showToast('Settings saved', 'success');
    // Trigger a sync if the key changed or is newly set
    if (syncKey && keyChanged) {
      const result = await syncWithServer();
      if (result.ok) {
        await loadPlaces();
        await updateStats();
        showToast(`Initial sync done — ${result.pulled} places pulled`, 'success');
        // Offer to remove the old (possibly weak) key's cloud copy so it can't be read via the old key
        if (switching && confirm('Sync to the new key succeeded.\n\nDelete the cloud copy stored under your PREVIOUS key? (Recommended if the old key was weak or shared.)')) {
          try {
            const n = await purgeCloudCopy(prevSyncKey);
            showToast(`Removed ${n} places stored under the old key`, 'success');
          } catch (err) {
            showToast(`Could not clean up old key: ${err.message}`, 'error');
          }
        }
      } else {
        showToast(`Sync failed: ${result.reason}`, 'error');
      }
    }
  });
  document.getElementById('btn-generate-sync').addEventListener('click', () => {
    document.getElementById('sync-key-input').value = generateSyncKey();
    showToast('New key generated — copy it to a password manager, then click Save', 'info');
  });
  document.getElementById('btn-test-key').addEventListener('click', () => {
    const key = document.getElementById('api-key-input').value.trim();
    if (!key) { showToast('Enter an API key first', 'warning'); return; }
    testApiKey(key);
  });
  document.getElementById('btn-toggle-key').addEventListener('click', () => {
    const input = document.getElementById('api-key-input');
    const icon = document.querySelector('#btn-toggle-key i');
    input.type = input.type === 'password' ? 'text' : 'password';
    icon.className = input.type === 'password' ? 'fas fa-eye' : 'fas fa-eye-slash';
  });

  // Sync settings
  document.getElementById('btn-sync-now').addEventListener('click', async () => {
    const result = await syncWithServer();
    await loadPlaces();
    await updateStats();
    document.getElementById('sync-last-time').textContent = formatLastSync();
    if (result.ok) showToast(`Synced — ${result.pulled} pulled, ${result.pushed} pushed`, 'success');
    else showToast(`Sync failed: ${result.reason}`, 'error');
  });
  document.getElementById('btn-test-sync').addEventListener('click', async () => {
    const key = document.getElementById('sync-key-input').value.trim();
    if (key.length < MIN_SYNC_KEY_LEN) { showToast(`Key must be at least ${MIN_SYNC_KEY_LEN} characters`, 'warning'); return; }
    const btn = document.getElementById('btn-test-sync');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> Testing…';
    const ok = await testSyncConnection(key);
    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-plug"></i> Test';
    if (ok) showToast('Connection works ✓', 'success');
    else showToast('Could not connect — is the app deployed with D1 binding?', 'error');
  });

  // Tab bar
  document.getElementById('tab-all').addEventListener('click', () => setActiveTab('all'));
  document.getElementById('tab-tried').addEventListener('click', () => setActiveTab('tried'));

  // Event delegation for place cards
  document.getElementById('places-grid').addEventListener('click', (e) => {
    const actionBtn = e.target.closest('[data-action]');
    if (actionBtn) {
      const { action, id } = actionBtn.dataset;
      if (action === 'map')   switchToMap(id);
      if (action === 'delete') confirmDelete(id);
      if (action === 'tried')  quickToggleTried(id);
      return;
    }
    const card = e.target.closest('.place-card');
    if (!card) return;
    const place = allPlaces.find(p => p.id === card.dataset.id);
    if (place) openDetailModal(place);
  });

  document.querySelectorAll('.modal-close').forEach(btn => {
    btn.addEventListener('click', () => document.querySelectorAll('.modal').forEach(m => m.classList.remove('open')));
  });
  document.querySelectorAll('.modal').forEach(m => {
    m.addEventListener('click', e => { if (e.target === m) m.classList.remove('open'); });
  });

  document.getElementById('detail-edit-btn').addEventListener('click', openEditFromDetail);
  document.getElementById('edit-form').addEventListener('submit', saveEdit);

  // Personal experience section
  document.getElementById('btn-tried-toggle').addEventListener('click', toggleTriedFromDetail);
  document.getElementById('btn-save-personal').addEventListener('click', savePersonalReview);
  document.getElementById('star-picker').addEventListener('click', (e) => {
    const star = e.target.closest('[data-star]');
    if (!star) return;
    const n = parseInt(star.dataset.star);
    pendingPersonalRating = pendingPersonalRating === n ? 0 : n; // tap same star to clear
    updateStarPicker(pendingPersonalRating);
  });
}

// ===== VIEWS =====

function setView(view) {
  currentView = view;
  document.querySelectorAll('.view-btn').forEach(b => b.classList.remove('active'));
  document.getElementById(`btn-${view}`).classList.add('active');

  const grid = document.getElementById('places-grid');
  const mapContainer = document.getElementById('map-container');

  if (view === 'map') {
    grid.style.display = 'none';
    mapContainer.style.display = 'block';
    if (!mapInstance) initMap('map-view');
    invalidateMapSize();
  } else {
    grid.style.display = '';
    mapContainer.style.display = 'none';
    grid.className = view === 'list' ? 'places-list' : 'places-grid';
  }
  applyAndRender();
}

function switchToMap(placeId) {
  setView('map');
  const place = allPlaces.find(p => p.id === placeId);
  if (place) setTimeout(() => focusPlace(place), 300);
}

// ===== FILE HANDLING =====

async function handleFiles(files) {
  if (!files || files.length === 0) return;
  showToast('Parsing files…', 'info');
  let totalAdded = 0, totalDups = 0;
  for (const file of files) {
    try {
      const places = await parseFile(file);
      if (places.length === 0) { showToast(`No places found in ${file.name}`, 'warning'); continue; }
      const result = await addPlaces(places);
      totalAdded += result.added;
      totalDups += result.duplicates;
    } catch (err) {
      showToast(`Error parsing ${file.name}: ${err.message}`, 'error');
    }
  }
  document.getElementById('file-input').value = '';
  await loadPlaces();
  await updateStats();
  if (totalAdded > 0 || totalDups > 0) {
    showToast(
      `Added ${totalAdded} place${totalAdded !== 1 ? 's' : ''}` +
      (totalDups > 0 ? ` · ${totalDups} duplicate${totalDups !== 1 ? 's' : ''} skipped` : ''),
      'success'
    );
  }
  if (totalAdded > 0) syncWithServer().then(r => { if (r.ok) loadPlaces(); });
}

// ===== GEOCODING =====

async function geocodeSinglePlace(place) {
  const query = place.country ? `${place.name}, ${place.country}` : place.name;
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=1&addressdetails=1`;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'FoodMap/1.0 (personal food places sorter)' } });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data.length) return null;
    const r = data[0];
    return {
      latitude: parseFloat(r.lat),
      longitude: parseFloat(r.lon),
      address: r.display_name || place.address,
      country: r.address?.country || place.country,
      countryCode: (r.address?.country_code || place.countryCode || '').toUpperCase(),
      geocoded: true,
    };
  } catch { return null; }
}

async function startGeocoding() {
  if (geocodingActive) return;
  const toGeocode = allPlaces.filter(p => p.latitude == null || p.longitude == null);
  if (toGeocode.length === 0) { showToast('All places already have coordinates!', 'info'); return; }

  geocodingActive = true;
  geocodingCancelled = false;

  const progressEl = document.getElementById('geocode-progress');
  const countEl    = document.getElementById('geocode-progress-text');
  const btn        = document.getElementById('btn-geocode');
  const cancelBtn  = document.getElementById('btn-geocode-cancel');
  progressEl.style.display = 'flex';
  btn.style.display = 'none';
  cancelBtn.style.display = 'flex';

  let done = 0, found = 0;
  const total = toGeocode.length;

  try {
    for (const place of toGeocode) {
      if (geocodingCancelled) break;
      countEl.textContent = `Geocoding ${done + 1} / ${total}…`;
      const result = await geocodeSinglePlace(place);
      if (result) { await updatePlace({ ...place, ...result, updatedAt: Date.now() }); found++; }
      done++;
      await new Promise(r => setTimeout(r, 1100));
    }
  } finally {
    geocodingActive = false;
    progressEl.style.display = 'none';
    cancelBtn.style.display = 'none';
  }

  await loadPlaces();
  await updateStats();
  showToast(
    geocodingCancelled
      ? `Geocoding cancelled — ${found} of ${done} resolved`
      : `Geocoding complete — ${found} of ${total} resolved`,
    found > 0 ? 'success' : 'warning'
  );
}

function cancelGeocoding() { geocodingCancelled = true; }

// ===== GOOGLE PLACES ENRICHMENT =====

function loadApiKey() {
  return localStorage.getItem('foodmap_google_api_key') || '';
}
function saveApiKey(key) {
  key ? localStorage.setItem('foodmap_google_api_key', key.trim())
      : localStorage.removeItem('foodmap_google_api_key');
}
function loadEnrichSettings() {
  return {
    overwritePrice:  localStorage.getItem('foodmap_overwrite_price')  === 'true',
    overwriteRating: localStorage.getItem('foodmap_overwrite_rating') === 'true',
  };
}
function saveEnrichSettings(s) {
  localStorage.setItem('foodmap_overwrite_price',  String(s.overwritePrice));
  localStorage.setItem('foodmap_overwrite_rating', String(s.overwriteRating));
}

async function fetchGooglePlaceData(place, apiKey) {
  const query = place.country ? `${place.name}, ${place.country}` : place.name;
  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': 'places.priceLevel,places.rating,places.userRatingCount',
    },
    body: JSON.stringify({ textQuery: query, maxResultCount: 1, languageCode: 'en' }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || `HTTP ${res.status}`);
  }

  const data = await res.json();
  if (!data.places?.length) return null;

  const p = data.places[0];
  return {
    priceLevel:  GOOGLE_PRICE_MAP[p.priceLevel] ?? -1,
    rating:      p.rating ?? 0,
    ratingCount: p.userRatingCount ?? 0,
  };
}

async function enrichAllPlaces() {
  const apiKey = loadApiKey();
  if (!apiKey) { openSettingsModal(); showToast('Enter your Google Places API key first', 'warning'); return; }
  if (enrichActive) return;
  if (allPlaces.length === 0) { showToast('No places to enrich', 'info'); return; }

  enrichActive = true;
  enrichCancelled = false;

  const settings   = loadEnrichSettings();
  const progressEl = document.getElementById('enrich-progress');
  const countEl    = document.getElementById('enrich-progress-text');
  const btn        = document.getElementById('btn-enrich');
  const cancelBtn  = document.getElementById('btn-enrich-cancel');
  progressEl.style.display = 'flex';
  btn.style.display = 'none';
  cancelBtn.style.display = 'flex';

  let done = 0, updated = 0, failed = 0;
  const total = allPlaces.length;

  try {
    for (const place of allPlaces) {
      if (enrichCancelled) break;
      countEl.textContent = `Fetching ${done + 1} / ${total} — ${place.name.substring(0, 28)}`;

      try {
        const result = await fetchGooglePlaceData(place, apiKey);
        if (result) {
          const changed = { ...place };
          let didChange = false;

          // Update price level: always if overwritePrice is on, otherwise only if unknown (-1)
          if (result.priceLevel >= 0 && (settings.overwritePrice || place.priceLevel === -1)) {
            changed.priceLevel = result.priceLevel;
            didChange = true;
          }
          // Update rating: always if overwriteRating is on, otherwise only if unset (0)
          if (result.rating > 0 && (settings.overwriteRating || place.rating === 0)) {
            changed.rating = result.rating;
            didChange = true;
          }
          // Always store ratingCount (purely additive, never overwrites user data)
          if (result.ratingCount > 0) {
            changed.ratingCount = result.ratingCount;
            didChange = true;
          }

          if (didChange) { changed.updatedAt = Date.now(); await updatePlace(changed); updated++; }
        }
      } catch (err) {
        // Stop on auth/quota errors; skip on "not found" type errors
        if (/PERMISSION_DENIED|403|invalid|quota/i.test(err.message)) {
          showToast(`API error: ${err.message}`, 'error');
          break;
        }
        failed++; // surfaced after the run instead of being silently ignored
      }

      done++;
      await new Promise(r => setTimeout(r, 300)); // ~3 req/sec, well within free quota
    }
  } finally {
    enrichActive = false;
    progressEl.style.display = 'none';
    cancelBtn.style.display = 'none';
  }

  await loadPlaces();
  await updateStats();
  showToast(
    enrichCancelled
      ? `Enrichment cancelled — ${updated} of ${done} updated`
      : `Enrichment complete — ${updated} of ${total} updated`,
    updated > 0 ? 'success' : 'warning'
  );
  if (failed > 0) showToast(`${failed} lookup${failed !== 1 ? 's' : ''} failed (network or API error)`, 'warning');
}

async function testApiKey(key) {
  const btn = document.getElementById('btn-test-key');
  btn.disabled = true;
  btn.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> Testing…';
  try {
    const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': key,
        'X-Goog-FieldMask': 'places.displayName',
      },
      body: JSON.stringify({ textQuery: "McDonald's Singapore", maxResultCount: 1 }),
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error.message);
    showToast('API key works!', 'success');
  } catch (err) {
    showToast(`Key test failed: ${err.message}`, 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-vial"></i> Test Key';
  }
}

function openSettingsModal() {
  const settings = loadEnrichSettings();
  document.getElementById('api-key-input').value = loadApiKey();
  document.getElementById('overwrite-price').checked  = settings.overwritePrice;
  document.getElementById('overwrite-rating').checked = settings.overwriteRating;
  document.getElementById('api-key-input').type = 'password';
  document.querySelector('#btn-toggle-key i').className = 'fas fa-eye';
  document.getElementById('sync-key-input').value = getSyncKey();
  document.getElementById('sync-last-time').textContent = formatLastSync();
  document.getElementById('settings-modal').classList.add('open');
  const k = getSyncKey();
  if (k && k.length < MIN_SYNC_KEY_LEN) {
    showToast('Your sync key is short and easy to guess — click Generate, then Save to upgrade it', 'warning');
  }
}

// ===== MODALS =====

function openDetailModal(place) {
  if (!place) return;
  editingPlace = place;
  const m = document.getElementById('detail-modal');
  m.querySelector('#detail-name').textContent = place.name;
  m.querySelector('#detail-category').textContent = place.category;
  m.querySelector('#detail-category').dataset.category = place.category;
  m.querySelector('#detail-country').textContent = place.country || 'Unknown';
  m.querySelector('#detail-address').textContent = place.address || 'No address on file — use Geocode to fetch';
  m.querySelector('#detail-price').innerHTML = PRICE_DISPLAY[String(place.priceLevel)] || PRICE_DISPLAY['-1'];

  if (place.rating > 0) {
    m.querySelector('#detail-rating').innerHTML = renderStars(place.rating, 0);
    const countEl = m.querySelector('#detail-rating-count');
    if (place.ratingCount > 0) {
      countEl.textContent = `${place.ratingCount.toLocaleString()} Google reviews`;
      countEl.style.display = '';
    } else {
      countEl.style.display = 'none';
    }
  } else {
    m.querySelector('#detail-rating').textContent = 'No rating';
    m.querySelector('#detail-rating-count').style.display = 'none';
  }

  m.querySelector('#detail-phone').textContent = place.phone || 'N/A';
  // Links are built with DOM APIs and only http(s) URLs are ever linked (blocks javascript:)
  const siteEl = m.querySelector('#detail-website');
  const siteUrl = safeUrl(place.website);
  siteEl.textContent = '';
  if (siteUrl) {
    const a = document.createElement('a');
    a.href = siteUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = siteUrl;
    siteEl.appendChild(a);
  } else {
    siteEl.textContent = 'N/A';
  }
  const mapsLink = m.querySelector('#detail-maps-link');
  const mapsUrl = safeUrl(place.googleMapsUrl);
  mapsLink.href = mapsUrl || '#';
  mapsLink.style.display = mapsUrl ? '' : 'none';
  m.querySelector('#detail-notes').textContent = place.notes || '';
  m.querySelector('#detail-notes-row').style.display = place.notes ? '' : 'none';
  m.querySelector('#detail-tags').innerHTML = (place.tags || []).map(t => `<span class="tag">${escapeHtml(t)}</span>`).join('');
  renderPersonalSection(place);
  m.classList.add('open');
}

function openAddModal() {
  editingPlace = null;
  document.getElementById('edit-modal-title').textContent = 'Add Place';
  document.getElementById('edit-form').reset();
  document.getElementById('edit-modal').classList.add('open');
}

function openEditFromDetail() {
  if (!editingPlace) return;
  const p = editingPlace;
  document.getElementById('detail-modal').classList.remove('open');
  document.getElementById('edit-modal-title').textContent = 'Edit Place';
  document.getElementById('edit-name').value    = p.name || '';
  document.getElementById('edit-address').value = p.address || '';
  document.getElementById('edit-country').value = p.country || '';
  document.getElementById('edit-category').value = p.category || 'Other';
  document.getElementById('edit-price').value   = String(p.priceLevel);
  document.getElementById('edit-rating').value  = p.rating || '';
  document.getElementById('edit-phone').value   = p.phone || '';
  document.getElementById('edit-website').value = p.website || '';
  document.getElementById('edit-lat').value     = p.latitude ?? '';
  document.getElementById('edit-lng').value     = p.longitude ?? '';
  document.getElementById('edit-notes').value   = p.notes || '';
  document.getElementById('edit-modal').classList.add('open');
}

async function saveEdit(e) {
  e.preventDefault();
  const updated = editingPlace
    ? { ...editingPlace }
    : { id: '', source: 'manual', savedDate: new Date().toISOString() };
  updated.name       = document.getElementById('edit-name').value.trim();
  updated.address    = document.getElementById('edit-address').value.trim();
  updated.country    = document.getElementById('edit-country').value.trim();
  updated.category   = document.getElementById('edit-category').value;
  updated.priceLevel = parseInt(document.getElementById('edit-price').value, 10);
  updated.rating     = parseFloat(document.getElementById('edit-rating').value) || 0;
  updated.phone      = document.getElementById('edit-phone').value.trim();
  const rawWebsite   = document.getElementById('edit-website').value.trim();
  updated.website    = safeUrl(rawWebsite);
  const rawLat = document.getElementById('edit-lat').value;
  const rawLng = document.getElementById('edit-lng').value;
  updated.latitude   = rawLat !== '' ? parseFloat(rawLat) : null;
  updated.longitude  = rawLng !== '' ? parseFloat(rawLng) : null;
  updated.notes      = document.getElementById('edit-notes').value.trim();
  updated.updatedAt = Date.now();

  // Validate before saving, with feedback instead of silently dropping bad input
  if (rawWebsite && !updated.website) { showToast('Website must be a valid http(s) address', 'warning'); return; }
  if ((updated.latitude !== null && !(Math.abs(updated.latitude) <= 90)) ||
      (updated.longitude !== null && !(Math.abs(updated.longitude) <= 180))) {
    showToast('Latitude must be −90…90 and longitude −180…180', 'warning'); return;
  }
  if (!updated.id) updated.id = generateId(updated);
  const clean = sanitizePlace(updated, updated.id);
  if (!clean.name) { showToast('Name is required', 'warning'); return; }
  if (editingPlace) {
    await updatePlace(clean);
  } else {
    await addPlaces([clean]);
  }
  updated.id = clean.id;
  Object.assign(updated, clean);
  document.getElementById('edit-modal').classList.remove('open');
  await loadPlaces();
  await updateStats();
  pushSingleChange(clean);
  showToast('Place saved!', 'success');
}

async function confirmDelete(id) {
  if (!confirm('Delete this place?')) return;
  document.querySelectorAll('.modal').forEach(m => m.classList.remove('open'));
  await deletePlace(id);
  pushDelete(id);
  await loadPlaces();
  await updateStats();
  showToast('Place deleted', 'info');
}

async function confirmClearAll() {
  if (!confirm('Delete ALL places? This cannot be undone.')) return;
  // Also tombstone them in the cloud, otherwise the next sync would restore everything
  const ids = allPlaces.map(p => p.id);
  await clearAllPlaces();
  if (getSyncKey() && navigator.onLine) await Promise.allSettled(ids.map(id => pushDelete(id)));
  await loadPlaces();
  await updateStats();
  showToast('All places cleared', 'info');
}

// ===== SYNC UI =====

function handleSyncStatus(e) {
  const status = e.detail;
  const dot = document.getElementById('sync-dot');
  if (!dot) return;
  dot.className = 'sync-dot';
  dot.title = {
    idle:        'Sync idle',
    syncing:     'Syncing…',
    synced:      `Synced — ${formatLastSync()}`,
    error:       'Sync error — check Settings',
    offline:     'Offline',
    'no-key':    'Set a sync key in Settings to enable cloud sync',
  }[status] || 'Sync';
  dot.classList.add(`sync-${status}`);
}

// ===== TABS =====

function setActiveTab(tab) {
  activeFilters.tab = tab;
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.getElementById(`tab-${tab}`).classList.add('active');
  if (tab === 'tried' && activeFilters.sort === 'name-asc') {
    activeFilters.sort = 'my-rating-desc';
    document.getElementById('filter-sort').value = 'my-rating-desc';
  }
  applyAndRender();
}

// ===== TRIED / PERSONAL REVIEW =====

function renderPersonalSection(place) {
  pendingPersonalRating = place.personalRating || 0;

  const triedToggle = document.getElementById('btn-tried-toggle');
  const triedLabel  = document.getElementById('tried-toggle-label');
  const triedDate   = document.getElementById('tried-date-label');

  if (place.tried) {
    triedToggle.classList.add('is-tried');
    triedLabel.textContent = 'Tried ✓';
    triedDate.textContent = place.triedDate
      ? `Marked on ${new Date(place.triedDate).toLocaleDateString()}`
      : '';
  } else {
    triedToggle.classList.remove('is-tried');
    triedLabel.textContent = 'Mark as Tried';
    triedDate.textContent = '';
  }

  updateStarPicker(pendingPersonalRating);
  document.getElementById('personal-review-input').value = place.personalReview || '';
}

function updateStarPicker(rating) {
  const stars = document.querySelectorAll('#star-picker i');
  stars.forEach((star, i) => {
    star.className = (i + 1) <= rating ? 'fas fa-star' : 'far fa-star';
  });
  document.getElementById('star-picker-label').textContent =
    rating > 0 ? STAR_LABELS[rating] : '—';
}

async function toggleTriedFromDetail() {
  if (!editingPlace) return;
  const nowTried = !editingPlace.tried;
  const updated = {
    ...editingPlace,
    tried: nowTried,
    triedDate: nowTried ? (editingPlace.triedDate || new Date().toISOString()) : editingPlace.triedDate,
    updatedAt: Date.now(),
  };
  await updatePlace(updated);
  pushSingleChange(updated);
  editingPlace = updated;
  await loadPlaces();
  await updateStats();
  renderPersonalSection(updated);
  showToast(nowTried ? 'Marked as tried ✓' : 'Unmarked', nowTried ? 'success' : 'info');
}

async function quickToggleTried(id) {
  const place = allPlaces.find(p => p.id === id);
  if (!place) return;
  const nowTried = !place.tried;
  const updated = {
    ...place,
    tried: nowTried,
    triedDate: nowTried ? (place.triedDate || new Date().toISOString()) : place.triedDate,
    updatedAt: Date.now(),
  };
  await updatePlace(updated);
  pushSingleChange(updated);
  await loadPlaces();
  await updateStats();
  showToast(nowTried ? `Marked "${place.name}" as tried` : 'Unmarked', nowTried ? 'success' : 'info');
}

async function savePersonalReview() {
  if (!editingPlace) return;
  const review = document.getElementById('personal-review-input').value.trim();
  const updated = {
    ...editingPlace,
    personalRating: pendingPersonalRating,
    personalReview: review,
    updatedAt: Date.now(),
  };
  // Auto-mark as tried when a rating or review is saved
  if (pendingPersonalRating > 0 || review) {
    updated.tried = true;
    updated.triedDate = updated.triedDate || new Date().toISOString();
  }
  await updatePlace(updated);
  pushSingleChange(updated);
  editingPlace = updated;
  await loadPlaces();
  await updateStats();
  renderPersonalSection(updated);
  showToast('Review saved!', 'success');
}

// ===== TOAST =====

function showToast(msg, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  const icons = { success: 'fa-circle-check', error: 'fa-circle-xmark', warning: 'fa-triangle-exclamation', info: 'fa-circle-info' };
  // Built with DOM nodes + textContent: msg often contains user data (place/file names,
  // server error text) and must never be parsed as HTML.
  const icon = document.createElement('i');
  icon.className = `fas ${icons[type] || icons.info}`;
  const span = document.createElement('span');
  span.textContent = String(msg);
  toast.append(icon, span);
  container.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('show'));
  setTimeout(() => { toast.classList.remove('show'); setTimeout(() => toast.remove(), 400); }, 4000);
}

// ===== UTILS =====

function escapeHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function escapeAttr(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

window.addEventListener('DOMContentLoaded', init);
