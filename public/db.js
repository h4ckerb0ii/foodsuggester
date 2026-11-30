const DB_NAME = 'FoodPlacesDB';
const DB_VERSION = 1;
const STORE_NAME = 'places';

let db = null;

async function initDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => { db = request.result; resolve(db); };
    request.onupgradeneeded = (e) => {
      const database = e.target.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        const store = database.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('country', 'country', { unique: false });
        store.createIndex('category', 'category', { unique: false });
        store.createIndex('priceLevel', 'priceLevel', { unique: false });
        store.createIndex('rating', 'rating', { unique: false });
      }
    };
  });
}

async function getAllPlaces() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function addPlaces(places) {
  const now = Date.now();
  const existing = await getAllPlaces();
  const existingIds = new Set(existing.map(p => p.id));
  const newPlaces = places
    .filter(p => !existingIds.has(p.id))
    .map(p => ({ ...p, updatedAt: p.updatedAt ?? now }));
  const duplicates = places.length - newPlaces.length;
  if (newPlaces.length === 0) return { added: 0, duplicates };
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    newPlaces.forEach(place => store.add(place));
    tx.oncomplete = () => resolve({ added: newPlaces.length, duplicates });
    tx.onerror = () => reject(tx.error);
  });
}

async function updatePlace(place) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(place);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function deletePlace(id) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function clearAllPlaces() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.clear();
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function getStats() {
  const places = await getAllPlaces();
  const countries = new Set(places.map(p => p.country).filter(Boolean));
  const categories = new Set(places.map(p => p.category).filter(Boolean));
  return {
    total: places.length,
    countries: countries.size,
    categories: categories.size,
    rated: places.filter(p => p.rating > 0).length
  };
}
