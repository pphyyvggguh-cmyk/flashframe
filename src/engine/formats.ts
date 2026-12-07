import type { OutputFormat, OutputFormatSpec } from '../types/photobooth';

export const OUTPUT_FORMATS: Record<OutputFormat, OutputFormatSpec> = {
  '2x6': {
    id: '2x6',
    label: '2×6 in Photo Strip',
    shortLabel: '2×6 Strip',
    dimensionsLabel: '2 × 6 in (300 DPI)',
    widthInches: 2,
    heightInches: 6,
    widthMm: 50.8,
    heightMm: 152.4,
    widthPx300Dpi: 600,
    heightPx300Dpi: 1800,
    aspectRatio: 1 / 3,
  },
  '3R': {
    id: '3R',
    label: '3R Studio Print',
    shortLabel: '3R (3.5×5)',
    dimensionsLabel: '3.5 × 5 in (300 DPI)',
    widthInches: 3.5,
    heightInches: 5,
    widthMm: 88.9,
    heightMm: 127,
    widthPx300Dpi: 1050,
    heightPx300Dpi: 1500,
    aspectRatio: 3.5 / 5,
  },
  '4R': {
    id: '4R',
    label: '4R Classic Print',
    shortLabel: '4R (4×6)',
    dimensionsLabel: '4 × 6 in (300 DPI)',
    widthInches: 4,
    heightInches: 6,
    widthMm: 101.6,
    heightMm: 152.4,
    widthPx300Dpi: 1200,
    heightPx300Dpi: 1800,
    aspectRatio: 4 / 6,
  },
  '5R': {
    id: '5R',
    label: '5R Editorial Print',
    shortLabel: '5R (5×7)',
    dimensionsLabel: '5 × 7 in (300 DPI)',
    widthInches: 5,
    heightInches: 7,
    widthMm: 127,
    heightMm: 177.8,
    widthPx300Dpi: 1500,
    heightPx300Dpi: 2100,
    aspectRatio: 5 / 7,
  },
  square: {
    id: 'square',
    label: 'Square Studio Frame',
    shortLabel: 'Square (5×5)',
    dimensionsLabel: '5 × 5 in (300 DPI)',
    widthInches: 5,
    heightInches: 5,
    widthMm: 127,
    heightMm: 127,
    widthPx300Dpi: 1500,
    heightPx300Dpi: 1500,
    aspectRatio: 1,
  },
  a4: {
    id: 'a4',
    label: 'A4 Poster Sheet',
    shortLabel: 'A4 Poster',
    dimensionsLabel: '210 × 297 mm (300 DPI)',
    widthInches: 8.27,
    heightInches: 11.69,
    widthMm: 210,
    heightMm: 297,
    widthPx300Dpi: 2480,
    heightPx300Dpi: 3508,
    aspectRatio: 210 / 297,
  },
};

export const OUTPUT_FORMAT_LIST: OutputFormatSpec[] = [
  OUTPUT_FORMATS['2x6'],
  OUTPUT_FORMATS['3R'],
  OUTPUT_FORMATS['4R'],
  OUTPUT_FORMATS['5R'],
  OUTPUT_FORMATS['square'],
  OUTPUT_FORMATS['a4'],
];

export function getRenderDimensions(
  format: OutputFormat,
  mode: 'preview' | 'export',
  lowMemorySafeMode = false
): { width: number; height: number; dpi: number } {
  const spec = OUTPUT_FORMATS[format];
  if (mode === 'preview') {
    const maxPreviewEdge = 960;
    const scale = Math.min(1, maxPreviewEdge / Math.max(spec.widthPx300Dpi, spec.heightPx300Dpi));
    return {
      width: Math.round(spec.widthPx300Dpi * scale),
      height: Math.round(spec.heightPx300Dpi * scale),
      dpi: Math.round(300 * scale),
    };
  }

  if (lowMemorySafeMode) {
    const maxSafeEdge = 2048;
    const scale = Math.min(1, maxSafeEdge / Math.max(spec.widthPx300Dpi, spec.heightPx300Dpi));
    return {
      width: Math.round(spec.widthPx300Dpi * scale),
      height: Math.round(spec.heightPx300Dpi * scale),
      dpi: Math.round(300 * scale),
    };
  }

  return {
    width: spec.widthPx300Dpi,
    height: spec.heightPx300Dpi,
    dpi: 300,
  };
}
