import { FolderHeart, Home, Image as ImageIcon, Palette, Settings, Sliders } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { BoothView } from './components/BoothView';
import { CreationsView } from './components/CreationsView';
import { ExportView } from './components/ExportView';
import { HomeView } from './components/HomeView';
import { PreviewView } from './components/PreviewView';
import { SessionConfigView } from './components/SessionConfigView';
import { SettingsView } from './components/SettingsView';
import { ThemesView } from './components/ThemesView';
import { createSmallThumbnailDataUrl } from './engine/exportEngine';
import {
  clearAllSessions,
  deleteRecentSession,
  loadF1Lineups,
  loadFavoriteThemes,
  loadRecentSessions,
  loadSettings,
  saveF1Lineups,
  saveFavoriteThemes,
  saveRecentSession,
  saveSettings,
} from './engine/storage';
import type {
  AppSection,
  AppSettings,
  AssetManifest,
  CapturedPhoto,
  F1TeamLineupConfig,
  OutputFormat,
  PhotoCrop,
  PhotoFilterId,
  SavedSession,
  SessionConfig,
  ThemeAssetMap,
  ThemeId,
} from './types/photobooth';

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [favorites, setFavorites] = useState<ThemeId[]>(() => loadFavoriteThemes());
  const [lineups, setLineups] = useState<F1TeamLineupConfig>(() => loadF1Lineups());
  const [assetManifest, setAssetManifest] = useState<AssetManifest | null>(null);
  const [acquiringTheme, setAcquiringTheme] = useState<string | null>(null);
  const [recentSessions, setRecentSessions] = useState<SavedSession[]>([]);

  const [section, setSection] = useState<AppSection>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        return 'session';
      }
    }
    return 'home';
  });

  const [sessionConfig, setSessionConfig] = useState<SessionConfig>(() => ({
    photoCount: 4,
    countdownSeconds: 3,
    cameraFacing: settings.defaultCameraFacing,
    cameraQuality: settings.defaultCameraQuality,
    screenFlash: true,
    allowIndividualRetake: true,
    livePhotoMode: true,
    outputFormat: settings.defaultOutputFormat,
    presetThemeId: 'after-capture',
  }));

  const [capturedPhotos, setCapturedPhotos] = useState<CapturedPhoto[]>([]);
  const [selectedThemeId, setSelectedThemeId] = useState<ThemeId>('ferrari');
  const [retakeTargetIndex, setRetakeTargetIndex] = useState<number | null>(null);

  useEffect(() => {
    loadRecentSessions().then(setRecentSessions).catch(() => {});
    fetch('/api/assets/manifest')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: AssetManifest | null) => {
        if (data && data.assets) {
          setAssetManifest(data);
        }
      })
      .catch(() => {});
  }, []);

  // Theme assets are sourced 100% automatically by backend image-search integration
  const acquiredAssets = useMemo<ThemeAssetMap>(() => {
    const out: ThemeAssetMap = {};
    if (assetManifest?.assets) {
      for (const [key, rec] of Object.entries(assetManifest.assets)) {
        if (rec.status === 'ready' && rec.localUrl) {
          out[key] = rec.localUrl;
        }
      }
    }
    return out;
  }, [assetManifest]);

  // Real open-licensed sample portraits used only for finished template gallery previews
  const samplePreviewPhotos = useMemo<CapturedPhoto[]>(() => {
    const sampleKeys = ['sample1', 'sample2', 'sample3', 'sample4', 'sample5', 'sample6'];
    const baseList: CapturedPhoto[] = [];
    sampleKeys.forEach((key, idx) => {
      const rec = assetManifest?.assets?.[`samples:${key}`];
      const url = rec?.status === 'ready' && rec.localUrl ? rec.localUrl : `/assets/samples/${key}.jpg`;
      baseList.push({
        id: `sample-${key}`,
        dataUrl: url,
        thumbnailUrl: url,
        width: rec?.width || 1200,
        height: rec?.height || 900,
        capturedAt: 0,
        crop: { zoom: 1, offsetX: 0, offsetY: idx === 4 ? -0.35 : -0.15 },
      });
    });

    const extended: CapturedPhoto[] = [];
    for (let i = 0; i < 8; i++) {
      extended.push(baseList[i % baseList.length]);
    }
    return extended;
  }, [assetManifest]);

  async function handleAcquireAssets(
    themeId: ThemeId | 'samples' | 'all' = 'all',
    forceRefresh = false
  ): Promise<AssetManifest | null> {
    setAcquiringTheme(themeId);
    try {
      const res = await fetch('/api/assets/acquire', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ themeId, forceRefresh }),
      });
      if (!res.ok) {
        return null;
      }
      const data = (await res.json()) as { ok: boolean; manifest?: AssetManifest };
      if (data.ok && data.manifest) {
        setAssetManifest(data.manifest);
        return data.manifest;
      }
      return null;
    } catch {
      return null;
    } finally {
      setAcquiringTheme(null);
    }
  }

  function handleUpdateSettings(next: AppSettings) {
    setSettings(next);
    saveSettings(next);
  }

  function handleUpdateLineups(next: F1TeamLineupConfig) {
    setLineups(next);
    saveF1Lineups(next);
  }

  function handleToggleFavorite(id: ThemeId) {
    const exists = favorites.includes(id);
    const next = exists ? favorites.filter((f) => f !== id) : [...favorites, id];
    setFavorites(next);
    saveFavoriteThemes(next);
  }

  async function handleSaveCurrentSession() {
    if (!settings.saveSessionsLocally || capturedPhotos.length === 0) return;
    const previewThumbnailUrl = await createSmallThumbnailDataUrl({
      themeId: selectedThemeId,
      photoCount: sessionConfig.photoCount,
      outputFormat: sessionConfig.outputFormat,
      photos: capturedPhotos,
      assets: acquiredAssets,
      assetRecords: assetManifest?.assets,
      lineups,
      settings,
    });

    // Omit transient large objectURL clips before writing IndexedDB, keeping frames intact
    const serializablePhotos = capturedPhotos.map((p) => ({
      ...p,
      liveClipUrl: undefined,
    }));

    const record: SavedSession = {
      id: `session-${Date.now()}`,
      createdAt: Date.now(),
      photoCount: sessionConfig.photoCount,
      themeId: selectedThemeId,
      outputFormat: sessionConfig.outputFormat,
      previewThumbnailUrl,
      photos: serializablePhotos,
    };

    await saveRecentSession(record);
    const updated = await loadRecentSessions();
    setRecentSessions(updated);
  }

  async function handleDeleteSavedSession(id: string) {
    await deleteRecentSession(id);
    setRecentSessions((prev) => prev.filter((s) => s.id !== id));
  }

  async function handleClearAllSessions() {
    await clearAllSessions();
    setRecentSessions([]);
  }

  function handleOpenSavedSession(saved: SavedSession) {
    setSessionConfig((prev) => ({
      ...prev,
      photoCount: saved.photoCount,
      outputFormat: saved.outputFormat,
      presetThemeId: saved.themeId,
    }));
    setSelectedThemeId(saved.themeId);
    setCapturedPhotos(saved.photos);
    setSection('preview');
  }

  function handleUpdateSessionConfig(next: SessionConfig) {
    if (next.photoCount !== sessionConfig.photoCount && capturedPhotos.length > next.photoCount) {
      setCapturedPhotos(capturedPhotos.slice(0, next.photoCount));
    }
    if (next.presetThemeId !== 'after-capture') {
      setSelectedThemeId(next.presetThemeId);
    }
    setSessionConfig(next);
  }

  function handleStartPhotoboothFlow(presetTheme?: ThemeId) {
    if (presetTheme) {
      setSelectedThemeId(presetTheme);
      setSessionConfig((prev) => ({ ...prev, presetThemeId: presetTheme }));
    }
    setRetakeTargetIndex(null);
    setSection('session');
  }

  function handleUpdatePhotoCrop(index: number, crop: PhotoCrop) {
    setCapturedPhotos((prev) =>
      prev.map((p, idx) => (idx === index ? { ...p, crop } : p))
    );
  }

  function handleUpdatePhotoFilter(index: number | 'all', filter: PhotoFilterId) {
    setCapturedPhotos((prev) =>
      prev.map((p, idx) => (index === 'all' || idx === index ? { ...p, filter } : p))
    );
  }

  function handleReplacePhoto(index: number, photo: CapturedPhoto) {
    setCapturedPhotos((prev) =>
      prev.map((p, idx) => (idx === index ? photo : p))
    );
  }

  const navItems: { id: AppSection; label: string }[] = [
    { id: 'home', label: 'Home' },
    { id: 'session', label: 'Session' },
    { id: 'themes', label: 'Themes' },
    { id: 'preview', label: 'Preview' },
    { id: 'creations', label: 'Creations' },
    { id: 'settings', label: 'Settings' },
  ];

  const workflowSteps: { id: AppSection; label: string }[] = [
    { id: 'session', label: '1. Configure' },
    { id: 'booth', label: '2. Booth' },
    { id: 'themes', label: '3. Themes' },
    { id: 'preview', label: '4. Preview' },
    { id: 'export', label: '5. Export' },
  ];

  const showMobileBottomNav = section !== 'booth';

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F4EF] text-[#141413]">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 h-13 sm:h-16 bg-[#F6F4EF]/95 backdrop-blur-md border-b border-stone-200/90 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-6 print:hidden">
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            setSection('home');
          }}
          className="text-lg sm:text-xl font-bold tracking-tight text-[#141413] font-display whitespace-nowrap shrink-0"
        >
          FLASHFRAME
        </a>

        <nav className="hidden md:flex items-center gap-5" aria-label="Primary Navigation">
          {navItems.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 cursor-pointer ${
                  active
                    ? 'border-[#C82820] text-[#141413]'
                    : 'border-transparent text-[#57544E] hover:text-[#141413]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={() => handleStartPhotoboothFlow()}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-[#C82820] text-white text-xs font-semibold hover:bg-[#AA2019] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Start Booth
          </button>
        </div>
      </header>

      {/* Studio Workflow Stepper when inside Booth Flow */}
      {section !== 'home' && section !== 'settings' && section !== 'creations' && (
        <div className="border-b border-stone-200/80 bg-white/70 print:hidden">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-2 flex items-center gap-2 overflow-x-auto">
            {workflowSteps.map((step, idx) => {
              const active = section === step.id;
              return (
                <div key={step.id} className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSection(step.id)}
                    className={`min-h-[34px] px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#141413] text-white'
                        : 'text-[#57544E] hover:text-[#141413] hover:bg-stone-100'
                    }`}
                  >
                    {step.label}
                  </button>
                  {idx < workflowSteps.length - 1 && (
                    <span className="text-stone-300 text-xs" aria-hidden="true">
                      /
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Content Stage */}
      <main className={`flex-1 ${showMobileBottomNav ? 'pb-16 md:pb-8' : 'pb-6'}`}>
        {section === 'home' && (
          <HomeView
            recentSessions={recentSessions}
            assets={acquiredAssets}
            assetRecords={assetManifest?.assets}
            samplePhotos={samplePreviewPhotos}
            lineups={lineups}
            onStartPhotobooth={() => handleStartPhotoboothFlow()}
            onBrowseThemes={() => setSection('themes')}
            onSelectFeaturedTheme={(themeId) => handleStartPhotoboothFlow(themeId)}
            onOpenSavedSession={handleOpenSavedSession}
            onDeleteSavedSession={handleDeleteSavedSession}
          />
        )}

        {section === 'session' && (
          <SessionConfigView
            config={sessionConfig}
            assets={acquiredAssets}
            assetRecords={assetManifest?.assets}
            samplePhotos={samplePreviewPhotos}
            lineups={lineups}
            onChange={handleUpdateSessionConfig}
            onLaunchBooth={() => {
              setRetakeTargetIndex(null);
              setSection('booth');
            }}
          />
        )}

        {section === 'booth' && (
          <BoothView
            config={sessionConfig}
            settings={settings}
            photos={capturedPhotos}
            retakeTargetIndex={retakeTargetIndex}
            onUpdatePhotos={setCapturedPhotos}
            onClearRetakeTarget={() => setRetakeTargetIndex(null)}
            onBackToSession={() => setSection('session')}
            onCompleteSession={() => {
              if (sessionConfig.presetThemeId !== 'after-capture') {
                setSelectedThemeId(sessionConfig.presetThemeId);
                setSection('preview');
              } else {
                setSection('themes');
              }
            }}
          />
        )}

        {section === 'themes' && (
          <ThemesView
            photoCount={sessionConfig.photoCount}
            outputFormat={sessionConfig.outputFormat}
            selectedThemeId={selectedThemeId}
            photos={capturedPhotos}
            samplePhotos={samplePreviewPhotos}
            assets={acquiredAssets}
            assetRecords={assetManifest?.assets}
            lineups={lineups}
            favorites={favorites}
            onToggleFavorite={handleToggleFavorite}
            onChangeFormat={(fmt: OutputFormat) =>
              setSessionConfig((prev) => ({ ...prev, outputFormat: fmt }))
            }
            onSelectTheme={(id) => {
              setSelectedThemeId(id);
              setSessionConfig((prev) => ({ ...prev, presetThemeId: id }));
              if (capturedPhotos.length >= sessionConfig.photoCount) {
                setSection('preview');
              } else {
                setSection('booth');
              }
            }}
            onOpenAssetManager={() => setSection('settings')}
          />
        )}

        {section === 'preview' && (
          <PreviewView
            themeId={selectedThemeId}
            photoCount={sessionConfig.photoCount}
            outputFormat={sessionConfig.outputFormat}
            photos={capturedPhotos}
            assets={acquiredAssets}
            assetRecords={assetManifest?.assets}
            lineups={lineups}
            allowIndividualRetake={sessionConfig.allowIndividualRetake}
            onChangeFormat={(fmt: OutputFormat) =>
              setSessionConfig((prev) => ({ ...prev, outputFormat: fmt }))
            }
            onUpdatePhotoCrop={handleUpdatePhotoCrop}
            onUpdatePhotoFilter={handleUpdatePhotoFilter}
            onReplacePhoto={handleReplacePhoto}
            onRetakeSingleInBooth={(idx) => {
              setRetakeTargetIndex(idx);
              setSection('booth');
            }}
            onChangeTheme={() => setSection('themes')}
            onSaveSession={handleSaveCurrentSession}
            onProceedToExport={() => setSection('export')}
          />
        )}

        {section === 'export' && (
          <ExportView
            themeId={selectedThemeId}
            photoCount={sessionConfig.photoCount}
            outputFormat={sessionConfig.outputFormat}
            photos={capturedPhotos}
            assets={acquiredAssets}
            assetRecords={assetManifest?.assets}
            lineups={lineups}
            settings={settings}
            onBackToPreview={() => setSection('preview')}
          />
        )}

        {section === 'creations' && (
          <CreationsView
            sessions={recentSessions}
            onStartPhotobooth={() => handleStartPhotoboothFlow()}
            onOpenSavedSession={handleOpenSavedSession}
            onDeleteSavedSession={handleDeleteSavedSession}
          />
        )}

        {section === 'settings' && (
          <SettingsView
            settings={settings}
            lineups={lineups}
            assets={acquiredAssets}
            assetManifest={assetManifest}
            acquiringTheme={acquiringTheme}
            savedSessionCount={recentSessions.length}
            onUpdateSettings={handleUpdateSettings}
            onUpdateLineups={handleUpdateLineups}
            onAcquireAssets={handleAcquireAssets}
            onClearSessions={handleClearAllSessions}
          />
        )}
      </main>

      {/* Quiet Editorial Footer (Desktop) */}
      <footer className="hidden md:block border-t border-stone-200 bg-white/50 py-6 px-8 print:hidden">
        <div className="mx-auto max-w-6xl flex items-center justify-between text-xs text-[#63615C]">
          <span>FLASHFRAME · Capture. Create. Keep Forever.</span>
          <span>Local-first processing · 300 DPI print output</span>
        </div>
      </footer>

      {/* Mobile Thumb Navigation Bar */}
      {showMobileBottomNav && (
        <nav
          aria-label="Mobile Navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-13 bg-white/95 backdrop-blur-md border-t border-stone-200 grid grid-cols-6 items-center print:hidden"
        >
          {(
            [
              { id: 'home', label: 'Home', Icon: Home },
              { id: 'session', label: 'Setup', Icon: Sliders },
              { id: 'themes', label: 'Themes', Icon: Palette },
              { id: 'preview', label: 'Preview', Icon: ImageIcon },
              { id: 'creations', label: 'Archive', Icon: FolderHeart },
              { id: 'settings', label: 'Settings', Icon: Settings },
            ] as { id: AppSection; label: string; Icon: typeof Home }[]
          ).map(({ id, label, Icon }) => {
            const active = section === id || (id === 'preview' && section === 'export');
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                  active ? 'text-[#C82820]' : 'text-[#57544E]'
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
}
