export interface GifFrameInput {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  delayCs?: number; // 1/100ths of a second (e.g., 10 = 100ms)
}

/**
 * Builds a deterministic 256-entry RGB palette (6x6x6 color cube + 40 greyscale tones)
 * so animation frames map in O(N) without slow per-frame median-cut quantization on mobile CPUs.
 */
function buildStandardPalette(): Uint8Array {
  const palette = new Uint8Array(256 * 3);
  let idx = 0;
  const levels = [0, 51, 102, 153, 204, 255];
  for (let r = 0; r < 6; r++) {
    for (let g = 0; g < 6; g++) {
      for (let b = 0; b < 6; b++) {
        palette[idx++] = levels[r];
        palette[idx++] = levels[g];
        palette[idx++] = levels[b];
      }
    }
  }
  for (let k = 0; k < 40; k++) {
    const v = Math.round((k * 255) / 39);
    palette[idx++] = v;
    palette[idx++] = v;
    palette[idx++] = v;
  }
  return palette;
}

const STANDARD_PALETTE = buildStandardPalette();

function quantizeRgbaToIndices(rgba: Uint8ClampedArray, pixelCount: number): Uint8Array {
  const out = new Uint8Array(pixelCount);
  for (let i = 0; i < pixelCount; i++) {
    const p = i * 4;
    const r = rgba[p];
    const g = rgba[p + 1];
    const b = rgba[p + 2];
    const rq = Math.round(r / 51);
    const gq = Math.round(g / 51);
    const bq = Math.round(b / 51);
    out[i] = rq * 36 + gq * 6 + bq;
  }
  return out;
}

function lzwEncode(indices: Uint8Array, minCodeSize: number): Uint8Array {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  const out: number[] = [];

  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  let bitBuffer = 0;
  let bitCount = 0;

  const pushBits = (code: number, size: number) => {
    bitBuffer |= code << bitCount;
    bitCount += size;
    while (bitCount >= 8) {
      out.push(bitBuffer & 0xff);
      bitBuffer >>= 8;
      bitCount -= 8;
    }
  };

  let dict = new Map<number, number>();
  const resetDict = () => {
    dict = new Map<number, number>();
    codeSize = minCodeSize + 1;
    nextCode = eoiCode + 1;
  };

  pushBits(clearCode, codeSize);
  let prefix = indices.length > 0 ? indices[0] : 0;

  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 8) | k;
    const existing = dict.get(key);
    if (existing !== undefined) {
      prefix = existing;
    } else {
      pushBits(prefix, codeSize);
      if (nextCode < 4096) {
        dict.set(key, nextCode++);
        if (nextCode >= 1 << codeSize && codeSize < 12) {
          codeSize++;
        }
      } else {
        pushBits(clearCode, codeSize);
        resetDict();
      }
      prefix = k;
    }
  }

  if (indices.length > 0) {
    pushBits(prefix, codeSize);
  }
  pushBits(eoiCode, codeSize);
  if (bitCount > 0) {
    out.push(bitBuffer & 0xff);
  }
  return Uint8Array.from(out);
}

function writeWordLE(arr: number[], value: number) {
  arr.push(value & 0xff, (value >> 8) & 0xff);
}

export function encodeAnimatedGif(frames: GifFrameInput[]): Uint8Array {
  if (frames.length === 0) {
    throw new Error('Cannot encode GIF with zero frames');
  }

  const width = frames[0].width;
  const height = frames[0].height;
  const bytes: number[] = [];

  // Header: GIF89a
  bytes.push(0x47, 0x49, 0x46, 0x38, 0x39, 0x61);

  // Logical Screen Descriptor
  writeWordLE(bytes, width);
  writeWordLE(bytes, height);
  // Global Color Table Flag (1), Color Res (7), Sort (0), Size of GCT (7 => 256 colors)
  bytes.push(0xf7, 0x00, 0x00);

  // Global Color Table (256 * 3 bytes)
  for (let i = 0; i < STANDARD_PALETTE.length; i++) {
    bytes.push(STANDARD_PALETTE[i]);
  }

  // Netscape 2.0 Application Extension (infinite loop)
  bytes.push(0x21, 0xff, 0x0b);
  const netscape = 'NETSCAPE2.0';
  for (let i = 0; i < netscape.length; i++) {
    bytes.push(netscape.charCodeAt(i));
  }
  bytes.push(0x03, 0x01, 0x00, 0x00, 0x00);

  for (const frame of frames) {
    if (frame.width !== width || frame.height !== height) {
      throw new Error('All GIF frames must share identical dimensions');
    }

    const delayCs = Math.max(4, frame.delayCs ?? 10);

    // Graphic Control Extension
    bytes.push(0x21, 0xf9, 0x04, 0x00);
    writeWordLE(bytes, delayCs);
    bytes.push(0x00, 0x00);

    // Image Descriptor
    bytes.push(0x2c);
    writeWordLE(bytes, 0);
    writeWordLE(bytes, 0);
    writeWordLE(bytes, width);
    writeWordLE(bytes, height);
    bytes.push(0x00); // No local color table

    // Image Data
    const minCodeSize = 8;
    bytes.push(minCodeSize);
    const indices = quantizeRgbaToIndices(frame.rgba, width * height);
    const lzw = lzwEncode(indices, minCodeSize);

    for (let offset = 0; offset < lzw.length; offset += 255) {
      const chunkLen = Math.min(255, lzw.length - offset);
      bytes.push(chunkLen);
      for (let j = 0; j < chunkLen; j++) {
        bytes.push(lzw[offset + j]);
      }
    }
    bytes.push(0x00); // Block terminator
  }

  // GIF Trailer
  bytes.push(0x3b);
  return Uint8Array.from(bytes);
}

export async function createAnimatedGifFromDataUrls(
  frameUrls: string[],
  options?: { maxWidth?: number; delayCs?: number }
): Promise<Blob> {
  if (frameUrls.length === 0) {
    throw new Error('No motion frames available for GIF export.');
  }
  const maxWidth = options?.maxWidth ?? 360;
  const delayCs = options?.delayCs ?? 11;

  const images = await Promise.all(
    frameUrls.map(
      (url) =>
        new Promise<HTMLImageElement>((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error('Failed to decode Live Photo motion frame'));
          img.src = url;
        })
    )
  );

  const first = images[0];
  const targetW = Math.min(maxWidth, Math.max(120, first.naturalWidth || 320));
  const aspect = (first.naturalWidth || 4) / Math.max(1, first.naturalHeight || 3);
  const targetH = Math.max(90, Math.round(targetW / aspect));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D unavailable for GIF encoding');

  const frames: GifFrameInput[] = [];
  for (const img of images) {
    ctx.drawImage(img, 0, 0, targetW, targetH);
    const imgData = ctx.getImageData(0, 0, targetW, targetH);
    frames.push({
      rgba: imgData.data,
      width: targetW,
      height: targetH,
      delayCs,
    });
  }

  canvas.width = 0;
  canvas.height = 0;

  const encoded = encodeAnimatedGif(frames);
  return new Blob([encoded.buffer as ArrayBuffer], { type: 'image/gif' });
}
