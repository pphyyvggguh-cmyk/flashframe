import {
  AlertCircle,
  ArrowRight,
  Camera,
  Check,
  Film,
  Pause,
  RefreshCw,
  RotateCcw,
  SwitchCamera,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  captureFrameDataUrlFromVideo,
  captureFrameFromVideo,
  classifyCameraError,
  getPreferredLiveVideoMime,
  isLiveVideoRecordingSupported,
  playTone,
  processUploadedPhotoFile,
  requestCameraStream,
} from '../engine/cameraUtils';
import type {
  AppSettings,
  CameraFacing,
  CapturedPhoto,
  SessionConfig,
} from '../types/photobooth';

interface BoothViewProps {
  config: SessionConfig;
  settings: AppSettings;
  photos: CapturedPhoto[];
  retakeTargetIndex: number | null;
  onUpdatePhotos: (photos: CapturedPhoto[]) => void;
  onClearRetakeTarget: () => void;
  onBackToSession: () => void;
  onCompleteSession: () => void;
}

export function BoothView({
  config,
  settings,
  photos,
  retakeTargetIndex,
  onUpdatePhotos,
  onClearRetakeTarget,
  onBackToSession,
  onCompleteSession,
}: BoothViewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const frameBufferRef = useRef<string[]>([]);
  const autoArmedRef = useRef(false);
  const autoCompleteFiredRef = useRef(false);

  const [facing, setFacing] = useState<CameraFacing>(config.cameraFacing);
  const [cameraState, setCameraState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [countdownValue, setCountdownValue] = useState<number | null>(null);
  const [sequenceActive, setSequenceActive] = useState(false);
  const [flashBurst, setFlashBurst] = useState(false);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [latestToast, setLatestToast] = useState<string | null>(null);

  const photosRef = useRef(photos);
  photosRef.current = photos;

  const isComplete = photos.length >= config.photoCount && retakeTargetIndex === null;
  const activeSlotIndex =
    retakeTargetIndex !== null
      ? retakeTargetIndex
      : Math.min(photos.length, config.photoCount - 1);

  const liveSupported = isLiveVideoRecordingSupported();

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    stopStream();
    setCameraState('loading');
    setCameraError(null);
    try {
      const stream = await requestCameraStream(facing, config.cameraQuality);
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraState('ready');
    } catch (err) {
      const classified = classifyCameraError(err);
      setCameraState('error');
      setCameraError(classified.message);
    }
  }, [config.cameraQuality, facing, stopStream]);

  useEffect(() => {
    startCamera();
    return () => {
      stopStream();
    };
  }, [startCamera, stopStream]);

  // Rolling lightweight frame buffer for real Live Photo motion clips
  useEffect(() => {
    if (!config.livePhotoMode || cameraState !== 'ready') {
      frameBufferRef.current = [];
      return;
    }
    const mirror = facing === 'user' && settings.mirrorFrontCamera;
    const interval = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || video.readyState < 2) return;
      const frame = captureFrameDataUrlFromVideo(video, mirror, 320);
      if (frame) {
        const buf = frameBufferRef.current;
        buf.push(frame);
        if (buf.length > 10) {
          buf.shift();
        }
      }
    }, 135);
    return () => window.clearInterval(interval);
  }, [cameraState, config.livePhotoMode, facing, settings.mirrorFrontCamera]);

  // Automatically arm countdown once camera permission & stream are ready
  useEffect(() => {
    if (
      cameraState === 'ready' &&
      settings.autoStartCountdown &&
      config.countdownSeconds > 0 &&
      !isComplete &&
      !autoArmedRef.current
    ) {
      autoArmedRef.current = true;
      const timer = window.setTimeout(() => {
        setSequenceActive(true);
      }, 650);
      return () => window.clearTimeout(timer);
    }
  }, [cameraState, config.countdownSeconds, isComplete, settings.autoStartCountdown]);

  // Reset completion redirect flag when photos are cleared
  useEffect(() => {
    if (!isComplete) {
      autoCompleteFiredRef.current = false;
    }
  }, [isComplete]);

  // Automatically proceed to Theme Selection / Auto-Composition when all frames finish
  useEffect(() => {
    if (isComplete && !autoCompleteFiredRef.current) {
      autoCompleteFiredRef.current = true;
      const t = window.setTimeout(() => {
        onCompleteSession();
      }, 750);
      return () => window.clearTimeout(t);
    }
  }, [isComplete, onCompleteSession]);

  const recordOptionalLiveClip = useCallback(
    async (): Promise<{ url: string; mime: string } | null> => {
      if (!config.livePhotoMode || !streamRef.current || !isLiveVideoRecordingSupported()) {
        return null;
      }
      const mime = getPreferredLiveVideoMime();
      if (!mime) return null;
      try {
        const chunks: BlobPart[] = [];
        const recorder = new MediaRecorder(streamRef.current, { mimeType: mime });
        return await new Promise((resolve) => {
          recorder.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) chunks.push(ev.data);
          };
          recorder.onstop = () => {
            const blob = new Blob(chunks, { type: mime });
            if (blob.size > 0) {
              resolve({ url: URL.createObjectURL(blob), mime });
            } else {
              resolve(null);
            }
          };
          recorder.onerror = () => resolve(null);
          recorder.start();
          window.setTimeout(() => {
            if (recorder.state !== 'inactive') {
              recorder.stop();
            }
          }, 900);
        });
      } catch {
        return null;
      }
    },
    [config.livePhotoMode]
  );

  const executeShutterCapture = useCallback(async () => {
    const video = videoRef.current;
    if (!video || cameraState !== 'ready') return;

    if (config.screenFlash) {
      setFlashBurst(true);
      window.setTimeout(() => setFlashBurst(false), 180);
    }
    if (settings.countdownAudio) {
      playTone('shutter');
    }

    const mirror = facing === 'user' && settings.mirrorFrontCamera;
    const captured = captureFrameFromVideo(video, mirror);

    if (config.livePhotoMode) {
      // Grab pre-shutter buffer + 2 quick post-shutter frames + MediaRecorder clip when supported
      const preFrames = [...frameBufferRef.current];
      const clipPromise = recordOptionalLiveClip();
      const post1 = captureFrameDataUrlFromVideo(video, mirror, 320);
      const frames = [...preFrames, ...(post1 ? [post1] : []), captured.thumbnailUrl];
      captured.liveFrames = frames.slice(-11);
      const clip = await clipPromise;
      if (clip) {
        captured.liveClipUrl = clip.url;
        captured.liveClipMime = clip.mime;
      }
    }

    const current = [...photosRef.current];
    if (retakeTargetIndex !== null && retakeTargetIndex < current.length) {
      current[retakeTargetIndex] = captured;
      onUpdatePhotos(current);
      onClearRetakeTarget();
      setSequenceActive(false);
      setLatestToast(`Updated Frame 0${retakeTargetIndex + 1}`);
      window.setTimeout(() => setLatestToast(null), 1600);
      return;
    }

    if (current.length < config.photoCount) {
      const next = [...current, captured];
      onUpdatePhotos(next);
      setLatestToast(`Captured ${next.length} / ${config.photoCount}`);
      window.setTimeout(() => setLatestToast(null), 1400);
      if (next.length >= config.photoCount) {
        setSequenceActive(false);
      }
    }
  }, [
    cameraState,
    config.livePhotoMode,
    config.photoCount,
    config.screenFlash,
    facing,
    onClearRetakeTarget,
    onUpdatePhotos,
    recordOptionalLiveClip,
    retakeTargetIndex,
    settings.countdownAudio,
    settings.mirrorFrontCamera,
  ]);

  // Countdown loop (drives automatic sequential capture)
  useEffect(() => {
    if (!sequenceActive) return;
    if (cameraState !== 'ready' || config.countdownSeconds === 0) {
      setSequenceActive(false);
      setCountdownValue(null);
      return;
    }

    let cancelled = false;
    let remaining = config.countdownSeconds;
    setCountdownValue(remaining);
    if (settings.countdownAudio) playTone('tick');

    const timer = window.setInterval(() => {
      if (cancelled) return;
      remaining -= 1;
      if (remaining > 0) {
        setCountdownValue(remaining);
        if (settings.countdownAudio) playTone('tick');
      } else {
        window.clearInterval(timer);
        setCountdownValue(null);
        void executeShutterCapture();
      }
    }, 1000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [
    sequenceActive,
    photos.length,
    cameraState,
    config.countdownSeconds,
    executeShutterCapture,
    settings.countdownAudio,
  ]);

  function handlePrimaryShutterClick() {
    if (config.countdownSeconds === 0 && !isComplete) {
      void executeShutterCapture();
      return;
    }
    if (sequenceActive) {
      setSequenceActive(false);
      setCountdownValue(null);
      return;
    }
    if (isComplete) {
      onCompleteSession();
      return;
    }
    setSequenceActive(true);
  }

  function handleInstantSnap() {
    setSequenceActive(false);
    setCountdownValue(null);
    void executeShutterCapture();
  }

  function handleRetakeSingle(index: number) {
    setSequenceActive(false);
    setCountdownValue(null);
    const updated = photos.filter((_, idx) => idx !== index);
    onUpdatePhotos(updated);
  }

  function handleRetakeSession() {
    setSequenceActive(false);
    setCountdownValue(null);
    autoArmedRef.current = false;
    onClearRetakeTarget();
    onUpdatePhotos([]);
  }

  async function handleOptionalGalleryImport(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (files.length === 0) return;

    setUploadingFiles(true);
    try {
      const next = [...photos];
      for (const file of files) {
        if (retakeTargetIndex !== null && retakeTargetIndex < next.length) {
          const processed = await processUploadedPhotoFile(file);
          next[retakeTargetIndex] = processed;
          onClearRetakeTarget();
          break;
        }
        if (next.length >= config.photoCount) break;
        const processed = await processUploadedPhotoFile(file);
        next.push(processed);
      }
      onUpdatePhotos(next);
    } finally {
      setUploadingFiles(false);
    }
  }

  const latestPhoto = photos.length > 0 ? photos[photos.length - 1] : null;

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-4 sm:py-6 space-y-5">
      {/* Compact Booth Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToSession}
            className="min-h-[44px] px-3.5 py-2 rounded-lg border border-stone-300 bg-white text-xs font-medium text-[#141413] hover:bg-stone-50 cursor-pointer"
          >
            Back to Setup
          </button>
          <div className="text-sm font-medium text-[#141413] tabular-nums">
            {retakeTargetIndex !== null ? (
              <span>
                Retaking Frame {retakeTargetIndex + 1} / {config.photoCount}
              </span>
            ) : (
              <span>
                Photo {Math.min(photos.length + (isComplete ? 0 : 1), config.photoCount)} /{' '}
                {config.photoCount}
              </span>
            )}
            <span className="text-[#63615C] ml-2">
              · {config.countdownSeconds === 0 ? 'Manual Shutter' : `${config.countdownSeconds}s Timer`}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {config.livePhotoMode && (
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-mono ${
                liveSupported
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              <Film className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{liveSupported ? 'Live Photo On' : 'Live Photo Motion Only'}</span>
            </span>
          )}
          <button
            type="button"
            onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 bg-white text-xs font-medium text-[#141413] hover:bg-stone-50 cursor-pointer"
          >
            <SwitchCamera className="w-4 h-4" aria-hidden="true" />
            <span>{facing === 'user' ? 'Front' : 'Rear'}</span>
          </button>
          {photos.length > 0 && (
            <button
              type="button"
              onClick={handleRetakeSession}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 bg-white text-xs font-medium text-[#141413] hover:bg-stone-50 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Restart Session</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Viewfinder + Filmstrip Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-4">
          <div className="relative w-full aspect-[4/3] sm:aspect-[16/10] bg-[#141413] rounded-2xl overflow-hidden border border-stone-300 flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${
                facing === 'user' && settings.mirrorFrontCamera ? '-scale-x-100' : ''
              } ${cameraState === 'ready' ? 'opacity-100' : 'opacity-0'}`}
            />

            {cameraState === 'loading' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-white gap-2 p-6 text-center">
                <Camera className="w-8 h-8 text-stone-400" aria-hidden="true" />
                <p className="text-sm font-medium">Requesting camera permission...</p>
                <p className="text-xs text-stone-400">
                  Allow camera access in your browser to launch the automatic countdown session.
                </p>
              </div>
            )}

            {cameraState === 'error' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#181816] text-white p-6 text-center space-y-4">
                <AlertCircle className="w-9 h-9 text-[#E56B63]" aria-hidden="true" />
                <div className="space-y-1.5 max-w-md">
                  <h2 className="text-lg font-semibold">Camera Access Required</h2>
                  <p className="text-xs text-stone-300 leading-relaxed">{cameraError}</p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={startCamera}
                    className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#C82820] text-white text-xs font-semibold hover:bg-[#AA2019] cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Retry Camera Permission</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/10 border border-white/25 text-white text-xs font-semibold hover:bg-white/20 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Import from Gallery Instead</span>
                  </button>
                </div>
              </div>
            )}

            {/* Countdown Overlay */}
            {countdownValue !== null && (
              <div
                aria-live="assertive"
                className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/25"
              >
                <span className="text-7xl sm:text-8xl font-bold text-white tabular-nums drop-shadow-md">
                  {countdownValue}
                </span>
                <span className="text-xs font-mono uppercase tracking-[0.2em] text-white/90 mt-2">
                  Hold Pose · Frame {activeSlotIndex + 1} of {config.photoCount}
                </span>
              </div>
            )}

            {/* Screen Flash Overlay */}
            {flashBurst && (
              <div className="pointer-events-none absolute inset-0 bg-white z-20" />
            )}

            {/* Frame Progress Indicator inside Camera Chrome */}
            <div className="absolute top-3 left-3 px-3 py-1.5 rounded-md bg-black/65 text-white text-xs font-mono tabular-nums">
              {photos.length} / {config.photoCount} captured
            </div>

            {/* Latest Captured Shot Corner Preview */}
            {latestPhoto && (
              <div className="absolute bottom-3 right-3 flex items-center gap-2 bg-black/75 border border-white/20 rounded-lg p-1.5 text-white">
                <img
                  src={latestPhoto.thumbnailUrl}
                  alt="Latest captured shot"
                  className="w-12 h-9 object-cover rounded"
                />
                <span className="text-[11px] font-mono pr-1.5">
                  {latestToast || `Frame 0${photos.length}`}
                </span>
              </div>
            )}
          </div>

          {/* Camera Shutter Bar */}
          <div className="bg-white rounded-xl border border-stone-200 p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              {cameraState === 'ready' && !isComplete && (
                <button
                  type="button"
                  onClick={handleInstantSnap}
                  className="min-h-[44px] px-3.5 py-2 rounded-lg border border-stone-300 text-xs font-medium text-[#141413] hover:bg-stone-50 cursor-pointer"
                >
                  Snap Now
                </button>
              )}
              <span className="text-xs text-[#63615C] hidden sm:inline">
                {sequenceActive
                  ? 'Automatic booth sequence running...'
                  : config.countdownSeconds === 0
                    ? 'Tap shutter button to take each shot.'
                    : 'Camera captures automatically until complete.'}
              </span>
            </div>

            {!isComplete ? (
              <button
                type="button"
                disabled={cameraState !== 'ready'}
                onClick={handlePrimaryShutterClick}
                className={`min-h-[52px] px-6 py-3 rounded-xl font-semibold text-sm inline-flex items-center gap-2.5 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  sequenceActive
                    ? 'bg-stone-900 text-white hover:bg-stone-800'
                    : 'bg-[#C82820] text-white hover:bg-[#AA2019]'
                }`}
              >
                {sequenceActive ? (
                  <>
                    <Pause className="w-5 h-5" aria-hidden="true" />
                    <span>Pause Countdown</span>
                  </>
                ) : (
                  <>
                    <Camera className="w-5 h-5" aria-hidden="true" />
                    <span>
                      {config.countdownSeconds === 0
                        ? `Capture Frame ${activeSlotIndex + 1} / ${config.photoCount}`
                        : retakeTargetIndex !== null
                          ? `Capture Retake (${config.countdownSeconds}s)`
                          : `Resume Auto-Shoot (${config.countdownSeconds}s)`}
                    </span>
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={onCompleteSession}
                className="min-h-[52px] px-6 py-3 rounded-xl bg-[#C82820] text-white font-semibold text-sm inline-flex items-center gap-2 hover:bg-[#AA2019] cursor-pointer"
              >
                <Check className="w-5 h-5" aria-hidden="true" />
                <span>Proceeding to Composition ({photos.length} Photos)</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Subtle Secondary Gallery Upload Link (Never Primary) */}
          <div className="flex items-center justify-between text-xs text-[#63615C] px-1">
            <span>Camera is the primary studio input. Need to pull existing portraits from your device instead?</span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple={retakeTargetIndex === null}
              onChange={handleOptionalGalleryImport}
              className="hidden"
              aria-label="Import optional gallery photos"
            />
            <button
              type="button"
              disabled={uploadingFiles}
              onClick={() => fileInputRef.current?.click()}
              className="text-xs font-medium text-[#141413] underline hover:text-[#C82820] cursor-pointer disabled:opacity-50 whitespace-nowrap ml-2"
            >
              {uploadingFiles ? 'Importing...' : 'Import from gallery'}
            </button>
          </div>
        </div>

        {/* Captured Filmstrip Preview */}
        <aside className="lg:col-span-4 bg-white rounded-xl border border-stone-200 p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#141413]">Session Strip</h2>
            <span className="text-xs font-mono text-[#63615C] tabular-nums">
              {photos.length} / {config.photoCount}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-3">
            {Array.from({ length: config.photoCount }).map((_, idx) => {
              const photo = photos[idx];
              const isNext = !photo && idx === activeSlotIndex;
              return (
                <div
                  key={idx}
                  className={`relative aspect-[4/3] rounded-lg overflow-hidden border ${
                    isNext ? 'border-[#C82820] bg-stone-50' : 'border-stone-200 bg-stone-100'
                  }`}
                >
                  {photo ? (
                    <>
                      <img
                        src={photo.thumbnailUrl}
                        alt={`Captured frame ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/70 text-white text-[10px] font-mono tabular-nums">
                        0{idx + 1}
                      </span>
                      {photo.liveFrames && photo.liveFrames.length > 1 && (
                        <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/70 text-emerald-300 text-[9px] font-mono">
                          LIVE
                        </span>
                      )}
                      {config.allowIndividualRetake && (
                        <button
                          type="button"
                          onClick={() => handleRetakeSingle(idx)}
                          aria-label={`Retake frame ${idx + 1}`}
                          className="absolute bottom-1.5 right-1.5 min-h-[32px] px-2 py-1 rounded bg-black/75 text-white text-[11px] font-medium hover:bg-black cursor-pointer"
                        >
                          Retake
                        </button>
                      )}
                    </>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-[#63615C] text-xs font-mono tabular-nums">
                      <span>0{idx + 1}</span>
                      <span className="text-[10px] mt-0.5">{isNext ? 'Next' : 'Waiting'}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {isComplete && (
            <button
              type="button"
              onClick={onCompleteSession}
              className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#141413] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-stone-800 cursor-pointer"
            >
              <span>Open Composition</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </aside>
      </div>
    </div>
  );
}
