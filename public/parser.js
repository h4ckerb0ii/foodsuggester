// ===== COUNTRY HELPERS =====

const COUNTRY_CODE_MAP = {
  SG: 'Singapore', MY: 'Malaysia', JP: 'Japan', KR: 'South Korea',
  TH: 'Thailand', ID: 'Indonesia', PH: 'Philippines', VN: 'Vietnam',
  CN: 'China', HK: 'Hong Kong', TW: 'Taiwan', AU: 'Australia',
  US: 'United States', UK: 'United Kingdom', GB: 'United Kingdom',
  FR: 'France', IT: 'Italy', ES: 'Spain', DE: 'Germany',
};

function detectCountryFromFilename(filename) {
  const upper = filename.toUpperCase().replace(/\.(CSV|JSON)$/i, '');
  for (const [code, name] of Object.entries(COUNTRY_CODE_MAP)) {
    if (new RegExp(`\\b${code}\\b`).test(upper)) return { code, name };
  }
  for (const [code, name] of Object.entries(COUNTRY_CODE_MAP)) {
    if (upper.includes(name.toUpperCase())) return { code, name };
  }
  return null;
}

function detectCountryFromName(name) {
  const upper = name.toUpperCase();
  if (/\bJB\b/.test(upper) || /JOHOR/i.test(upper)) return { code: 'MY', name: 'Malaysia' };
  if (/\bHONG KONG\b/i.test(name)) return { code: 'HK', name: 'Hong Kong' };
  return null;
}

// ===== CATEGORY DETECTION =====
// Category names must exactly match: edit form options, CSS badge selectors, map.js categoryColors

