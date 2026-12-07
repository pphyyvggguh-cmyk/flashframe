import type { PhotoCrop } from '../types/photobooth';

export interface SourceCropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/**
 * Computes an aspect-preserving "cover" source rectangle from an image of size (srcW, srcH)
 * into a destination window of size (dstW, dstH), applying user zoom (>= 1) and pan offsets (-1..1).
 * Never stretches the source photograph.
 */
export function computeCoverCrop(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  crop: PhotoCrop = { zoom: 1, offsetX: 0, offsetY: 0 }
): SourceCropRect {
  const safeSrcW = Math.max(1, srcW);
  const safeSrcH = Math.max(1, srcH);
  const safeDstW = Math.max(1, dstW);
  const safeDstH = Math.max(1, dstH);

  const srcAspect = safeSrcW / safeSrcH;
  const dstAspect = safeDstW / safeDstH;

  let baseSw: number;
  let baseSh: number;

  if (srcAspect > dstAspect) {
    // Source is wider than destination window -> fit height, crop width
    baseSh = safeSrcH;
    baseSw = safeSrcH * dstAspect;
  } else {
    // Source is taller or equal -> fit width, crop height
    baseSw = safeSrcW;
    baseSh = safeSrcW / dstAspect;
  }

  const zoom = Math.min(3, Math.max(1, Number.isFinite(crop.zoom) ? crop.zoom : 1));
  const sw = Math.min(safeSrcW, baseSw / zoom);
  const sh = Math.min(safeSrcH, baseSh / zoom);

  const slackX = Math.max(0, safeSrcW - sw);
  const slackY = Math.max(0, safeSrcH - sh);

  const normX = Math.min(1, Math.max(-1, Number.isFinite(crop.offsetX) ? crop.offsetX : 0));
  const normY = Math.min(1, Math.max(-1, Number.isFinite(crop.offsetY) ? crop.offsetY : 0));

  const sx = Math.min(slackX, Math.max(0, slackX * 0.5 + (normX * slackX) / 2));
  const sy = Math.min(slackY, Math.max(0, slackY * 0.5 + (normY * slackY) / 2));

  return { sx, sy, sw, sh };
}
