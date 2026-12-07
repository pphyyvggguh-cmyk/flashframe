import assert from 'node:assert/strict';
import test from 'node:test';
import { computeCoverCrop } from './cropMath';

test('computeCoverCrop preserves aspect ratio without stretching landscape into portrait window', () => {
  const rect = computeCoverCrop(1920, 1080, 300, 400);
  assert.equal(rect.sh, 1080);
  assert.ok(Math.abs(rect.sw / rect.sh - 300 / 400) < 0.001);
  assert.ok(rect.sx > 0);
  assert.equal(rect.sy, 0);
});

test('computeCoverCrop preserves aspect ratio without stretching portrait into square window', () => {
  const rect = computeCoverCrop(1080, 1920, 500, 500);
  assert.equal(rect.sw, 1080);
  assert.equal(rect.sh, 1080);
  assert.equal(rect.sx, 0);
  assert.ok(Math.abs(rect.sy - 420) < 1);
});

test('computeCoverCrop respects zoom and pan offsets safely within source bounds', () => {
  const rect = computeCoverCrop(1600, 1200, 400, 300, {
    zoom: 2,
    offsetX: 1,
    offsetY: -1,
  });
  assert.equal(rect.sw, 800);
  assert.equal(rect.sh, 600);
  assert.equal(rect.sx, 800);
  assert.equal(rect.sy, 0);

  // Clamping out-of-range inputs
  const clamped = computeCoverCrop(1600, 1200, 400, 300, {
    zoom: 99,
    offsetX: 10,
    offsetY: -10,
  });
  assert.ok(clamped.sw >= 1600 / 3 - 1);
  assert.ok(clamped.sx >= 0 && clamped.sx + clamped.sw <= 1600.01);
  assert.ok(clamped.sy >= 0 && clamped.sy + clamped.sh <= 1200.01);
});
