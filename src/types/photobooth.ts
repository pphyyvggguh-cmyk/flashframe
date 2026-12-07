export type PhotoCount = 2 | 3 | 4 | 6 | 8;

export type CountdownSeconds = 0 | 3 | 5 | 10;

export type CameraFacing = 'user' | 'environment';

export type CameraQuality = 'high' | 'standard';

export type PhotoFilterId = 'original' | 'warm' | 'noir' | 'film' | 'crisp';

export type OutputFormat = '2x6' | '3R' | '4R' | '5R' | 'square' | 'a4';

export type ThemeCategory = 'f1' | 'anime' | 'music' | 'classic';

export type ThemeId =
  | 'ferrari'
  | 'mercedes'
  | 'mclaren'
  | 'redbull'
  | 'frieren'
  | 'lany'
  | 'bruno-mars'
  | 'justin-bieber'
  | 'classic-photobooth'
  | 'polaroid'
  | 'vintage-film'
  | 'minimal-editorial'
  | 'scrapbook'
  | 'romantic-scrapbook'
  | 'retro-magazine';

export type AssetCategory =
  | 'logo'
  | 'car'
  | 'driver'
  | 'artist'
  | 'character'
  | 'sticker'
  | 'background'
  | 'sample';

export type PhotoWindowMask =
  | 'rect'
  | 'rounded'
  | 'polaroid'
  | 'stamp'
  | 'jagged'
  | 'circle';

export type AppSection =
  | 'home'
  | 'session'
  | 'booth'
  | 'themes'
  | 'preview'
  | 'export'
  | 'creations'
  | 'settings';

export interface PhotoCrop {
  zoom: number;
  offsetX: number;
  offsetY: number;
}

export interface CapturedPhoto {
  id: string;
  dataUrl: string;
  thumbnailUrl: string;
  width: number;
  height: number;
  capturedAt: number;
  crop: PhotoCrop;
  filter?: PhotoFilterId;
  liveClipUrl?: string;
  liveClipMime?: string;
  liveFrames?: string[];
}

export interface SessionConfig {
  photoCount: PhotoCount;
  countdownSeconds: CountdownSeconds;
  cameraFacing: CameraFacing;
  cameraQuality: CameraQuality;
  screenFlash: boolean;
  allowIndividualRetake: boolean;
  livePhotoMode: boolean;
  outputFormat: OutputFormat;
  presetThemeId: ThemeId | 'after-capture';
}

export interface OutputFormatSpec {
  id: OutputFormat;
  label: string;
  shortLabel: string;
  dimensionsLabel: string;
  widthInches: number;
  heightInches: number;
  widthMm: number;
  heightMm: number;
  widthPx300Dpi: number;
  heightPx300Dpi: number;
  aspectRatio: number;
}

export interface PhotoWindowSpec {
  index: number;
  x: number; // normalized 0..1 relative to canvas width
  y: number; // normalized 0..1 relative to canvas height
  width: number; // normalized 0..1
  height: number; // normalized 0..1
  rotationDeg: number;
  mask: PhotoWindowMask;
  borderColor: string;
  borderWidthRatio: number; // relative to min(canvasW, canvasH)
  label?: string;
}

export interface ThemePalette {
  background: string;
  backgroundSecondary: string;
  surface: string;
  primary: string;
  accent: string;
  textPrimary: string;
  textMuted: string;
  frameBorder: string;
}

export interface ThemeTypography {
  displayFont: string;
  serifFont: string;
  monoFont: string;
  mastheadTitle: string;
  mastheadSubtitle: string;
  footerCaption: string;
}

export interface ThemeAssetSlotSpec {
  key: string;
  category: AssetCategory;
  label: string;
  description: string;
  recommendedType: string;
  searchQuery?: string;
  preferredFileTitle?: string;
  sourceProvider?: 'wikimedia' | 'anilist';
  characterSearchName?: string;
}

