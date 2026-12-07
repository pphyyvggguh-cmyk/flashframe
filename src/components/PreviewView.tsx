import {
  ArrowRight,
  BookmarkCheck,
  Camera,
  Download,
  Film,
  Play,
  Printer,
  RotateCcw,
  Save,
  Sparkles,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  PHOTO_FILTER_PRESETS,
  processUploadedPhotoFile,
} from '../engine/cameraUtils';
import { OUTPUT_FORMAT_LIST, OUTPUT_FORMATS } from '../engine/formats';
import { createAnimatedGifFromDataUrls } from '../engine/gifEncoder';
import { getThemeById } from '../engine/themeLibrary';
import type {
  AcquiredAssetRecord,
  CapturedPhoto,
  F1TeamLineupConfig,
  OutputFormat,
  PhotoCount,
  PhotoCrop,
  PhotoFilterId,
  ThemeAssetMap,
  ThemeId,
} from '../types/photobooth';
import { CompositionCanvas } from './CompositionCanvas';

interface PreviewViewProps {
  themeId: ThemeId;
  photoCount: PhotoCount;
  outputFormat: OutputFormat;
  photos: CapturedPhoto[];
  assets: ThemeAssetMap;
  assetRecords?: Record<string, AcquiredAssetRecord>;
  lineups: F1TeamLineupConfig;
  allowIndividualRetake: boolean;
  onChangeFormat: (format: OutputFormat) => void;
  onUpdatePhotoCrop: (index: number, crop: PhotoCrop) => void;
  onUpdatePhotoFilter: (index: number | 'all', filter: PhotoFilterId) => void;
  onReplacePhoto: (index: number, photo: CapturedPhoto) => void;
  onRetakeSingleInBooth: (index: number) => void;
  onChangeTheme: () => void;
  onSaveSession: () => Promise<void>;
  onProceedToExport: () => void;
}

