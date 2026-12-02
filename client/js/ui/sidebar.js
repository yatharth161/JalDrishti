import { logoutUser } from '../core/auth.js';
import { escapeHtml, qs } from '../utils/dom.js';

const ADMIN_NAV_ITEMS = [
  {
    key: 'dashboard',
    label: 'Overview',
    href: '/admin/index.html',
    icon: 'bi-grid-1x2',
    ready: true,
  },
  {
    key: 'complaints',
    label: 'Complaints',
    href: '/admin/complaints.html',
    icon: 'bi-clipboard-data',
    ready: true,
  },
  {
    key: 'map',
    label: 'Live Map',
    href: '/admin/map.html',
    icon: 'bi-geo-alt',
    ready: true,
  },
  {
    key: 'analytics',
    label: 'Analytics',
    href: '/stats.html',
    icon: 'bi-bar-chart',
    ready: true,
  },
  {
    key: 'users',
    label: 'User Accounts',
    href: '/admin/users.html',
    icon: 'bi-people',
    ready: true,
  },
];

const REFERENCE_NAV_ITEMS = [
  { key: 'profile', label: 'My Profile', href: '/profile.html', icon: 'bi-person-circle' },
  {
    key: 'public-home',
    label: 'Public Portal',
    href: '/index.html',
    icon: 'bi-box-arrow-up-right',
  },
];

/**
 * Mount the responsive admin sidebar (fixed >= 992px, offcanvas < 992px) and topbar.
 * @param {{ activeKey?: string, pageTitle?: string, user?: { name?: string, email?: string } | null }} [options]
 */
export function initAdminShell({
  activeKey = 'dashboard',
  pageTitle = 'Admin Workspace',
  user = null,
} = {}) {
  const sidebarMount = qs('#jd-admin-sidebar-mount');
  const topbarMount = qs('#jd-admin-topbar-mount');

  if (sidebarMount) {
    const primaryLinks = ADMIN_NAV_ITEMS.map((item) => {
      if (!item.ready) {
        return `
          <li>
            <span class="jd-sidebar-link opacity-75" aria-disabled="true">
              <span class="jd-sidebar-link-main">
                <i class="bi ${escapeHtml(item.icon)}" aria-hidden="true"></i>
                <span>${escapeHtml(item.label)}</span>
              </span>
              <span class="jd-phase-tag">${escapeHtml(item.phase)}</span>
            </span>
          </li>
        `;
      }

      const isActive = item.key === activeKey;
      return `
        <li>
          <a
            href="${escapeHtml(item.href)}"
            class="jd-sidebar-link ${isActive ? 'is-active' : ''}"
            ${isActive ? 'aria-current="page"' : ''}
          >
            <span class="jd-sidebar-link-main">
              <i class="bi ${escapeHtml(item.icon)}" aria-hidden="true"></i>
              <span>${escapeHtml(item.label)}</span>
            </span>
          </a>
        </li>
      `;
    }).join('');

    const referenceLinks = REFERENCE_NAV_ITEMS.map(
      (item) => `
      <li>
        <a href="${escapeHtml(item.href)}" class="jd-sidebar-link">
          <span class="jd-sidebar-link-main">
            <i class="bi ${escapeHtml(item.icon)}" aria-hidden="true"></i>
            <span>${escapeHtml(item.label)}</span>
          </span>
        </a>
      </li>
    `
    ).join('');

    const footerName = user?.name || 'Administrator';
    const footerEmail = user?.email || 'Authenticated session';

    sidebarMount.innerHTML = `
      <aside
        id="jdAdminSidebar"
        class="offcanvas-lg offcanvas-start jd-admin-sidebar"
        tabindex="-1"
        aria-label="Admin sidebar navigation"
      >
        <div class="jd-sidebar-header">
          <a class="jd-brand" href="/index.html">
            <img src="/assets/img/logo.svg" alt="" class="jd-brand-mark" width="32" height="32" />
            <span>
              <span class="d-block lh-1">JalDrishti</span>
              <span class="jd-brand-subtitle">Admin Console</span>
            </span>
          </a>
          <button
            type="button"
            class="btn-close d-lg-none"
            data-bs-dismiss="offcanvas"
            data-bs-target="#jdAdminSidebar"
            aria-label="Close sidebar"
          ></button>
        </div>

        <nav class="jd-sidebar-body" aria-label="Admin sections">
          <div class="jd-sidebar-section-label mt-0">Operations</div>
          <ul class="jd-sidebar-nav">
            ${primaryLinks}
          </ul>

          <div class="jd-sidebar-section-label">Account &amp; Portal</div>
          <ul class="jd-sidebar-nav">
            ${referenceLinks}
          </ul>
        </nav>

        <div class="jd-sidebar-footer">
          <div class="d-flex align-items-center justify-content-between gap-2 mb-2">
            <div class="jd-sidebar-user">
              <div class="fw-semibold small text-truncate">${escapeHtml(footerName)}</div>
              <div class="jd-text-muted jd-text-xs text-truncate">${escapeHtml(footerEmail)}</div>
            </div>
            <span class="jd-badge jd-badge-primary">Admin</span>
          </div>
          <button type="button" id="jd-admin-logout-btn" class="jd-btn jd-btn-outline jd-btn-sm w-100">
            <i class="bi bi-box-arrow-right" aria-hidden="true"></i>
            <span>Sign Out</span>
          </button>
        </div>
      </aside>
    `;

    const logoutBtn = qs('#jd-admin-logout-btn', sidebarMount);
    logoutBtn?.addEventListener('click', async () => {
      logoutBtn.disabled = true;
      await logoutUser('/admin/login.html');
    });
  }

  if (topbarMount) {
    topbarMount.innerHTML = `
      <header class="jd-admin-topbar">
        <div class="d-flex align-items-center gap-3">
          <button
            class="jd-icon-btn d-lg-none"
            type="button"
            data-bs-toggle="offcanvas"
            data-bs-target="#jdAdminSidebar"
            aria-controls="jdAdminSidebar"
            aria-label="Open admin sidebar"
          >
            <i class="bi bi-layout-sidebar-inset fs-5" aria-hidden="true"></i>
          </button>
          <div>
            <h1 class="h5 mb-0">${escapeHtml(pageTitle)}</h1>
          </div>
        </div>

        <div class="d-flex align-items-center gap-2">
          <span id="jd-admin-health-pill" class="jd-badge jd-badge-neutral">
            <span class="jd-badge-dot" aria-hidden="true"></span>
            Checking API…
          </span>
          <a href="/profile.html" class="jd-btn jd-btn-outline jd-btn-sm d-none d-sm-inline-flex">
            Profile
          </a>
        </div>
      </header>
    `;
  }
}
