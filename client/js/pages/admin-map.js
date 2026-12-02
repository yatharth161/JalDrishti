import { extractApiError } from '../core/api.js';
import { requireAuthGuard } from '../core/guard.js';
import * as adminService from '../services/admin.js';
import { listWards } from '../services/locations.js';
import { initAdminShell } from '../ui/sidebar.js';
import { escapeHtml, qs } from '../utils/dom.js';
import { formatDateTime, formatNumber } from '../utils/format.js';

let map;
let markerLayer;
let lastSearch = () => loadMapIssues({});

function initMap() {
  const mapElement = qs('#jd-complaint-map');
  if (!window.L) {
    mapElement.textContent = 'Interactive map tiles are unavailable. Use the marker results below.';
    mapElement.setAttribute('role', 'status');
    return;
  }
  map = window.L.map(mapElement).setView([20.5937, 78.9629], 5);
  window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors',
  }).addTo(map);
  markerLayer = window.L.layerGroup().addTo(map);
}

function renderMarkers(issues) {
  if (!map || !markerLayer) return;
  markerLayer.clearLayers();
  const coordinates = [];
  for (const issue of issues) {
    if (!Number.isFinite(issue.latitude) || !Number.isFinite(issue.longitude)) continue;
    const position = [issue.latitude, issue.longitude];
    coordinates.push(position);
    const popup = `
      <strong>${escapeHtml(issue.title || 'Complaint')}</strong><br />
      ${escapeHtml(issue.ticketId || 'Ticket unavailable')} · ${escapeHtml(issue.status || 'pending')}<br />
      ${escapeHtml(issue.wardName || 'Unassigned')}
    `;
    window.L.circleMarker(position, {
      radius: 8,
      color: '#06666a',
      fillColor: '#087e83',
      fillOpacity: 0.9,
      weight: 2,
    })
      .bindPopup(popup)
      .addTo(markerLayer);
  }
  if (coordinates.length > 1) {
    map.fitBounds(coordinates, { padding: [24, 24], maxZoom: 14 });
  } else if (coordinates.length === 1) {
    map.setView(coordinates[0], 14);
  } else {
    map.setView([20.5937, 78.9629], 5);
  }
  window.setTimeout(() => map.invalidateSize(), 0);
}

function renderResults(issues) {
  const container = qs('#jd-map-results');
  if (!issues.length) {
    container.innerHTML = `
      <div class="jd-empty-state">
        <div class="jd-empty-icon"><i class="bi bi-geo-alt" aria-hidden="true"></i></div>
        <h3 class="h6 mb-1">No mapped complaints found</h3>
        <p class="small jd-text-muted mb-0">Try another filter or nearby search.</p>
      </div>
    `;
    return;
  }
  container.innerHTML = `
    <div class="table-responsive">
      <table class="jd-table jd-table-responsive">
        <caption class="visually-hidden">Complaints represented by map markers</caption>
        <thead><tr><th scope="col">Ticket / complaint</th><th scope="col">Status</th><th scope="col">Ward</th><th scope="col">Coordinates</th><th scope="col">Received</th></tr></thead>
        <tbody>
          ${issues
            .map(
              (issue) => `
                <tr>
                  <td data-label="Ticket / complaint"><div class="fw-semibold">${escapeHtml(issue.title || 'Untitled complaint')}</div><div class="jd-text-xs jd-text-muted">${escapeHtml(issue.ticketId || 'Ticket unavailable')}</div></td>
                  <td data-label="Status"><span class="jd-badge jd-badge-status-${escapeHtml(issue.status || 'pending')}">${escapeHtml((issue.status || 'pending').replaceAll('_', ' '))}</span></td>
                  <td data-label="Ward">${escapeHtml(issue.wardName || 'Unassigned')}</td>
                  <td data-label="Coordinates">${Number(issue.latitude).toFixed(5)}, ${Number(issue.longitude).toFixed(5)}${Number.isFinite(issue.distanceKm) ? ` · ${issue.distanceKm} km away` : ''}</td>
                  <td data-label="Received" class="jd-text-xs jd-text-muted">${escapeHtml(formatDateTime(issue.createdAt))}</td>
                </tr>
              `
            )
            .join('')}
        </tbody>
      </table>
    </div>
  `;
}