export function PreviewView({
  themeId,
  photoCount,
  outputFormat,
  photos,
  assets,
  assetRecords,
  lineups,
  allowIndividualRetake,
  onChangeFormat,
  onUpdatePhotoCrop,
  onUpdatePhotoFilter,
  onReplacePhoto,
  onRetakeSingleInBooth,
  onChangeTheme,
  onSaveSession,
  onProceedToExport,
}: PreviewViewProps) {
  const [selectedWindow, setSelectedWindow] = useState<number>(0);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [livePlaying, setLivePlaying] = useState(false);
  const [liveMuted, setLiveMuted] = useState(true);
  const [liveFrameCursor, setLiveFrameCursor] = useState(0);
  const [exportingGif, setExportingGif] = useState(false);
  const [liveFeedback, setLiveFeedback] = useState<string | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const videoPlayerRef = useRef<HTMLVideoElement | null>(null);

  const theme = getThemeById(themeId);
  const formatSpec = OUTPUT_FORMATS[outputFormat];
  const selectedPhoto = photos[selectedWindow];

  const liveFrames = selectedPhoto?.liveFrames || [];
  const hasLiveMotion = liveFrames.length > 1 || Boolean(selectedPhoto?.liveClipUrl);

  useEffect(() => {
    setLivePlaying(false);
    setLiveFrameCursor(0);
    setLiveFeedback(null);
  }, [selectedWindow]);

  useEffect(() => {
    if (!livePlaying || liveFrames.length <= 1 || selectedPhoto?.liveClipUrl) {
      return;
    }
    const timer = window.setInterval(() => {
      setLiveFrameCursor((c) => (c + 1) % liveFrames.length);
    }, 115);
    return () => window.clearInterval(timer);
  }, [livePlaying, liveFrames.length, selectedPhoto?.liveClipUrl]);

  async function handleReplaceUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const processed = await processUploadedPhotoFile(file);
    onReplacePhoto(selectedWindow, processed);
  }

  async function handleSaveClick() {
    setSaving(true);
    try {
      await onSaveSession();
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 3000);
    } finally {
      setSaving(false);
    }
  }

  function handleReplayLive() {
    if (!hasLiveMotion) return;
    if (selectedPhoto?.liveClipUrl && videoPlayerRef.current) {
      videoPlayerRef.current.currentTime = 0;
      void videoPlayerRef.current.play();
    }
    setLiveFrameCursor(0);
    setLivePlaying(true);
  }

  async function handleExportLiveGif() {
    if (liveFrames.length === 0) return;
    setExportingGif(true);
    setLiveFeedback(null);
    try {
      const gifBlob = await createAnimatedGifFromDataUrls(liveFrames, {
        maxWidth: 360,
        delayCs: 11,
      });
      const url = URL.createObjectURL(gifBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `flashframe-live-frame0${selectedWindow + 1}.gif`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      setLiveFeedback(`Animated GIF saved (${liveFrames.length} motion frames).`);
    } catch (err) {
      setLiveFeedback(err instanceof Error ? err.message : 'GIF encoding failed.');
    } finally {
      setExportingGif(false);
    }
  }

  function handleDownloadLiveVideo() {
    if (!selectedPhoto?.liveClipUrl) return;
    const ext = selectedPhoto.liveClipMime?.includes('mp4') ? 'mp4' : 'webm';
    const a = document.createElement('a');
    a.href = selectedPhoto.liveClipUrl;
    a.download = `flashframe-live-frame0${selectedWindow + 1}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  const updateCropField = (key: keyof PhotoCrop, val: number) => {
    if (!selectedPhoto) return;
    onUpdatePhotoCrop(selectedWindow, {
      ...selectedPhoto.crop,
      [key]: val,
    });
  };

  if (photos.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-[#141413]">No Captured Photos Yet</h1>
        <p className="text-sm text-[#57544E]">
          Capture your {photoCount} session photos in the Camera Booth before previewing your finished composition.
        </p>
        <button
          type="button"
          onClick={() => onRetakeSingleInBooth(0)}
          className="min-h-[46px] px-5 py-2.5 rounded-lg bg-[#C82820] text-white text-sm font-semibold cursor-pointer"
        >
          Open Camera Booth
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div>
          <p className="text-xs font-medium tracking-[0.16em] uppercase text-[#63615C]">
            Step 4 · Automatic Composition Preview
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#141413]">
            {theme.name} · {photoCount}-Photo Edition
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onChangeTheme}
            className="min-h-[44px] px-4 py-2 rounded-lg border border-stone-300 bg-white text-xs font-semibold text-[#141413] hover:bg-stone-50 cursor-pointer"
          >
            Switch Theme
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 bg-white text-xs font-semibold text-[#141413] hover:bg-stone-50 cursor-pointer"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            <span>Print</span>
          </button>
          <button
            type="button"
            onClick={handleSaveClick}
            disabled={saving}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-stone-300 bg-white text-xs font-semibold text-[#141413] hover:bg-stone-50 cursor-pointer disabled:opacity-50"
          >
            {savedNotice ? (
              <>
                <BookmarkCheck className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                <span>Saved</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" aria-hidden="true" />
                <span>{saving ? 'Saving...' : 'Save Creation'}</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onProceedToExport}
            className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#C82820] text-white text-xs font-semibold hover:bg-[#AA2019] cursor-pointer"
          >
            <span>Export & Email</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Live Finished Composition Canvas */}
        <div className="lg:col-span-7 bg-[#E8E4DA] rounded-2xl border border-stone-200 p-5 sm:p-8 flex flex-col items-center justify-center min-h-[440px]">
          <div className="w-full h-[520px] flex items-center justify-center">
            <CompositionCanvas
              themeId={themeId}
              photoCount={photoCount}
              outputFormat={outputFormat}
              photos={photos}
              assets={assets}
              assetRecords={assetRecords}
              lineups={lineups}
              selectedWindowIndex={selectedWindow}
              onSelectWindow={setSelectedWindow}
              testId="preview-composition-canvas"
              className="h-full w-full"
            />
          </div>
          <p className="text-xs text-[#57544E] mt-4 text-center print:hidden">
            Tap any photo window inside the design to fine-tune crop, filter, Live Photo, or retake.
          </p>
        </div>

        {/* Format Switcher, Filters, Crop & Live Photo Player */}
        <aside className="lg:col-span-5 space-y-5 print:hidden">
          {/* Output Print Format */}
          <section className="bg-white rounded-xl border border-stone-200 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#141413]">Print Format</h2>
              <span className="text-xs font-mono text-[#63615C] tabular-nums">
                {formatSpec.widthPx300Dpi}×{formatSpec.heightPx300Dpi} px
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {OUTPUT_FORMAT_LIST.map((fmt) => {
                const active = outputFormat === fmt.id;
                return (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => onChangeFormat(fmt.id)}
                    aria-pressed={active}
                    className={`min-h-[44px] px-2.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#141413] border-[#141413] text-white'
                        : 'bg-stone-50 border-stone-200 text-[#141413] hover:bg-stone-100'
                    }`}
                  >
                    {fmt.shortLabel}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Frame Selector + Photo Filter & Crop */}
          <section className="bg-white rounded-xl border border-stone-200 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#141413]">
                Adjust Frame 0{selectedWindow + 1}
              </h2>
              <div className="flex items-center gap-1">
                {Array.from({ length: photoCount }).map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedWindow(idx)}
                    aria-label={`Select frame ${idx + 1}`}
                    aria-pressed={selectedWindow === idx}
                    className={`min-w-[34px] min-h-[34px] rounded-md text-xs font-mono tabular-nums cursor-pointer ${
                      selectedWindow === idx
                        ? 'bg-[#C82820] text-white font-semibold'
                        : 'bg-stone-100 text-[#57544E] hover:bg-stone-200'
                    }`}
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>
            </div>

            {selectedPhoto ? (
              <div className="space-y-4">
                {/* Filter Presets */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#141413] inline-flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-[#C82820]" aria-hidden="true" />
                      Photo Filter
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdatePhotoFilter('all', selectedPhoto.filter || 'original')
                      }
                      className="text-[11px] font-medium text-[#C82820] hover:underline cursor-pointer"
                    >
                      Apply to all frames
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {PHOTO_FILTER_PRESETS.map((preset) => {
                      const active = (selectedPhoto.filter || 'original') === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => onUpdatePhotoFilter(selectedWindow, preset.id)}
                          aria-pressed={active}
                          className={`min-h-[36px] px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                            active
                              ? 'bg-[#141413] border-[#141413] text-white'
                              : 'bg-stone-50 border-stone-200 text-[#141413] hover:bg-stone-100'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Zoom & Position Sliders */}
                <div className="space-y-2.5 pt-1 border-t border-stone-100">
                  <label className="block space-y-1">
                    <span className="flex justify-between text-xs text-[#57544E]">
                      <span>Zoom</span>
                      <span className="font-mono tabular-nums">
                        {selectedPhoto.crop.zoom.toFixed(2)}×
                      </span>
                    </span>
                    <input
                      type="range"
                      min={1}
                      max={2.6}
                      step={0.05}
                      value={selectedPhoto.crop.zoom}
                      onChange={(e) => updateCropField('zoom', Number(e.target.value))}
                      className="w-full accent-[#C82820]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="flex justify-between text-xs text-[#57544E]">
                      <span>Horizontal Position</span>
                      <span className="font-mono tabular-nums">
                        {selectedPhoto.crop.offsetX.toFixed(2)}
                      </span>
                    </span>
                    <input
                      type="range"
                      min={-1}
                      max={1}
                      step={0.05}
                      value={selectedPhoto.crop.offsetX}
                      onChange={(e) => updateCropField('offsetX', Number(e.target.value))}
                      className="w-full accent-[#C82820]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="flex justify-between text-xs text-[#57544E]">
                      <span>Vertical Position</span>
                      <span className="font-mono tabular-nums">
                        {selectedPhoto.crop.offsetY.toFixed(2)}
                      </span>
                    </span>
                    <input
                      type="range"
                      min={-1}
                      max={1}
                      step={0.05}
                      value={selectedPhoto.crop.offsetY}
                      onChange={(e) => updateCropField('offsetY', Number(e.target.value))}
                      className="w-full accent-[#C82820]"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    ref={replaceInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleReplaceUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => replaceInputRef.current?.click()}
                    className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 text-xs font-semibold text-[#141413] hover:bg-stone-50 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Replace</span>
                  </button>
                  {allowIndividualRetake && (
                    <button
                      type="button"
                      onClick={() => onRetakeSingleInBooth(selectedWindow)}
                      className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 text-xs font-semibold text-[#141413] hover:bg-stone-50 cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Retake Shot</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onUpdatePhotoCrop(selectedWindow, { zoom: 1, offsetX: 0, offsetY: 0 })
                    }
                    className="min-h-[44px] inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg border border-stone-200 text-xs font-medium text-[#57544E] hover:text-[#141413] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#57544E]">
                Frame 0{selectedWindow + 1} is currently empty.
              </p>
            )}
          </section>

          {/* Live Photo Motion Playback & Export */}
          {selectedPhoto && (
            <section className="bg-white rounded-xl border border-stone-200 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Film className="w-4 h-4 text-[#C82820]" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-[#141413]">
                    Live Photo Moment (Frame 0{selectedWindow + 1})
                  </h2>
                </div>
                {hasLiveMotion && (
                  <button
                    type="button"
                    onClick={() => setLiveMuted((m) => !m)}
                    aria-label={liveMuted ? 'Unmute Live Photo' : 'Mute Live Photo'}
                    className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded border border-stone-200 text-[#141413] hover:bg-stone-50 cursor-pointer"
                  >
                    {liveMuted ? (
                      <VolumeX className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Volume2 className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                )}
              </div>

              {hasLiveMotion ? (
                <div className="space-y-3">
                  <div className="relative aspect-[4/3] w-full max-h-48 rounded-lg overflow-hidden bg-stone-900 flex items-center justify-center">
                    {selectedPhoto.liveClipUrl && livePlaying ? (
                      <video
                        ref={videoPlayerRef}
                        src={selectedPhoto.liveClipUrl}
                        muted={liveMuted}
                        autoPlay
                        loop
                        playsInline
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <img
                        src={
                          livePlaying && liveFrames.length > 0
                            ? liveFrames[liveFrameCursor]
                            : selectedPhoto.thumbnailUrl
                        }
                        alt={`Live motion preview for frame ${selectedWindow + 1}`}
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (livePlaying) setLivePlaying(false);
                        else handleReplayLive();
                      }}
                      className="min-h-[40px] flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#141413] text-white text-xs font-semibold hover:bg-stone-800 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{livePlaying ? 'Pause' : 'Replay Live Photo'}</span>
                    </button>

                    {liveFrames.length > 1 && (
                      <button
                        type="button"
                        disabled={exportingGif}
                        onClick={handleExportLiveGif}
                        className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-semibold text-[#141413] hover:bg-stone-50 cursor-pointer disabled:opacity-50"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{exportingGif ? 'Encoding GIF...' : 'GIF'}</span>
                      </button>
                    )}

                    {selectedPhoto.liveClipUrl && (
                      <button
                        type="button"
                        onClick={handleDownloadLiveVideo}
                        className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-semibold text-[#141413] hover:bg-stone-50 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Video</span>
                      </button>
                    )}
                  </div>

                  {liveFeedback && (
                    <p className="text-xs text-emerald-800 font-medium">{liveFeedback}</p>
                  )}
                </div>
              ) : (
                <p className="text-xs text-[#63615C]">
                  No motion clip recorded for this frame (Live Photo Mode was disabled or shot via gallery upload). Enable Live Photo Mode in Session Setup before shooting to record motion clips & GIFs.
                </p>
              )}
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
