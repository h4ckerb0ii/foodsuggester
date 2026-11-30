// ===== SHARED SECURITY HELPERS =====
// Loaded first. Everything that crosses a trust boundary (imported files,
// data pulled from the sync server, legacy IndexedDB records, user input)
// is normalised through these helpers before it is stored or rendered.

const ALLOWED_CATEGORIES = [
  'Japanese', 'Chinese', 'Italian', 'Fast Food', 'Cafe', 'Indian', 'Thai', 'Korean',
  'Western', 'Seafood', 'Hawker', 'Mexican', 'Mediterranean', 'Vietnamese', 'Dessert',
  'Vegetarian', 'Pub / Bar', 'Malay', 'Filipino', 'Other',
];

const MIN_SYNC_KEY_LEN = 12;
const MAX_IMPORT_BYTES = 10 * 1024 * 1024; // 10 MB per file
const MAX_IMPORT_ROWS  = 20000;

// Only http(s) URLs are ever allowed into href attributes. Blocks javascript:,
// data:, vbscript:, etc. Returns the normalised URL, or '' if unacceptable.
function safeUrl(input) {
  if (typeof input !== 'string') return '';
  let s = input.trim();
  if (!s || s.length > 2048) return '';
  // Bare domains like "www.example.com" -> https://www.example.com
  if (!/^[a-z][a-z0-9+.\-]*:/i.test(s) && /^[\w-]+(\.[\w-]+)+(\/|$|\?|#)/.test(s)) s = 'https://' + s;
  try {
    const u = new URL(s);
    return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : '';
  } catch { return ''; }
}

function _str(v, max) {
  if (typeof v === 'string') return v.slice(0, max);
  if (typeof v === 'number' && Number.isFinite(v)) return String(v).slice(0, max);
  return '';
}

function _num(v, min, max, def) {
  const n = typeof v === 'number' ? v : parseFloat(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
}

function _coord(v, limit) {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : parseFloat(v);
  return (Number.isFinite(n) && Math.abs(n) <= limit) ? n : null;
}

// Whitelist + type-coerce + length-cap a place record from ANY untrusted source.
function sanitizePlace(r, id) {
  r = (r && typeof r === 'object') ? r : {};
  const price = parseInt(r.priceLevel, 10);
  const p = {
    id:            _str(id, 200),
    name:          _str(r.name, 200).trim(),
    address:       _str(r.address, 500),
    country:       _str(r.country, 100),
    countryCode:   _str(r.countryCode, 8),
    category:      ALLOWED_CATEGORIES.includes(r.category) ? r.category : 'Other',
    priceLevel:    (price >= 1 && price <= 4) ? price : -1,
    rating:        _num(r.rating, 0, 5, 0),
    ratingCount:   Math.round(_num(r.ratingCount, 0, 1e9, 0)),
    latitude:      _coord(r.latitude, 90),
    longitude:     _coord(r.longitude, 180),
    phone:         _str(r.phone, 50),
    website:       safeUrl(r.website),
    googleMapsUrl: safeUrl(r.googleMapsUrl),
    tags:          (Array.isArray(r.tags) ? r.tags : []).slice(0, 30).map(t => _str(t, 50)).filter(Boolean),
    notes:         _str(r.notes, 5000),
    savedDate:     _str(r.savedDate, 40),
    source:        _str(r.source, 20) || 'unknown',
    geocoded:      r.geocoded === true,
    tried:         r.tried === true,
    personalRating: Math.round(_num(r.personalRating, 0, 5, 0)),
    personalReview: _str(r.personalReview, 5000),
    updatedAt:     _num(r.updatedAt, 0, 8.64e15, 0),
  };
  if (typeof r.triedDate === 'string' && r.triedDate) p.triedDate = r.triedDate.slice(0, 40);
  return p;
}

// Cryptographically random sync key (128 bits), grouped for readability.
function generateSyncKey() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return hex.match(/.{8}/g).join('-');
}
