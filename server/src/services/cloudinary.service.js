import { AppError } from '../utils/AppError.js';
import {
  ALLOWED_IMAGE_FORMATS,
  CLOUDINARY_ISSUE_FOLDER,
  MAX_IMAGE_SIZE_BYTES,
} from '../utils/imageUploadConstraints.js';

const CLOUDINARY_API_BASE = 'https://api.cloudinary.com/v1_1';
const CLOUDINARY_DELIVERY_HOST = 'res.cloudinary.com';
const METADATA_TIMEOUT_MS = 5000;
const allowedFormats = new Set(ALLOWED_IMAGE_FORMATS);

function invalidImage(message) {
  throw new AppError(400, 'VALIDATION_ERROR', message, [{ field: 'body.images', message }]);
}

function normalizeFormat(format) {
  const normalized = String(format || '').toLowerCase();
  return normalized === 'jpeg' ? 'jpg' : normalized;
}

function splitPublicId(publicId) {
  if (typeof publicId !== 'string' || publicId.length > 255) {
    invalidImage('Image public ID is invalid');
  }

  const segments = publicId.split('/');
  const folderSegments = CLOUDINARY_ISSUE_FOLDER.split('/');
  if (
    segments.length <= folderSegments.length ||
    folderSegments.some((segment, index) => segments[index] !== segment) ||
    segments.some((segment) => !/^[A-Za-z0-9_-]+$/.test(segment))
  ) {
    invalidImage('Image public ID must belong to the approved upload folder');
  }

  return segments;
}

function parseApprovedImageUrl(value, cloudName, publicId, format) {
  let url;
  try {
    url = new URL(value);
  } catch {
    invalidImage('Image URL is invalid');
  }

  if (
    url.protocol !== 'https:' ||
    url.hostname !== CLOUDINARY_DELIVERY_HOST ||
    url.port ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    invalidImage('Images must use an HTTPS Cloudinary delivery URL');
  }

  let pathSegments;
  try {
    pathSegments = url.pathname
      .split('/')
      .filter(Boolean)
      .map((segment) => decodeURIComponent(segment));
  } catch {
    invalidImage('Image URL path is invalid');
  }

  if (
    pathSegments[0] !== cloudName ||
    pathSegments[1] !== 'image' ||
    pathSegments[2] !== 'upload'
  ) {
    invalidImage('Image URL does not belong to the configured Cloudinary cloud');
  }

  const publicIdSegments = splitPublicId(publicId);
  const urlTail = pathSegments.slice(-publicIdSegments.length);
  const expectedFormat = normalizeFormat(format);
  const actualLastSegment = urlTail.at(-1) || '';
  const extension = actualLastSegment.split('.').at(-1)?.toLowerCase();
  const actualLastStem = actualLastSegment.slice(0, -(extension?.length || 0) - 1);

  if (
    urlTail.length !== publicIdSegments.length ||
    publicIdSegments.slice(0, -1).some((segment, index) => urlTail[index] !== segment) ||
    actualLastStem !== publicIdSegments.at(-1) ||
    normalizeFormat(extension) !== expectedFormat
  ) {
    invalidImage('Image URL does not match its public ID, folder, and format');
  }

  return url;
}

function cloudinaryResourceUrl(cloudName, publicId) {
  const encodedPublicId = publicId.split('/').map(encodeURIComponent).join('/');
  return `${CLOUDINARY_API_BASE}/${encodeURIComponent(cloudName)}/resources/image/upload/${encodedPublicId}`;
}

/**
 * Validate client metadata against Cloudinary's authenticated resource metadata.
 * The request URL and public ID are validated before making the outbound request.
 */
export async function verifyCloudinaryImage(image, config, fetchImpl = globalThis.fetch) {
  if (!config?.isConfigured || !config.cloudName || !config.apiKey || !config.apiSecret) {
    throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Image uploads are temporarily unavailable.');
  }

  const requestedFormat = normalizeFormat(image.format);
  if (!allowedFormats.has(requestedFormat)) {
    invalidImage('Only JPEG, PNG, and WebP images are allowed');
  }
  if (!Number.isInteger(image.bytes) || image.bytes < 1 || image.bytes > MAX_IMAGE_SIZE_BYTES) {
    invalidImage('Each image must be no larger than 5 MB');
  }
  if (
    !Number.isInteger(image.width) ||
    image.width < 1 ||
    !Number.isInteger(image.height) ||
    image.height < 1
  ) {
    invalidImage('Image dimensions are invalid');
  }

  const requestedUrl = parseApprovedImageUrl(
    image.url,
    config.cloudName,
    image.publicId,
    requestedFormat
  );
  const authorization = Buffer.from(`${config.apiKey}:${config.apiSecret}`).toString('base64');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), METADATA_TIMEOUT_MS);

  let response;
  try {
    response = await fetchImpl(cloudinaryResourceUrl(config.cloudName, image.publicId), {
      headers: { Authorization: `Basic ${authorization}` },
      signal: controller.signal,
    });
  } catch {
    throw new AppError(
      503,
      'SERVICE_UNAVAILABLE',
      'Could not verify the uploaded image with Cloudinary.'
    );
  } finally {
    clearTimeout(timeout);
  }

  if (response.status === 404) {
    invalidImage('Uploaded image was not found in Cloudinary');
  }
  if (!response.ok) {
    throw new AppError(
      503,
      'SERVICE_UNAVAILABLE',
      'Cloudinary could not verify the uploaded image.'
    );
  }

  let asset;
  try {
    asset = await response.json();
  } catch {
    throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Cloudinary returned invalid image metadata.');
  }

  if (!asset || typeof asset !== 'object') {
    throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Cloudinary returned invalid image metadata.');
  }

  const assetFormat = normalizeFormat(asset.format);
  const assetFolder = asset.asset_folder ?? asset.folder;
  if (
    asset.public_id !== image.publicId ||
    assetFolder !== CLOUDINARY_ISSUE_FOLDER ||
    !allowedFormats.has(assetFormat) ||
    !Number.isInteger(asset.bytes) ||
    asset.bytes < 1 ||
    asset.bytes > MAX_IMAGE_SIZE_BYTES ||
    !Number.isInteger(asset.width) ||
    asset.width < 1 ||
    !Number.isInteger(asset.height) ||
    asset.height < 1
  ) {
    invalidImage('Cloudinary image metadata is invalid or exceeds the upload limits');
  }

  const actualUrl = parseApprovedImageUrl(
    asset.secure_url,
    config.cloudName,
    asset.public_id,
    assetFormat
  );
  if (
    actualUrl.href !== requestedUrl.href ||
    assetFormat !== requestedFormat ||
    asset.bytes !== image.bytes ||
    asset.width !== image.width ||
    asset.height !== image.height
  ) {
    invalidImage('Submitted image metadata does not match the Cloudinary asset');
  }

  return {
    url: actualUrl.href,
    publicId: asset.public_id,
    width: asset.width,
    height: asset.height,
  };
}
