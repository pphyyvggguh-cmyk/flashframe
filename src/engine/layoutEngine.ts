import type {
  ComputedComposition,
  OutputFormat,
  PhotoCount,
  PhotoWindowMask,
  PhotoWindowSpec,
  ThemeDefinition,
  ThemeId,
} from '../types/photobooth';
import { getRenderDimensions, OUTPUT_FORMATS } from './formats';
import { getThemeById } from './themeLibrary';

function pickMask(theme: ThemeDefinition, index: number): PhotoWindowMask {
  if (theme.mixedMasks && theme.mixedMasks.length > 0) {
    return theme.mixedMasks[index % theme.mixedMasks.length];
  }
  return theme.defaultWindowMask;
}

function getWindowRotation(
  theme: ThemeDefinition,
  index: number,
  photoCount: PhotoCount,
  isDualStrip: boolean
): number {
  if (theme.category === 'f1' || isDualStrip) {
    return 0;
  }
  if (
    theme.id === 'justin-bieber' ||
    theme.id === 'bruno-mars' ||
    theme.id === 'scrapbook' ||
    theme.id === 'romantic-scrapbook'
  ) {
    const tilts = [-1.3, 1.1, -0.9, 1.2, -1.0, 0.8, -1.1, 1.0];
    return tilts[index % tilts.length];
  }
  if (theme.id === 'frieren' && photoCount <= 4) {
    const tilts = [-0.7, 0.7, -0.5, 0.6];
    return tilts[index % tilts.length];
  }
  return 0;
}

function buildGridWindows(options: {
  theme: ThemeDefinition;
  count: PhotoCount;
  cols: number;
  rows: number;
  areaX: number;
  areaY: number;
  areaW: number;
  areaH: number;
  gapX: number;
  gapY: number;
  isDualStrip?: boolean;
}): PhotoWindowSpec[] {
  const {
    theme,
    count,
    cols,
    rows,
    areaX,
    areaY,
    areaW,
    areaH,
    gapX,
    gapY,
    isDualStrip = false,
  } = options;
  const cellW = (areaW - gapX * (cols - 1)) / cols;
  const cellH = (areaH - gapY * (rows - 1)) / rows;
  const windows: PhotoWindowSpec[] = [];

  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    windows.push({
      index: i,
      x: areaX + col * (cellW + gapX),
      y: areaY + row * (cellH + gapY),
      width: cellW,
      height: cellH,
      rotationDeg: getWindowRotation(theme, i, count, isDualStrip),
      mask: pickMask(theme, i),
      borderColor: theme.palette.frameBorder,
      borderWidthRatio: 0.011,
    });
  }
  return windows;
}

