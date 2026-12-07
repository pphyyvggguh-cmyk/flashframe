import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  Film,
  Image as ImageIcon,
  Mail,
  Printer,
  Send,
  Share2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  exportCompositionAsImage,
  exportCompositionAsPdf,
  renderHighResDataUrl,
} from '../engine/exportEngine';
import { getRenderDimensions, OUTPUT_FORMATS } from '../engine/formats';
import { createAnimatedGifFromDataUrls } from '../engine/gifEncoder';
import { getThemeById } from '../engine/themeLibrary';
import type {
  AcquiredAssetRecord,
  AppSettings,
  CapturedPhoto,
  F1TeamLineupConfig,
  OutputFormat,
  PhotoCount,
  ThemeAssetMap,
  ThemeId,
} from '../types/photobooth';
import { CompositionCanvas } from './CompositionCanvas';

interface ExportViewProps {
  themeId: ThemeId;
  photoCount: PhotoCount;
  outputFormat: OutputFormat;
  photos: CapturedPhoto[];
  assets: ThemeAssetMap;
  assetRecords?: Record<string, AcquiredAssetRecord>;
  lineups: F1TeamLineupConfig;
  settings: AppSettings;
  onBackToPreview: () => void;
}

interface EmailStatus {
  checked: boolean;
  configured: boolean;
  provider: string | null;
}

