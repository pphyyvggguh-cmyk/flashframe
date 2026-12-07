import { ArrowRight, Camera, Download, Layers, Trash2 } from 'lucide-react';
import { OUTPUT_FORMATS } from '../engine/formats';
import { getThemeById, THEME_LIBRARY } from '../engine/themeLibrary';
import type {
  AcquiredAssetRecord,
  CapturedPhoto,
  F1TeamLineupConfig,
  SavedSession,
  ThemeAssetMap,
  ThemeId,
} from '../types/photobooth';
import { CompositionCanvas } from './CompositionCanvas';

interface HomeViewProps {
  recentSessions: SavedSession[];
  assets: ThemeAssetMap;
  assetRecords?: Record<string, AcquiredAssetRecord>;
  samplePhotos: CapturedPhoto[];
  lineups: F1TeamLineupConfig;
  onStartPhotobooth: () => void;
  onBrowseThemes: () => void;
  onSelectFeaturedTheme: (themeId: ThemeId) => void;
  onOpenSavedSession: (session: SavedSession) => void;
  onDeleteSavedSession: (id: string) => void;
}

const FEATURED_SHOWCASE: { themeId: ThemeId; count: 3 | 4 | 6; format: '2x6' | '4R' }[] = [
  { themeId: 'ferrari', count: 6, format: '4R' },
  { themeId: 'frieren', count: 4, format: '4R' },
  { themeId: 'bruno-mars', count: 3, format: '2x6' },
];