export function computeComposition(
  themeId: ThemeId,
  photoCount: PhotoCount,
  outputFormat: OutputFormat,
  mode: 'preview' | 'export' = 'preview',
  lowMemorySafeMode = false
): ComputedComposition {
  const theme = getThemeById(themeId);
  const formatSpec = OUTPUT_FORMATS[outputFormat];
  const { width: canvasWidth, height: canvasHeight } = getRenderDimensions(
    outputFormat,
    mode,
    lowMemorySafeMode
  );

  let headerZone = { x: 0.05, y: 0.025, width: 0.90, height: 0.12 };
  let footerZone = { x: 0.05, y: 0.805, width: 0.90, height: 0.17 };
  let cutoutZone: { x: number; y: number; width: number; height: number } | undefined;
  let windows: PhotoWindowSpec[] = [];
  let hasDualStripLayout = false;

  if (outputFormat === '2x6') {
    // Tall 1:3 vertical photostrip with generous themed header & footer showcase bands
    if (photoCount === 2) {
      headerZone = { x: 0.06, y: 0.025, width: 0.88, height: 0.125 };
      footerZone = { x: 0.06, y: 0.785, width: 0.88, height: 0.19 };
      cutoutZone = { x: 0.08, y: 0.79, width: 0.84, height: 0.18 };
      windows = buildGridWindows({
        theme,
        count: 2,
        cols: 1,
        rows: 2,
        areaX: 0.085,
        areaY: 0.165,
        areaW: 0.83,
        areaH: 0.60,
        gapX: 0,
        gapY: 0.025,
      });
    } else if (photoCount === 3) {
      headerZone = { x: 0.06, y: 0.022, width: 0.88, height: 0.11 };
      footerZone = { x: 0.06, y: 0.815, width: 0.88, height: 0.165 };
      cutoutZone = { x: 0.08, y: 0.82, width: 0.84, height: 0.155 };
      windows = buildGridWindows({
        theme,
        count: 3,
        cols: 1,
        rows: 3,
        areaX: 0.09,
        areaY: 0.145,
        areaW: 0.82,
        areaH: 0.652,
        gapX: 0,
        gapY: 0.02,
      });
    } else if (photoCount === 4) {
      headerZone = { x: 0.06, y: 0.02, width: 0.88, height: 0.095 };
      footerZone = { x: 0.06, y: 0.848, width: 0.88, height: 0.135 };
      cutoutZone = { x: 0.08, y: 0.85, width: 0.84, height: 0.13 };
      windows = buildGridWindows({
        theme,
        count: 4,
        cols: 1,
        rows: 4,
        areaX: 0.095,
        areaY: 0.125,
        areaW: 0.81,
        areaH: 0.708,
        gapX: 0,
        gapY: 0.015,
      });
    } else if (photoCount === 6) {
      hasDualStripLayout = true;
      headerZone = { x: 0.05, y: 0.02, width: 0.90, height: 0.10 };
      footerZone = { x: 0.05, y: 0.84, width: 0.90, height: 0.142 };
      cutoutZone = { x: 0.07, y: 0.845, width: 0.86, height: 0.135 };
      windows = buildGridWindows({
        theme,
        count: 6,
        cols: 2,
        rows: 3,
        areaX: 0.06,
        areaY: 0.132,
        areaW: 0.88,
        areaH: 0.692,
        gapX: 0.032,
        gapY: 0.02,
        isDualStrip: true,
      });
    } else {
      hasDualStripLayout = true;
      headerZone = { x: 0.05, y: 0.018, width: 0.90, height: 0.088 };
      footerZone = { x: 0.05, y: 0.862, width: 0.90, height: 0.122 };
      cutoutZone = { x: 0.07, y: 0.866, width: 0.86, height: 0.115 };
      windows = buildGridWindows({
        theme,
        count: 8,
        cols: 2,
        rows: 4,
        areaX: 0.06,
        areaY: 0.116,
        areaW: 0.88,
        areaH: 0.732,
        gapX: 0.03,
        gapY: 0.015,
        isDualStrip: true,
      });
    }
  } else if (outputFormat === 'square') {
    // 1:1 Studio Square
    if (photoCount === 2) {
      headerZone = { x: 0.05, y: 0.03, width: 0.90, height: 0.135 };
      footerZone = { x: 0.05, y: 0.80, width: 0.90, height: 0.17 };
      cutoutZone = { x: 0.07, y: 0.805, width: 0.86, height: 0.16 };
      windows = buildGridWindows({
        theme,
        count: 2,
        cols: 2,
        rows: 1,
        areaX: 0.06,
        areaY: 0.185,
        areaW: 0.88,
        areaH: 0.59,
        gapX: 0.035,
        gapY: 0,
      });
    } else if (photoCount === 3) {
      headerZone = { x: 0.05, y: 0.028, width: 0.90, height: 0.125 };
      footerZone = { x: 0.05, y: 0.81, width: 0.90, height: 0.162 };
      cutoutZone = { x: 0.07, y: 0.815, width: 0.86, height: 0.15 };
      windows = [
        {
          index: 0,
          x: 0.06,
          y: 0.17,
          width: 0.48,
          height: 0.618,
          rotationDeg: getWindowRotation(theme, 0, 3, false),
          mask: pickMask(theme, 0),
          borderColor: theme.palette.frameBorder,
          borderWidthRatio: 0.011,
        },
        {
          index: 1,
          x: 0.568,
          y: 0.17,
          width: 0.372,
          height: 0.296,
          rotationDeg: getWindowRotation(theme, 1, 3, false),
          mask: pickMask(theme, 1),
          borderColor: theme.palette.frameBorder,
          borderWidthRatio: 0.011,
        },
        {
          index: 2,
          x: 0.568,
          y: 0.492,
          width: 0.372,
          height: 0.296,
          rotationDeg: getWindowRotation(theme, 2, 3, false),
          mask: pickMask(theme, 2),
          borderColor: theme.palette.frameBorder,
          borderWidthRatio: 0.011,
        },
      ];
    } else if (photoCount === 4) {
      headerZone = { x: 0.05, y: 0.025, width: 0.90, height: 0.12 };
      footerZone = { x: 0.05, y: 0.815, width: 0.90, height: 0.16 };
      cutoutZone = { x: 0.07, y: 0.82, width: 0.86, height: 0.15 };
      windows = buildGridWindows({
        theme,
        count: 4,
        cols: 2,
        rows: 2,
        areaX: 0.07,
        areaY: 0.16,
        areaW: 0.86,
        areaH: 0.638,
        gapX: 0.032,
        gapY: 0.028,
      });
    } else if (photoCount === 6) {
      headerZone = { x: 0.05, y: 0.025, width: 0.90, height: 0.12 };
      footerZone = { x: 0.05, y: 0.815, width: 0.90, height: 0.16 };
      cutoutZone = { x: 0.07, y: 0.82, width: 0.86, height: 0.15 };
      windows = buildGridWindows({
        theme,
        count: 6,
        cols: 3,
        rows: 2,
        areaX: 0.055,
        areaY: 0.16,
        areaW: 0.89,
        areaH: 0.635,
        gapX: 0.024,
        gapY: 0.028,
      });
    } else {
      headerZone = { x: 0.05, y: 0.024, width: 0.90, height: 0.115 };
      footerZone = { x: 0.05, y: 0.825, width: 0.90, height: 0.15 };
      cutoutZone = { x: 0.07, y: 0.83, width: 0.86, height: 0.14 };
      windows = buildGridWindows({
        theme,
        count: 8,
        cols: 4,
        rows: 2,
        areaX: 0.05,
        areaY: 0.155,
        areaW: 0.90,
        areaH: 0.65,
        gapX: 0.02,
        gapY: 0.028,
      });
    }
  } else {
    // Portrait print formats: 3R, 4R, 5R, A4
    if (photoCount === 2) {
      headerZone = { x: 0.05, y: 0.026, width: 0.90, height: 0.125 };
      footerZone = { x: 0.05, y: 0.805, width: 0.90, height: 0.17 };
      cutoutZone = { x: 0.07, y: 0.81, width: 0.86, height: 0.16 };
      windows = buildGridWindows({
        theme,
        count: 2,
        cols: 1,
        rows: 2,
        areaX: 0.105,
        areaY: 0.165,
        areaW: 0.79,
        areaH: 0.62,
        gapX: 0,
        gapY: 0.03,
      });
    } else if (photoCount === 3) {
      headerZone = { x: 0.05, y: 0.025, width: 0.90, height: 0.12 };
      footerZone = { x: 0.05, y: 0.805, width: 0.90, height: 0.17 };
      cutoutZone = { x: 0.07, y: 0.81, width: 0.86, height: 0.16 };
      windows = [
        {
          index: 0,
          x: 0.075,
          y: 0.158,
          width: 0.85,
          height: 0.315,
          rotationDeg: getWindowRotation(theme, 0, 3, false),
          mask: pickMask(theme, 0),
          borderColor: theme.palette.frameBorder,
          borderWidthRatio: 0.011,
        },
        {
          index: 1,
          x: 0.075,
          y: 0.493,
          width: 0.408,
          height: 0.295,
          rotationDeg: getWindowRotation(theme, 1, 3, false),
          mask: pickMask(theme, 1),
          borderColor: theme.palette.frameBorder,
          borderWidthRatio: 0.011,
        },
        {
          index: 2,
          x: 0.517,
          y: 0.493,
          width: 0.408,
          height: 0.295,
          rotationDeg: getWindowRotation(theme, 2, 3, false),
          mask: pickMask(theme, 2),
          borderColor: theme.palette.frameBorder,
          borderWidthRatio: 0.011,
        },
      ];
    } else if (photoCount === 4) {
      headerZone = { x: 0.05, y: 0.025, width: 0.90, height: 0.118 };
      footerZone = { x: 0.05, y: 0.805, width: 0.90, height: 0.17 };
      cutoutZone = { x: 0.07, y: 0.81, width: 0.86, height: 0.16 };
      windows = buildGridWindows({
        theme,
        count: 4,
        cols: 2,
        rows: 2,
        areaX: 0.075,
        areaY: 0.155,
        areaW: 0.85,
        areaH: 0.632,
        gapX: 0.032,
        gapY: 0.028,
      });
    } else if (photoCount === 6) {
      hasDualStripLayout = true;
      headerZone = { x: 0.05, y: 0.024, width: 0.90, height: 0.115 };
      footerZone = { x: 0.05, y: 0.808, width: 0.90, height: 0.166 };
      cutoutZone = { x: 0.07, y: 0.812, width: 0.86, height: 0.158 };
      windows = buildGridWindows({
        theme,
        count: 6,
        cols: 2,
        rows: 3,
        areaX: 0.08,
        areaY: 0.152,
        areaW: 0.84,
        areaH: 0.642,
        gapX: 0.042,
        gapY: 0.02,
        isDualStrip: true,
      });
    } else {
      hasDualStripLayout = true;
      headerZone = { x: 0.05, y: 0.022, width: 0.90, height: 0.105 };
      footerZone = { x: 0.05, y: 0.822, width: 0.90, height: 0.154 };
      cutoutZone = { x: 0.07, y: 0.826, width: 0.86, height: 0.146 };
      windows = buildGridWindows({
        theme,
        count: 8,
        cols: 2,
        rows: 4,
        areaX: 0.08,
        areaY: 0.138,
        areaW: 0.84,
        areaH: 0.67,
        gapX: 0.042,
        gapY: 0.016,
        isDualStrip: true,
      });
    }
  }

  return {
    theme,
    photoCount,
    outputFormat,
    formatSpec,
    canvasWidth,
    canvasHeight,
    headerZone,
    footerZone,
    windows,
    cutoutZone,
    hasDualStripLayout,
  };
}
