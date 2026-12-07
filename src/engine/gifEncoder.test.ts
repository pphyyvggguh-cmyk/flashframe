import assert from 'node:assert/strict';
import test from 'node:test';
import { encodeAnimatedGif, type GifFrameInput } from './gifEncoder';

function makeSolidFrame(width: number, height: number, r: number, g: number, b: number): GifFrameInput {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    rgba[i * 4] = r;
    rgba[i * 4 + 1] = g;
    rgba[i * 4 + 2] = b;
    rgba[i * 4 + 3] = 255;
  }
  return { rgba, width, height, delayCs: 10 };
}

test('encodeAnimatedGif throws when frame list is empty', () => {
  assert.throws(() => encodeAnimatedGif([]), /zero frames/);
});

test('encodeAnimatedGif throws when frame dimensions mismatch', () => {
  assert.throws(
    () =>
      encodeAnimatedGif([
        makeSolidFrame(16, 12, 255, 0, 0),
        makeSolidFrame(20, 12, 0, 255, 0),
      ]),
    /identical dimensions/
  );
});

test('encodeAnimatedGif emits valid GIF89a header, NETSCAPE2.0 loop block, and trailer across multiple frames', () => {
  const frames: GifFrameInput[] = [
    makeSolidFrame(32, 24, 220, 0, 0),
    makeSolidFrame(32, 24, 0, 210, 190),
    makeSolidFrame(32, 24, 255, 128, 0),
  ];

  const gif = encodeAnimatedGif(frames);
  const header = String.fromCharCode(...gif.slice(0, 6));
  assert.equal(header, 'GIF89a');

  // Logical screen width & height (little endian)
  assert.equal(gif[6] | (gif[7] << 8), 32);
  assert.equal(gif[8] | (gif[9] << 8), 24);

  // NETSCAPE2.0 extension starts after 6-byte header + 7-byte LSD + 768-byte GCT = offset 781
  const netscapeTag = String.fromCharCode(...gif.slice(784, 795));
  assert.equal(netscapeTag, 'NETSCAPE2.0');

  // Must end with GIF trailer byte 0x3b
  assert.equal(gif[gif.length - 1], 0x3b);

  // Count Graphic Control Extension markers (0x21 0xf9 0x04) — one per frame
  let gceCount = 0;
  for (let i = 780; i < gif.length - 3; i++) {
    if (gif[i] === 0x21 && gif[i + 1] === 0xf9 && gif[i + 2] === 0x04) {
      gceCount++;
    }
  }
  assert.equal(gceCount, 3);
});
