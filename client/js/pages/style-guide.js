import { qs } from '../utils/dom.js';
import { initNavbar } from '../ui/navbar.js';
import { showToast } from '../ui/toast.js';

initNavbar('style-guide');

const toastDemoButtons = [
  { id: '#jd-demo-toast-info', msg: 'Phase 1 design tokens loaded.', variant: 'info' },
  { id: '#jd-demo-toast-success', msg: 'Health check passed without errors.', variant: 'success' },
  {
    id: '#jd-demo-toast-warning',
    msg: 'Duplicate water issue detected nearby.',
    variant: 'warning',
  },
  { id: '#jd-demo-toast-danger', msg: 'Request failed. Please retry.', variant: 'danger' },
];

for (const item of toastDemoButtons) {
  const btn = qs(item.id);
  if (btn) {
    btn.addEventListener('click', () => showToast(item.msg, item.variant));
  }
}
