import { requireAuthGuard } from '../core/guard.js';
import { initNavbar } from '../ui/navbar.js';
import { qs } from '../utils/dom.js';
import { listWards } from '../services/locations.js';
import { createIssue, getUploadSignature, uploadToCloudinary } from '../services/issues.js';

const MAX_IMAGES = 3;
const MAX_FILE_SIZE_MB = 5;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

let uploadedImages = []; // { url, publicId, width, height, name }
let currentLat = null;
let currentLng = null;

initNavbar('report');

(async () => {
  await requireAuthGuard({ roles: ['citizen', 'admin'] });
  await loadWards();
  initForm();
})();

async function loadWards() {
  try {
    const wards = await listWards();
    const select = qs('#wardId');
    for (const ward of wards) {
      const opt = document.createElement('option');
      opt.value = ward.id || ward._id;
      opt.textContent = `Ward ${ward.code || ''} – ${ward.name}`;
      select.appendChild(opt);
    }
  } catch {
    // wards are optional — ignore load failure
  }
}

function initForm() {
  const form = qs('#report-form');
  const gpsBtn = qs('#gps-btn');
  const manualBtn = qs('#manual-loc-btn');
  const manualFields = qs('#manual-loc-fields'); // eslint-disable-line no-unused-vars
  const locStatus = qs('#location-status');
  const descTextarea = qs('#description');
  const descCount = qs('#desc-count');
  const imageInput = qs('#image-input');
  const dropzoneTrigger = qs('#dropzone-trigger');
  const submitBtn = qs('#submit-btn');
  const submitLabel = qs('#submit-label');
  const submitSpinner = qs('#submit-spinner');
  const reportAnotherBtn = qs('#report-another-btn');

  // Description character counter
  descTextarea.addEventListener('input', () => {
    descCount.textContent = descTextarea.value.length;
  });

  // GPS
  gpsBtn.addEventListener('click', () => {
    if (!navigator.geolocation) {
      showLocStatus('GPS not supported by your browser. Enter manually.', 'warning');
      showManualFields(true);
      return;
    }
    gpsBtn.disabled = true;
    gpsBtn.innerHTML =
      '<span class="spinner-border spinner-border-sm me-1"></span>Getting location…';
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        currentLat = parseFloat(pos.coords.latitude.toFixed(6));
        currentLng = parseFloat(pos.coords.longitude.toFixed(6));
        qs('#lat-hidden').value = currentLat;
        qs('#lng-hidden').value = currentLng;
        showLocStatus(`📍 GPS location acquired: ${currentLat}, ${currentLng}`, 'success');
        showManualFields(false);
        gpsBtn.disabled = false;
        gpsBtn.innerHTML =
          '<i class="bi bi-geo-alt-fill" aria-hidden="true"></i> <span>Update GPS Location</span>';
      },
      () => {
        showLocStatus('GPS denied or unavailable. Please enter coordinates manually.', 'warning');
        showManualFields(true);
        gpsBtn.disabled = false;
        gpsBtn.innerHTML =
          '<i class="bi bi-geo-alt-fill" aria-hidden="true"></i> <span>Use My GPS Location</span>';
      },
      { timeout: 10000 }
    );
  });

  // Manual location toggle
  manualBtn.addEventListener('click', () => {
    showManualFields(true);
    locStatus.classList.add('d-none');
  });

  // Sync manual lat/lng inputs to hidden fields
  ['lat', 'lng'].forEach((field) => {
    qs(`#${field}`).addEventListener('input', () => {
      const val = parseFloat(qs(`#${field}`).value);
      if (field === 'lat') currentLat = isNaN(val) ? null : val;
      else currentLng = isNaN(val) ? null : val;
      qs(`#${field}-hidden`).value = isNaN(val) ? '' : val;
    });
  });

  // Image picker
  dropzoneTrigger.addEventListener('click', () => imageInput.click());
  imageInput.addEventListener('change', () => handleFileSelection(imageInput.files));

  // Drag and drop
  dropzoneTrigger.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzoneTrigger.classList.add('border-primary');
  });
  dropzoneTrigger.addEventListener('dragleave', () =>
    dropzoneTrigger.classList.remove('border-primary')
  );
  dropzoneTrigger.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzoneTrigger.classList.remove('border-primary');
    handleFileSelection(e.dataTransfer.files);
  });

  reportAnotherBtn?.addEventListener('click', () => {
    qs('#success-panel').classList.add('d-none');
    form.classList.remove('d-none');
    form.reset();
    uploadedImages = [];
    currentLat = null;
    currentLng = null;
    qs('#image-preview-row').innerHTML = '';
    descCount.textContent = '0';
    showManualFields(false);
    locStatus.classList.add('d-none');
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearErrors();

    const title = qs('#title').value.trim();
    const category = qs('#category').value;
    const severity = qs('#severity').value;
    const description = qs('#description').value.trim();
    const address = qs('#address').value.trim();
    const wardId = qs('#wardId').value || undefined;
    const lat = currentLat;
    const lng = currentLng;

    let valid = true;

    if (!title || title.length < 5) {
      showFieldError('title', 'Title must be at least 5 characters.');
      valid = false;
    }
    if (!category) {
      showFieldError('category', 'Please select a category.');
      valid = false;
    }
    if (!severity) {
      showFieldError('severity', 'Please select severity.');
      valid = false;
    }
    if (!description || description.length < 10) {
      showFieldError('description', 'Description must be at least 10 characters.');
      valid = false;
    }
    if (lat === null || lng === null || isNaN(lat) || isNaN(lng)) {
      qs('#coords-error').classList.remove('d-none');
      valid = false;
    }

    if (!valid) return;

    setSubmitting(true, submitBtn, submitLabel, submitSpinner);

    try {
      // Upload images if any pending
      const images = await uploadPendingImages();

      const issue = await createIssue({
        title,
        category,
        severity,
        description,
        lat,
        lng,
        address: address || '',
        wardId,
        images,
      });

      qs('#ticket-id-display').textContent = issue.ticketId;
      form.classList.add('d-none');
      qs('#success-panel').classList.remove('d-none');
    } catch (err) {
      const payload = err?.response?.data?.error;
      const msg = payload?.message || err?.message || 'Failed to submit report. Please try again.';
      showFormAlert(msg, 'danger');
      if (Array.isArray(payload?.details)) {
        for (const d of payload.details) {
          const field = d.field?.replace(/^body\./, '');
          if (field) showFieldError(field, d.message);
        }
      }
    } finally {
      setSubmitting(false, submitBtn, submitLabel, submitSpinner);
    }
  });
}