async function loadMapIssues(params = {}) {
  lastSearch = () => loadMapIssues(params);
  qs('#jd-map-error').classList.add('d-none');
  qs('#jd-map-summary').textContent = 'Loading map markers…';
  try {
    const { issues, meta } = await adminService.listMapIssues({ limit: 500, ...params });
    renderMarkers(issues);
    renderResults(issues);
    qs('#jd-map-summary').textContent =
      `${formatNumber(issues.length)} mapped complaint${issues.length === 1 ? '' : 's'} shown${meta?.limit ? ` (maximum ${meta.limit})` : ''}.`;
  } catch (error) {
    const parsed = extractApiError(error);
    qs('#jd-map-summary').textContent = '';
    qs('#jd-map-error').innerHTML =
      `${escapeHtml(parsed.message)} <button type="button" id="jd-map-retry" class="jd-btn jd-btn-outline jd-btn-sm ms-2">Retry</button>`;
    qs('#jd-map-error').classList.remove('d-none');
    qs('#jd-map-retry').addEventListener('click', () => lastSearch());
  }
}

async function searchNearby(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const lat = Number(form.lat.value);
  const lng = Number(form.lng.value);
  const radius = Number(form.radius.value);
  if (
    !Number.isFinite(lat) ||
    lat < -90 ||
    lat > 90 ||
    !Number.isFinite(lng) ||
    lng < -180 ||
    lng > 180 ||
    !Number.isFinite(radius) ||
    radius <= 0 ||
    radius > 50
  ) {
    qs('#jd-map-error').textContent = 'Enter valid coordinates and a radius from 0.01 to 50 km.';
    qs('#jd-map-error').classList.remove('d-none');
    return;
  }
  lastSearch = async () => {
    const { issues } = await adminService.findNearbyIssues({ lat, lng, radius });
    renderMarkers(issues);
    renderResults(issues);
    qs('#jd-map-summary').textContent =
      `${formatNumber(issues.length)} complaint${issues.length === 1 ? '' : 's'} within ${radius} km.`;
  };
  qs('#jd-map-error').classList.add('d-none');
  qs('#jd-map-summary').textContent = 'Searching nearby complaints…';
  try {
    await lastSearch();
  } catch (error) {
    const parsed = extractApiError(error);
    qs('#jd-map-summary').textContent = '';
    qs('#jd-map-error').innerHTML =
      `${escapeHtml(parsed.message)} <button type="button" id="jd-map-retry" class="jd-btn jd-btn-outline jd-btn-sm ms-2">Retry</button>`;
    qs('#jd-map-error').classList.remove('d-none');
    qs('#jd-map-retry').addEventListener('click', () => lastSearch());
  }
}

async function initPage() {
  const user = await requireAuthGuard({ roles: ['admin'] });
  if (!user) return;
  initAdminShell({ activeKey: 'map', pageTitle: 'Live Complaint Map', user });
  initMap();
  try {
    const wards = await listWards();
    qs('#jd-map-ward').insertAdjacentHTML(
      'beforeend',
      wards
        .map(
          (ward) =>
            `<option value="${escapeHtml(ward.id)}">${escapeHtml(ward.code || ward.name)}</option>`
        )
        .join('')
    );
  } catch {
    qs('#jd-map-error').textContent = 'Ward filter options are temporarily unavailable.';
    qs('#jd-map-error').classList.remove('d-none');
  }
  qs('#jd-map-filter-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    qs('#jd-map-end').setCustomValidity('');
    if (form.startDate.value && form.endDate.value && form.startDate.value > form.endDate.value) {
      qs('#jd-map-end').setCustomValidity('End date must be on or after start date.');
      qs('#jd-map-end').reportValidity();
      return;
    }
    loadMapIssues({
      status: form.status.value,
      category: form.category.value,
      ward: form.ward.value,
      startDate: form.startDate.value,
      endDate: form.endDate.value,
    });
  });
  ['#jd-map-start', '#jd-map-end'].forEach((selector) => {
    qs(selector).addEventListener('input', () => qs('#jd-map-end').setCustomValidity(''));
  });
  qs('#jd-map-reset').addEventListener('click', () => {
    window.setTimeout(() => {
      qs('#jd-map-end').setCustomValidity('');
      loadMapIssues({});
    }, 0);
  });
  qs('#jd-nearby-form').addEventListener('submit', searchNearby);
  await loadMapIssues({});
}

initPage();
