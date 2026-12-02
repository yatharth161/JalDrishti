export const ISSUE_CATEGORIES = Object.freeze({
  leakage: { label: 'Pipe Leakage', icon: 'bi-droplet-half' },
  contamination: { label: 'Water Contamination', icon: 'bi-exclamation-diamond' },
  shortage: { label: 'Water Shortage', icon: 'bi-cup-straw' },
  flooding: { label: 'Waterlogging / Flooding', icon: 'bi-water' },
});

export const ISSUE_SEVERITIES = Object.freeze({
  low: { label: 'Low', className: 'jd-badge-sev-low' },
  medium: { label: 'Medium', className: 'jd-badge-sev-medium' },
  high: { label: 'High', className: 'jd-badge-sev-high' },
});

export const ISSUE_STATUSES = Object.freeze({
  pending: { label: 'Pending', className: 'jd-badge-status-pending', icon: 'bi-clock' },
  in_progress: {
    label: 'In Progress',
    className: 'jd-badge-status-in_progress',
    icon: 'bi-arrow-repeat',
  },
  resolved: {
    label: 'Resolved',
    className: 'jd-badge-status-resolved',
    icon: 'bi-check-circle',
  },
});
