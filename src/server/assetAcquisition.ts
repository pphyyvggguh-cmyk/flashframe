import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SAMPLE_PORTRAIT_SLOTS, THEME_LIBRARY } from '../engine/themeLibrary';
import type {
  AcquiredAssetRecord,
  AssetManifest,
  ThemeAssetSlotSpec,
  ThemeId,
} from '../types/photobooth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..', '..');
const PUBLIC_ASSETS_ROOT = path.resolve(PROJECT_ROOT, 'public', 'assets');
const THEMES_ASSET_DIR = path.resolve(PUBLIC_ASSETS_ROOT, 'themes');
const SAMPLES_ASSET_DIR = path.resolve(PUBLIC_ASSETS_ROOT, 'samples');
const MANIFEST_PATH = path.resolve(THEMES_ASSET_DIR, 'manifest.json');

const USER_AGENT = 'FLASHFRAME-Studio/1.0 (https://flashframe.app; photobooth-asset-manager)';

const ALLOWED_DOWNLOAD_HOSTS = new Set([
  'upload.wikimedia.org',
  'thumb.wikimedia.org',
  'commons.wikimedia.org',
  's4.anilist.co',
]);

const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
};

const OPEN_LICENSE_PATTERNS = [
  /public domain/i,
  /^pd/i,
  /^cc0/i,
  /^cc[- ]by/i,
  /^gfdl/i,
  /no restrictions/i,
  /copyrighted free use/i,
  /trademark/i,
];

export function isLicenseReusable(licenseName: string | undefined): boolean {
  if (!licenseName) return false;
  if (/non[- ]commercial|\bnc\b|all rights reserved|fair use/i.test(licenseName)) {
    return false;
  }
  return OPEN_LICENSE_PATTERNS.some((rx) => rx.test(licenseName));
}

export function assertAllowedDownloadUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:') {
    throw new Error(`Blocked non-HTTPS URL: ${parsed.protocol}`);
  }
  if (!ALLOWED_DOWNLOAD_HOSTS.has(parsed.hostname)) {
    throw new Error(`Host not in allowlist: ${parsed.hostname}`);
  }
  return parsed;
}

export function resolveConfinedPath(baseDir: string, ...segments: string[]): string {
  const safeSegments = segments.map((s) => s.replace(/[^a-zA-Z0-9._-]/g, '_'));
  const resolved = path.resolve(baseDir, ...safeSegments);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Blocked unsafe asset write path');
  }
  return resolved;
}

