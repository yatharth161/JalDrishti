import { extractApiError } from '../core/api.js';
import { setCurrentUser } from '../core/auth.js';
import { getSafeNextUrl, redirectIfAuthenticated } from '../core/guard.js';
import * as authService from '../services/auth.js';
import { listWards } from '../services/locations.js';
import { initNavbar } from '../ui/navbar.js';
import { showToast } from '../ui/toast.js';
import { escapeHtml, qs } from '../utils/dom.js';
import {
  applyFieldErrors,
  clearFormErrors,
  evaluatePasswordRules,
  initPasswordToggles,
  setButtonLoading,
  setFormAlert,
} from '../utils/forms.js';

const form = qs('#jd-register-form');
const alertEl = qs('#jd-register-alert');
const submitBtn = qs('#jd-register-submit');
const wardSelect = qs('#reg-ward');
const passwordInput = qs('#reg-password');

function updatePasswordRuleIndicators(password) {
  const rules = evaluatePasswordRules(password);
  const toggles = [
    ['#rule-length', rules.hasLength],
    ['#rule-letter', rules.hasLetter],
    ['#rule-digit', rules.hasDigit],
  ];

  for (const [selector, ok] of toggles) {
    const item = qs(selector);
    if (!item) continue;
    item.classList.toggle('is-valid', ok);
    const icon = qs('i', item);
    if (icon) {
      icon.className = ok ? 'bi bi-check-circle-fill' : 'bi bi-circle';
    }
  }
}

function validateRegistrationInputs({ name, email, password, confirmPassword, phone }) {
  const errors = {};
  if (name.length < 2 || name.length > 60) {
    errors.name = 'Full name must be between 2 and 60 characters.';
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Please enter a valid email address.';
  }
  const rules = evaluatePasswordRules(password);
  if (!rules.valid) {
    errors.password =
      'Password must be 8–72 characters and include at least one letter and one number.';
  }
  if (confirmPassword !== password) {
    errors.confirmPassword = 'Passwords do not match.';
  }
  if (phone && !/^[0-9+\-\s()]{7,20}$/.test(phone)) {
    errors.phone = 'Phone number must be 7–20 valid characters.';
  }
  return errors;
}

async function populateWards() {
  if (!wardSelect) return;
  try {
    const wards = await listWards();
    const options = wards
      .map(
        (ward) =>
          `<option value="${escapeHtml(ward.id)}">${escapeHtml(ward.code)} – ${escapeHtml(ward.name)}</option>`
      )
      .join('');
    wardSelect.innerHTML = `<option value="">Not specified</option>${options}`;
  } catch {
    // Non-blocking: ward selection is optional
  }
}

async function handleSubmit(event) {
  event.preventDefault();
  clearFormErrors(form);
  setFormAlert(alertEl, '');

  const name = form.name.value.trim();
  const email = form.email.value.trim().toLowerCase();
  const password = form.password.value;
  const confirmPassword = form.confirmPassword.value;
  const phone = form.phone.value.trim();
  const wardId = form.wardId.value.trim();

  const clientErrors = validateRegistrationInputs({
    name,
    email,
    password,
    confirmPassword,
    phone,
  });

  if (Object.keys(clientErrors).length > 0) {
    applyFieldErrors(form, clientErrors);
    return;
  }

  const payload = { name, email, password };
  if (phone) payload.phone = phone;
  if (wardId) payload.wardId = wardId;

  setButtonLoading(submitBtn, true, 'Creating account…');

  try {
    const user = await authService.register(payload);
    setCurrentUser(user);
    showToast('Account created. Welcome to JalDrishti!', 'success');
    window.location.href = getSafeNextUrl('/dashboard.html');
  } catch (error) {
    const parsed = extractApiError(error);
    applyFieldErrors(form, parsed.fieldErrors);
    setFormAlert(alertEl, parsed.message, 'danger');
  } finally {
    setButtonLoading(submitBtn, false);
  }
}

initNavbar('register');
initPasswordToggles(form);
redirectIfAuthenticated();
populateWards();
passwordInput?.addEventListener('input', (event) => {
  updatePasswordRuleIndicators(event.target.value);
});
form?.addEventListener('submit', handleSubmit);