const CATEGORY_KEYWORDS = {
  'Japanese': [
    'sushi', 'ramen', 'udon', 'soba', 'izakaya', 'tempura', 'teppanyaki', 'tonkatsu',
    'yakitori', 'gyoza', 'takoyaki', 'wagyu', 'omakase', 'sashimi', 'bento', 'donburi',
    'yakiniku', 'shabu', 'niku', 'katsu', 'miso', 'hokkaido', 'osaka', 'japanese',
    'japaneasy', 'sakura', 'nori', 'omu', 'keisuke', 'bizen', 'tentsuru', 'kagami',
    'junryo', 'himawari', 'kan sushi', 'nekobushi', 'kushi', 'ikoi',
  ],
  'Chinese': [
    'dim sum', 'dimsum', 'wonton', 'wanton', 'peking', 'szechuan', 'sichuan', 'cantonese',
    'chinese', 'hong kong', 'char siu', 'roast duck', 'bao', 'hotpot', 'teochew', 'hakka',
    'cha chaan teng', 'cha chaan', 'claypot', 'yong tau foo', 'braised', 'crispy pork',
    'tang shui', '糖水', '茶餐廳', '潮州', '福建', 'kway chap', 'lor bak',
  ],
  'Korean': [
    'korean', 'korea', 'kbbq', 'k-bbq', 'korean bbq', 'bibimbap', 'bulgogi', 'kimchi',
    'tteokbokki', 'galbi', 'samgyeopsal', 'jjajang', 'jjigae', 'dakgalbi', 'japchae',
    'sundubu', 'anju', 'hansik', 'pojangmacha', 'dolsot', 'gimbap', 'jeju',
    'jangsan', 'sodam', 'sagye', 'mimi korean', 'drim gold', 'dal in',
  ],
  'Thai': [
    'thai', 'thailand', 'pad thai', 'tom yum', 'green curry', 'massaman',
    'krapow', 'khao', 'mango sticky', 'somtam', 'larb', 'satay', 'boat noodle',
    'bkk', 'bangkok', 'lemongrass', 'galangal', 'tuk tuk', 'im jai', 'nakin',
    'hom aroy', '87 just thai', 'tara thai', 'ma der', 'king of krapow', 'kin khao',
  ],
  'Vietnamese': [
    'vietnamese', 'vietnam', 'pho', 'banh mi', 'spring roll', 'bun bo hue', 'com tam',
    'goi cuon', 'ca phe', 'saigon', 'hanoi', 'miss saigon',
  ],
  'Indian': [
    'indian', 'india', 'curry', 'biryani', 'briyani', 'tandoor', 'masala', 'naan',
    'dosa', 'thali', 'tikka', 'korma', 'vindaloo', 'chapati', 'firangi',
    'spice', 'cardamom', 'saffron', 'dal ', 'paneer', 'samosa',
  ],
  'Italian': [
    'italian', 'italy', 'pizza', 'pasta', 'trattoria', 'pizzeria', 'ristorante',
    'osteria', 'gelato', 'risotto', 'lasagna', 'tiramisu', 'carbonara', 'pesto',
    'bruschetta', 'forketta', 'capasso', 'lafiandra', 'luka', 'assaggi', 'mozza',
    'burrata', 'lapasta', 'piccolo', 'gusta sourdough', 'sourdough pizza',
  ],
  'Western': [
    'steak', 'steakhouse', 'grill', 'american', 'western', 'burger', 'sandwich',
    'bistro', 'brasserie', 'smokehouse', 'ribs', 'bbq grill', 'woodfire', 'wood-fired',
    'il toro', 'argentinian', 'picanha', 'gemma', 'enso', 'ovenbird',
    'nomada', 'nomads', 'curly', 'fat belly', 'meadesmoore', 'una at',
  ],
  'Seafood': [
    'seafood', 'oyster', 'lobster', 'crab', 'prawn', 'shrimp', 'fish market',
    'fishmonger', 'chilli crab', 'mud crab', 'greenwood fish',
    'hua yu wee', 'ga-hock', 'jade garden seafood',
  ],
  'Hawker': [
    'hawker', 'kopitiam', 'food court', 'mamak', 'zi char', 'zhi char', 'cze char',
    'coffeeshop', 'coffee shop', 'bak kut teh', 'bak kut', 'laksa', 'nasi lemak',
    'nasi goreng', 'mee pok', 'kway teow', 'kwayteow', 'wonton mee', 'wanton mee',
    'fishball', 'fish ball', 'minced pork noodle', 'minced pork', 'char kway',
    'hokkien mee', 'pig organ', 'organ soup', 'prawn noodle', 'prawn mee',
    'teochew noodle', 'popiah', 'carrot cake', 'roti prata', 'roti canai',
    'murtabak', 'teh tarik', 'kaya', 'chicken rice', 'duck rice', 'roasted duck',
    'wanglee', 'boon kee', 'seng kee', 'sin heng kee', 'da lian', 'lao gai mee',
    'mun kee', '132 traditional', 'bedok south', 'uncle lim', 'tua keat',
    'guang fa', 'ah gong', 'lixin', 'penang heng heng', 'xiang xiang',
    'legend wanton', 'biang biang', 'ivan', 'poon kee', 'ri tao fu',
  ],
  'Malay': [
    'nasi padang', 'rendang', 'sambal', 'malay', 'ketupat', 'blue coco nasi',
  ],
  'Filipino': [
    'filipino', 'philippines', 'lechon', 'adobo', 'sinigang', 'kare-kare',
    'pancit', 'lumpia', 'cebu', 'iskina', "gerry's grill", "ritch's",
  ],
  'Cafe': [
    'cafe', 'coffee', 'bakery', 'boulangerie', 'patisserie', 'brunch', 'pastry',
    'bakehaus', 'bake haus', 'roastery', 'starbucks', 'tim hortons', 'costa',
    'kaya toast', 'kopi', 'tong bee', 'ho tit', 'wanglee cafe',
    'september coffee', 'pout rooftop', 'nassim hill bakery', 'chin mee chin',
    'bread yard', 'paraphrase', 'slow boat', 'folk yard', 'noci', 'hathaway',
  ],
  'Mediterranean': [
    'mediterranean', 'greek', 'turkish', 'hummus', 'falafel', 'shawarma', 'kebab',
    'gyros', 'meze', 'noor', 'fotia', 'aniba',
  ],
  'Dessert': [
    'bubble tea', 'boba', 'milktea', 'milk tea', 'dessert', 'ice cream', 'gelato',
    'cake shop', 'crepe', 'waffle', 'donut', 'churros', 'sweet', 'tang shui',
    'ecstatic dessert', '甜品', '糖水', '115 tang shui', 'the salted plum',
  ],
  'Pub / Bar': [
    'pub', 'tavern', 'brewery', 'taproom', 'wine bar', 'gastropub',
    'rooftop bar', 'abode rooftop',
  ],
  'Fast Food': [
    "mcdonald's", 'mcdonalds', 'burger king', 'kfc', 'subway', 'popeyes',
    'jollibee', 'five guys', 'in-n-out', 'shake shack', 'fast food',
  ],
  'Vegetarian': [
    'vegetarian', 'vegan', 'plant-based', 'veggie', 'organic cafe',
  ],
  'Mexican': [
    'mexican', 'taco', 'burrito', 'quesadilla', 'enchilada', 'guacamole', 'cantina', 'tex-mex',
  ],
};

