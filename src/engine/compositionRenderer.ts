import type {
  AcquiredAssetRecord,
  CapturedPhoto,
  ComputedComposition,
  F1TeamLineupConfig,
  PhotoCrop,
  PhotoWindowSpec,
  ThemeAssetMap,
  ThemeDefinition,
} from '../types/photobooth';
import { getPhotoFilterCss } from './cameraUtils';
import { computeCoverCrop } from './cropMath';
import { DEFAULT_F1_LINEUPS } from './themeLibrary';

export interface RenderCompositionOptions {
  composition: ComputedComposition;
  photos: CapturedPhoto[];
  assets?: ThemeAssetMap;
  assetRecords?: Record<string, AcquiredAssetRecord>;
  lineups?: F1TeamLineupConfig;
  selectedWindowIndex?: number | null;
  previewPlaceholderMode?: boolean;
}

const imageCache = new Map<string, Promise<HTMLImageElement>>();

function loadImage(src: string): Promise<HTMLImageElement> {
  if (!src) {
    return Promise.reject(new Error('Empty image source'));
  }
  const existing = imageCache.get(src);
  if (existing) return existing;

  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => {
      imageCache.delete(src);
      reject(new Error(`Failed to load image: ${src}`));
    };
    img.src = src;
  });

  if (imageCache.size > 40) {
    const firstKey = imageCache.keys().next().value;
    if (firstKey) imageCache.delete(firstKey);
  }
  imageCache.set(src, promise);
  return promise;
}