export function ExportView({
  themeId,
  photoCount,
  outputFormat,
  photos,
  assets,
  assetRecords,
  lineups,
  settings,
  onBackToPreview,
}: ExportViewProps) {
  const [busyAction, setBusyAction] = useState<'png' | 'jpg' | 'pdf' | 'share' | 'email' | 'gif' | null>(null);
  const [exportMessage, setExportMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const livePhotoFrames = photos.find((p) => p.liveFrames && p.liveFrames.length > 1);

  const [emailStatus, setEmailStatus] = useState<EmailStatus>({
    checked: false,
    configured: false,
    provider: null,
  });
  const [recipientEmail, setRecipientEmail] = useState('');
  const [emailNote, setEmailNote] = useState('');
  const [emailFeedback, setEmailFeedback] = useState<{
    kind: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  const theme = getThemeById(themeId);
  const formatSpec = OUTPUT_FORMATS[outputFormat];
  const renderDims = getRenderDimensions(outputFormat, 'export', settings.lowMemorySafeMode);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/email/status')
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled) {
          setEmailStatus({
            checked: true,
            configured: Boolean(data.configured),
            provider: data.provider || null,
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setEmailStatus({ checked: true, configured: false, provider: null });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const buildRequest = () => ({
    themeId,
    photoCount,
    outputFormat,
    photos,
    assets,
    assetRecords,
    lineups,
    settings,
  });

  async function handleExport(kind: 'png' | 'jpg' | 'pdf') {
    setBusyAction(kind);
    setExportMessage(null);
    try {
      if (kind === 'pdf') {
        await exportCompositionAsPdf(buildRequest());
        setExportMessage({
          kind: 'success',
          text: `Print-ready PDF (${formatSpec.widthMm}×${formatSpec.heightMm} mm · ${renderDims.dpi} DPI) downloaded.`,
        });
      } else {
        await exportCompositionAsImage(buildRequest(), kind);
        setExportMessage({
          kind: 'success',
          text: `High-resolution ${kind.toUpperCase()} (${renderDims.width}×${renderDims.height} px) downloaded.`,
        });
      }
    } catch (err) {
      setExportMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Export failed due to browser memory limits.',
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleNativeShare() {
    setBusyAction('share');
    setExportMessage(null);
    try {
      const { dataUrl } = await renderHighResDataUrl(buildRequest(), 'image/png');
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const file = new File([blob], `flashframe-${themeId}-${outputFormat}.png`, {
        type: 'image/png',
      });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `FLASHFRAME — ${theme.name}`,
          text: 'Created with FLASHFRAME Photobooth Studio',
          files: [file],
        });
        setExportMessage({ kind: 'success', text: 'Shared successfully.' });
      } else {
        setExportMessage({
          kind: 'error',
          text: 'Direct file sharing is not supported in this browser. Use Download PNG or JPG above.',
        });
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setExportMessage(null);
      } else {
        setExportMessage({
          kind: 'error',
          text: 'Could not open system share sheet. Download PNG or JPG directly.',
        });
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function handleExportLiveGif(photoIndex: number) {
    const target = photos[photoIndex];
    if (!target?.liveFrames || target.liveFrames.length < 2) return;
    setBusyAction('gif');
    setExportMessage(null);
    try {
      const gifBlob = await createAnimatedGifFromDataUrls(target.liveFrames, {
        maxWidth: 360,
        delayCs: 11,
      });
      const url = URL.createObjectURL(gifBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `flashframe-${themeId}-live-frame0${photoIndex + 1}.gif`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      setExportMessage({
        kind: 'success',
        text: `Live Photo GIF for Frame 0${photoIndex + 1} downloaded.`,
      });
    } catch (err) {
      setExportMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'GIF export failed.',
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSendEmail(event: React.FormEvent) {
    event.preventDefault();
    setEmailFeedback(null);

    const trimmed = recipientEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
      setEmailFeedback({
        kind: 'error',
        text: 'Please enter a valid email address.',
      });
      return;
    }

    setBusyAction('email');
    try {
      const { dataUrl } = await renderHighResDataUrl(buildRequest(), 'image/jpeg');
      const response = await fetch('/api/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: trimmed,
          themeName: theme.name,
          formatLabel: `${formatSpec.label} (${renderDims.width}×${renderDims.height} px)`,
          note: emailNote.trim(),
          imageDataUrl: dataUrl,
        }),
      });
      const payload = await response.json();

      if (!response.ok || !payload.ok) {
        setEmailFeedback({
          kind: payload.configured === false ? 'info' : 'error',
          text: payload.error || 'Email delivery failed.',
        });
        return;
      }

      setEmailFeedback({
        kind: 'success',
        text: `Photobooth print sent to ${trimmed}.`,
      });
      setRecipientEmail('');
      setEmailNote('');
    } catch {
      setEmailFeedback({
        kind: 'error',
        text: 'Network error while reaching the email delivery server. Download your print locally instead.',
      });
    } finally {
      setBusyAction(null);
    }
  }

  if (photos.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-[#141413]">Nothing Ready to Export</h1>
        <p className="text-sm text-[#57544E]">
          Complete a photobooth session first, then return here to download HD files or send via email.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.16em] uppercase text-[#63615C]">
            Step 5 · HD Export & Email Delivery
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-[#141413]">
            Deliver Your Print
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#63615C] mt-1 tabular-nums">
            <span>{theme.name}</span>
            <span aria-hidden="true">·</span>
            <span>{formatSpec.label}</span>
            <span aria-hidden="true">·</span>
            <span>{renderDims.width}×{renderDims.height} px</span>
            <span aria-hidden="true">·</span>
            <span>{renderDims.dpi} DPI</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onBackToPreview}
          className="min-h-[44px] px-4 py-2 rounded-lg border border-stone-300 bg-white text-xs font-semibold text-[#141413] hover:bg-stone-50 cursor-pointer"
        >
          Back to Preview & Crop
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Final Print Preview */}
        <div className="lg:col-span-5 bg-[#E8E4DA] rounded-2xl border border-stone-200 p-6 flex items-center justify-center min-h-[380px]">
          <div className="w-full h-[460px] flex items-center justify-center">
            <CompositionCanvas
              themeId={themeId}
              photoCount={photoCount}
              outputFormat={outputFormat}
              photos={photos}
              assets={assets}
              assetRecords={assetRecords}
              lineups={lineups}
              className="h-full w-full"
            />
          </div>
        </div>

        {/* Download & Email Controls */}
        <div className="lg:col-span-7 space-y-6">
          <section className="bg-white rounded-xl border border-stone-200 p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#141413]">Download & Print</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => handleExport('png')}
                className="min-h-[52px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#141413] text-white text-sm font-semibold hover:bg-stone-800 cursor-pointer disabled:opacity-50"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>{busyAction === 'png' ? 'Rendering PNG...' : 'Download HD PNG'}</span>
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => handleExport('jpg')}
                className="min-h-[52px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-stone-300 bg-white text-[#141413] text-sm font-semibold hover:bg-stone-50 cursor-pointer disabled:opacity-50"
              >
                <ImageIcon className="w-4 h-4" aria-hidden="true" />
                <span>{busyAction === 'jpg' ? 'Rendering JPG...' : 'Download Quality JPG'}</span>
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => handleExport('pdf')}
                className="min-h-[52px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#C82820] text-white text-sm font-semibold hover:bg-[#AA2019] cursor-pointer disabled:opacity-50"
              >
                <FileText className="w-4 h-4" aria-hidden="true" />
                <span>{busyAction === 'pdf' ? 'Building PDF...' : 'Export Print PDF (300 DPI)'}</span>
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleNativeShare}
                className="min-h-[52px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-stone-300 bg-white text-[#141413] text-sm font-semibold hover:bg-stone-50 cursor-pointer disabled:opacity-50"
              >
                <Share2 className="w-4 h-4" aria-hidden="true" />
                <span>{busyAction === 'share' ? 'Preparing Share...' : 'Share Image'}</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[52px] sm:col-span-2 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-stone-300 bg-stone-50 text-[#141413] text-sm font-semibold hover:bg-stone-100 cursor-pointer"
              >
                <Printer className="w-4 h-4" aria-hidden="true" />
                <span>Print Photobooth Copy</span>
              </button>
            </div>

            {livePhotoFrames && (
              <div className="pt-3 border-t border-stone-200 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#141413]">
                  <Film className="w-4 h-4 text-[#C82820]" aria-hidden="true" />
                  <span>Live Photo Exports (Animated GIF & Video Clips)</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {photos.map((photo, idx) =>
                    photo.liveFrames && photo.liveFrames.length > 1 ? (
                      <div key={photo.id} className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => handleExportLiveGif(idx)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-medium text-[#141413] hover:bg-stone-50 cursor-pointer"
                        >
                          Frame 0{idx + 1} GIF
                        </button>
                        {photo.liveClipUrl && (
                          <a
                            href={photo.liveClipUrl}
                            download={`flashframe-live-frame0${idx + 1}.${photo.liveClipMime?.includes('mp4') ? 'mp4' : 'webm'}`}
                            className="min-h-[38px] inline-flex items-center px-3 py-1.5 rounded-lg border border-stone-300 bg-stone-50 text-xs font-medium text-[#141413] hover:bg-stone-100"
                          >
                            Video
                          </a>
                        )}
                      </div>
                    ) : null
                  )}
                </div>
              </div>
            )}

            {exportMessage && (
              <div
                role="status"
                className={`p-3.5 rounded-lg border text-xs flex items-start gap-2.5 ${
                  exportMessage.kind === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-red-50 border-red-200 text-red-900'
                }`}
              >
                {exportMessage.kind === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <span>{exportMessage.text}</span>
              </div>
            )}
          </section>

          {/* Send via Email */}
          <section className="bg-white rounded-xl border border-stone-200 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#141413]" aria-hidden="true" />
                <h2 className="text-base font-semibold text-[#141413]">Send via Email</h2>
              </div>
              {emailStatus.checked && (
                <span className="text-xs text-[#63615C]">
                  {emailStatus.configured
                    ? `Provider ready (${emailStatus.provider})`
                    : 'Server email setup required'}
                </span>
              )}
            </div>

            {emailStatus.checked && !emailStatus.configured && (
              <div className="p-3.5 rounded-lg bg-stone-50 border border-stone-200 text-xs text-[#4A4843] space-y-1">
                <p className="font-semibold text-[#141413]">
                  Email credentials are not configured on the server yet
                </p>
                <p>
                  To enable direct email delivery, configure SMTP (<span className="font-mono">SMTP_HOST</span>, <span className="font-mono">SMTP_USER</span>, <span className="font-mono">SMTP_PASS</span>, <span className="font-mono">SMTP_FROM</span>) or Resend (<span className="font-mono">RESEND_API_KEY</span>, <span className="font-mono">RESEND_FROM</span>) in server environment variables. Until configured, use Download PNG, JPG, or Print PDF above.
                </p>
              </div>
            )}

            <form onSubmit={handleSendEmail} className="space-y-3">
              <div>
                <label htmlFor="recipient-email" className="block text-xs font-medium text-[#141413] mb-1">
                  Recipient Email Address
                </label>
                <input
                  id="recipient-email"
                  type="email"
                  required
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="guest@example.com"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-stone-300 bg-white text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
                />
              </div>

              <div>
                <label htmlFor="email-note" className="block text-xs font-medium text-[#141413] mb-1">
                  Personal Note (Optional)
                </label>
                <input
                  id="email-note"
                  type="text"
                  maxLength={200}
                  value={emailNote}
                  onChange={(e) => setEmailNote(e.target.value)}
                  placeholder="Memories from tonight's booth"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-stone-300 bg-white text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
                />
              </div>

              <button
                type="submit"
                disabled={busyAction !== null || (emailStatus.checked && !emailStatus.configured)}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#141413] text-white text-sm font-semibold hover:bg-stone-800 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>
                  {busyAction === 'email'
                    ? 'Sending Email...'
                    : emailStatus.checked && !emailStatus.configured
                      ? 'Configure Server Email to Enable'
                      : 'Send Photobooth Result'}
                </span>
              </button>
            </form>

            {emailFeedback && (
              <div
                role="status"
                className={`p-3.5 rounded-lg border text-xs flex items-start gap-2.5 ${
                  emailFeedback.kind === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : emailFeedback.kind === 'info'
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-red-50 border-red-200 text-red-900'
                }`}
              >
                {emailFeedback.kind === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <span>{emailFeedback.text}</span>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