export interface AcquiredAssetRecord {
  themeId: ThemeId | 'samples';
  slotKey: string;
  category: AssetCategory;
  status: 'ready' | 'missing';
  localUrl?: string;
  sourceUrl?: string;
  sourceName?: string;
  title?: string;
  author?: string;
  license?: string;
  licenseUrl?: string;
  width?: number;
  height?: number;
  mimeType?: string;
  hasTransparentBg: boolean;
  bgRemovalStatus: 'not-needed' | 'processed' | 'original-retained' | 'not-configured';
  acquiredAt?: number;
  error?: string;
}

export interface AssetManifest {
  updatedAt: number;
  bgRemovalConfigured: boolean;
  assets: Record<string, AcquiredAssetRecord>; // key: `${themeId}:${slotKey}`
}

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  collectionName: string;
  category: ThemeCategory;
  tagline: string;
  supportedCounts: PhotoCount[];
  supportedFormats: OutputFormat[];
  palette: ThemePalette;
  typography: ThemeTypography;
  backgroundStyle:
    | 'racing-carbon'
    | 'silver-telemetry'
    | 'papaya-grid'
    | 'navy-circuit'
    | 'grimoire-parchment'
    | 'airmail-pastel'
    | 'vinyl-velvet'
    | 'halftone-split'
    | 'classic-strip'
    | 'polaroid-stock'
    | 'film-35mm'
    | 'minimal-swiss'
    | 'kraft-scrapbook'
    | 'romantic-blush'
    | 'retro-zine';
  defaultWindowMask: PhotoWindowMask;
  mixedMasks?: PhotoWindowMask[];
  motifs: string[];
  songOrChapterTags: string[];
  assetSlots: ThemeAssetSlotSpec[];
  layerOrder: [
    'background',
    'decorative-vectors',
    'authentic-cutouts',
    'typography',
    'photo-windows',
    'foreground-overlays',
  ];
}

export interface ComputedComposition {
  theme: ThemeDefinition;
  photoCount: PhotoCount;
  outputFormat: OutputFormat;
  formatSpec: OutputFormatSpec;
  canvasWidth: number;
  canvasHeight: number;
  headerZone: { x: number; y: number; width: number; height: number };
  footerZone: { x: number; y: number; width: number; height: number };
  windows: PhotoWindowSpec[];
  cutoutZone?: { x: number; y: number; width: number; height: number };
  hasDualStripLayout: boolean;
}

export interface F1TeamLineupConfig {
  ferrari: {
    teamName: string;
    driver1Name: string;
    driver1Number: string;
    driver2Name: string;
    driver2Number: string;
    circuitLabel: string;
  };
  mercedes: {
    teamName: string;
    driver1Name: string;
    driver1Number: string;
    driver2Name: string;
    driver2Number: string;
    circuitLabel: string;
  };
  mclaren: {
    teamName: string;
    driver1Name: string;
    driver1Number: string;
    driver2Name: string;
    driver2Number: string;
    circuitLabel: string;
  };
  redbull: {
    teamName: string;
    driver1Name: string;
    driver1Number: string;
    driver2Name: string;
    driver2Number: string;
    circuitLabel: string;
  };
}

export type ThemeAssetMap = Record<string, string>; // key: `${themeId}:${slotKey}`, value: dataUrl or local /assets/... url

export interface SavedSession {
  id: string;
  createdAt: number;
  photoCount: PhotoCount;
  themeId: ThemeId;
  outputFormat: OutputFormat;
  previewThumbnailUrl: string;
  photos: CapturedPhoto[];
}

export interface AppSettings {
  defaultCameraFacing: CameraFacing;
  defaultCameraQuality: CameraQuality;
  mirrorFrontCamera: boolean;
  countdownAudio: boolean;
  autoStartCountdown: boolean;
  defaultOutputFormat: OutputFormat;
  lowMemorySafeMode: boolean;
  jpgQuality: number; // 0.85..0.98
  saveSessionsLocally: boolean;
}