function stripHtmlTags(raw: string | undefined): string {
  if (!raw) return '';
  return raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function detectPngTransparency(buf: Buffer): boolean {
  // Check PNG signature + IHDR color type (4=grayscale+alpha, 6=RGBA) or tRNS chunk
  if (buf.length < 30) return false;
  const isPng =
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  if (!isPng) return false;
  const colorType = buf[25];
  if (colorType === 4 || colorType === 6) return true;
  return buf.includes(Buffer.from('tRNS'));
}

function detectTransparency(buf: Buffer, mime: string): boolean {
  if (mime === 'image/svg+xml') return true;
  if (mime === 'image/png') return detectPngTransparency(buf);
  if (mime === 'image/webp') {
    return buf.includes(Buffer.from('ALPH'));
  }
  return false;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface WikimediaCandidate {
  title: string;
  downloadUrl: string;
  sourceUrl: string;
  mime: string;
  width: number;
  height: number;
  license: string;
  licenseUrl: string;
  author: string;
}

async function queryWikimediaCandidate(slot: ThemeAssetSlotSpec): Promise<WikimediaCandidate | null> {
  const queryUrl = new URL('https://commons.wikimedia.org/w/api.php');
  queryUrl.searchParams.set('action', 'query');
  queryUrl.searchParams.set('prop', 'imageinfo');
  queryUrl.searchParams.set('iiprop', 'url|size|mime|extmetadata');
  queryUrl.searchParams.set('iiurlwidth', '1400');
  queryUrl.searchParams.set('format', 'json');

  if (slot.preferredFileTitle) {
    queryUrl.searchParams.set('titles', slot.preferredFileTitle);
  } else {
    queryUrl.searchParams.set('generator', 'search');
    queryUrl.searchParams.set('gsrsearch', slot.searchQuery || slot.label);
    queryUrl.searchParams.set('gsrnamespace', '6');
    queryUrl.searchParams.set('gsrlimit', '5');
  }

  const res = await fetch(queryUrl.toString(), {
    headers: { 'User-Agent': USER_AGENT },
  });
  if (!res.ok) {
    throw new Error(`Wikimedia API responded HTTP ${res.status}`);
  }
  const text = await res.text();
  if (!text.trim().startsWith('{')) {
    throw new Error('Wikimedia API rate limited or returned non-JSON payload');
  }
  const json = JSON.parse(text) as {
    query?: {
      pages?: Record<
        string,
        {
          title?: string;
          imageinfo?: Array<{
            url?: string;
            thumburl?: string;
            descriptionurl?: string;
            mime?: string;
            width?: number;
            height?: number;
            thumbwidth?: number;
            thumbheight?: number;
            extmetadata?: {
              LicenseShortName?: { value?: string };
              LicenseUrl?: { value?: string };
              Artist?: { value?: string };
            };
          }>;
        }
      >;
    };
  };

  const pages = Object.values(json.query?.pages || {});
  for (const page of pages) {
    const info = page.imageinfo?.[0];
    if (!info || !info.url || !info.mime) continue;
    if (!ALLOWED_MIME_EXT[info.mime]) continue;

    const license = stripHtmlTags(info.extmetadata?.LicenseShortName?.value) || 'Open License';
    if (!isLicenseReusable(license)) continue;

    const origW = info.width || 0;
    const origH = info.height || 0;
    if (info.mime !== 'image/svg+xml' && Math.max(origW, origH) < 300) continue;

    // For very large raster files (>1600px) use Wikimedia's 1400px high-res print-grade image
    const useThumb =
      info.mime !== 'image/svg+xml' &&
      info.mime !== 'image/png' &&
      origW > 1600 &&
      Boolean(info.thumburl);

    const downloadUrl = useThumb && info.thumburl ? info.thumburl : info.url;
    const finalW = useThumb && info.thumbwidth ? info.thumbwidth : origW;
    const finalH = useThumb && info.thumbheight ? info.thumbheight : origH;

    return {
      title: page.title || slot.label,
      downloadUrl,
      sourceUrl: info.descriptionurl || info.url,
      mime: info.mime,
      width: finalW,
      height: finalH,
      license,
      licenseUrl: stripHtmlTags(info.extmetadata?.LicenseUrl?.value),
      author: stripHtmlTags(info.extmetadata?.Artist?.value) || 'Wikimedia Commons Contributor',
    };
  }

  // Fallback to search if preferredFileTitle yielded nothing
  if (slot.preferredFileTitle && slot.searchQuery) {
    return queryWikimediaCandidate({ ...slot, preferredFileTitle: undefined });
  }
  return null;
}

interface AniListCharacterResult {
  name: string;
  imageUrl: string;
  sourceUrl: string;
}

async function queryAniListFrierenCharacters(): Promise<Record<string, AniListCharacterResult>> {
  const query = `
    query {
      Media(search: "Sousou no Frieren", type: ANIME) {
        siteUrl
        characters(sort: ROLE, perPage: 8) {
          nodes {
            name { full }
            siteUrl
            image { large }
          }
        }
      }
    }
  `;
  const res = await fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': USER_AGENT },
    body: JSON.stringify({ query }),
  });
  if (!res.ok) {
    throw new Error(`AniList API responded HTTP ${res.status}`);
  }
  const json = (await res.json()) as {
    data?: {
      Media?: {
        siteUrl?: string;
        characters?: {
          nodes?: Array<{
            name?: { full?: string };
            siteUrl?: string;
            image?: { large?: string };
          }>;
        };
      };
    };
  };

  const out: Record<string, AniListCharacterResult> = {};
  for (const node of json.data?.Media?.characters?.nodes || []) {
    const fullName = node.name?.full?.trim();
    const imgUrl = node.image?.large;
    if (fullName && imgUrl) {
      out[fullName.toLowerCase()] = {
        name: fullName,
        imageUrl: imgUrl,
        sourceUrl: node.siteUrl || json.data?.Media?.siteUrl || 'https://anilist.co',
      };
    }
  }
  return out;
}

