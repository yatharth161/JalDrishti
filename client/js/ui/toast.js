import { qs } from '../utils/dom.js';

function ensureToastRegion() {
  let region = qs('#jd-toast-region');
  if (!region) {
    region = document.createElement('div');
    region.id = 'jd-toast-region';
    region.className = 'jd-toast-container';
    region.setAttribute('aria-live', 'polite');
    region.setAttribute('aria-atomic', 'false');
    document.body.appendChild(region);
  }
  return region;
}

/**
 * Display a dismissible toast notification.
 * @param {string} message
 * @param {'info' | 'success' | 'warning' | 'danger'} [variant='info']
 * @param {number} [durationMs=4000]
 */
export function showToast(message, variant = 'info', durationMs = 4000) {
  const region = ensureToastRegion();
  const toast = document.createElement('div');
  const safeVariant = ['info', 'success', 'warning', 'danger'].includes(variant) ? variant : 'info';
  toast.className = `jd-toast jd-toast-${safeVariant}`;
  toast.setAttribute('role', 'status');

  const text = document.createElement('span');
  text.textContent = message;

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn-close btn-close-white btn-sm';
  closeBtn.setAttribute('aria-label', 'Dismiss notification');
  closeBtn.addEventListener('click', () => toast.remove());

  toast.append(text, closeBtn);
  region.appendChild(toast);

  if (durationMs > 0) {
    window.setTimeout(() => {
      toast.remove();
    }, durationMs);
  }
}