function detectCategory(name, tags = []) {
  const safeTags = Array.isArray(tags) ? tags : [];
  const text = (String(name || '') + ' ' + safeTags.join(' ')).toLowerCase();
  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    if (keywords.some(kw => text.includes(kw))) return category;
  }
  return 'Other';
}

// ===== ID GENERATION =====

function extractCIDFromURL(url) {
  if (!url || typeof url !== 'string' || url.length > 2048) return null;
  // Bounded quantifiers keep matching linear — no catastrophic backtracking on hostile input
  const match = url.match(/1s[^:\s]{1,80}:(0x[0-9a-f]{1,32})/i);
  return match ? match[1] : null;
}

function generateId(place) {
  const cid = extractCIDFromURL(place.googleMapsUrl);
  if (cid) return `cid_${cid}`;
  const key = `${(place.name || '').toLowerCase().trim()}_${place.latitude || ''}_${place.longitude || ''}`;
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = ((hash << 5) - hash) + key.charCodeAt(i);
    hash |= 0;
  }
  // Strip all non-alphanumeric characters from name fragment to avoid quote injection
  const nameFrag = (place.name || '').replace(/[^a-zA-Z0-9]/g, '').substring(0, 8);
  return `h_${Math.abs(hash).toString(36)}_${nameFrag}`;
}

// ===== NORMALIZER =====

function parsePriceLevel(raw) {
  if (raw === undefined || raw === null || raw === '') return -1;
  const n = parseInt(raw, 10);
  return isNaN(n) ? -1 : n;
}

function parseCoord(val) {
  // Use != null check so that 0 (equator/meridian) is a valid coordinate
  const n = parseFloat(val);
  return (!isNaN(n) && val !== '' && val !== undefined && val !== null) ? n : null;
}

function normalizePlace(raw, defaultCountry = null) {
  raw = (raw && typeof raw === 'object') ? raw : {};
  const rawName = typeof raw.name === 'string' ? raw.name : '';
  const countryFromName = detectCountryFromName(rawName);
  const countryInfo = countryFromName || defaultCountry;
  const tags = Array.isArray(raw.tags) ? raw.tags : (raw.tags ? [raw.tags] : []);
  const rawUrl = typeof (raw.googleMapsUrl || raw.url) === 'string' ? (raw.googleMapsUrl || raw.url) : '';

  // Every field from an imported file is whitelisted, type-coerced, length-capped and
  // URL-scheme-checked by sanitizePlace (util.js) before it is stored or rendered.
  const place = sanitizePlace({
    name: rawName.trim(),
    address: raw.address,
    country: raw.country || (countryInfo ? countryInfo.name : ''),
    countryCode: raw.countryCode || (countryInfo ? countryInfo.code : ''),
    category: ALLOWED_CATEGORIES.includes(raw.category) ? raw.category : detectCategory(rawName, tags),
    priceLevel: parsePriceLevel(raw.priceLevel),
    rating: raw.rating,
    latitude: parseCoord(raw.latitude),
    longitude: parseCoord(raw.longitude),
    phone: raw.phone,
    website: raw.website,
    googleMapsUrl: rawUrl,
    tags,
    notes: String(raw.notes || raw.comment || '').trim(),
    savedDate: raw.savedDate || raw.published || new Date().toISOString(),
    source: raw.source,
    geocoded: raw.geocoded,
  }, '');
  // ID is derived from the original URL so IDs stay stable for previously imported data
  place.id = generateId({ ...place, googleMapsUrl: rawUrl });
  return place;
}