async function maybeRemoveBackground(
  imageBuffer: Buffer,
  filenameHint: string
): Promise<{ buffer: Buffer; mime: string; status: AcquiredAssetRecord['bgRemovalStatus'] }> {
  const apiKey = process.env.REMOVE_BG_API_KEY?.trim();
  if (!apiKey) {
    return { buffer: imageBuffer, mime: '', status: 'not-configured' };
  }

  try {
    const form = new FormData();
    form.append('image_file', new Blob([new Uint8Array(imageBuffer)]), filenameHint);
    form.append('size', 'auto');

    const res = await fetch('https://api.remove.bg/v1.0/removebg', {
      method: 'POST',
      headers: { 'X-Api-Key': apiKey },
      body: form,
    });
    if (!res.ok) {
      return { buffer: imageBuffer, mime: '', status: 'original-retained' };
    }
    const outArr = await res.arrayBuffer();
    return {
      buffer: Buffer.from(outArr),
      mime: 'image/png',
      status: 'processed',
    };
  } catch {
    return { buffer: imageBuffer, mime: '', status: 'original-retained' };
  }
}

async function downloadAndStoreAsset(options: {
  themeId: ThemeId | 'samples';
  slot: ThemeAssetSlotSpec;
  downloadUrl: string;
  sourceUrl: string;
  sourceName: string;
  title: string;
  author: string;
  license: string;
  licenseUrl?: string;
  width?: number;
  height?: number;
  expectedMime?: string;
}): Promise<AcquiredAssetRecord> {
  const parsedUrl = assertAllowedDownloadUrl(options.downloadUrl);
  const res = await fetch(parsedUrl.toString(), {
    headers: { 'User-Agent': USER_AGENT },
  });
  if (!res.ok) {
    throw new Error(`Image download failed (HTTP ${res.status})`);
  }

  const headerMime = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  let mime = ALLOWED_MIME_EXT[headerMime] ? headerMime : options.expectedMime || 'image/jpeg';
  if (!ALLOWED_MIME_EXT[mime]) {
    throw new Error(`Unsupported downloaded MIME type: ${headerMime}`);
  }

  const arrayBuf = await res.arrayBuffer();
  if (arrayBuf.byteLength > 12 * 1024 * 1024) {
    throw new Error('Asset exceeds 12 MB safety limit');
  }

  let buffer = Buffer.from(arrayBuf);
  let hasTransparentBg = detectTransparency(buffer, mime);
  let bgRemovalStatus: AcquiredAssetRecord['bgRemovalStatus'] = hasTransparentBg
    ? 'not-needed'
    : 'not-configured';

  // Run optional background removal for subject/prop photos (never on full sample portraits)
  if (
    !hasTransparentBg &&
    options.themeId !== 'samples' &&
    options.slot.category !== 'background' &&
    mime !== 'image/svg+xml'
  ) {
    const bgRes = await maybeRemoveBackground(buffer, `${options.slot.key}.${ALLOWED_MIME_EXT[mime]}`);
    bgRemovalStatus = bgRes.status;
    if (bgRes.status === 'processed' && bgRes.mime === 'image/png') {
      buffer = Buffer.from(bgRes.buffer);
      mime = 'image/png';
      hasTransparentBg = true;
    }
  }

  const ext = ALLOWED_MIME_EXT[mime] || 'jpg';
  const targetDir = options.themeId === 'samples' ? SAMPLES_ASSET_DIR : path.resolve(THEMES_ASSET_DIR, options.themeId);
  await fs.mkdir(targetDir, { recursive: true });

  const fileName = `${options.slot.key}.${ext}`;
  const targetPath = resolveConfinedPath(targetDir, fileName);
  await fs.writeFile(targetPath, buffer);

  const localUrl =
    options.themeId === 'samples'
      ? `/assets/samples/${fileName}`
      : `/assets/themes/${options.themeId}/${fileName}`;

  return {
    themeId: options.themeId,
    slotKey: options.slot.key,
    category: options.slot.category,
    status: 'ready',
    localUrl,
    sourceUrl: options.sourceUrl,
    sourceName: options.sourceName,
    title: options.title,
    author: options.author,
    license: options.license,
    licenseUrl: options.licenseUrl,
    width: options.width,
    height: options.height,
    mimeType: mime,
    hasTransparentBg,
    bgRemovalStatus,
    acquiredAt: Date.now(),
  };
}

export async function readAssetManifest(): Promise<AssetManifest> {
  const bgRemovalConfigured = Boolean(process.env.REMOVE_BG_API_KEY?.trim());
  try {
    const raw = await fs.readFile(MANIFEST_PATH, 'utf8');
    const parsed = JSON.parse(raw) as AssetManifest;
    return {
      updatedAt: parsed.updatedAt || Date.now(),
      bgRemovalConfigured,
      assets: parsed.assets || {},
    };
  } catch {
    return {
      updatedAt: 0,
      bgRemovalConfigured,
      assets: {},
    };
  }
}

