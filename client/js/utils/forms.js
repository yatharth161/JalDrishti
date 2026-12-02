import { qsa, qs } from './dom.js';

/**
 * Wire password visibility toggle buttons inside a root container.
 * @param {ParentNode} [root=document]
 */
export function initPasswordToggles(root = document) {
  for (const btn of qsa('[data-password-toggle]', root)) {
    btn.addEventListener('click', () => {
      const targetSelector = btn.getAttribute('data-target');
      const input = targetSelector ? qs(targetSelector, root) : null;
      if (!input) return;

      const isHidden = input.type === 'password';
      input.type = isHidden ? 'text' : 'password';
      btn.setAttribute('aria-pressed', String(isHidden));
      btn.setAttribute('aria-label', isHidden ? 'Hide password' : 'Show password');

      const icon = qs('i', btn);
      if (icon) {
        icon.className = isHidden ? 'bi bi-eye-slash' : 'bi bi-eye';
      }
    });
  }
}

/**
 * Toggle button disabled state and spinner while an async submit is in flight.
 * @param {HTMLButtonElement | null} button
 * @param {boolean} loading
 * @param {string} [loadingText='Please wait…']
 */
export function setButtonLoading(button, loading, loadingText = 'Please wait…') {
  if (!button) return;
  if (loading) {
    if (!button.dataset.originalHtml) {
      button.dataset.originalHtml = button.innerHTML;
    }
    button.disabled = true;
    button.innerHTML = `<span class="spinner-border spinner-border-sm" aria-hidden="true"></span><span>${loadingText}</span>`;
  } else {
    button.disabled = false;
    if (button.dataset.originalHtml) {
      button.innerHTML = button.dataset.originalHtml;
    }
  }
}

/**
 * Show or clear a form-level alert box.
 * @param {HTMLElement | null} alertEl
 * @param {string} [message='']
 * @param {'danger' | 'success' | 'warning' | 'info'} [variant='danger']
 */
export function setFormAlert(alertEl, message = '', variant = 'danger') {
  if (!alertEl) return;
  if (!message) {
    alertEl.className = 'alert d-none';
    alertEl.textContent = '';
    return;
  }
  alertEl.className = `alert alert-${variant} small mb-3`;
  alertEl.textContent = message;
}

/**
 * Clear inline validation states on a form.
 * @param {HTMLFormElement | null} form
 */
export function clearFormErrors(form) {
  if (!form) return;
  for (const input of qsa('.is-invalid', form)) {
    input.classList.remove('is-invalid');
  }
  for (const feedback of qsa('[data-error-for]', form)) {
    feedback.classList.remove('is-visible');
    feedback.textContent = '';
  }
}

/**
 * Apply inline error text for specific fields on a form.
 * @param {HTMLFormElement | null} form
 * @param {Record<string, string>} fieldErrors
 */
export function applyFieldErrors(form, fieldErrors) {
  if (!form || !fieldErrors) return;
  let firstInvalidInput = null;

  for (const [field, message] of Object.entries(fieldErrors)) {
    const input = qs(`[name="${field}"]`, form);
    const feedback = qs(`[data-error-for="${field}"]`, form);
    if (input) {
      input.classList.add('is-invalid');
      if (!firstInvalidInput) {
        firstInvalidInput = input;
      }
    }
    if (feedback) {
      feedback.classList.add('is-visible');
      feedback.textContent = message;
    }
  }

  if (firstInvalidInput) {
    firstInvalidInput.focus({ preventScroll: false });
  }
}

/**
 * Validate password against JalDrishti password policy (8-72 chars, letter + digit).
 * @param {string} password
 */
export function evaluatePasswordRules(password) {
  const value = String(password || '');
  const hasLength = value.length >= 8 && value.length <= 72;
  const hasLetter = /[A-Za-z]/.test(value);
  const hasDigit = /\d/.test(value);

  return {
    hasLength,
    hasLetter,
    hasDigit,
    valid: hasLength && hasLetter && hasDigit,
  };
}
