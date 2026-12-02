import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('nearby search accepts common radius values in its native number input', async () => {
  const markup = await readFile(new URL('../admin/map.html', import.meta.url), 'utf8');
  const radiusInput = markup.match(/<input\b(?=[^>]*\bname="radius")[^>]*>/)?.[0];
  assert.ok(radiusInput, 'radius input should exist');

  const attribute = (name) => Number(radiusInput.match(new RegExp(`\\b${name}="([^"]+)"`))?.[1]);
  const min = attribute('min');
  const max = attribute('max');
  const step = attribute('step');

  for (const radius of [0.1, 1, 5, 50]) {
    const stepsFromMin = (radius - min) / step;
    assert.ok(radius >= min && radius <= max, `${radius} km should be within the input range`);
    assert.ok(
      Math.abs(stepsFromMin - Math.round(stepsFromMin)) < 1e-8,
      `${radius} km should satisfy the input step`
    );
  }
});