// ===== PROPER MULTILINE CSV PARSER =====

function parseCSVRaw(text) {
  const rows = [];
  let current = [];
  let field = '';
  let inQuotes = false;
  let i = 0;
  const len = text.length;

  while (i < len) {
    const ch = text[i];
    if (ch === '"') {
      if (inQuotes && i + 1 < len && text[i + 1] === '"') {
        field += '"'; i += 2;
      } else {
        inQuotes = !inQuotes; i++;
      }
    } else if (ch === ',' && !inQuotes) {
      current.push(field); field = ''; i++;
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && i + 1 < len && text[i + 1] === '\n') i++;
      current.push(field);
      rows.push(current);
      current = []; field = ''; i++;
    } else {
      field += ch; i++;
    }
  }
  // Flush last field/row if file doesn't end with newline
  if (field || current.length > 0) { current.push(field); rows.push(current); }
  return rows;
}

// ===== GOOGLE MAPS CSV PARSER =====
// Handles: Title, Note, URL, Tags, Comment  (Google Maps "saved list" export)

function parseGoogleMapsCSV(rows, defaultCountry) {
  if (rows.length < 2) return [];
  const headers = rows[0].map(h => h.trim().toLowerCase());
  const titleIdx = headers.indexOf('title');
  const urlIdx = headers.indexOf('url');
  const noteIdx = headers.indexOf('note');
  const tagsIdx = headers.indexOf('tags');
  const commentIdx = headers.indexOf('comment');

  const places = [];
  for (const row of rows.slice(1)) {
    const get = (i) => (i >= 0 && i < row.length) ? row[i].trim() : '';
    const name = get(titleIdx);
    if (!name) continue;
    const tags = get(tagsIdx) ? get(tagsIdx).split(/[;,]/).map(t => t.trim()).filter(Boolean) : [];
    places.push(normalizePlace({
      name,
      googleMapsUrl: get(urlIdx),
      notes: [get(noteIdx), get(commentIdx)].filter(Boolean).join(' · '),
      tags,
      source: 'csv',
    }, defaultCountry));
  }
  return places;
}

// ===== GENERIC CSV PARSER =====

function parseGenericCSV(rows, defaultCountry) {
  if (rows.length < 2) return [];
  const headers = rows[0].map(h => h.trim().toLowerCase());

  const colAliases = {
    name: ['title', 'name', 'business name', 'place name', 'place'],
    address: ['address', 'full address', 'location'],
    country: ['country', 'country name'],
    countryCode: ['country code'],
    latitude: ['latitude', 'lat'],
    longitude: ['longitude', 'lng', 'lon', 'long'],
    rating: ['rating', 'star rating', 'stars'],
    priceLevel: ['price level', 'price', 'cost'],
    category: ['category', 'type', 'cuisine'],
    phone: ['phone', 'telephone', 'phone number'],
    website: ['website', 'web', 'url'],
    googleMapsUrl: ['google maps url', 'maps url', 'google url'],
    notes: ['note', 'notes', 'comment', 'comments'],
    tags: ['tags'],
    savedDate: ['date', 'published', 'saved date'],
  };

  const idx = {};
  for (const [field, aliases] of Object.entries(colAliases)) {
    idx[field] = aliases.reduce((found, alias) => found !== -1 ? found : headers.indexOf(alias), -1);
  }

  return rows.slice(1).map(row => {
    const get = (f) => idx[f] >= 0 ? (row[idx[f]] || '').trim() : '';
    const rawPrice = get('priceLevel');
    const priceLevelVal = rawPrice
      ? (isNaN(Number(rawPrice)) ? ['$', '$$', '$$$', '$$$$'].indexOf(rawPrice) + 1 : parseInt(rawPrice, 10))
      : -1;
    return normalizePlace({
      name: get('name'),
      address: get('address'),
      country: get('country'),
      countryCode: get('countryCode'),
      latitude: get('latitude'),
      longitude: get('longitude'),
      rating: get('rating'),
      priceLevel: priceLevelVal,
      category: get('category'),
      phone: get('phone'),
      website: get('website'),
      googleMapsUrl: get('googleMapsUrl'),
      notes: get('notes'),
      tags: get('tags') ? get('tags').split(/[;,]/).map(t => t.trim()).filter(Boolean) : [],
      savedDate: get('savedDate'),
      source: 'csv',
    }, defaultCountry);
  }).filter(p => p.name);
}

