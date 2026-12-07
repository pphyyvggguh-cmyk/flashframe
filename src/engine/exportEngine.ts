import { jsPDF } from 'jspdf';
import type {
  AcquiredAssetRecord,
  AppSettings,
  CapturedPhoto,
  F1TeamLineupConfig,
  OutputFormat,
  PhotoCount,
  ThemeAssetMap,
  ThemeId,
} from '../types/photobooth';
import { renderCompositionToCanvas } from './compositionRenderer';
import { computeComposition } from './layoutEngine';

export interface ExportRequest {
  themeId: ThemeId;
  photoCount: PhotoCount;
  outputFormat: OutputFormat;
  photos: CapturedPhoto[];
  assets: ThemeAssetMap;
  assetRecords?: Record<string, AcquiredAssetRecord>;
  lineups: F1TeamLineupConfig;
  settings: AppSettings;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function buildFilename(themeId: ThemeId, format: OutputFormat, ext: string): string {
  const stamp = new Date().toISOString().slice(0, 10);
  return `flashframe-${themeId}-${format}-${stamp}.${ext}`;
}

export async function renderHighResDataUrl(
  req: ExportRequest,
  mimeType: 'image/png' | 'image/jpeg' = 'image/jpeg'
): Promise<{ dataUrl: string; width: number; height: number }> {
  const composition = computeComposition(
    req.themeId,
    req.photoCount,
    req.outputFormat,
    'export',
    req.settings.lowMemorySafeMode
  );

  const offscreen = document.createElement('canvas');
  try {
    await renderCompositionToCanvas(offscreen, {
      composition,
      photos: req.photos,
      assets: req.assets,
      assetRecords: req.assetRecords,
      lineups: req.lineups,
    });

    const dataUrl = offscreen.toDataURL(mimeType, req.settings.jpgQuality);
    return {
      dataUrl,
      width: composition.canvasWidth,
      height: composition.canvasHeight,
    };
  } finally {
    // Release GPU/RAM buffer immediately for low-memory Android devices
    offscreen.width = 0;
    offscreen.height = 0;
  }
}

export async function exportCompositionAsImage(
  req: ExportRequest,
  format: 'png' | 'jpg'
): Promise<void> {
  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  const composition = computeComposition(
    req.themeId,
    req.photoCount,
    req.outputFormat,
    'export',
    req.settings.lowMemorySafeMode
  );

  const offscreen = document.createElement('canvas');
  try {
    await renderCompositionToCanvas(offscreen, {
      composition,
      photos: req.photos,
      assets: req.assets,
      assetRecords: req.assetRecords,
      lineups: req.lineups,
    });

    const blob = await new Promise<Blob>((resolve, reject) => {
      offscreen.toBlob(
        (b) => {
          if (b) resolve(b);
          else reject(new Error('Canvas encoding returned empty blob.'));
        },
        mime,
        req.settings.jpgQuality
      );
    });

    triggerDownload(blob, buildFilename(req.themeId, req.outputFormat, format));
  } finally {
    offscreen.width = 0;
    offscreen.height = 0;
  }
}

export async function exportCompositionAsPdf(req: ExportRequest): Promise<void> {
  const composition = computeComposition(
    req.themeId,
    req.photoCount,
    req.outputFormat,
    'export',
    req.settings.lowMemorySafeMode
  );
  const { widthMm, heightMm } = composition.formatSpec;

  const offscreen = document.createElement('canvas');
  try {
    await renderCompositionToCanvas(offscreen, {
      composition,
      photos: req.photos,
      assets: req.assets,
      assetRecords: req.assetRecords,
      lineups: req.lineups,
    });

    const jpegDataUrl = offscreen.toDataURL('image/jpeg', 0.96);
    const orientation = widthMm > heightMm ? 'landscape' : 'portrait';
    const pdf = new jsPDF({
      orientation,
      unit: 'mm',
      format: [widthMm, heightMm],
      compress: true,
    });

    // Edge-to-edge bleed with zero unwanted white borders
    pdf.addImage(jpegDataUrl, 'JPEG', 0, 0, widthMm, heightMm, undefined, 'FAST');
    pdf.save(buildFilename(req.themeId, req.outputFormat, 'pdf'));
  } finally {
    offscreen.width = 0;
    offscreen.height = 0;
  }
}

export async function createSmallThumbnailDataUrl(
  req: ExportRequest
): Promise<string> {
  const composition = computeComposition(req.themeId, req.photoCount, req.outputFormat, 'preview', true);
  const offscreen = document.createElement('canvas');
  try {
    await renderCompositionToCanvas(offscreen, {
      composition,
      photos: req.photos,
      assets: req.assets,
      assetRecords: req.assetRecords,
      lineups: req.lineups,
    });
    return offscreen.toDataURL('image/jpeg', 0.72);
  } finally {
    offscreen.width = 0;
    offscreen.height = 0;
  }
}