async function uploadPendingImages() {
  const files = Array.from(uploadedImages).filter((img) => img.file);
  if (files.length === 0)
    return uploadedImages
      .filter((img) => img.url)
      .map(({ url, publicId, width, height }) => ({ url, publicId, width, height }));

  const sig = await getUploadSignature().catch((err) => {
    if (err?.response?.status === 503) {
      throw new Error('Image uploads are temporarily unavailable. Your report was not submitted.');
    }
    throw new Error('Could not prepare image uploads. Your report was not submitted.');
  });

  const progressBar = qs('#upload-progress-bar');
  const progressLabel = qs('#upload-progress-label');
  const progressArea = qs('#upload-progress');
  progressArea.classList.remove('d-none');
  progressBar.style.width = '0%';

  const results = [];
  try {
    for (let i = 0; i < files.length; i++) {
      progressLabel.textContent = `Uploading image ${i + 1} of ${files.length}…`;
      try {
        const result = await uploadToCloudinary(files[i].file, sig, (pct) => {
          progressBar.style.width = `${Math.round(((i + pct / 100) / files.length) * 100)}%`;
        });
        results.push(result);
      } catch {
        throw new Error(
          `Image ${files[i].name} could not be uploaded. Your report was not submitted.`
        );
      }
    }
    return results;
  } finally {
    progressArea.classList.add('d-none');
  }
}

function handleFileSelection(fileList) {
  const uploadError = qs('#upload-error');
  uploadError.classList.add('d-none');

  const remaining = MAX_IMAGES - uploadedImages.filter((img) => !img.removed).length;
  if (fileList.length > remaining) {
    uploadError.textContent = `You can attach up to ${MAX_IMAGES} images. Only the remaining ${remaining} image slot${remaining === 1 ? '' : 's'} will be used.`;
    uploadError.classList.remove('d-none');
  }
  const files = Array.from(fileList).slice(0, remaining);

  for (const file of files) {
    if (!ALLOWED_TYPES.includes(file.type)) {
      uploadError.textContent = `"${file.name}" is not a supported image type (JPG, PNG, WEBP).`;
      uploadError.classList.remove('d-none');
      continue;
    }
    if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
      uploadError.textContent = `"${file.name}" exceeds ${MAX_FILE_SIZE_MB} MB.`;
      uploadError.classList.remove('d-none');
      continue;
    }

    const id = `img-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    uploadedImages.push({ id, file, name: file.name });

    const reader = new FileReader();
    reader.onload = (e) => {
      addImagePreview(id, e.target.result, file.name);
    };
    reader.readAsDataURL(file);
  }
}

function addImagePreview(id, src, name) {
  const row = qs('#image-preview-row');
  const wrapper = document.createElement('div');
  wrapper.className = 'position-relative';
  wrapper.id = `preview-${id}`;
  wrapper.innerHTML = `
    <img src="${src}" alt="${name}" class="rounded" style="width:80px;height:80px;object-fit:cover;" />
    <button type="button" class="btn btn-danger btn-sm position-absolute top-0 end-0 p-0" style="width:20px;height:20px;line-height:1;" aria-label="Remove image" data-remove-id="${id}">
      <i class="bi bi-x" aria-hidden="true"></i>
    </button>
  `;
  wrapper.querySelector('[data-remove-id]').addEventListener('click', () => {
    uploadedImages = uploadedImages.filter((img) => img.id !== id);
    wrapper.remove();
  });
  row.appendChild(wrapper);
}

function showManualFields(show) {
  qs('#manual-loc-fields').classList.toggle('d-none', !show);
}

function showLocStatus(msg, type) {
  const el = qs('#location-status');
  el.textContent = msg;
  el.className = `small mb-2 text-${type === 'success' ? 'success' : type === 'warning' ? 'warning' : 'danger'}`;
  el.classList.remove('d-none');
}

function showFieldError(field, msg) {
  const el = qs(`#${field}-error`);
  const input = qs(`#${field}`);
  if (el) el.textContent = msg;
  if (input) {
    input.classList.add('is-invalid');
    if (el) el.classList.remove('d-none');
  }
}

function clearErrors() {
  document.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));
  document.querySelectorAll('[id$="-error"]').forEach((el) => {
    el.textContent = '';
  });
  qs('#coords-error').classList.add('d-none');
  qs('#form-alert').classList.add('d-none');
  qs('#upload-error').classList.add('d-none');
}

function showFormAlert(msg, type) {
  const el = qs('#form-alert');
  el.textContent = msg;
  el.className = `alert alert-${type} mb-3`;
}

function setSubmitting(loading, btn, label, spinner) {
  btn.disabled = loading;
  label.classList.toggle('d-none', loading);
  spinner.classList.toggle('d-none', !loading);
}
