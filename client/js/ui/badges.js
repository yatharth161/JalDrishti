import { escapeHtml } from '../utils/dom.js';
import { ISSUE_SEVERITIES, ISSUE_STATUSES } from '../utils/constants.js';

/**
 * Render an accessible status badge HTML string.
 * @param {string} status
 * @returns {string}
 */
export function renderStatusBadge(status) {
  const meta = ISSUE_STATUSES[status] || {
    label: status || 'Unknown',
    className: 'jd-badge-neutral',
    icon: 'bi-circle',
  };
  return `<span class="jd-badge ${escapeHtml(meta.className)}"><i class="bi ${escapeHtml(meta.icon)}" aria-hidden="true"></i>${escapeHtml(meta.label)}</span>`;
}

/**
 * Render a severity chip HTML string.
 * @param {string} severity
 * @returns {string}
 */
export function renderSeverityChip(severity) {
  const meta = ISSUE_SEVERITIES[severity] || {
    label: severity || 'Unknown',
    className: 'jd-badge-neutral',
  };
  return `<span class="jd-badge ${escapeHtml(meta.className)}"><span class="jd-badge-dot" aria-hidden="true"></span>${escapeHtml(meta.label)}</span>`;
}
