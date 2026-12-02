import { extractApiError } from '../core/api.js';
import { setCurrentUser } from '../core/auth.js';
import { getSafeNextUrl, redirectIfAuthenticated } from '../core/guard.js';
import * as authService from '../services/auth.js';
import { initNavbar } from '../ui/navbar.js';
import { showToast } from '../ui/toast.js';
import { qs } from '../utils/dom.js';
import {
  applyFieldErrors,
  clearFormErrors,
  initPasswordToggles,
  setButtonLoading,
  setFormAlert,
} from '../utils/forms.js';

const form = qs('#jd-login-form');
const alertEl = qs('#jd-login-alert');
const submitBtn = qs('#jd-login-submit');
const expectedRole = document.body.dataset.portal === 'admin' ? 'admin' : 'citizen';

function validateLoginInputs(email, password) {
  const errors = {};
  if (!email) {
    errors.email = 'Email address is required.';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Please enter a valid email address.';
  }
  if (!password) {
    errors.password = 'Password is required.';
  }
  return errors;
}

async function handleSubmit(event) {
  event.preventDefault();
  clearFormErrors(form);
  setFormAlert(alertEl, '');

  const email = form.email.value.trim().toLowerCase();
  const password = form.password.value;

  const clientErrors = validateLoginInputs(email, password);
  if (Object.keys(clientErrors).length > 0) {
    applyFieldErrors(form, clientErrors);
    return;
  }

  setButtonLoading(submitBtn, true, 'Signing in…');

  try {
    const user = await authService.login({ email, password });
    if (user.role !== expectedRole) {
      try {
        await authService.logout();
      } catch {
        setFormAlert(
          alertEl,
          'This account does not have access to this portal. Sign-out could not be confirmed; please retry before continuing.',
          'danger'
        );
        return;
      }
      setFormAlert(
        alertEl,
        expectedRole === 'admin'
          ? 'This account is not authorized for the administration portal.'
          : 'Administrator accounts must use the administration portal.',
        'danger'
      );
      return;
    }

    setCurrentUser(user);
    showToast(`Welcome back, ${user.name}.`, 'success');
    const defaultRedirect = user.role === 'admin' ? '/admin/index.html' : '/dashboard.html';
    window.location.href = getSafeNextUrl(defaultRedirect);
  } catch (error) {
    const parsed = extractApiError(error);
    applyFieldErrors(form, parsed.fieldErrors);
    setFormAlert(alertEl, parsed.message, 'danger');
  } finally {
    setButtonLoading(submitBtn, false);
  }
}

initNavbar('login');
initPasswordToggles(form);
redirectIfAuthenticated();
form?.addEventListener('submit', handleSubmit);
