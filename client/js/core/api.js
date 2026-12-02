import { APP_CONFIG } from './config.js';
import { showToast } from '../ui/toast.js';
import { qs } from '../utils/dom.js';

const MAX_NETWORK_RETRIES = 3;
let unauthorizedHandler = null;

/**
 * Register a callback invoked whenever an API request returns 401.
 * @param {() => void} handler
 */
export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

function showWakeupBanner(visible) {
  let banner = qs('#jd-wakeup-banner');
  if (!visible) {
    banner?.remove();
    return;
  }

  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'jd-wakeup-banner';
    banner.className = 'alert alert-warning rounded-0 mb-0 py-2 px-3 text-center small border-0';
    banner.setAttribute('role', 'status');
    banner.textContent = 'Server is waking up, retrying connection…';
    document.body.prepend(banner);
  }
}

export const api = axios.create({
  baseURL: APP_CONFIG.apiBaseUrl,
  timeout: 60000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

api.interceptors.response.use(
  (response) => {
    showWakeupBanner(false);
    return response;
  },
  async (error) => {
    const config = error?.config || {};
    const status = error?.response?.status;

    // Retry transient network / timeout errors (cold start resilience, GET only)
    const isNetworkOrTimeout =
      !error?.response && (error?.code === 'ECONNABORTED' || error?.message === 'Network Error');
    const isSafeMethod = (config.method || 'get').toLowerCase() === 'get';

    if (isNetworkOrTimeout && isSafeMethod) {
      config.__retryCount = (config.__retryCount || 0) + 1;
      if (config.__retryCount <= MAX_NETWORK_RETRIES) {
        showWakeupBanner(true);
        const delayMs = 1000 * 2 ** (config.__retryCount - 1);
        await new Promise((resolve) => window.setTimeout(resolve, delayMs));
        return api.request(config);
      }
    }

    showWakeupBanner(false);

    const apiError = error?.response?.data?.error;
    const message = apiError?.message || error?.message || 'An unexpected error occurred';

    if (status === 401) {
      if (typeof unauthorizedHandler === 'function') {
        unauthorizedHandler();
      }
      const isAuthPage =
        window.location.pathname.endsWith('/login.html') ||
        window.location.pathname.endsWith('/admin/login.html') ||
        window.location.pathname.endsWith('/register.html');

      if (!config.skipAuthRedirect && !isAuthPage) {
        const nextPath = `${window.location.pathname}${window.location.search}`;
        const loginPath = window.location.pathname.startsWith('/admin/')
          ? '/admin/login.html'
          : '/login.html';
        window.location.href = `${loginPath}?next=${encodeURIComponent(nextPath)}`;
      }
    } else if (status === 403 && !config.skipErrorToast) {
      showToast(message, 'danger');
    } else if (status === 429 && !config.skipErrorToast) {
      showToast(message || 'Too many requests. Please slow down.', 'warning');
    } else if (status >= 500 && !config.skipErrorToast) {
      showToast('Server error occurred. Please try again shortly.', 'danger');
    }

    return Promise.reject(error);
  }
);

/**
 * Extract normalized error metadata and field-level validation messages from an Axios error.
 * @param {unknown} error
 */
export function extractApiError(error) {
  const status = error?.response?.status || 0;
  const payload = error?.response?.data?.error;
  const details = Array.isArray(payload?.details) ? payload.details : [];
  const fieldErrors = {};

  for (const item of details) {
    if (!item?.field) continue;
    const cleanField = item.field.replace(/^(body|query|params)\./, '');
    if (!fieldErrors[cleanField]) {
      fieldErrors[cleanField] = item.message;
    }
  }

  return {
    status,
    code: payload?.code || 'REQUEST_FAILED',
    message:
      payload?.message ||
      (error?.response ? 'Request failed. Please check your input.' : 'Unable to reach server.'),
    details,
    fieldErrors,
  };
}
