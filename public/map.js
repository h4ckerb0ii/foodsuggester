let mapInstance = null;
let markers = [];
let markerGroup = null;

// Popup is built from DOM nodes + textContent (never HTML strings), so place data
// can't inject markup or attributes.
function buildPopup(place) {
  const price = place.priceLevel > 0 ? '$'.repeat(Math.min(place.priceLevel, 4)) : 'Unknown';
  const stars = place.rating > 0 ? '⭐'.repeat(Math.min(Math.round(place.rating), 5)) : 'No rating';
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const root = el('div', 'map-popup');
  root.appendChild(el('h3', '', place.name || ''));
  root.appendChild(el('p', 'popup-category', place.category || ''));
  root.appendChild(el('p', 'popup-address', place.address || 'No address'));
  const meta = el('div', 'popup-meta');
  meta.appendChild(el('span', 'popup-price', price));
  meta.appendChild(el('span', 'popup-rating', stars));
  root.appendChild(meta);
  const url = safeUrl(place.googleMapsUrl);
  if (url) {
    const a = el('a', 'popup-link', 'Open in Google Maps');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    root.appendChild(a);
  }
  return root;
}

const categoryColors = {
  'Japanese': '#ef4444',
  'Chinese': '#f97316',
  'Italian': '#84cc16',
  'Fast Food': '#facc15',
  'Cafe': '#a78bfa',
  'Indian': '#fb923c',
  'Thai': '#34d399',
  'Korean': '#38bdf8',
  'Western': '#60a5fa',
  'Seafood': '#22d3ee',
  'Hawker': '#fbbf24',
  'Mexican': '#4ade80',
  'Mediterranean': '#c084fc',
  'Vietnamese': '#6ee7b7',
  'Dessert': '#f9a8d4',
  'Vegetarian': '#86efac',
  'Pub / Bar': '#fca5a5',
  'Malay': '#fb7185',
  'Filipino': '#fde68a',
  'Other': '#94a3b8',
};

function getCategoryColor(category) {
  return categoryColors[category] || '#94a3b8';
}

function createCustomIcon(category, priceLevel) {
  const color = getCategoryColor(category);
  const price = priceLevel > 0 ? '$'.repeat(Math.min(Math.floor(priceLevel), 4)) : '?';
  return L.divIcon({
    className: 'custom-marker',
    html: `<div class="marker-pin" style="background:${color}">
      <span class="marker-price">${price}</span>
    </div>
    <div class="marker-spike" style="border-top-color:${color}"></div>`,
    iconSize: [40, 48],
    iconAnchor: [20, 48],
    popupAnchor: [0, -50],
  });
}

function initMap(containerId) {
  if (mapInstance) {
    mapInstance.remove();
    mapInstance = null;
  }
  mapInstance = L.map(containerId, { zoomControl: true });
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© <a href="https://openstreetmap.org">OpenStreetMap</a>',
    maxZoom: 19,
  }).addTo(mapInstance);
  markerGroup = L.layerGroup().addTo(mapInstance);
  mapInstance.setView([20, 0], 2);
  return mapInstance;
}

function showPlacesOnMap(places, onMarkerClick) {
  // Return 0 (not undefined) so callers can safely compare count === 0
  if (!mapInstance) return 0;
  markerGroup.clearLayers();
  markers = [];
  const validPlaces = places.filter(p => Number.isFinite(p.latitude) && Number.isFinite(p.longitude));
  validPlaces.forEach(place => {
    const icon = createCustomIcon(place.category, place.priceLevel);
    const marker = L.marker([place.latitude, place.longitude], { icon });
    marker.bindPopup(buildPopup(place));
    if (onMarkerClick) marker.on('click', () => onMarkerClick(place));
    markerGroup.addLayer(marker);
    markers.push({ marker, place });
  });
  if (validPlaces.length > 0) {
    const group = L.featureGroup(markers.map(m => m.marker));
    mapInstance.fitBounds(group.getBounds().pad(0.1));
  }
  return validPlaces.length;
}

function focusPlace(place) {
  if (!mapInstance || !Number.isFinite(place.latitude) || !Number.isFinite(place.longitude)) return;
  mapInstance.setView([place.latitude, place.longitude], 15);
  const found = markers.find(m => m.place.id === place.id);
  if (found) found.marker.openPopup();
}

function invalidateMapSize() {
  if (mapInstance) setTimeout(() => mapInstance.invalidateSize(), 100);
}
