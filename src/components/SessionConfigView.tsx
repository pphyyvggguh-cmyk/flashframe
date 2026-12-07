import { ArrowRight, Camera, Clock, Film, Palette, SlidersHorizontal, Smartphone, Zap } from 'lucide-react';
import { useState } from 'react';
import { OUTPUT_FORMAT_LIST, OUTPUT_FORMATS } from '../engine/formats';
import { THEME_LIBRARY } from '../engine/themeLibrary';
import type {
  AcquiredAssetRecord,
  CameraFacing,
  CameraQuality,
  CapturedPhoto,
  CountdownSeconds,
  F1TeamLineupConfig,
  OutputFormat,
  PhotoCount,
  SessionConfig,
  ThemeAssetMap,
  ThemeCategory,
  ThemeId,
} from '../types/photobooth';
import { CompositionCanvas } from './CompositionCanvas';

interface SessionConfigViewProps {
  config: SessionConfig;
  assets: ThemeAssetMap;
  assetRecords?: Record<string, AcquiredAssetRecord>;
  samplePhotos: CapturedPhoto[];
  lineups: F1TeamLineupConfig;
  onChange: (next: SessionConfig) => void;
  onLaunchBooth: () => void;
}

const PHOTO_COUNTS: PhotoCount[] = [2, 3, 4, 6, 8];
const COUNTDOWNS: { value: CountdownSeconds; label: string }[] = [
  { value: 3, label: '3 sec' },
  { value: 5, label: '5 sec' },
  { value: 10, label: '10 sec' },
  { value: 0, label: 'No timer' },
];

