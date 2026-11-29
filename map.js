let mapInstance = null;
let markers = [];
let markerGroup = null;

// Minimal HTML escaper — map.js can't import from app.js
function esc(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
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
  const price = priceLevel > 0 ? '$'.repeat(Math.min(priceLevel, 4)) : '?';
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
  const validPlaces = places.filter(p => p.latitude != null && p.longitude != null);
  validPlaces.forEach(place => {
    const icon = createCustomIcon(place.category, place.priceLevel);
    const marker = L.marker([place.latitude, place.longitude], { icon });
    const price = place.priceLevel > 0 ? '$'.repeat(Math.min(place.priceLevel, 4)) : 'Unknown';
    const stars = place.rating > 0 ? '⭐'.repeat(Math.min(Math.round(place.rating), 5)) : 'No rating';
    marker.bindPopup(`
      <div class="map-popup">
        <h3>${esc(place.name)}</h3>
        <p class="popup-category">${esc(place.category)}</p>
        <p class="popup-address">${esc(place.address) || 'No address'}</p>
        <div class="popup-meta">
          <span class="popup-price">${price}</span>
          <span class="popup-rating">${stars}</span>
        </div>
        ${place.googleMapsUrl ? `<a href="${esc(place.googleMapsUrl)}" target="_blank" class="popup-link">Open in Google Maps</a>` : ''}
      </div>
    `);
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
  if (!mapInstance || place.latitude == null || place.longitude == null) return;
  mapInstance.setView([place.latitude, place.longitude], 15);
  const found = markers.find(m => m.place.id === place.id);
  if (found) found.marker.openPopup();
}

function invalidateMapSize() {
  if (mapInstance) setTimeout(() => mapInstance.invalidateSize(), 100);
}