async function tryLoadAsset(
  assets: ThemeAssetMap,
  assetRecords: Record<string, AcquiredAssetRecord> | undefined,
  themeId: string,
  slotKey: string
): Promise<{ img: HTMLImageElement; hasTransparentBg: boolean; src: string } | null> {
  const mapKey = `${themeId}:${slotKey}`;
  const src = assets[mapKey];
  if (!src) return null;

  try {
    const img = await loadImage(src);
    const rec = assetRecords?.[mapKey];
    const hasTransparentBg =
      rec?.hasTransparentBg ??
      (src.endsWith('.svg') ||
        src.startsWith('data:image/svg') ||
        (src.startsWith('data:image/png') && !rec) ||
        (src.startsWith('data:image/webp') && !rec));
    return { img, hasTransparentBg, src };
  } catch {
    return null;
  }
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawJaggedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  toothSize: number
) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  const stepsX = Math.max(6, Math.round(w / toothSize));
  const stepsY = Math.max(6, Math.round(h / toothSize));
  for (let i = 1; i <= stepsX; i++) {
    const px = x + (w * i) / stepsX;
    const py = y + (i % 2 === 0 ? 0 : toothSize * 0.42);
    ctx.lineTo(px, py);
  }
  for (let i = 1; i <= stepsY; i++) {
    const py = y + (h * i) / stepsY;
    const px = x + w - (i % 2 === 0 ? 0 : toothSize * 0.42);
    ctx.lineTo(px, py);
  }
  for (let i = stepsX - 1; i >= 0; i--) {
    const px = x + (w * i) / stepsX;
    const py = y + h - (i % 2 === 0 ? 0 : toothSize * 0.42);
    ctx.lineTo(px, py);
  }
  for (let i = stepsY - 1; i >= 0; i--) {
    const py = y + (h * i) / stepsY;
    const px = x + (i % 2 === 0 ? 0 : toothSize * 0.42);
    ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawImageFitContained(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const natW = Math.max(1, img.naturalWidth || img.width || 320);
  const natH = Math.max(1, img.naturalHeight || img.height || 120);
  const aspect = natW / natH;
  let drawW = w;
  let drawH = drawW / aspect;
  if (drawH > h) {
    drawH = h;
    drawW = drawH * aspect;
  }
  const dx = x + (w - drawW) / 2;
  const dy = y + (h - drawH) / 2;
  ctx.drawImage(img, dx, dy, drawW, drawH);
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  crop: PhotoCrop = { zoom: 1, offsetX: 0, offsetY: 0 }
) {
  const natW = Math.max(1, img.naturalWidth || img.width);
  const natH = Math.max(1, img.naturalHeight || img.height);
  const { sx, sy, sw, sh } = computeCoverCrop(natW, natH, w, h, crop);
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

/**
 * Layer 1: Authentic Material Print Background
 * Renders print substrates (matte carbon paddock card, silver telemetry plate,
 * grimoire parchment, kraft airmail postcard, burgundy velvet torn sleeve, halftone split).
 */
function drawLayer1Background(
  ctx: CanvasRenderingContext2D,
  theme: ThemeDefinition,
  w: number,
  h: number
) {
  const { palette, backgroundStyle } = theme;
  ctx.fillStyle = palette.background;
  ctx.fillRect(0, 0, w, h);

  const minDim = Math.min(w, h);

  if (backgroundStyle === 'racing-carbon') {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#131418');
    grad.addColorStop(0.5, '#1D090D');
    grad.addColorStop(1, '#0F1014');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.03)';
    ctx.lineWidth = Math.max(1, minDim * 0.002);
    const step = Math.max(10, minDim * 0.024);
    for (let i = -h; i < w + h; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + h * 0.45, h);
      ctx.stroke();
    }
    ctx.fillStyle = palette.primary;
    ctx.fillRect(0, 0, w * 0.022, h);
    ctx.fillRect(w * 0.978, 0, w * 0.022, h);
    ctx.fillStyle = palette.accent;
    ctx.fillRect(w * 0.026, 0, w * 0.003, h);
    ctx.restore();
  } else if (backgroundStyle === 'silver-telemetry') {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#0F1419');
    grad.addColorStop(0.5, '#182029');
    grad.addColorStop(1, '#0B0E12');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.strokeStyle = 'rgba(0, 210, 190, 0.075)';
    ctx.lineWidth = Math.max(1, minDim * 0.0016);
    const grid = Math.max(18, minDim * 0.055);
    for (let x = 0; x < w; x += grid) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += grid) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.fillStyle = palette.primary;
    ctx.fillRect(0, 0, w, h * 0.01);
    ctx.fillRect(0, h * 0.99, w, h * 0.01);
    ctx.restore();
  } else if (backgroundStyle === 'papaya-grid') {
    ctx.fillStyle = '#14161B';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.fillStyle = palette.primary;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w * 0.32, 0);
    ctx.lineTo(0, h * 0.11);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(w, h);
    ctx.lineTo(w * 0.64, h);
    ctx.lineTo(w, h * 0.89);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (backgroundStyle === 'navy-circuit') {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#08132B');
    grad.addColorStop(0.6, '#0E1F45');
    grad.addColorStop(1, '#070F22');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.fillStyle = palette.primary;
    ctx.fillRect(0, 0, w, h * 0.01);
    ctx.fillStyle = palette.accent;
    ctx.fillRect(0, h * 0.014, w, h * 0.004);
    ctx.restore();
  } else if (backgroundStyle === 'grimoire-parchment') {
    const grad = ctx.createRadialGradient(
      w * 0.5,
      h * 0.45,
      w * 0.1,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.78
    );
    grad.addColorStop(0, '#FBF8F1');
    grad.addColorStop(1, '#E7DEC8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    const pad = minDim * 0.028;
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = Math.max(1.5, minDim * 0.0038);
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
    ctx.lineWidth = Math.max(1, minDim * 0.0018);
    ctx.strokeRect(pad * 1.4, pad * 1.4, w - pad * 2.8, h - pad * 2.8);
    ctx.restore();
  } else if (backgroundStyle === 'airmail-pastel') {
    ctx.fillStyle = '#EAE0D2';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.fillStyle = 'rgba(110, 90, 70, 0.055)';
    const step = Math.max(12, minDim * 0.03);
    for (let x = 0; x < w; x += step) {
      for (let y = 0; y < h; y += step) {
        if ((x * 13 + y * 7) % 5 === 0) {
          ctx.fillRect(x, y, 2, 2);
        }
      }
    }

    const borderThick = minDim * 0.032;
    const stripeW = minDim * 0.044;
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.rect(borderThick, borderThick, w - borderThick * 2, h - borderThick * 2);
    ctx.clip('evenodd');
    for (let i = -h; i < w + h; i += stripeW * 2) {
      ctx.fillStyle = '#B82D35';
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + stripeW * 0.65, 0);
      ctx.lineTo(i + stripeW * 0.65 - h * 0.4, h);
      ctx.lineTo(i - h * 0.4, h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#1B4985';
      ctx.beginPath();
      ctx.moveTo(i + stripeW, 0);
      ctx.lineTo(i + stripeW * 1.65, 0);
      ctx.lineTo(i + stripeW * 1.65 - h * 0.4, h);
      ctx.lineTo(i + stripeW - h * 0.4, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  } else if (backgroundStyle === 'vinyl-velvet') {
    ctx.fillStyle = '#540D16';
    ctx.fillRect(0, 0, w, h);

    // Torn cream paper masthead at top (reference #1)
    ctx.save();
    ctx.fillStyle = '#F3EDE2';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    const tearY = h * 0.14;
    ctx.lineTo(w, tearY);
    const teeth = 30;
    for (let i = teeth; i >= 0; i--) {
      const tx = (w * i) / teeth;
      const offset = ((i * 19) % 7) * (h * 0.0022);
      ctx.lineTo(tx, tearY - offset);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (backgroundStyle === 'halftone-split') {
    ctx.fillStyle = '#A81818';
    ctx.fillRect(0, 0, w * 0.5, h);
    ctx.fillStyle = '#161618';
    ctx.fillRect(w * 0.5, 0, w * 0.5, h);

    ctx.save();
    const dotStep = Math.max(10, minDim * 0.025);
    const dotR = Math.max(1.2, minDim * 0.0042);
    for (let x = dotStep * 0.5; x < w; x += dotStep) {
      for (let y = dotStep * 0.5; y < h; y += dotStep) {
        ctx.fillStyle = x < w * 0.5 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.06)';
        ctx.beginPath();
        ctx.arc(x, y, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  } else if (backgroundStyle === 'classic-strip') {
    ctx.fillStyle = '#141413';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.strokeStyle = 'rgba(250, 248, 244, 0.16)';
    ctx.lineWidth = Math.max(1, minDim * 0.0022);
    const pad = minDim * 0.025;
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
    ctx.restore();
  } else if (backgroundStyle === 'polaroid-stock') {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#F5F2EB');
    grad.addColorStop(1, '#E7E1D5');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else if (backgroundStyle === 'film-35mm') {
    ctx.fillStyle = '#11100E';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    // Authentic 35mm film sprocket holes along left and right margins
    const holeW = Math.max(6, minDim * 0.022);
    const holeH = Math.max(9, minDim * 0.032);
    const step = holeH * 1.85;
    ctx.fillStyle = '#F3EDE0';
    for (let y = step * 0.5; y < h - holeH; y += step) {
      drawRoundedRectPath(ctx, w * 0.015, y, holeW, holeH, 2);
      ctx.fill();
      drawRoundedRectPath(ctx, w - w * 0.015 - holeW, y, holeW, holeH, 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (backgroundStyle === 'minimal-swiss') {
    ctx.fillStyle = '#FAF9F6';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.strokeStyle = 'rgba(20, 20, 19, 0.16)';
    ctx.lineWidth = Math.max(1, minDim * 0.0018);
    const m = minDim * 0.03;
    ctx.strokeRect(m, m, w - m * 2, h - m * 2);
    ctx.restore();
  } else if (backgroundStyle === 'kraft-scrapbook') {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#E2D3BC');
    grad.addColorStop(1, '#CEB999');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.fillStyle = 'rgba(90, 65, 38, 0.06)';
    const dotStep = Math.max(12, minDim * 0.03);
    for (let x = 0; x < w; x += dotStep) {
      for (let y = 0; y < h; y += dotStep) {
        if ((x * 7 + y * 11) % 3 === 0) ctx.fillRect(x, y, 2, 2);
      }
    }
    ctx.restore();
  } else if (backgroundStyle === 'romantic-blush') {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#F7ECE9');
    grad.addColorStop(1, '#EAD6D1');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    const pad = minDim * 0.028;
    ctx.strokeStyle = '#C2965B';
    ctx.lineWidth = Math.max(1.2, minDim * 0.003);
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
    ctx.restore();
  } else if (backgroundStyle === 'retro-zine') {
    ctx.fillStyle = '#F2EFE6';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.fillStyle = '#161615';
    ctx.fillRect(0, 0, w, h * 0.014);
    ctx.fillRect(0, h * 0.986, w, h * 0.014);
    ctx.fillStyle = '#C82820';
    ctx.fillRect(w * 0.05, h * 0.145, w * 0.9, Math.max(2, minDim * 0.004));
    ctx.restore();
  }
}

/**
 * Draws an editorial framed card for non-transparent real photos (cars, drivers, artists, props),
 * or floating shadow-mounted cutouts for transparent PNG/SVG assets.
 */
function drawPaddockDriverCard(
  ctx: CanvasRenderingContext2D,
  asset: { img: HTMLImageElement; hasTransparentBg: boolean } | null,
  x: number,
  y: number,
  w: number,
  h: number,
  driverLabel: string,
  driverNumber: string,
  theme: ThemeDefinition
) {
  const minDim = Math.min(w, h);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.4)';
  ctx.shadowBlur = Math.max(4, minDim * 0.08);
  ctx.shadowOffsetY = Math.max(2, minDim * 0.03);

  drawRoundedRectPath(ctx, x, y, w, h, Math.max(4, minDim * 0.06));
  ctx.fillStyle = '#1A1C22';
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRectPath(ctx, x, y, w, h, Math.max(4, minDim * 0.06));
  ctx.clip();

  if (asset) {
    // Top-biased cover crop so driver head & shoulders remain cleanly framed
    drawImageCover(ctx, asset.img, x, y, w, h, { zoom: 1.04, offsetX: 0, offsetY: -0.68 });
  } else {
    ctx.fillStyle = '#1E2028';
    ctx.fillRect(x, y, w, h);
  }

  // Bottom dark gradient nameplate scrim for crisp surname + number legibility
  const scrimH = h * 0.34;
  const grad = ctx.createLinearGradient(0, y + h - scrimH, 0, y + h);
  grad.addColorStop(0, 'rgba(10,12,16,0)');
  grad.addColorStop(0.55, 'rgba(10,12,16,0.78)');
  grad.addColorStop(1, 'rgba(10,12,16,0.95)');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y + h - scrimH, w, scrimH);

  const fontSize = Math.max(7, Math.round(Math.min(h * 0.145, w * 0.175)));
  ctx.font = `700 ${fontSize}px ${theme.typography.displayFont}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(`${driverLabel} #${driverNumber}`, x + w / 2, y + h - Math.max(2, h * 0.045), w * 0.9);
  ctx.restore();

  // Crisp team border
  ctx.save();
  drawRoundedRectPath(ctx, x, y, w, h, Math.max(4, minDim * 0.06));
  ctx.strokeStyle = theme.palette.primary;
  ctx.lineWidth = Math.max(1.2, minDim * 0.025);
  ctx.stroke();
  ctx.restore();
}

function drawEditorialClip(
  ctx: CanvasRenderingContext2D,
  asset: { img: HTMLImageElement; hasTransparentBg: boolean },
  x: number,
  y: number,
  w: number,
  h: number,
  options: {
    angleRad?: number;
    borderColor?: string;
    shape?: 'rect' | 'circle' | 'oval' | 'polaroid';
    caption?: string;
    cropBiasY?: number;
    font?: string;
  }
) {
  const {
    angleRad = 0,
    borderColor = '#FAF7F0',
    shape = 'rect',
    caption,
    cropBiasY = -0.35,
    font = 'JetBrains Mono, monospace',
  } = options;

  const cx = x + w / 2;
  const cy = y + h / 2;
  const minDim = Math.min(w, h);

  ctx.save();
  ctx.translate(cx, cy);
  if (angleRad !== 0) ctx.rotate(angleRad);

  if (asset.hasTransparentBg) {
    ctx.shadowColor = 'rgba(0,0,0,0.28)';
    ctx.shadowBlur = Math.max(3, minDim * 0.08);
    ctx.shadowOffsetY = Math.max(2, minDim * 0.03);
    drawImageFitContained(ctx, asset.img, -w / 2, -h / 2, w, h);
    ctx.restore();
    return;
  }

  const rx = -w / 2;
  const ry = -h / 2;
  const pad = Math.max(2, minDim * 0.045);

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.3)';
  ctx.shadowBlur = Math.max(4, minDim * 0.09);
  ctx.shadowOffsetY = Math.max(2, minDim * 0.035);
  ctx.fillStyle = borderColor;
  if (shape === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0, minDim / 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (shape === 'oval') {
    ctx.beginPath();
    ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    drawRoundedRectPath(ctx, rx, ry, w, h, Math.max(3, minDim * 0.06));
    ctx.fill();
  }
  ctx.restore();

  // Clip inner photograph
  ctx.save();
  const ix = rx + pad;
  const iy = ry + pad;
  const iw = w - pad * 2;
  const ih = shape === 'polaroid' ? h - pad * 3.1 : h - pad * 2;

  if (shape === 'circle') {
    const r = Math.max(4, minDim / 2 - pad);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.clip();
    drawImageCover(ctx, asset.img, -r, -r, r * 2, r * 2, {
      zoom: 1.04,
      offsetX: 0,
      offsetY: cropBiasY,
    });
  } else if (shape === 'oval') {
    ctx.beginPath();
    ctx.ellipse(0, 0, Math.max(4, w / 2 - pad), Math.max(4, h / 2 - pad), 0, 0, Math.PI * 2);
    ctx.clip();
    drawImageCover(ctx, asset.img, ix, iy, iw, ih, {
      zoom: 1.04,
      offsetX: 0,
      offsetY: cropBiasY,
    });
  } else {
    drawRoundedRectPath(ctx, ix, iy, iw, ih, Math.max(2, minDim * 0.03));
    ctx.clip();
    drawImageCover(ctx, asset.img, ix, iy, iw, ih, {
      zoom: 1.04,
      offsetX: 0,
      offsetY: cropBiasY,
    });
  }
  ctx.restore();

  if (shape === 'polaroid' && caption) {
    ctx.fillStyle = '#242321';
    ctx.font = `600 ${Math.max(6, Math.round(pad * 1.15))}px ${font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(caption, 0, ry + h - pad * 1.05, w * 0.88);
  }

  ctx.restore();
}

/**
 * Layer 2 + Layer 3 + Layer 4:
 * Composes genuine theme assets (logos, cars, drivers, characters, performers, vinyl, props)
 * and matching editorial typography into one cohesive header + footer design.
 */
async function drawThemeHeaderAndFooter(
  ctx: CanvasRenderingContext2D,
  composition: ComputedComposition,
  assets: ThemeAssetMap,
  assetRecords: Record<string, AcquiredAssetRecord> | undefined,
  lineups: F1TeamLineupConfig
) {
  const { theme, headerZone, footerZone, canvasWidth: w, canvasHeight: h } = composition;
  const minDim = Math.min(w, h);

  const hx = headerZone.x * w;
  const hy = headerZone.y * h;
  const hw = headerZone.width * w;
  const hh = headerZone.height * h;

  const fx = footerZone.x * w;
  const fy = footerZone.y * h;
  const fw = footerZone.width * w;
  const fh = footerZone.height * h;

  if (theme.category === 'f1') {
    const team = lineups[theme.id as keyof F1TeamLineupConfig];
    const [teamLogo, f1Logo, flagsAsset, carAsset, driver1Asset, driver2Asset] =
      await Promise.all([
        tryLoadAsset(assets, assetRecords, theme.id, 'logo'),
        tryLoadAsset(assets, assetRecords, theme.id, 'f1logo'),
        tryLoadAsset(assets, assetRecords, theme.id, 'flags'),
        tryLoadAsset(assets, assetRecords, theme.id, 'car'),
        tryLoadAsset(assets, assetRecords, theme.id, 'driver1'),
        tryLoadAsset(assets, assetRecords, theme.id, 'driver2'),
      ]);

    // --- F1 HEADER: Team Logo Badge | Racing Masthead | F1 Logo + Flags ---
    const sideSlotW = hw * 0.21;
    if (teamLogo) {
      ctx.save();
      const bx = hx;
      const by = hy + hh * 0.14;
      const bw = sideSlotW;
      const bh = hh * 0.72;
      ctx.fillStyle = '#FAF8F4';
      drawRoundedRectPath(ctx, bx, by, bw, bh, minDim * 0.012);
      ctx.fill();
      ctx.strokeStyle = theme.palette.primary;
      ctx.lineWidth = Math.max(1, minDim * 0.0025);
      ctx.stroke();
      drawImageFitContained(
        ctx,
        teamLogo.img,
        bx + bw * 0.08,
        by + bh * 0.1,
        bw * 0.84,
        bh * 0.8
      );
      ctx.restore();
    }

    // Masthead typography centered
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const title = (team?.teamName || theme.typography.mastheadTitle).toUpperCase();
    const subtitle = team
      ? `${team.circuitLabel} · #${team.driver1Number} & #${team.driver2Number}`
      : theme.typography.mastheadSubtitle;

    const titleSize = Math.max(11, Math.round(Math.min(hh * 0.42, hw * 0.068)));
    ctx.font = `700 ${titleSize}px ${theme.typography.displayFont}`;
    ctx.fillStyle = theme.palette.textPrimary;
    ctx.fillText(title, hx + hw * 0.5, hy + hh * 0.36, hw * 0.53);

    const subSize = Math.max(7, Math.round(Math.min(hh * 0.19, hw * 0.028)));
    ctx.font = `600 ${subSize}px ${theme.typography.monoFont}`;
    ctx.fillStyle = theme.palette.primary;
    ctx.fillText(subtitle, hx + hw * 0.5, hy + hh * 0.72, hw * 0.53);
    ctx.restore();

    // Right side: Real Formula 1 logo + real Checkered Flag
    if (f1Logo || flagsAsset) {
      ctx.save();
      const rx = hx + hw - sideSlotW;
      if (f1Logo) {
        drawImageFitContained(ctx, f1Logo.img, rx, hy + hh * 0.12, sideSlotW, hh * 0.42);
      }
      if (flagsAsset) {
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        const fwBox = sideSlotW * 0.55;
        const fhBox = hh * 0.32;
        const fxBox = rx + (sideSlotW - fwBox) / 2;
        const fyBox = hy + hh * 0.58;
        drawRoundedRectPath(ctx, fxBox, fyBox, fwBox, fhBox, 3);
        ctx.fill();
        drawImageFitContained(
          ctx,
          flagsAsset.img,
          fxBox + 3,
          fyBox + 2,
          fwBox - 6,
          fhBox - 4
        );
      }
      ctx.restore();
    }

    // --- F1 FOOTER PADDOCK SHOWCASE: Real Car (left) + Driver 1 & Driver 2 (right) ---
    const captionBandH = fh * 0.18;
    ctx.save();
    ctx.font = `700 ${Math.max(7, Math.round(Math.min(captionBandH * 0.72, minDim * 0.019)))}px ${theme.typography.monoFont}`;
    ctx.fillStyle = theme.palette.textMuted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(theme.typography.footerCaption, fx + fw / 2, fy, fw * 0.94);
    ctx.restore();

    const showcaseY = fy + captionBandH + fh * 0.03;
    const showcaseH = fh - captionBandH - fh * 0.04;
    const gap = fw * 0.022;
    const carW = fw * 0.46;
    const driverW = (fw - carW - gap * 2) / 2;

    if (carAsset) {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = Math.max(4, minDim * 0.015);
      drawRoundedRectPath(ctx, fx, showcaseY, carW, showcaseH, minDim * 0.012);
      ctx.fillStyle = '#0D0E12';
      ctx.fill();
      ctx.clip();
      drawImageCover(ctx, carAsset.img, fx, showcaseY, carW, showcaseH, {
        zoom: 1.03,
        offsetX: 0,
        offsetY: 0.1,
      });
      // Subtle lower speed badge
      const grad = ctx.createLinearGradient(0, showcaseY + showcaseH * 0.65, 0, showcaseY + showcaseH);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(0,0,0,0.82)');
      ctx.fillStyle = grad;
      ctx.fillRect(fx, showcaseY + showcaseH * 0.65, carW, showcaseH * 0.35);

      ctx.font = `700 ${Math.max(6, Math.round(Math.min(showcaseH * 0.13, carW * 0.07)))}px ${theme.typography.monoFont}`;
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(
        `${team?.circuitLabel || 'GRAND PRIX'} · SPEC`,
        fx + carW * 0.05,
        showcaseY + showcaseH - Math.max(2, showcaseH * 0.04),
        carW * 0.9
      );
      ctx.restore();

      ctx.save();
      drawRoundedRectPath(ctx, fx, showcaseY, carW, showcaseH, minDim * 0.012);
      ctx.strokeStyle = theme.palette.accent;
      ctx.lineWidth = Math.max(1.2, minDim * 0.0028);
      ctx.stroke();
      ctx.restore();
    }

    const d1Last =
      team?.driver1Name.split(' ').pop()?.toUpperCase() || 'DRIVER 1';
    const d2Last =
      team?.driver2Name.split(' ').pop()?.toUpperCase() || 'DRIVER 2';

    drawPaddockDriverCard(
      ctx,
      driver1Asset,
      fx + carW + gap,
      showcaseY,
      driverW,
      showcaseH,
      d1Last,
      team?.driver1Number || '',
      theme
    );
    drawPaddockDriverCard(
      ctx,
      driver2Asset,
      fx + carW + gap * 2 + driverW,
      showcaseY,
      driverW,
      showcaseH,
      d2Last,
      team?.driver2Number || '',
      theme
    );
    return;
  }

  if (theme.id === 'frieren') {
    const [frierenImg, fernImg, starkImg, himmelImg, flowerImg] = await Promise.all([
      tryLoadAsset(assets, assetRecords, 'frieren', 'frieren'),
      tryLoadAsset(assets, assetRecords, 'frieren', 'fern'),
      tryLoadAsset(assets, assetRecords, 'frieren', 'stark'),
      tryLoadAsset(assets, assetRecords, 'frieren', 'himmel'),
      tryLoadAsset(assets, assetRecords, 'frieren', 'flower'),
    ]);

    // Header: Frieren cameo (left) + Serif Title + Himmel cameo (right)
    const cameoW = Math.min(hw * 0.17, hh * 0.92);
    const cameoH = hh * 0.9;
    if (frierenImg) {
      drawEditorialClip(ctx, frierenImg, hx, hy + (hh - cameoH) / 2, cameoW, cameoH, {
        shape: 'oval',
        borderColor: '#C2963E',
        cropBiasY: -0.65,
      });
    }
    if (himmelImg) {
      drawEditorialClip(
        ctx,
        himmelImg,
        hx + hw - cameoW,
        hy + (hh - cameoH) / 2,
        cameoW,
        cameoH,
        {
          shape: 'oval',
          borderColor: '#426F94',
          cropBiasY: -0.65,
        }
      );
    }

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const titleSize = Math.max(13, Math.round(Math.min(hh * 0.45, hw * 0.085)));
    ctx.font = `700 ${titleSize}px ${theme.typography.displayFont}`;
    ctx.fillStyle = theme.palette.textPrimary;
    ctx.fillText(theme.typography.mastheadTitle, hx + hw / 2, hy + hh * 0.36, hw * 0.56);

    const subSize = Math.max(7, Math.round(Math.min(hh * 0.19, hw * 0.028)));
    ctx.font = `600 ${subSize}px ${theme.typography.monoFont}`;
    ctx.fillStyle = theme.palette.primary;
    ctx.fillText(theme.typography.mastheadSubtitle, hx + hw / 2, hy + hh * 0.72, hw * 0.58);
    ctx.restore();

    // Footer: Botanical Blue Flower + Fern + Stark + Caption
    const items: Array<{
      asset: { img: HTMLImageElement; hasTransparentBg: boolean } | null;
      label: string;
      angle: number;
    }> = [
      { asset: flowerImg, label: 'Blue Moon Weed', angle: -0.05 },
      { asset: fernImg, label: 'Fern', angle: 0.03 },
      { asset: starkImg, label: 'Stark', angle: -0.03 },
      { asset: himmelImg, label: 'Himmel', angle: 0.04 },
    ].filter((it) => Boolean(it.asset));

    const capH = fh * 0.2;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = `600 ${Math.max(7, Math.round(Math.min(capH * 0.7, minDim * 0.02)))}px ${theme.typography.serifFont}`;
    ctx.fillStyle = theme.palette.textMuted;
    ctx.fillText(theme.typography.footerCaption, fx + fw / 2, fy, fw * 0.92);
    ctx.restore();

    const stripY = fy + capH + fh * 0.03;
    const stripH = fh - capH - fh * 0.05;
    if (items.length > 0) {
      const slotW = fw / items.length;
      const cardW = Math.min(slotW * 0.86, stripH * 1.18);
      items.forEach((item, idx) => {
        if (!item.asset) return;
        const cx = fx + idx * slotW + (slotW - cardW) / 2;
        drawEditorialClip(ctx, item.asset, cx, stripY, cardW, stripH, {
          shape: 'polaroid',
          borderColor: '#FAF7F0',
          angleRad: item.angle,
          caption: item.label,
          cropBiasY: -0.62,
          font: theme.typography.serifFont,
        });
      });
    }
    return;
  }

  if (theme.id === 'bruno-mars') {
    const [artistImg, artist2Img, vinylImg, guitarImg] = await Promise.all([
      tryLoadAsset(assets, assetRecords, 'bruno-mars', 'artist'),
      tryLoadAsset(assets, assetRecords, 'bruno-mars', 'artist2'),
      tryLoadAsset(assets, assetRecords, 'bruno-mars', 'vinyl'),
      tryLoadAsset(assets, assetRecords, 'bruno-mars', 'guitar'),
    ]);

    // Torn paper masthead typography + corner editorial Bruno Mars portrait
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const titleSize = Math.max(13, Math.round(Math.min(hh * 0.44, hw * 0.08)));
    ctx.font = `800 ${titleSize}px ${theme.typography.displayFont}`;
    ctx.fillStyle = '#4E0E17';
    ctx.fillText(theme.typography.mastheadTitle, hx + hw / 2, hy + hh * 0.35, hw * 0.6);

    const subSize = Math.max(7, Math.round(Math.min(hh * 0.19, hw * 0.028)));
    ctx.font = `700 ${subSize}px ${theme.typography.monoFont}`;
    ctx.fillStyle = '#7B232D';
    ctx.fillText(theme.typography.mastheadSubtitle, hx + hw / 2, hy + hh * 0.70, hw * 0.62);
    ctx.restore();

    const clipSize = Math.min(hw * 0.15, hh * 0.92);
    if (artistImg) {
      drawEditorialClip(ctx, artistImg, hx, hy + hh * 0.04, clipSize, hh * 0.92, {
        shape: 'rect',
        borderColor: '#FFFFFF',
        angleRad: -0.07,
        cropBiasY: -0.45,
      });
    }
    if (vinylImg) {
      drawEditorialClip(ctx, vinylImg, hx + hw - clipSize, hy + hh * 0.04, clipSize, hh * 0.92, {
        shape: 'circle',
        angleRad: 0.12,
      });
    }

    // Footer: Scrubber bar + Live Bruno photo + Transparent Spinning Vinyl + Electric Guitar
    const barY = fy + fh * 0.12;
    ctx.save();
    ctx.strokeStyle = 'rgba(247, 241, 231, 0.7)';
    ctx.lineWidth = Math.max(1.5, minDim * 0.003);
    ctx.beginPath();
    ctx.moveTo(fx + fw * 0.12, barY);
    ctx.lineTo(fx + fw * 0.88, barY);
    ctx.stroke();
    ctx.fillStyle = '#F7F1E7';
    ctx.beginPath();
    ctx.arc(fx + fw * 0.42, barY, Math.max(3, minDim * 0.008), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const footY = fy + fh * 0.22;
    const footH = fh * 0.74;
    const thirdW = fw * 0.3;
    if (artist2Img) {
      drawEditorialClip(ctx, artist2Img, fx + fw * 0.02, footY, thirdW, footH, {
        shape: 'polaroid',
        borderColor: '#F4EDE2',
        angleRad: -0.05,
        caption: '24K LIVE',
        cropBiasY: -0.45,
        font: theme.typography.monoFont,
      });
    }
    if (vinylImg) {
      drawEditorialClip(
        ctx,
        vinylImg,
        fx + (fw - footH * 1.15) / 2,
        footY - fh * 0.04,
        footH * 1.15,
        footH * 1.05,
        { shape: 'circle' }
      );
    }
    if (guitarImg) {
      drawEditorialClip(
        ctx,
        guitarImg,
        fx + fw - thirdW - fw * 0.02,
        footY,
        thirdW,
        footH,
        {
          shape: 'rect',
          borderColor: '#F4EDE2',
          angleRad: 0.06,
          cropBiasY: 0,
        }
      );
    }
    return;
  }

  if (theme.id === 'lany') {
    const [artistImg, artist2Img, cassetteImg] = await Promise.all([
      tryLoadAsset(assets, assetRecords, 'lany', 'artist'),
      tryLoadAsset(assets, assetRecords, 'lany', 'artist2'),
      tryLoadAsset(assets, assetRecords, 'lany', 'cassette'),
    ]);

    const sideW = Math.min(hw * 0.18, hh * 0.95);
    if (artistImg) {
      drawEditorialClip(ctx, artistImg, hx + hw * 0.02, hy + hh * 0.05, sideW, hh * 0.9, {
        shape: 'polaroid',
        borderColor: '#FAF8F4',
        angleRad: -0.06,
        caption: 'LANY',
        cropBiasY: -0.6,
      });
    }
    if (artist2Img) {
      drawEditorialClip(
        ctx,
        artist2Img,
        hx + hw - sideW - hw * 0.02,
        hy + hh * 0.02,
        sideW,
        hh * 0.96,
        { shape: 'rect', cropBiasY: -0.6 }
      );
    }

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const titleSize = Math.max(14, Math.round(Math.min(hh * 0.48, hw * 0.095)));
    ctx.font = `700 ${titleSize}px ${theme.typography.displayFont}`;
    ctx.fillStyle = theme.palette.textPrimary;
    ctx.fillText(theme.typography.mastheadTitle, hx + hw / 2, hy + hh * 0.36, hw * 0.52);

    const subSize = Math.max(7, Math.round(Math.min(hh * 0.19, hw * 0.028)));
    ctx.font = `600 ${subSize}px ${theme.typography.monoFont}`;
    ctx.fillStyle = theme.palette.accent;
    ctx.fillText(theme.typography.mastheadSubtitle, hx + hw / 2, hy + hh * 0.72, hw * 0.54);
    ctx.restore();

    // Footer: Vintage circular postmark seal + cancellation waves + Cassette prop + Song list
    ctx.save();
    const sealR = Math.max(10, Math.min(fh * 0.34, fw * 0.085));
    const sealX = fx + fw * 0.06 + sealR;
    const sealY = fy + fh * 0.4;
    ctx.strokeStyle = 'rgba(26, 39, 66, 0.55)';
    ctx.lineWidth = Math.max(1.2, minDim * 0.0024);
    ctx.beginPath();
    ctx.arc(sealX, sealY, sealR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(sealX, sealY, sealR * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(26, 39, 66, 0.72)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.max(5, Math.round(sealR * 0.34))}px ${theme.typography.monoFont}`;
    ctx.fillText('MALIBU', sealX, sealY - sealR * 0.14, sealR * 1.25);
    ctx.fillText('AIRMAIL', sealX, sealY + sealR * 0.2, sealR * 1.25);

    ctx.strokeStyle = 'rgba(26, 39, 66, 0.42)';
    ctx.lineWidth = Math.max(1, minDim * 0.0022);
    const waveStartX = sealX + sealR + fw * 0.025;
    const waveEndX = fx + fw * 0.54;
    for (let line = 0; line < 3; line++) {
      ctx.beginPath();
      const baseY = fy + fh * (0.26 + line * 0.14);
      ctx.moveTo(waveStartX, baseY);
      ctx.bezierCurveTo(
        waveStartX + (waveEndX - waveStartX) * 0.33,
        baseY - fh * 0.07,
        waveStartX + (waveEndX - waveStartX) * 0.66,
        baseY + fh * 0.07,
        waveEndX,
        baseY
      );
      ctx.stroke();
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.max(7, Math.round(Math.min(fh * 0.155, minDim * 0.019)))}px ${theme.typography.monoFont}`;
    ctx.fillStyle = theme.palette.textPrimary;
    ctx.fillText(theme.typography.footerCaption, fx + fw * 0.06, fy + fh * 0.84, fw * 0.56);
    ctx.restore();

    if (cassetteImg) {
      const casW = Math.min(fw * 0.34, fh * 1.35);
      drawEditorialClip(
        ctx,
        cassetteImg,
        fx + fw - casW - fw * 0.04,
        fy + fh * 0.08,
        casW,
        fh * 0.84,
        {
          shape: 'rect',
          borderColor: '#FAF8F4',
          angleRad: 0.05,
          cropBiasY: 0,
        }
      );
    }
    return;
  }

  if (theme.id === 'justin-bieber') {
    // Justin Bieber halftone concert editorial
    const [jb1, jb2, micImg, casImg] = await Promise.all([
      tryLoadAsset(assets, assetRecords, 'justin-bieber', 'artist'),
      tryLoadAsset(assets, assetRecords, 'justin-bieber', 'artist2'),
      tryLoadAsset(assets, assetRecords, 'justin-bieber', 'microphone'),
      tryLoadAsset(assets, assetRecords, 'justin-bieber', 'cassette'),
    ]);

    const jbSideW = Math.min(hw * 0.17, hh * 0.94);
    if (jb1) {
      drawEditorialClip(ctx, jb1, hx, hy + hh * 0.03, jbSideW, hh * 0.94, {
        shape: 'circle',
        borderColor: '#FFFFFF',
        cropBiasY: -0.65,
      });
    }
    if (jb2) {
      drawEditorialClip(
        ctx,
        jb2,
        hx + hw - jbSideW,
        hy + hh * 0.03,
        jbSideW,
        hh * 0.94,
        {
          shape: 'polaroid',
          borderColor: '#FAF7F0',
          angleRad: 0.06,
          caption: 'PURPOSE',
          cropBiasY: -0.65,
        }
      );
    }

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const titleSize = Math.max(12, Math.round(Math.min(hh * 0.44, hw * 0.075)));
    ctx.font = `800 ${titleSize}px ${theme.typography.displayFont}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(theme.typography.mastheadTitle, hx + hw / 2, hy + hh * 0.35, hw * 0.56);

    const subSize = Math.max(7, Math.round(Math.min(hh * 0.19, hw * 0.026)));
    ctx.font = `600 ${subSize}px ${theme.typography.monoFont}`;
    ctx.fillStyle = '#FCD34D';
    ctx.fillText(theme.typography.mastheadSubtitle, hx + hw / 2, hy + hh * 0.70, hw * 0.58);
    ctx.restore();

    // Footer: Vintage Mic + Track Caption + Retro Cassette
    const propW = Math.min(fw * 0.24, fh * 1.1);
    if (micImg) {
      drawEditorialClip(ctx, micImg, fx + fw * 0.02, fy + fh * 0.08, propW, fh * 0.84, {
        shape: 'rect',
        borderColor: '#FFFFFF',
        angleRad: -0.06,
        cropBiasY: -0.4,
      });
    }
    if (casImg) {
      drawEditorialClip(
        ctx,
        casImg,
        fx + fw - propW - fw * 0.02,
        fy + fh * 0.08,
        propW,
        fh * 0.84,
        {
          shape: 'rect',
          borderColor: '#FFFFFF',
          angleRad: 0.06,
          cropBiasY: 0,
        }
      );
    }

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.max(7, Math.round(Math.min(fh * 0.17, minDim * 0.021)))}px ${theme.typography.monoFont}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(theme.typography.footerCaption, fx + fw / 2, fy + fh * 0.52, fw * 0.44);
    ctx.restore();
    return;
  }

  // Classic Studio Collection Themes (clean editorial typography + real botanical/cassette props where assigned)
  const [flowerAsset, cassetteAsset] = await Promise.all([
    tryLoadAsset(assets, assetRecords, theme.id, 'flower'),
    tryLoadAsset(assets, assetRecords, theme.id, 'cassette'),
  ]);

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const titleSize = Math.max(13, Math.round(Math.min(hh * 0.44, hw * 0.085)));
  ctx.font = `700 ${titleSize}px ${theme.typography.displayFont}`;
  ctx.fillStyle = theme.palette.textPrimary;
  ctx.fillText(theme.typography.mastheadTitle, hx + hw / 2, hy + hh * 0.36, hw * 0.78);

  const subSize = Math.max(7, Math.round(Math.min(hh * 0.19, hw * 0.027)));
  ctx.font = `600 ${subSize}px ${theme.typography.monoFont}`;
  ctx.fillStyle = theme.id === 'retro-magazine' ? theme.palette.primary : theme.palette.textMuted;
  ctx.fillText(theme.typography.mastheadSubtitle, hx + hw / 2, hy + hh * 0.73, hw * 0.82);
  ctx.restore();

  if (theme.id === 'scrapbook' || theme.id === 'romantic-scrapbook') {
    const propW = Math.min(fw * 0.24, fh * 0.96);
    if (flowerAsset) {
      drawEditorialClip(ctx, flowerAsset, fx + fw * 0.02, fy + fh * 0.08, propW, fh * 0.84, {
        shape: 'polaroid',
        borderColor: '#FAF8F4',
        angleRad: -0.06,
        caption: theme.id === 'romantic-scrapbook' ? 'ROSÉ' : 'FLORA',
        cropBiasY: 0,
      });
    }
    if (cassetteAsset) {
      drawEditorialClip(ctx, cassetteAsset, fx + fw - propW - fw * 0.02, fy + fh * 0.08, propW, fh * 0.84, {
        shape: 'rect',
        borderColor: '#FAF8F4',
        angleRad: 0.06,
        cropBiasY: 0,
      });
    }
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${Math.max(7, Math.round(Math.min(fh * 0.16, minDim * 0.02)))}px ${theme.typography.monoFont}`;
    ctx.fillStyle = theme.palette.textPrimary;
    ctx.fillText(theme.typography.footerCaption, fx + fw / 2, fy + fh * 0.52, fw * 0.46);
    ctx.restore();
  } else {
    ctx.save();
    ctx.strokeStyle = theme.palette.accent;
    ctx.lineWidth = Math.max(1, minDim * 0.0025);
    ctx.beginPath();
    ctx.moveTo(fx + fw * 0.18, fy + fh * 0.26);
    ctx.lineTo(fx + fw * 0.82, fy + fh * 0.26);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${Math.max(7, Math.round(Math.min(fh * 0.17, minDim * 0.02)))}px ${theme.typography.monoFont}`;
    ctx.fillStyle = theme.palette.textPrimary;
    ctx.fillText(theme.typography.footerCaption, fx + fw / 2, fy + fh * 0.55, fw * 0.88);

    const dateText = new Date().toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
    });
    ctx.font = `500 ${Math.max(6, Math.round(Math.min(fh * 0.13, minDim * 0.016)))}px ${theme.typography.monoFont}`;
    ctx.fillStyle = theme.palette.textMuted;
    ctx.fillText(`FLASHFRAME ARCHIVE · ${dateText.toUpperCase()}`, fx + fw / 2, fy + fh * 0.8, fw * 0.8);
    ctx.restore();
  }
}

async function drawSinglePhotoWindow(
  ctx: CanvasRenderingContext2D,
  win: PhotoWindowSpec,
  photo: CapturedPhoto | undefined,
  theme: ThemeDefinition,
  canvasW: number,
  canvasH: number,
  isSelected: boolean
) {
  const minDim = Math.min(canvasW, canvasH);
  const wx = win.x * canvasW;
  const wy = win.y * canvasH;
  const ww = win.width * canvasW;
  const wh = win.height * canvasH;
  const cx = wx + ww / 2;
  const cy = wy + wh / 2;

  ctx.save();
  ctx.translate(cx, cy);
  if (win.rotationDeg !== 0) {
    ctx.rotate((win.rotationDeg * Math.PI) / 180);
  }

  const x = -ww / 2;
  const y = -wh / 2;
  const pad = Math.max(3, minDim * win.borderWidthRatio);

  // Subtle physical print shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
  ctx.shadowBlur = minDim * 0.02;
  ctx.shadowOffsetY = minDim * 0.007;

  if (win.mask === 'polaroid') {
    ctx.fillStyle = '#FAF8F3';
    drawRoundedRectPath(ctx, x, y, ww, wh, minDim * 0.008);
    ctx.fill();
  } else if (win.mask === 'stamp') {
    ctx.fillStyle = '#FAF6EE';
    drawRoundedRectPath(ctx, x, y, ww, wh, minDim * 0.006);
    ctx.fill();
  } else if (win.mask === 'circle') {
    const r = Math.min(ww, wh) / 2;
    ctx.fillStyle = win.borderColor;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
  } else if (win.mask === 'jagged') {
    ctx.fillStyle = '#18181B';
    drawJaggedRectPath(ctx, x, y, ww, wh, minDim * 0.024);
    ctx.fill();
  } else {
    ctx.fillStyle = win.borderColor;
    drawRoundedRectPath(
      ctx,
      x,
      y,
      ww,
      wh,
      win.mask === 'rounded' ? minDim * 0.016 : 2
    );
    ctx.fill();
  }
  ctx.restore();

  // Inner photo viewport bounds
  let ix = x + pad;
  let iy = y + pad;
  let iw = ww - pad * 2;
  let ih = wh - pad * 2;

  if (win.mask === 'polaroid') {
    iy = y + pad * 1.1;
    ih = wh - pad * 3.1;
  } else if (win.mask === 'stamp') {
    ix = x + pad * 1.3;
    iy = y + pad * 1.3;
    iw = ww - pad * 2.6;
    ih = wh - pad * 2.6;

    // Perforated stamp margin dots
    ctx.save();
    ctx.fillStyle = theme.palette.background;
    const dotR = Math.max(1.4, pad * 0.26);
    const step = dotR * 3.4;
    for (let dx = x + step; dx < x + ww - step * 0.5; dx += step) {
      ctx.beginPath();
      ctx.arc(dx, y, dotR, 0, Math.PI * 2);
      ctx.arc(dx, y + wh, dotR, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let dy = y + step; dy < y + wh - step * 0.5; dy += step) {
      ctx.beginPath();
      ctx.arc(x, dy, dotR, 0, Math.PI * 2);
      ctx.arc(x + ww, dy, dotR, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.save();
  if (win.mask === 'circle') {
    const r = Math.min(iw, ih) / 2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.clip();
    ix = -r;
    iy = -r;
    iw = r * 2;
    ih = r * 2;
  } else if (win.mask === 'jagged') {
    drawJaggedRectPath(ctx, ix, iy, iw, ih, minDim * 0.02);
    ctx.clip();
  } else {
    drawRoundedRectPath(
      ctx,
      ix,
      iy,
      iw,
      ih,
      win.mask === 'rounded' ? minDim * 0.011 : 1
    );
    ctx.clip();
  }

  if (photo) {
    try {
      const img = await loadImage(photo.dataUrl);
      const { sx, sy, sw, sh } = computeCoverCrop(
        img.naturalWidth,
        img.naturalHeight,
        iw,
        ih,
        photo.crop
      );
      ctx.save();
      const filterCss = getPhotoFilterCss(photo.filter);
      if (filterCss && filterCss !== 'none' && 'filter' in ctx) {
        ctx.filter = filterCss;
      }
      ctx.drawImage(img, sx, sy, sw, sh, ix, iy, iw, ih);
      ctx.restore();
    } catch {
      ctx.fillStyle = theme.category === 'f1' || theme.id === 'justin-bieber' ? '#1E2026' : '#EAE4D8';
      ctx.fillRect(ix, iy, iw, ih);
    }
  } else {
    // Clean, neutral photographic mount aperture — NEVER red/colored boxes or 01/02/03 numbers!
    const isDarkTheme =
      theme.category === 'f1' ||
      theme.id === 'bruno-mars' ||
      theme.id === 'justin-bieber' ||
      theme.id === 'classic-photobooth' ||
      theme.id === 'vintage-film';
    ctx.fillStyle = isDarkTheme ? '#1D2027' : '#EFECE4';
    ctx.fillRect(ix, iy, iw, ih);
    ctx.strokeStyle = isDarkTheme ? 'rgba(255,255,255,0.12)' : 'rgba(20,20,19,0.12)';
    ctx.lineWidth = Math.max(1, minDim * 0.002);
    const inset = Math.max(3, minDim * 0.008);
    ctx.strokeRect(ix + inset, iy + inset, Math.max(2, iw - inset * 2), Math.max(2, ih - inset * 2));
  }
  ctx.restore();

  if (win.mask === 'polaroid') {
    ctx.fillStyle = '#2A2927';
    ctx.font = `600 ${Math.max(7, Math.round(pad * 1.1))}px ${theme.typography.monoFont}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tag = theme.songOrChapterTags[win.index % theme.songOrChapterTags.length] || '';
    if (tag) {
      ctx.fillText(tag, 0, y + wh - pad * 1.0, ww * 0.86);
    }
  }

  if (isSelected) {
    ctx.strokeStyle = '#C82820';
    ctx.lineWidth = Math.max(2, minDim * 0.008);
    if (win.mask === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, Math.min(ww, wh) / 2, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.strokeRect(x, y, ww, wh);
    }
  }

  ctx.restore();
}

function drawLayer6ForegroundBadges(
  ctx: CanvasRenderingContext2D,
  composition: ComputedComposition
) {
  const { theme, windows, canvasWidth: w, canvasHeight: h } = composition;
  const minDim = Math.min(w, h);
  if (windows.length === 0) return;

  if (theme.category === 'f1') {
    // Subtle corner paddock pass badge on the margin of the last window (never obscures face)
    const last = windows[windows.length - 1];
    const badgeW = minDim * 0.135;
    const badgeH = minDim * 0.04;
    const tx = Math.min(w * 0.94 - badgeW, (last.x + last.width) * w - badgeW * 0.85);
    const ty = (last.y + last.height) * h - badgeH * 0.55;
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(-0.04);
    ctx.fillStyle = theme.palette.primary;
    drawRoundedRectPath(ctx, 0, 0, badgeW, badgeH, minDim * 0.007);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(1, minDim * 0.0022);
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${Math.max(6, Math.round(minDim * 0.013))}px ${theme.typography.monoFont}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PADDOCK PASS', badgeW / 2, badgeH / 2, badgeW * 0.88);
    ctx.restore();
  }
}

export async function renderCompositionToCanvas(
  canvas: HTMLCanvasElement,
  options: RenderCompositionOptions
): Promise<void> {
  const {
    composition,
    photos,
    assets = {},
    assetRecords,
    lineups = DEFAULT_F1_LINEUPS,
    selectedWindowIndex = null,
  } = options;

  const { canvasWidth: w, canvasHeight: h, theme, windows } = composition;

  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;

  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Layer 1: Authentic print substrate background
  drawLayer1Background(ctx, theme, w, h);

  // Layer 2-4: Real acquired/uploaded assets & matching editorial typography
  await drawThemeHeaderAndFooter(ctx, composition, assets, assetRecords, lineups);

  // Layer 5: Captured photos or clean photographic mount apertures
  for (const win of windows) {
    const photo = photos[win.index];
    await drawSinglePhotoWindow(
      ctx,
      win,
      photo,
      theme,
      w,
      h,
      selectedWindowIndex === win.index
    );
  }

  // Layer 6: Subtle corner paddock/editorial seals
  drawLayer6ForegroundBadges(ctx, composition);
}
