import type { CameraFacing, CameraQuality, CapturedPhoto, PhotoFilterId } from '../types/photobooth';

export type CameraErrorKind =
  | 'permission-denied'
  | 'no-device'
  | 'busy'
  | 'unsupported'
  | 'unknown';

export const PHOTO_FILTER_PRESETS: { id: PhotoFilterId; label: string; cssFilter: string }[] = [
  { id: 'original', label: 'Natural', cssFilter: 'none' },
  { id: 'warm', label: 'Warm Studio', cssFilter: 'sepia(0.18) saturate(1.12) brightness(1.03)' },
  { id: 'noir', label: 'B&W Noir', cssFilter: 'grayscale(1) contrast(1.18)' },
  { id: 'film', label: 'Soft Film', cssFilter: 'contrast(0.95) saturate(0.88) sepia(0.12) brightness(1.04)' },
  { id: 'crisp', label: 'Crisp Editorial', cssFilter: 'contrast(1.12) saturate(1.08)' },
];

export function getPhotoFilterCss(filterId?: PhotoFilterId): string {
  const preset = PHOTO_FILTER_PRESETS.find((p) => p.id === filterId);
  return preset ? preset.cssFilter : 'none';
}

export function classifyCameraError(err: unknown): {
  kind: CameraErrorKind;
  message: string;
} {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return {
      kind: 'unsupported',
      message: 'This browser or insecure context does not support camera access. Use HTTPS or import gallery photos instead.',
    };
  }
  const name = err instanceof DOMException ? err.name : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return {
      kind: 'permission-denied',
      message: 'Camera access was denied. Allow camera permission in your browser settings and tap Retry.',
    };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      kind: 'no-device',
      message: 'No camera hardware was detected on this device. Connect a webcam or import photos from your gallery.',
    };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return {
      kind: 'busy',
      message: 'The camera is currently in use by another app. Close the other app and tap Retry.',
    };
  }
  return {
    kind: 'unknown',
    message: err instanceof Error ? err.message : 'Unable to start the camera preview.',
  };
}

export function isLiveVideoRecordingSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined'
  );
}

export function getPreferredLiveVideoMime(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
    'video/mp4',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // ignore
    }
  }
  return null;
}

export async function requestCameraStream(
  facing: CameraFacing,
  quality: CameraQuality = 'high'
): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Camera API not supported');
  }
  const widthIdeal = quality === 'high' ? 1920 : 1280;
  const heightIdeal = quality === 'high' ? 1440 : 720;
  const constraints: MediaStreamConstraints = {
    audio: false,
    video: {
      facingMode: { ideal: facing },
      width: { ideal: widthIdeal },
      height: { ideal: heightIdeal },
    },
  };
  return navigator.mediaDevices.getUserMedia(constraints);
}

export function captureFrameDataUrlFromVideo(
  video: HTMLVideoElement,
  mirror: boolean,
  maxWidth = 360
): string {
  const vw = Math.max(1, video.videoWidth || 640);
  const vh = Math.max(1, video.videoHeight || 480);
  const scale = Math.min(1, maxWidth / vw);
  const cw = Math.max(64, Math.round(vw * scale));
  const ch = Math.max(48, Math.round(vh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  if (mirror) {
    ctx.translate(cw, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, 0, 0, cw, ch);
  const url = canvas.toDataURL('image/jpeg', 0.8);
  canvas.width = 0;
  canvas.height = 0;
  return url;
}

export function captureFrameFromVideo(
  video: HTMLVideoElement,
  mirror: boolean
): CapturedPhoto {
  const vw = Math.max(1, video.videoWidth || 1280);
  const vh = Math.max(1, video.videoHeight || 960);

  const canvas = document.createElement('canvas');
  canvas.width = vw;
  canvas.height = vh;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire capture canvas');
  }

  if (mirror) {
    ctx.translate(vw, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, 0, 0, vw, vh);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.94);

  // Compressed preview thumbnail for low-memory filmstrips
  const thumbCanvas = document.createElement('canvas');
  const thumbScale = Math.min(1, 320 / Math.max(vw, vh));
  thumbCanvas.width = Math.round(vw * thumbScale);
  thumbCanvas.height = Math.round(vh * thumbScale);
  const tctx = thumbCanvas.getContext('2d');
  let thumbnailUrl = dataUrl;
  if (tctx) {
    tctx.drawImage(canvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
    thumbnailUrl = thumbCanvas.toDataURL('image/jpeg', 0.78);
  }

  // Release canvas memory immediately
  canvas.width = 0;
  canvas.height = 0;
  thumbCanvas.width = 0;
  thumbCanvas.height = 0;

  return {
    id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    dataUrl,
    thumbnailUrl,
    width: vw,
    height: vh,
    capturedAt: Date.now(),
    crop: { zoom: 1, offsetX: 0, offsetY: 0 },
  };
}

export async function processUploadedPhotoFile(file: File): Promise<CapturedPhoto> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Could not decode ${file.name}`));
      el.src = objectUrl;
    });

    const maxSourceEdge = 2400;
    const scale = Math.min(1, maxSourceEdge / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.drawImage(img, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.94);

    const thumbCanvas = document.createElement('canvas');
    const thumbScale = Math.min(1, 320 / Math.max(w, h));
    thumbCanvas.width = Math.round(w * thumbScale);
    thumbCanvas.height = Math.round(h * thumbScale);
    const tctx = thumbCanvas.getContext('2d');
    const thumbnailUrl = tctx
      ? (tctx.drawImage(canvas, 0, 0, thumbCanvas.width, thumbCanvas.height),
        thumbCanvas.toDataURL('image/jpeg', 0.78))
      : dataUrl;

    canvas.width = 0;
    canvas.height = 0;
    thumbCanvas.width = 0;
    thumbCanvas.height = 0;

    return {
      id: `upload-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      dataUrl,
      thumbnailUrl,
      width: w,
      height: h,
      capturedAt: Date.now(),
      crop: { zoom: 1, offsetX: 0, offsetY: 0 },
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function processThemeAssetFile(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Could not decode ${file.name}`));
      el.src = objectUrl;
    });
    const maxEdge = 1400;
    const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.drawImage(img, 0, 0, w, h);
    // Preserve PNG transparency for character/car cutouts
    const isPng = file.type === 'image/png' || file.name.toLowerCase().endsWith('.png');
    const dataUrl = canvas.toDataURL(isPng ? 'image/png' : 'image/jpeg', 0.92);
    canvas.width = 0;
    canvas.height = 0;
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function playTone(kind: 'tick' | 'shutter'): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (kind === 'tick') {
      osc.frequency.value = 660;
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
      osc.start();
      osc.stop(ctx.currentTime + 0.09);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(920, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(220, ctx.currentTime + 0.11);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
      osc.start();
      osc.stop(ctx.currentTime + 0.13);
    }
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 300);
  } catch {
    // Ignore blocked audio contexts
  }
}