// ===== GOOGLE TAKEOUT GEOJSON PARSER =====

function parseGeoJSON(data, defaultCountry) {
  if (!Array.isArray(data.features)) return [];
  return data.features.slice(0, MAX_IMPORT_ROWS).map(f => {
    f = f || {};
    const p = f.properties || {};
    const loc = p.Location || {};
    const geo = loc['Geo Coordinates'] || {};
    const coords = f.geometry?.coordinates || [];
    const countryCode = loc['Country Code'] || '';
    // Use parseCoord so that coordinate 0 (equator/prime meridian) is preserved
    const lat = parseCoord(geo.Latitude) ?? parseCoord(coords[1]);
    const lon = parseCoord(geo.Longitude) ?? parseCoord(coords[0]);
    return normalizePlace({
      name: p.Title || loc['Business Name'] || '',
      address: loc.Address || '',
      countryCode,
      country: COUNTRY_CODE_MAP[countryCode] || '',
      latitude: lat,
      longitude: lon,
      phone: loc.Phone || '',
      website: loc.Website || '',
      googleMapsUrl: p['Google Maps URL'] || '',
      rating: p['Star Rating'] || 0,
      savedDate: p.Published || '',
      source: 'json',
    }, defaultCountry);
  }).filter(p => p.name);
}

// ===== ENTRY POINTS =====

function isGoogleMapsCSV(headers) {
  const h = headers.map(x => x.trim().toLowerCase());
  return h.includes('title') && h.includes('url') && !h.includes('latitude');
}

function parseCSV(text, filename = '') {
  const defaultCountry = detectCountryFromFilename(filename);
  const rows = parseCSVRaw(text).slice(0, MAX_IMPORT_ROWS + 1);
  if (rows.length === 0) return [];
  if (isGoogleMapsCSV(rows[0])) return parseGoogleMapsCSV(rows, defaultCountry);
  return parseGenericCSV(rows, defaultCountry);
}

function parseJSON(text, filename = '') {
  const defaultCountry = detectCountryFromFilename(filename);
  let data;
  try { data = JSON.parse(text); } catch { return []; }
  if (!data || typeof data !== 'object') return [];
  if (data.type === 'FeatureCollection' || data.features) return parseGeoJSON(data, defaultCountry);
  if (Array.isArray(data)) return data.slice(0, MAX_IMPORT_ROWS).map(item => normalizePlace({ ...item, source: 'json' }, defaultCountry)).filter(p => p.name);
  return [];
}

async function parseFile(file) {
  if (file.size > MAX_IMPORT_BYTES) throw new Error('File too large (max 10 MB)');
  const text = await file.text();
  const ext = file.name.split('.').pop().toLowerCase();
  if (ext === 'json') return parseJSON(text, file.name);
  if (ext === 'csv') return parseCSV(text, file.name);
  const json = parseJSON(text, file.name);
  if (json.length > 0) return json;
  return parseCSV(text, file.name);
}
