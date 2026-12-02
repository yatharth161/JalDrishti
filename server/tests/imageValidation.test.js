import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { verifyCloudinaryImage } from '../src/services/cloudinary.service.js';
import { createIssueSchema } from '../src/validators/issue.schema.js';

const config = {
  isConfigured: true,
  cloudName: 'test-cloud',
  apiKey: '123456',
  apiSecret: 'test-secret',
};

function makeImage(format = 'jpg', overrides = {}) {
  const extension = format === 'jpeg' ? 'jpg' : format;
  const publicId = 'jaldrishti/issues/test-image';
  return {
    url: `https://res.cloudinary.com/test-cloud/image/upload/v123/${publicId}.${extension}`,
    publicId,
    width: 640,
    height: 480,
    format,
    bytes: 1024,
    ...overrides,
  };
}

function resourceFor(image, overrides = {}) {
  return {
    secure_url: image.url,
    public_id: image.publicId,
    width: image.width,
    height: image.height,
    format: image.format,
    bytes: image.bytes,
    asset_folder: 'jaldrishti/issues',
    ...overrides,
  };
}

function mockedFetch(asset) {
  return async (_url, options) => {
    assert.match(options.headers.Authorization, /^Basic /);
    return {
      ok: true,
      status: 200,
      json: async () => asset,
    };
  };
}

const issueBody = {
  title: 'Water pipe leaking badly',
  category: 'leakage',
  severity: 'high',
  description: 'There is a major water pipe leak on the main road near the market.',
  lat: 18.52,
  lng: 73.85,
  address: '1 Market Road',
};

describe('issue image validation', () => {
  for (const format of ['jpg', 'jpeg', 'png', 'webp']) {
    it(`accepts a verified ${format.toUpperCase()} image`, async () => {
      const image = makeImage(format);
      const verified = await verifyCloudinaryImage(image, config, mockedFetch(resourceFor(image)));

      assert.equal(verified.publicId, image.publicId);
      assert.equal(verified.url, image.url);
    });
  }

  it('rejects unsupported image formats', () => {
    const result = createIssueSchema.safeParse({
      ...issueBody,
      images: [makeImage('gif')],
    });

    assert.equal(result.success, false);
  });

  it('rejects files larger than 5 MB', () => {
    const result = createIssueSchema.safeParse({
      ...issueBody,
      images: [makeImage('jpg', { bytes: 5 * 1024 * 1024 + 1 })],
    });

    assert.equal(result.success, false);
  });

  it('rejects more than three images', () => {
    const result = createIssueSchema.safeParse({
      ...issueBody,
      images: [makeImage(), makeImage(), makeImage(), makeImage()],
    });

    assert.equal(result.success, false);
  });

  it('rejects external image URLs before contacting Cloudinary', async () => {
    const image = makeImage('jpg', { url: 'https://example.com/image.jpg' });
    let contactedCloudinary = false;

    await assert.rejects(
      verifyCloudinaryImage(image, config, async () => {
        contactedCloudinary = true;
      }),
      { status: 400 }
    );
    assert.equal(contactedCloudinary, false);
  });

  it('rejects hostnames that only end with a Cloudinary-looking name', async () => {
    const image = makeImage('jpg', {
      url: 'https://res.cloudinary.com.attacker.example/test-cloud/image/upload/v123/jaldrishti/issues/test-image.jpg',
    });

    await assert.rejects(verifyCloudinaryImage(image, config, mockedFetch(resourceFor(image))), {
      status: 400,
    });
  });

  it('rejects URLs for another Cloudinary cloud', async () => {
    const image = makeImage('jpg', {
      url: 'https://res.cloudinary.com/other-cloud/image/upload/v123/jaldrishti/issues/test-image.jpg',
    });

    await assert.rejects(verifyCloudinaryImage(image, config, mockedFetch(resourceFor(image))), {
      status: 400,
    });
  });

  it('rejects assets outside the approved upload folder', async () => {
    const publicId = 'other-folder/test-image';
    const image = makeImage('jpg', {
      publicId,
      url: `https://res.cloudinary.com/test-cloud/image/upload/v123/${publicId}.jpg`,
    });

    await assert.rejects(verifyCloudinaryImage(image, config, mockedFetch(resourceFor(image))), {
      status: 400,
    });
  });

  it('rejects metadata that does not match the Cloudinary asset', async () => {
    const image = makeImage();

    await assert.rejects(
      verifyCloudinaryImage(image, config, mockedFetch(resourceFor(image, { bytes: 2048 }))),
      { status: 400 }
    );
  });

  it('rejects Cloudinary-detected formats outside the allowed set', async () => {
    const image = makeImage();

    await assert.rejects(
      verifyCloudinaryImage(image, config, mockedFetch(resourceFor(image, { format: 'gif' }))),
      { status: 400 }
    );
  });

  it('rejects Cloudinary-detected files larger than 5 MB', async () => {
    const image = makeImage();

    await assert.rejects(
      verifyCloudinaryImage(
        image,
        config,
        mockedFetch(resourceFor(image, { bytes: 5 * 1024 * 1024 + 1 }))
      ),
      { status: 400 }
    );
  });

  it('rejects an asset moved outside the approved Cloudinary folder', async () => {
    const image = makeImage();

    await assert.rejects(
      verifyCloudinaryImage(
        image,
        config,
        mockedFetch(resourceFor(image, { asset_folder: 'other-folder' }))
      ),
      { status: 400 }
    );
  });

  it('allows issue submission without images', () => {
    const result = createIssueSchema.safeParse(issueBody);

    assert.equal(result.success, true);
    assert.deepEqual(result.data.images, []);
  });
});