export function SessionConfigView({
  config,
  assets,
  assetRecords,
  samplePhotos,
  lineups,
  onChange,
  onLaunchBooth,
}: SessionConfigViewProps) {
  const [themeFilter, setThemeFilter] = useState<'all' | ThemeCategory>('all');
  const formatSpec = OUTPUT_FORMATS[config.outputFormat];

  const update = <K extends keyof SessionConfig>(key: K, value: SessionConfig[K]) => {
    onChange({ ...config, [key]: value });
  };

  const selectedThemeObj =
    config.presetThemeId === 'after-capture'
      ? null
      : THEME_LIBRARY.find((t) => t.id === config.presetThemeId) || null;

  const visibleThemes =
    themeFilter === 'all'
      ? THEME_LIBRARY
      : THEME_LIBRARY.filter((t) => t.category === themeFilter);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      <div className="space-y-2">
        <p className="text-xs font-medium tracking-[0.16em] uppercase text-[#63615C]">
          Step 1 · Configure Your Session
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-[#141413]">
          Set Up Your Photobooth Shoot
        </h1>
        <p className="text-sm text-[#57544E] max-w-2xl">
          Choose your print size, photo count, countdown timer, and theme—or choose a theme after capturing. Camera opens ready to shoot automatically.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-6">
          {/* Print Frame Size */}
          <section className="bg-white rounded-xl border border-stone-200 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#141413]">A. Print Frame Size</h2>
              <span className="text-xs text-[#63615C]">Switchable later in Preview</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {OUTPUT_FORMAT_LIST.map((fmt) => {
                const active = config.outputFormat === fmt.id;
                return (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => update('outputFormat', fmt.id as OutputFormat)}
                    aria-pressed={active}
                    className={`min-h-[56px] px-3.5 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#141413] border-[#141413] text-white'
                        : 'bg-stone-50 border-stone-200 text-[#141413] hover:bg-stone-100'
                    }`}
                  >
                    <div className="text-sm font-semibold">{fmt.shortLabel}</div>
                    <div
                      className={`text-[11px] font-mono tabular-nums mt-0.5 ${
                        active ? 'text-stone-300' : 'text-[#63615C]'
                      }`}
                    >
                      {fmt.widthInches}×{fmt.heightInches} in
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Number of Photographs */}
          <section className="bg-white rounded-xl border border-stone-200 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#141413]">B. Number of Photographs</h2>
              <span className="text-xs font-mono text-[#63615C] tabular-nums">
                {config.photoCount} frames
              </span>
            </div>
            <div className="grid grid-cols-5 gap-2.5">
              {PHOTO_COUNTS.map((count) => {
                const active = config.photoCount === count;
                return (
                  <button
                    key={count}
                    type="button"
                    onClick={() => update('photoCount', count)}
                    aria-pressed={active}
                    className={`min-h-[52px] rounded-lg border text-center transition-colors cursor-pointer flex flex-col items-center justify-center ${
                      active
                        ? 'bg-[#141413] border-[#141413] text-white'
                        : 'bg-stone-50 border-stone-200 text-[#141413] hover:bg-stone-100'
                    }`}
                  >
                    <span className="text-lg font-bold tabular-nums leading-none">{count}</span>
                    <span className={`text-[11px] mt-1 ${active ? 'text-stone-300' : 'text-[#63615C]'}`}>
                      photos
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Countdown Timer & Camera Settings */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <section className="bg-white rounded-xl border border-stone-200 p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#63615C]" aria-hidden="true" />
                <h2 className="text-base font-semibold text-[#141413]">C. Countdown Timer</h2>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {COUNTDOWNS.map((opt) => {
                  const active = config.countdownSeconds === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => update('countdownSeconds', opt.value)}
                      aria-pressed={active}
                      className={`min-h-[46px] rounded-lg border text-xs sm:text-sm font-semibold tabular-nums transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#141413] border-[#141413] text-white'
                          : 'bg-stone-50 border-stone-200 text-[#141413] hover:bg-stone-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="bg-white rounded-xl border border-stone-200 p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-[#63615C]" aria-hidden="true" />
                <h2 className="text-base font-semibold text-[#141413]">Camera Lens & Quality</h2>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    { id: 'user', label: 'Front Lens' },
                    { id: 'environment', label: 'Rear Lens' },
                  ] as { id: CameraFacing; label: string }[]
                ).map((cam) => {
                  const active = config.cameraFacing === cam.id;
                  return (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => update('cameraFacing', cam.id)}
                      aria-pressed={active}
                      className={`min-h-[46px] px-3 rounded-lg border text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#141413] border-[#141413] text-white'
                          : 'bg-stone-50 border-stone-200 text-[#141413] hover:bg-stone-100'
                      }`}
                    >
                      {cam.label}
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    { id: 'high', label: 'HD Quality (1080p+)' },
                    { id: 'standard', label: 'Fast Android (720p)' },
                  ] as { id: CameraQuality; label: string }[]
                ).map((q) => {
                  const active = config.cameraQuality === q.id;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => update('cameraQuality', q.id)}
                      aria-pressed={active}
                      className={`min-h-[40px] px-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-stone-800 border-stone-800 text-white'
                          : 'bg-white border-stone-200 text-[#57544E] hover:bg-stone-50'
                      }`}
                    >
                      {q.label}
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Photobooth Theme Pre-Selection */}
          <section className="bg-white rounded-xl border border-stone-200 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Palette className="w-4 h-4 text-[#63615C]" aria-hidden="true" />
                <h2 className="text-base font-semibold text-[#141413]">D. Photobooth Theme</h2>
              </div>
              <button
                type="button"
                onClick={() => update('presetThemeId', 'after-capture')}
                aria-pressed={config.presetThemeId === 'after-capture'}
                className={`min-h-[36px] px-3 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${
                  config.presetThemeId === 'after-capture'
                    ? 'bg-[#C82820] border-[#C82820] text-white'
                    : 'bg-stone-50 border-stone-300 text-[#141413] hover:bg-stone-100'
                }`}
              >
                Choose Theme After Shoot
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'All (15)' },
                  { id: 'f1', label: 'Formula 1' },
                  { id: 'anime', label: 'Anime' },
                  { id: 'music', label: 'Music' },
                  { id: 'classic', label: 'Classic' },
                ] as { id: 'all' | ThemeCategory; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setThemeFilter(tab.id)}
                  className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
                    themeFilter === tab.id
                      ? 'bg-[#141413] text-white'
                      : 'bg-stone-100 text-[#57544E] hover:text-[#141413]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 max-h-[370px] overflow-y-auto pr-1">
              {visibleThemes.map((theme) => {
                const active = config.presetThemeId === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => update('presetThemeId', theme.id as ThemeId)}
                    aria-pressed={active}
                    className={`rounded-lg border p-2 text-left transition-all cursor-pointer flex flex-col gap-2 ${
                      active
                        ? 'border-[#C82820] ring-1 ring-[#C82820] bg-red-50/30'
                        : 'border-stone-200 bg-stone-50/60 hover:border-stone-300'
                    }`}
                  >
                    <div className="w-full h-28 bg-[#EAE6DC] rounded flex items-center justify-center p-1.5 overflow-hidden">
                      <CompositionCanvas
                        themeId={theme.id}
                        photoCount={config.photoCount}
                        outputFormat={config.outputFormat}
                        photos={samplePhotos}
                        assets={assets}
                        assetRecords={assetRecords}
                        lineups={lineups}
                        className="h-full w-full"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#141413] truncate">
                        {theme.name}
                      </div>
                      <div className="text-[10px] text-[#63615C] truncate">
                        {theme.collectionName}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Capture & Live Photo Options */}
          <section className="bg-white rounded-xl border border-stone-200 p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#63615C]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-[#141413]">E. Session Options</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="flex items-start gap-2.5 p-3.5 rounded-lg border border-stone-200 cursor-pointer hover:bg-stone-50 min-h-[44px]">
                <input
                  type="checkbox"
                  checked={config.screenFlash}
                  onChange={(e) => update('screenFlash', e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[#C82820]"
                />
                <span>
                  <span className="block text-sm font-medium text-[#141413] flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5 text-[#C82820]" aria-hidden="true" />
                    Screen Flash
                  </span>
                  <span className="block text-[11px] text-[#63615C] mt-0.5">
                    Brief bright flash on capture.
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-3.5 rounded-lg border border-stone-200 cursor-pointer hover:bg-stone-50 min-h-[44px]">
                <input
                  type="checkbox"
                  checked={config.allowIndividualRetake}
                  onChange={(e) => update('allowIndividualRetake', e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[#C82820]"
                />
                <span>
                  <span className="block text-sm font-medium text-[#141413]">
                    Single Retakes
                  </span>
                  <span className="block text-[11px] text-[#63615C] mt-0.5">
                    Re-shoot individual frames.
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-3.5 rounded-lg border border-stone-200 cursor-pointer hover:bg-stone-50 min-h-[44px]">
                <input
                  type="checkbox"
                  checked={config.livePhotoMode}
                  onChange={(e) => update('livePhotoMode', e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[#C82820]"
                />
                <span>
                  <span className="block text-sm font-medium text-[#141413] flex items-center gap-1">
                    <Film className="w-3.5 h-3.5 text-[#C82820]" aria-hidden="true" />
                    Live Photo Mode
                  </span>
                  <span className="block text-[11px] text-[#63615C] mt-0.5">
                    Records motion clips & GIFs.
                  </span>
                </span>
              </label>
            </div>
          </section>
        </div>

        {/* Session Summary Panel */}
        <aside className="lg:col-span-4 bg-white rounded-xl border border-stone-200 p-6 space-y-6 lg:sticky lg:top-20">
          <div className="space-y-1">
            <p className="text-xs font-medium tracking-[0.14em] uppercase text-[#63615C]">
              Session Summary
            </p>
            <h2 className="text-xl font-bold text-[#141413]">Ready for Booth</h2>
          </div>

          <dl className="divide-y divide-stone-100 text-sm">
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-[#57544E]">Print Format</dt>
              <dd className="font-semibold text-[#141413]">{formatSpec.shortLabel}</dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-[#57544E]">Photographs</dt>
              <dd className="font-semibold text-[#141413] tabular-nums">{config.photoCount} Frames</dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-[#57544E]">Countdown Timer</dt>
              <dd className="font-semibold text-[#141413] tabular-nums">
                {config.countdownSeconds === 0 ? 'Manual Shutter' : `${config.countdownSeconds} Seconds`}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-[#57544E]">Theme Composition</dt>
              <dd className="font-semibold text-[#141413] text-right">
                {selectedThemeObj ? selectedThemeObj.name : 'Choose After Shoot'}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-[#57544E]">Camera</dt>
              <dd className="font-semibold text-[#141413]">
                {config.cameraFacing === 'user' ? 'Front' : 'Rear'} · {config.cameraQuality === 'high' ? 'HD' : '720p'}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-[#57544E]">Live Photo</dt>
              <dd className="font-semibold text-[#141413]">{config.livePhotoMode ? 'On (Clip + GIF)' : 'Off'}</dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-[#57544E]">Screen Flash</dt>
              <dd className="font-semibold text-[#141413]">{config.screenFlash ? 'Enabled' : 'Off'}</dd>
            </div>
          </dl>

          <button
            type="button"
            onClick={onLaunchBooth}
            className="w-full min-h-[52px] px-5 py-3 rounded-xl bg-[#C82820] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#AA2019] active:scale-[0.99] transition-all cursor-pointer"
          >
            <Camera className="w-4 h-4" aria-hidden="true" />
            <span>Start Photobooth Camera</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </aside>
      </div>
    </div>
  );
}
