import { Eye, Heart, ImagePlus, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { OUTPUT_FORMAT_LIST, OUTPUT_FORMATS } from '../engine/formats';
import { getCompatibleThemes } from '../engine/themeLibrary';
import type {
  AcquiredAssetRecord,
  CapturedPhoto,
  F1TeamLineupConfig,
  OutputFormat,
  PhotoCount,
  ThemeAssetMap,
  ThemeCategory,
  ThemeDefinition,
  ThemeId,
} from '../types/photobooth';
import { CompositionCanvas } from './CompositionCanvas';

interface ThemesViewProps {
  photoCount: PhotoCount;
  outputFormat: OutputFormat;
  selectedThemeId: ThemeId;
  photos: CapturedPhoto[];
  samplePhotos: CapturedPhoto[];
  assets: ThemeAssetMap;
  assetRecords?: Record<string, AcquiredAssetRecord>;
  lineups: F1TeamLineupConfig;
  favorites: ThemeId[];
  onToggleFavorite: (id: ThemeId) => void;
  onChangeFormat: (format: OutputFormat) => void;
  onSelectTheme: (id: ThemeId) => void;
  onOpenAssetManager: () => void;
}

type FilterTab = 'all' | ThemeCategory | 'favorites';

function getCategoryCardAccent(category: ThemeCategory): {
  stageBg: string;
  badgeClass: string;
  label: string;
} {
  if (category === 'f1') {
    return {
      stageBg: 'bg-[#17191F]',
      badgeClass: 'text-[#C82820]',
      label: 'Motorsport Paddock',
    };
  }
  if (category === 'anime') {
    return {
      stageBg: 'bg-[#EBE4D6]',
      badgeClass: 'text-[#426F94]',
      label: 'Fantasy Photobook',
    };
  }
  if (category === 'classic') {
    return {
      stageBg: 'bg-[#E9E6DF]',
      badgeClass: 'text-[#373530]',
      label: 'Classic Studio',
    };
  }
  return {
    stageBg: 'bg-[#EFECE6]',
    badgeClass: 'text-[#6D2832]',
    label: 'Editorial Scrapbook',
  };
}

export function ThemesView({
  photoCount,
  outputFormat,
  selectedThemeId,
  photos,
  samplePhotos,
  assets,
  assetRecords,
  lineups,
  favorites,
  onToggleFavorite,
  onChangeFormat,
  onSelectTheme,
  onOpenAssetManager,
}: ThemesViewProps) {
  const [filter, setFilter] = useState<FilterTab>('all');
  const [cleanFrameMode, setCleanFrameMode] = useState(false);
  const [lightboxTheme, setLightboxTheme] = useState<ThemeDefinition | null>(null);

  useEffect(() => {
    if (!lightboxTheme) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxTheme(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxTheme]);

  const compatibleThemes = getCompatibleThemes(photoCount);
  const hasUserPhotos = photos.length > 0;
  const activePreviewPhotos = cleanFrameMode
    ? []
    : hasUserPhotos
      ? photos
      : samplePhotos;

  const filtered = compatibleThemes.filter((theme) => {
    if (filter === 'all') return true;
    if (filter === 'favorites') return favorites.includes(theme.id);
    return theme.category === filter;
  });

  const tabs: { id: FilterTab; label: string }[] = [
    { id: 'all', label: 'All Themes' },
    { id: 'f1', label: 'Formula 1' },
    { id: 'anime', label: 'Anime' },
    { id: 'music', label: 'Music' },
    { id: 'classic', label: 'Classic' },
    { id: 'favorites', label: 'Favorites' },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8 space-y-7">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2">
          <p className="text-xs font-medium tracking-[0.16em] uppercase text-[#63615C]">
            Step 3 · Select Visual Theme
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-[#141413]">
            {photoCount}-Photo Studio Editions
          </h1>
          <p className="text-sm text-[#57544E]">
            Complete photobooth print compositions with genuine team, character, and artist imagery tailored to {photoCount} shots.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
          {!hasUserPhotos && (
            <div
              className="inline-flex items-center p-1 rounded-lg bg-stone-200/80 border border-stone-300/60"
              role="group"
              aria-label="Gallery preview mode"
            >
              <button
                type="button"
                onClick={() => setCleanFrameMode(false)}
                aria-pressed={!cleanFrameMode}
                className={`min-h-[36px] px-3 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  !cleanFrameMode
                    ? 'bg-white text-[#141413] shadow-sm'
                    : 'text-[#57544E] hover:text-[#141413]'
                }`}
              >
                Sample Preview
              </button>
              <button
                type="button"
                onClick={() => setCleanFrameMode(true)}
                aria-pressed={cleanFrameMode}
                className={`min-h-[36px] px-3 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  cleanFrameMode
                    ? 'bg-white text-[#141413] shadow-sm'
                    : 'text-[#57544E] hover:text-[#141413]'
                }`}
              >
                Clean Frame
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onOpenAssetManager}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-stone-300 bg-white text-xs font-semibold text-[#141413] hover:bg-stone-50 cursor-pointer whitespace-nowrap"
          >
            <ImagePlus className="w-4 h-4" aria-hidden="true" />
            <span>Asset Status</span>
          </button>
        </div>
      </div>

      {/* Category Filter + Format Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-stone-200/70 rounded-xl w-fit">
          {tabs.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                aria-pressed={active}
                className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-white text-[#141413] shadow-sm'
                    : 'text-[#57544E] hover:text-[#141413]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-[#57544E] whitespace-nowrap">Print size:</span>
          <select
            aria-label="Preview print format"
            value={outputFormat}
            onChange={(e) => onChangeFormat(e.target.value as OutputFormat)}
            className="min-h-[40px] px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-semibold text-[#141413] cursor-pointer"
          >
            {OUTPUT_FORMAT_LIST.map((fmt) => (
              <option key={fmt.id} value={fmt.id}>
                {fmt.shortLabel} ({fmt.dimensionsLabel})
              </option>
            ))}
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-xl border border-stone-200 p-10 text-center space-y-2">
          <Sparkles className="w-6 h-6 text-stone-400 mx-auto" aria-hidden="true" />
          <h2 className="text-base font-semibold text-[#141413]">No themes in this filter</h2>
          <p className="text-sm text-[#57544E]">
            Mark themes with a heart icon to save them to your Favorites list.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((theme) => {
            const isFav = favorites.includes(theme.id);
            const isSelected = selectedThemeId === theme.id;
            const readyAssetsCount = theme.assetSlots.filter((slot) =>
              Boolean(assets[`${theme.id}:${slot.key}`])
            ).length;
            const catStyle = getCategoryCardAccent(theme.category);

            return (
              <div
                key={theme.id}
                className={`bg-white rounded-xl border p-4 flex flex-col justify-between gap-4 transition-colors ${
                  isSelected
                    ? 'border-[#C82820] ring-1 ring-[#C82820]'
                    : 'border-stone-200 hover:border-stone-300'
                }`}
              >
                <div
                  className={`relative ${catStyle.stageBg} rounded-lg p-4 h-76 flex items-center justify-center overflow-hidden`}
                >
                  <CompositionCanvas
                    themeId={theme.id}
                    photoCount={photoCount}
                    outputFormat={outputFormat}
                    photos={activePreviewPhotos}
                    assets={assets}
                    assetRecords={assetRecords}
                    lineups={lineups}
                    className="h-full w-full"
                  />
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(theme.id)}
                    aria-label={isFav ? `Remove ${theme.name} from favorites` : `Favorite ${theme.name}`}
                    className="absolute top-2.5 right-2.5 min-h-[40px] min-w-[40px] rounded-full bg-white/95 border border-stone-200 flex items-center justify-center text-[#141413] hover:bg-white cursor-pointer shadow-sm"
                  >
                    <Heart
                      className={`w-4 h-4 ${isFav ? 'fill-[#C82820] text-[#C82820]' : 'text-stone-500'}`}
                      aria-hidden="true"
                    />
                  </button>
                </div>

                <div className="space-y-3">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className={`font-semibold ${catStyle.badgeClass}`}>{catStyle.label}</span>
                      <span className="text-[#63615C] tabular-nums">
                        {readyAssetsCount}/{theme.assetSlots.length} real assets
                      </span>
                    </div>
                    <h2 className="text-lg font-semibold text-[#141413]">{theme.name}</h2>
                    <p className="text-xs text-[#57544E] line-clamp-2">{theme.tagline}</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setLightboxTheme(theme)}
                      aria-label={`Preview ${theme.name}`}
                      className="min-h-[44px] px-3.5 py-2 rounded-lg border border-stone-300 bg-white text-xs font-semibold text-[#141413] hover:bg-stone-50 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Preview</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectTheme(theme.id)}
                      aria-label={`Use ${theme.name}`}
                      className={`flex-1 min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        isSelected
                          ? 'bg-[#C82820] text-white hover:bg-[#AA2019]'
                          : 'bg-[#141413] text-white hover:bg-stone-800'
                      }`}
                    >
                      Use This Theme
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full-Resolution Template Preview Lightbox */}
      {lightboxTheme && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`${lightboxTheme.name} full preview`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightboxTheme(null);
          }}
        >
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-stone-200 p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#63615C]">
                  {lightboxTheme.collectionName} · {OUTPUT_FORMATS[outputFormat].label}
                </p>
                <h2 className="text-2xl font-bold text-[#141413]">{lightboxTheme.name}</h2>
              </div>
              <button
                type="button"
                onClick={() => setLightboxTheme(null)}
                aria-label="Close theme preview"
                className="min-h-[44px] min-w-[44px] rounded-lg border border-stone-200 flex items-center justify-center text-[#141413] hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
              <div className="md:col-span-7 bg-[#E8E4DA] rounded-xl p-4 sm:p-6 flex items-center justify-center min-h-[380px]">
                <div className="w-full h-[460px] flex items-center justify-center">
                  <CompositionCanvas
                    themeId={lightboxTheme.id}
                    photoCount={photoCount}
                    outputFormat={outputFormat}
                    photos={activePreviewPhotos}
                    assets={assets}
                    assetRecords={assetRecords}
                    lineups={lineups}
                    className="h-full w-full"
                  />
                </div>
              </div>

              <div className="md:col-span-5 space-y-4">
                <p className="text-sm text-[#4A4843] leading-relaxed">{lightboxTheme.tagline}</p>

                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-[#141413]">Test Print Format</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {OUTPUT_FORMAT_LIST.map((fmt) => (
                      <button
                        key={fmt.id}
                        type="button"
                        onClick={() => onChangeFormat(fmt.id)}
                        className={`min-h-[38px] px-2 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                          outputFormat === fmt.id
                            ? 'bg-[#141413] border-[#141413] text-white'
                            : 'bg-stone-50 border-stone-200 text-[#141413] hover:bg-stone-100'
                        }`}
                      >
                        {fmt.shortLabel}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 border-t border-stone-200 pt-3">
                  <span className="block text-xs font-semibold text-[#141413]">
                    {lightboxTheme.assetSlots.length > 0
                      ? 'Real Theme Assets Included'
                      : 'Print Architecture'}
                  </span>
                  {lightboxTheme.assetSlots.length > 0 ? (
                    <ul className="space-y-1.5 text-xs text-[#57544E]">
                      {lightboxTheme.assetSlots.map((slot) => {
                        const key = `${lightboxTheme.id}:${slot.key}`;
                        const rec = assetRecords?.[key];
                        const ready = Boolean(assets[key]);
                        return (
                          <li key={slot.key} className="flex items-center justify-between gap-2">
                            <span className="truncate">{slot.label}</span>
                            <span className="text-[11px] font-mono shrink-0 text-[#63615C]">
                              {ready ? rec?.license || 'Ready' : 'Missing'}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="text-xs text-[#57544E]">
                      Pure typographic archival layout — zero external cutouts required.
                    </p>
                  )}
                </div>

                <div className="pt-2 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const id = lightboxTheme.id;
                      setLightboxTheme(null);
                      onSelectTheme(id);
                    }}
                    className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#C82820] text-white text-sm font-semibold hover:bg-[#AA2019] cursor-pointer"
                  >
                    Use This Theme ({photoCount} Photos)
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
