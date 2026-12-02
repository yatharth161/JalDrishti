import { extractApiError } from '../core/api.js';
import * as analyticsService from '../services/analytics.js';
import { initNavbar } from '../ui/navbar.js';
import { escapeHtml, qs } from '../utils/dom.js';
import { formatNumber } from '../utils/format.js';

let months = 6;

function formatDuration(milliseconds) {
  if (!Number.isFinite(milliseconds) || milliseconds < 0) return 'Not available';
  const totalHours = Math.round(milliseconds / (60 * 60 * 1000));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  return days ? `${days}d ${hours}h` : `${hours}h`;
}

function renderDistribution(container, chart) {
  const labels = Array.isArray(chart?.labels) ? chart.labels : [];
  const values = chart?.series?.[0]?.data || [];
  if (!labels.length) {
    container.innerHTML = '<p class="jd-text-muted mb-0">No complaint data available.</p>';
    return;
  }
  const maximum = Math.max(1, ...values);
  container.innerHTML = `
    <div class="jd-chart-bars" role="list">
      ${labels
        .map((label, index) => {
          const value = Number(values[index]) || 0;
          const percent = Math.max(0, Math.min(100, (value / maximum) * 100));
          return `
            <div class="jd-chart-row" role="listitem">
              <div class="d-flex justify-content-between gap-2 mb-1">
                <span>${escapeHtml(label.replaceAll('_', ' '))}</span><strong>${formatNumber(value)}</strong>
              </div>
              <div class="jd-chart-track" role="progressbar" aria-label="${escapeHtml(label)} complaint count" aria-valuenow="${value}" aria-valuemin="0" aria-valuemax="${maximum}">
                <div class="jd-chart-bar" data-width="${percent}"></div>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
  applyChartWidths(container);
}

function applyChartWidths(container) {
  container.querySelectorAll('.jd-chart-bar[data-width]').forEach((bar) => {
    bar.style.width = `${Number(bar.dataset.width)}%`;
    bar.removeAttribute('data-width');
  });
}

function renderTrends(trends) {
  const container = qs('#jd-chart-trends');
  const labels = trends?.labels || [];
  const reported = trends?.series?.find((item) => item.name === 'Reported')?.data || [];
  const resolved = trends?.series?.find((item) => item.name === 'Resolved')?.data || [];
  if (!labels.length) {
    container.innerHTML = '<p class="jd-text-muted mb-0">No monthly trend data available.</p>';
    return;
  }
  const maximum = Math.max(1, ...reported, ...resolved);
  container.innerHTML = `
    <div class="table-responsive">
      <table class="jd-table jd-trends-table">
        <caption class="visually-hidden">Monthly reported and resolved complaint counts</caption>
        <thead><tr><th scope="col">Month</th><th scope="col">Reported</th><th scope="col">Resolved</th></tr></thead>
        <tbody>
          ${labels
            .map(
              (label, index) => `
              <tr>
                <th scope="row">${escapeHtml(label)}</th>
                <td><span>${formatNumber(reported[index] || 0)}</span><div class="jd-chart-track mt-1" role="progressbar" aria-label="${escapeHtml(label)} reported" aria-valuenow="${reported[index] || 0}" aria-valuemin="0" aria-valuemax="${maximum}"><div class="jd-chart-bar" data-width="${Math.max(0, ((reported[index] || 0) / maximum) * 100)}"></div></div></td>
                <td><span>${formatNumber(resolved[index] || 0)}</span><div class="jd-chart-track mt-1" role="progressbar" aria-label="${escapeHtml(label)} resolved" aria-valuenow="${resolved[index] || 0}" aria-valuemin="0" aria-valuemax="${maximum}"><div class="jd-chart-bar jd-chart-bar-secondary" data-width="${Math.max(0, ((resolved[index] || 0) / maximum) * 100)}"></div></div></td>
              </tr>
            `
            )
            .join('')}
        </tbody>
      </table>
    </div>
  `;
  applyChartWidths(container);
}

function renderWards(wards) {
  const container = qs('#jd-analytics-wards');
  if (!wards.length) {
    container.innerHTML =
      '<p class="jd-empty-state jd-text-muted mb-0">No ward complaint data available.</p>';
    return;
  }
  container.innerHTML = `
    <div class="table-responsive">
      <table class="jd-table">
        <caption class="visually-hidden">Complaint totals and resolution rates by ward</caption>
        <thead><tr><th scope="col">Ward</th><th scope="col">Total</th><th scope="col">Pending</th><th scope="col">In progress</th><th scope="col">Resolved</th><th scope="col">Resolution rate</th></tr></thead>
        <tbody>
          ${wards
            .map(
              (ward) => `
                <tr><th scope="row">${escapeHtml(ward.wardName || 'Unassigned')}</th><td>${formatNumber(ward.totalComplaints)}</td><td>${formatNumber(ward.pendingComplaints)}</td><td>${formatNumber(ward.inProgressComplaints)}</td><td>${formatNumber(ward.resolvedComplaints)}</td><td>${Number(ward.resolutionRate || 0).toFixed(2)}%</td></tr>
              `
            )
            .join('')}
        </tbody>
      </table>
    </div>
  `;
}

async function loadAnalytics() {
  const loading = qs('#jd-analytics-loading');
  const content = qs('#jd-analytics-content');
  const errorRegion = qs('#jd-analytics-error');
  errorRegion.classList.add('d-none');
  content.classList.add('d-none');
  loading.classList.remove('d-none');
  try {
    const [summary, breakdown, wards, trends] = await Promise.all([
      analyticsService.getSummary(),
      analyticsService.getBreakdown(),
      analyticsService.getWards(),
      analyticsService.getTrends(months),
    ]);
    qs('#jd-analytics-total').textContent = formatNumber(summary.totalComplaints);
    qs('#jd-analytics-pending').textContent = formatNumber(summary.pendingComplaints);
    qs('#jd-analytics-progress').textContent = formatNumber(summary.inProgressComplaints);
    qs('#jd-analytics-resolved').textContent = formatNumber(summary.resolvedComplaints);
    qs('#jd-analytics-rate').textContent = `${Number(summary.resolutionRate || 0).toFixed(2)}%`;
    qs('#jd-analytics-time').textContent = formatDuration(summary.averageResolutionTimeMs);
    renderDistribution(qs('#jd-chart-category'), breakdown.category);
    renderDistribution(qs('#jd-chart-severity'), breakdown.severity);
    renderDistribution(qs('#jd-chart-status'), breakdown.status);
    renderTrends(trends);
    renderWards(wards);
    loading.classList.add('d-none');
    content.classList.remove('d-none');
  } catch (error) {
    const parsed = extractApiError(error);
    loading.classList.add('d-none');
    qs('#jd-analytics-error-message').textContent =
      `Analytics could not be loaded. ${parsed.message}`;
    errorRegion.classList.remove('d-none');
  }
}

initNavbar('analytics');
qs('#jd-analytics-retry').addEventListener('click', loadAnalytics);
qs('#jd-trends-form').addEventListener('submit', (event) => {
  event.preventDefault();
  months = Number(qs('#jd-trends-months').value);
  loadAnalytics();
});
loadAnalytics();