async function writeAssetManifest(manifest: AssetManifest): Promise<void> {
  await fs.mkdir(THEMES_ASSET_DIR, { recursive: true });
  await fs.writeFile(MANIFEST_PATH, JSON.stringify(manifest, null, 2), 'utf8');
}

export async function acquireAssetsForThemes(options?: {
  themeId?: ThemeId | 'samples' | 'all';
  forceRefresh?: boolean;
}): Promise<AssetManifest> {
  const target = options?.themeId || 'all';
  const forceRefresh = Boolean(options?.forceRefresh);
  const manifest = await readAssetManifest();

  let aniListCache: Record<string, AniListCharacterResult> | null = null;

  const jobs: Array<{ themeId: ThemeId | 'samples'; slot: ThemeAssetSlotSpec }> = [];

  if (target === 'all' || target === 'samples') {
    for (const slot of SAMPLE_PORTRAIT_SLOTS) {
      jobs.push({ themeId: 'samples', slot });
    }
  }

  for (const theme of THEME_LIBRARY) {
    if (target === 'all' || target === theme.id) {
      for (const slot of theme.assetSlots) {
        jobs.push({ themeId: theme.id, slot });
      }
    }
  }

  for (const job of jobs) {
    const mapKey = `${job.themeId}:${job.slot.key}`;
    const existing = manifest.assets[mapKey];
    if (!forceRefresh && existing?.status === 'ready' && existing.localUrl) {
      // Verify file still exists on disk
      const rel = existing.localUrl.replace(/^\/assets\//, '');
      const diskPath = path.resolve(PUBLIC_ASSETS_ROOT, rel);
      try {
        await fs.access(diskPath);
        continue;
      } catch {
        // Re-acquire missing cached file
      }
    }

    try {
      if (job.slot.sourceProvider === 'anilist') {
        if (!aniListCache) {
          aniListCache = await queryAniListFrierenCharacters();
        }
        const lookupKey = (job.slot.characterSearchName || job.slot.key).toLowerCase();
        const foundChar = aniListCache[lookupKey];
        if (!foundChar) {
          manifest.assets[mapKey] = {
            themeId: job.themeId,
            slotKey: job.slot.key,
            category: job.slot.category,
            status: 'missing',
            hasTransparentBg: false,
            bgRemovalStatus: 'not-configured',
            error: `Character artwork not found for ${job.slot.label}`,
          };
          continue;
        }
        const mime = foundChar.imageUrl.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';
        const record = await downloadAndStoreAsset({
          themeId: job.themeId,
          slot: job.slot,
          downloadUrl: foundChar.imageUrl,
          sourceUrl: foundChar.sourceUrl,
          sourceName: 'AniList Official Character Catalog',
          title: `${foundChar.name} — Frieren: Beyond Journey's End`,
          author: 'Kanehito Yamada / Tsukasa Abe / Madhouse',
          license: 'Editorial Character Reference',
          expectedMime: mime,
        });
        manifest.assets[mapKey] = record;
      } else {
        await sleep(300);
        const candidate = await queryWikimediaCandidate(job.slot);
        if (!candidate) {
          manifest.assets[mapKey] = {
            themeId: job.themeId,
            slotKey: job.slot.key,
            category: job.slot.category,
            status: 'missing',
            hasTransparentBg: false,
            bgRemovalStatus: 'not-configured',
            error: 'No reusable open-licensed asset matched this query.',
          };
          continue;
        }
        const record = await downloadAndStoreAsset({
          themeId: job.themeId,
          slot: job.slot,
          downloadUrl: candidate.downloadUrl,
          sourceUrl: candidate.sourceUrl,
          sourceName: 'Wikimedia Commons',
          title: candidate.title,
          author: candidate.author,
          license: candidate.license,
          licenseUrl: candidate.licenseUrl,
          width: candidate.width,
          height: candidate.height,
          expectedMime: candidate.mime,
        });
        manifest.assets[mapKey] = record;
      }
    } catch (err) {
      manifest.assets[mapKey] = {
        themeId: job.themeId,
        slotKey: job.slot.key,
        category: job.slot.category,
        status: 'missing',
        hasTransparentBg: false,
        bgRemovalStatus: 'not-configured',
        error: err instanceof Error ? err.message : 'Asset acquisition failed',
      };
    }
  }

  manifest.updatedAt = Date.now();
  manifest.bgRemovalConfigured = Boolean(process.env.REMOVE_BG_API_KEY?.trim());
  await writeAssetManifest(manifest);
  return manifest;
}
