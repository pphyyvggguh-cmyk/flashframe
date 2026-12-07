import { RefreshCw, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { OUTPUT_FORMAT_LIST } from '../engine/formats';
import { DEFAULT_F1_LINEUPS, THEME_LIBRARY } from '../engine/themeLibrary';
import type {
  AppSettings,
  AssetCategory,
  AssetManifest,
  CameraQuality,
  F1TeamLineupConfig,
  OutputFormat,
  ThemeAssetMap,
  ThemeId,
} from '../types/photobooth';

interface SettingsViewProps {
  settings: AppSettings;
  lineups: F1TeamLineupConfig;
  assets: ThemeAssetMap;
  assetManifest: AssetManifest | null;
  acquiringTheme: string | null;
  savedSessionCount: number;
  onUpdateSettings: (next: AppSettings) => void;
  onUpdateLineups: (next: F1TeamLineupConfig) => void;
  onAcquireAssets: (themeId?: ThemeId | 'samples' | 'all', forceRefresh?: boolean) => Promise<AssetManifest | null>;
  onClearSessions: () => Promise<void>;
}

const CATEGORY_LABELS: Record<AssetCategory, string> = {
  logo: 'Logo',
  car: 'F1 Car',
  driver: 'Driver',
  artist: 'Artist',
  character: 'Character',
  sticker: 'Prop / Sticker',
  background: 'Background',
  sample: 'Sample Portrait',
};

export function SettingsView({
  settings,
  lineups,
  assets,
  assetManifest,
  acquiringTheme,
  savedSessionCount,
  onUpdateSettings,
  onUpdateLineups,
  onAcquireAssets,
  onClearSessions,
}: SettingsViewProps) {
  const [clearing, setClearing] = useState(false);
  const [assetStatusMsg, setAssetStatusMsg] = useState<string | null>(null);
  const [activeAssetTheme, setActiveAssetTheme] = useState<'all' | ThemeId>('all');

  const updateSetting = <K extends keyof AppSettings>(key: K, val: AppSettings[K]) => {
    onUpdateSettings({ ...settings, [key]: val });
  };

  async function handleRunAcquire(target: ThemeId | 'all', forceRefresh = false) {
    setAssetStatusMsg(null);
    const updated = await onAcquireAssets(target, forceRefresh);
    if (!updated) {
      setAssetStatusMsg('Could not reach the automatic asset discovery service. Please try again.');
      return;
    }
    const entries = Object.values(updated.assets);
    const readyCount = entries.filter((r) => r.status === 'ready').length;
    const missingCount = entries.filter((r) => r.status === 'missing').length;
    setAssetStatusMsg(
      `Discovery complete: ${readyCount} verified assets cached automatically${missingCount > 0 ? `, ${missingCount} unavailable` : ''}.`
    );
  }

  async function handleClearSessions() {
    setClearing(true);
    try {
      await onClearSessions();
    } finally {
      setClearing(false);
    }
  }

  const themedWithAssets = THEME_LIBRARY.filter((t) => t.assetSlots.length > 0);
  const totalSlots = themedWithAssets.reduce((acc, t) => acc + t.assetSlots.length, 0);
  const readyThemeSlots = themedWithAssets.reduce(
    (acc, t) => acc + t.assetSlots.filter((s) => Boolean(assets[`${t.id}:${s.key}`])).length,
    0
  );

  const visibleThemes =
    activeAssetTheme === 'all'
      ? themedWithAssets
      : themedWithAssets.filter((t) => t.id === activeAssetTheme);

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="space-y-1">
        <p className="text-xs font-medium tracking-[0.16em] uppercase text-[#63615C]">
          Studio Configuration
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-[#141413]">
          Settings & Automatic Theme Assets
        </h1>
      </div>

      {/* Camera, Export & Privacy Preferences */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="bg-white rounded-xl border border-stone-200 p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#141413]">Camera Preferences</h2>
          <div className="space-y-3 text-sm">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#57544E]">Default Camera Facing</span>
              <select
                value={settings.defaultCameraFacing}
                onChange={(e) =>
                  updateSetting('defaultCameraFacing', e.target.value as 'user' | 'environment')
                }
                className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm text-[#141413]"
              >
                <option value="user">Front Camera (Selfie)</option>
                <option value="environment">Rear Camera</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#57544E]">Default Camera Quality</span>
              <select
                value={settings.defaultCameraQuality}
                onChange={(e) =>
                  updateSetting('defaultCameraQuality', e.target.value as CameraQuality)
                }
                className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm text-[#141413]"
              >
                <option value="high">High Resolution (1080p+)</option>
                <option value="standard">Standard Fast Android (720p)</option>
              </select>
            </label>

            <label className="flex items-center justify-between gap-3 py-2 cursor-pointer min-h-[44px]">
              <span className="text-sm text-[#141413]">Auto-Start Countdown When Camera Opens</span>
              <input
                type="checkbox"
                checked={settings.autoStartCountdown}
                onChange={(e) => updateSetting('autoStartCountdown', e.target.checked)}
                className="h-4 w-4 accent-[#C82820]"
              />
            </label>

            <label className="flex items-center justify-between gap-3 py-2 cursor-pointer min-h-[44px]">
              <span className="text-sm text-[#141413]">Mirror Front Camera Preview & Captures</span>
              <input
                type="checkbox"
                checked={settings.mirrorFrontCamera}
                onChange={(e) => updateSetting('mirrorFrontCamera', e.target.checked)}
                className="h-4 w-4 accent-[#C82820]"
              />
            </label>

            <label className="flex items-center justify-between gap-3 py-2 cursor-pointer min-h-[44px]">
              <span className="text-sm text-[#141413]">Countdown & Shutter Audio Tones</span>
              <input
                type="checkbox"
                checked={settings.countdownAudio}
                onChange={(e) => updateSetting('countdownAudio', e.target.checked)}
                className="h-4 w-4 accent-[#C82820]"
              />
            </label>
          </div>
        </section>

        <section className="bg-white rounded-xl border border-stone-200 p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#141413]">Export & Android Performance</h2>
          <div className="space-y-3 text-sm">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#57544E]">Default Print Format</span>
              <select
                value={settings.defaultOutputFormat}
                onChange={(e) => updateSetting('defaultOutputFormat', e.target.value as OutputFormat)}
                className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm text-[#141413]"
              >
                {OUTPUT_FORMAT_LIST.map((fmt) => (
                  <option key={fmt.id} value={fmt.id}>
                    {fmt.label} ({fmt.dimensionsLabel})
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center justify-between gap-3 py-2 cursor-pointer min-h-[44px]">
              <span>
                <span className="block text-sm text-[#141413]">Low-Memory Android Safe Mode</span>
                <span className="block text-xs text-[#63615C]">
                  Optional cap at 2048 px only if budget phone RAM crashes during A4 export. Original quality is preserved by default.
                </span>
              </span>
              <input
                type="checkbox"
                checked={settings.lowMemorySafeMode}
                onChange={(e) => updateSetting('lowMemorySafeMode', e.target.checked)}
                className="h-4 w-4 accent-[#C82820]"
              />
            </label>
          </div>
        </section>
      </div>

      {/* Privacy & Local Storage */}
      <section className="bg-white rounded-xl border border-stone-200 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[#141413]">Privacy & Local Creations</h2>
          <p className="text-xs text-[#57544E]">
            Photos stay inside your browser IndexedDB unless you explicitly send an email. Currently storing {savedSessionCount} saved creation(s).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#141413] cursor-pointer min-h-[44px] px-2">
            <input
              type="checkbox"
              checked={settings.saveSessionsLocally}
              onChange={(e) => updateSetting('saveSessionsLocally', e.target.checked)}
              className="h-4 w-4 accent-[#C82820]"
            />
            <span>Save Creations Locally</span>
          </label>
          <button
            type="button"
            disabled={clearing || savedSessionCount === 0}
            onClick={handleClearSessions}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-stone-300 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-40 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{clearing ? 'Clearing...' : 'Clear Saved Creations'}</span>
          </button>
        </div>
      </section>

      {/* Configurable Formula 1 Team Lineups */}
      <section className="bg-white rounded-xl border border-stone-200 p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#141413]">Configurable Formula 1 Team Lineups</h2>
            <p className="text-xs text-[#57544E] mt-0.5">
              Customize driver names, racing numbers, and Grand Prix circuit labels printed onto F1 compositions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onUpdateLineups(DEFAULT_F1_LINEUPS)}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-medium text-[#141413] hover:bg-stone-50 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset Lineups</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(['ferrari', 'mercedes', 'mclaren', 'redbull'] as const).map((teamKey) => {
            const team = lineups[teamKey];
            const updateTeam = (field: keyof typeof team, value: string) => {
              onUpdateLineups({
                ...lineups,
                [teamKey]: { ...team, [field]: value },
              });
            };
            return (
              <div key={teamKey} className="p-4 rounded-lg border border-stone-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#141413]">{team.teamName}</span>
                  <input
                    type="text"
                    aria-label={`${team.teamName} circuit label`}
                    value={team.circuitLabel}
                    onChange={(e) => updateTeam('circuitLabel', e.target.value)}
                    className="w-32 px-2 py-1 rounded border border-stone-300 text-xs font-mono text-right"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    aria-label={`${team.teamName} driver 1 name`}
                    value={team.driver1Name}
                    onChange={(e) => updateTeam('driver1Name', e.target.value)}
                    className="col-span-2 px-2.5 py-1.5 rounded border border-stone-300 text-xs"
                  />
                  <input
                    type="text"
                    aria-label={`${team.teamName} driver 1 number`}
                    value={team.driver1Number}
                    onChange={(e) => updateTeam('driver1Number', e.target.value)}
                    className="px-2.5 py-1.5 rounded border border-stone-300 text-xs font-mono"
                  />
                  <input
                    type="text"
                    aria-label={`${team.teamName} driver 2 name`}
                    value={team.driver2Name}
                    onChange={(e) => updateTeam('driver2Name', e.target.value)}
                    className="col-span-2 px-2.5 py-1.5 rounded border border-stone-300 text-xs"
                  />
                  <input
                    type="text"
                    aria-label={`${team.teamName} driver 2 number`}
                    value={team.driver2Number}
                    onChange={(e) => updateTeam('driver2Number', e.target.value)}
                    className="px-2.5 py-1.5 rounded border border-stone-300 text-xs font-mono"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Fully Automatic Theme Asset Discovery Status (Zero Manual Upload Required) */}
      <section className="bg-white rounded-xl border border-stone-200 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-[#141413]">
                Automatic Theme Asset Discovery
              </h2>
              <span className="text-xs font-mono text-[#63615C] tabular-nums">
                ({readyThemeSlots}/{totalSlots} verified assets ready)
              </span>
            </div>
            <p className="text-xs text-[#57544E] leading-relaxed">
              FLASHFRAME automatically searches, license-verifies, downloads, and caches official logos, F1 race cars, driver portraits, anime characters, and artist photography from Wikimedia Commons and AniList—no manual uploads required.
            </p>
            {assetManifest && !assetManifest.bgRemovalConfigured && (
              <p className="text-[11px] text-[#63615C]">
                Automated background removal (<span className="font-mono">REMOVE_BG_API_KEY</span>) is not configured on this server; raster photographs are cleanly mounted inside editorial frames while transparent SVGs/PNGs render directly as cutouts.
              </p>
            )}
            {assetStatusMsg && (
              <p className="text-xs font-medium text-emerald-800 pt-1">{assetStatusMsg}</p>
            )}
          </div>

          <button
            type="button"
            disabled={acquiringTheme !== null}
            onClick={() => handleRunAcquire('all', false)}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#C82820] text-white text-xs font-semibold hover:bg-[#AA2019] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${acquiringTheme ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{acquiringTheme ? 'Acquiring Assets...' : 'Auto-Acquire Missing Assets'}</span>
          </button>
        </div>

        {/* Theme Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveAssetTheme('all')}
            className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
              activeAssetTheme === 'all'
                ? 'bg-[#141413] text-white'
                : 'bg-stone-100 text-[#57544E] hover:text-[#141413]'
            }`}
          >
            All Themed Collections
          </button>
          {themedWithAssets.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveAssetTheme(t.id)}
              className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
                activeAssetTheme === t.id
                  ? 'bg-[#141413] text-white'
                  : 'bg-stone-100 text-[#57544E] hover:text-[#141413]'
              }`}
            >
              {t.name}
            </button>
          ))}
        </div>

        <div className="space-y-4">
          {visibleThemes.map((theme) => (
            <div key={theme.id} className="border border-stone-200 rounded-lg p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[#141413]">{theme.name}</h3>
                  <span className="text-xs text-[#63615C]">{theme.collectionName}</span>
                </div>
                <button
                  type="button"
                  disabled={acquiringTheme !== null}
                  onClick={() => handleRunAcquire(theme.id, true)}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-stone-300 bg-white text-[11px] font-semibold text-[#141413] hover:bg-stone-50 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${acquiringTheme === theme.id ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>Re-Verify {theme.name}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {theme.assetSlots.map((slot) => {
                  const mapKey = `${theme.id}:${slot.key}`;
                  const activeSrc = assets[mapKey];
                  const manifestRecord = assetManifest?.assets?.[mapKey];

                  return (
                    <div
                      key={slot.key}
                      className="flex items-center justify-between gap-3 p-3 rounded-lg bg-stone-50 border border-stone-200"
                    >
                      <div className="min-w-0 flex items-center gap-3">
                        {activeSrc ? (
                          <img
                            src={activeSrc}
                            alt={slot.label}
                            className="w-12 h-12 rounded object-contain bg-white border border-stone-200 shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded bg-amber-50 border border-amber-200 flex items-center justify-center text-[10px] font-mono text-amber-800 shrink-0">
                            Unavailable
                          </div>
                        )}
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold text-[#141413] truncate">
                              {slot.label}
                            </span>
                            <span className="text-[10px] font-mono text-[#63615C] shrink-0">
                              · {CATEGORY_LABELS[slot.category]}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#57544E] truncate">
                            {activeSrc && manifestRecord
                              ? `${manifestRecord.hasTransparentBg ? 'Transparent cutout' : 'Framed editorial'} · ${manifestRecord.license || 'Verified'}`
                              : manifestRecord?.error || 'Unavailable — click Re-Verify above'}
                          </div>
                          {manifestRecord?.sourceName && activeSrc && (
                            <div className="text-[10px] text-[#63615C] truncate">
                              {manifestRecord.sourceName}
                              {manifestRecord.width && manifestRecord.height
                                ? ` · ${manifestRecord.width}×${manifestRecord.height}`
                                : ''}
                            </div>
                          )}
                        </div>
                      </div>

                      <span
                        className={`text-[10px] font-mono px-2 py-0.5 rounded shrink-0 ${
                          activeSrc
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {activeSrc ? 'Verified' : 'Unavailable'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