export function HomeView({
  recentSessions,
  assets,
  assetRecords,
  samplePhotos,
  lineups,
  onStartPhotobooth,
  onBrowseThemes,
  onSelectFeaturedTheme,
  onOpenSavedSession,
  onDeleteSavedSession,
}: HomeViewProps) {
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-16">
      {/* Split-Screen Editorial Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
          <p className="text-xs font-medium tracking-[0.18em] uppercase text-[#63615C]">
            Digital Photobooth Studio
          </p>
          <h1
            className="text-4xl sm:text-5xl font-bold tracking-tight text-[#141413] leading-[1.08]"
            style={{ textWrap: 'balance' }}
          >
            Capture. Create. Keep Forever.
          </h1>
          <p className="text-base text-[#4A4843] leading-relaxed max-w-xl">
            Step into a studio photobooth directly from your phone or desktop. Choose your photo count and countdown, capture your sequence, and let FLASHFRAME automatically compose your shots into print-ready Formula 1, anime, and music editions.
          </p>
          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button
              type="button"
              onClick={onStartPhotobooth}
              className="inline-flex items-center justify-center gap-2.5 min-h-[48px] px-6 py-3 rounded-lg bg-[#C82820] text-white font-semibold text-sm hover:bg-[#AA2019] active:scale-[0.99] transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Camera className="w-4 h-4" aria-hidden="true" />
              <span>Start Photobooth</span>
            </button>
            <button
              type="button"
              onClick={onBrowseThemes}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-lg border border-stone-300 bg-white text-[#141413] font-medium text-sm hover:bg-stone-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Explore Themes</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <div className="pt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#63615C]">
            <span>2 to 8 Photos</span>
            <span aria-hidden="true">·</span>
            <span>2×6 Strip to A4 Poster</span>
            <span aria-hidden="true">·</span>
            <span>300 DPI Print PDF</span>
            <span aria-hidden="true">·</span>
            <span>Direct Email Delivery</span>
          </div>
        </div>

        {/* Hero Visual Showcase with Finished Print Templates */}
        <div className="lg:col-span-6 bg-[#ECE8DF] rounded-2xl p-5 sm:p-8 flex items-center justify-center gap-4 sm:gap-6 border border-stone-200/80 min-h-[260px] sm:min-h-[360px]">
          <div className="w-[54%] sm:w-[46%] max-w-[230px] shadow-lg rounded-sm overflow-hidden bg-white">
            <CompositionCanvas
              themeId="ferrari"
              photoCount={6}
              outputFormat="4R"
              photos={samplePhotos}
              assets={assets}
              assetRecords={assetRecords}
              lineups={lineups}
            />
          </div>
          <div className="w-[28%] sm:w-[24%] max-w-[125px] shadow-lg rounded-sm overflow-hidden bg-white -translate-y-2">
            <CompositionCanvas
              themeId="bruno-mars"
              photoCount={3}
              outputFormat="2x6"
              photos={samplePhotos}
              assets={assets}
              assetRecords={assetRecords}
              lineups={lineups}
            />
          </div>
          <div className="w-[40%] max-w-[200px] hidden sm:block shadow-lg rounded-sm overflow-hidden bg-white translate-y-2">
            <CompositionCanvas
              themeId="frieren"
              photoCount={4}
              outputFormat="4R"
              photos={samplePhotos}
              assets={assets}
              assetRecords={assetRecords}
              lineups={lineups}
            />
          </div>
        </div>
      </section>

      {/* 3-Step Workflow Summary */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6 border-y border-stone-200 py-8">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-[#63615C]">
            <span>01</span>
            <span aria-hidden="true">·</span>
            <span>Session & Capture</span>
          </div>
          <h2 className="text-lg font-semibold text-[#141413]">Sequential Studio Camera</h2>
          <p className="text-sm text-[#57544E] leading-relaxed">
            Pick 2, 3, 4, 6, or 8 shots with a 3s, 5s, or 10s countdown, front or rear lens, screen flash, and individual frame retakes.
          </p>
        </div>
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-[#63615C]">
            <span>02</span>
            <span aria-hidden="true">·</span>
            <span>Automatic Composition</span>
          </div>
          <h2 className="text-lg font-semibold text-[#141413]">Zero Manual Collage Work</h2>
          <p className="text-sm text-[#57544E] leading-relaxed">
            Every theme adapts natively to your captured photo count—automatically framing real team, character, and editorial assets around your portraits.
          </p>
        </div>
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-[#63615C]">
            <span>03</span>
            <span aria-hidden="true">·</span>
            <span>Print & Delivery</span>
          </div>
          <h2 className="text-lg font-semibold text-[#141413]">300 DPI Export & Email</h2>
          <p className="text-sm text-[#57544E] leading-relaxed">
            Export crisp PNG, JPG, or exact-dimension print PDFs (2×6, 3R, 4R, 5R, Square, A4), or send directly via email.
          </p>
        </div>
      </section>

      {/* Featured Themes */}
      <section className="space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-[#141413]">Featured Collections</h2>
            <p className="text-sm text-[#57544E] mt-1">
              {THEME_LIBRARY.length} curated themes across Formula 1, Anime, Music, and Classic Studio—automatically composed for 2, 3, 4, 6, or 8 shots.
            </p>
          </div>
          <button
            type="button"
            onClick={onBrowseThemes}
            className="text-sm font-medium text-[#C82820] hover:underline whitespace-nowrap shrink-0 min-h-[44px] px-2 cursor-pointer"
          >
            View all {THEME_LIBRARY.length} themes
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          {FEATURED_SHOWCASE.map((item) => {
            const theme = getThemeById(item.themeId);
            return (
              <div
                key={item.themeId}
                className="bg-white rounded-xl border border-stone-200 p-4 flex flex-col justify-between gap-4 hover:border-stone-300 transition-colors"
              >
                <div className="bg-[#F2EFE8] rounded-lg p-5 flex items-center justify-center h-64">
                  <CompositionCanvas
                    themeId={item.themeId}
                    photoCount={item.count}
                    outputFormat={item.format}
                    photos={samplePhotos}
                    assets={assets}
                    assetRecords={assetRecords}
                    lineups={lineups}
                    className="h-full w-full"
                  />
                </div>
                <div className="space-y-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[#63615C]">
                      <span>{theme.collectionName}</span>
                      <span aria-hidden="true">·</span>
                      <span>2–8 Photos</span>
                    </div>
                    <h3 className="text-base font-semibold text-[#141413] mt-0.5">{theme.name}</h3>
                    <p className="text-xs text-[#57544E] mt-1 line-clamp-2">{theme.tagline}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectFeaturedTheme(item.themeId)}
                    className="w-full min-h-[44px] px-4 py-2 rounded-lg bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 transition-colors cursor-pointer"
                  >
                    Start with {theme.name}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Recently Created Sessions */}
      <section className="space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-[#141413]">Recent Sessions</h2>
            <p className="text-sm text-[#57544E] mt-1">
              Saved locally on your device for instant re-export or re-cropping.
            </p>
          </div>
        </div>

        {recentSessions.length === 0 ? (
          <div className="bg-white rounded-xl border border-stone-200 p-8 text-center space-y-3">
            <Layers className="w-7 h-7 text-stone-400 mx-auto" aria-hidden="true" />
            <h3 className="text-base font-semibold text-[#141413]">No saved sessions yet</h3>
            <p className="text-sm text-[#57544E] max-w-md mx-auto">
              Complete a photobooth session and save your composition to revisit, re-export in 300 DPI PDF, or email it anytime.
            </p>
            <div className="pt-1">
              <button
                type="button"
                onClick={onStartPhotobooth}
                className="min-h-[44px] px-5 py-2 rounded-lg bg-[#141413] text-white text-xs font-semibold hover:bg-stone-800 transition-colors cursor-pointer"
              >
                Create First Session
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {recentSessions.map((session) => {
              const theme = getThemeById(session.themeId);
              const fmt = OUTPUT_FORMATS[session.outputFormat];
              return (
                <div
                  key={session.id}
                  className="bg-white rounded-xl border border-stone-200 p-4 flex flex-col gap-4"
                >
                  <div className="bg-[#F2EFE8] rounded-lg h-52 p-3 flex items-center justify-center overflow-hidden">
                    <img
                      src={session.previewThumbnailUrl}
                      alt={`${theme.name} session preview`}
                      className="max-h-full max-w-full object-contain rounded-sm shadow-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs text-[#63615C] tabular-nums">
                      <span>{session.photoCount} Photos</span>
                      <span aria-hidden="true">·</span>
                      <span>{fmt.shortLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{new Date(session.createdAt).toLocaleDateString()}</span>
                    </div>
                    <h3 className="text-base font-semibold text-[#141413]">{theme.name}</h3>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onOpenSavedSession(session)}
                      className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#141413] text-white text-xs font-semibold hover:bg-stone-800 transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Open & Export</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSavedSession(session.id)}
                      aria-label={`Delete saved ${theme.name} session`}
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-stone-200 text-stone-600 hover:text-red-700 hover:border-red-200 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
