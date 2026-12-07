import { Camera, Download, Film, FolderOpen, Printer, Trash2 } from 'lucide-react';
import { OUTPUT_FORMATS } from '../engine/formats';
import { getThemeById } from '../engine/themeLibrary';
import type { SavedSession } from '../types/photobooth';

interface CreationsViewProps {
  sessions: SavedSession[];
  onStartPhotobooth: () => void;
  onOpenSavedSession: (session: SavedSession) => void;
  onDeleteSavedSession: (id: string) => Promise<void>;
}

export function CreationsView({
  sessions,
  onStartPhotobooth,
  onOpenSavedSession,
  onDeleteSavedSession,
}: CreationsViewProps) {
  function handleDownloadThumbnail(session: SavedSession) {
    const link = document.createElement('a');
    link.href = session.previewThumbnailUrl;
    link.download = `flashframe-${session.themeId}-${session.outputFormat}.jpg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-medium tracking-[0.16em] uppercase text-[#63615C]">
            Studio Archive
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-[#141413]">My Creations</h1>
          <p className="text-sm text-[#57544E]">
            Your saved photobooth prints and Live Photo sessions stored locally on this device.
          </p>
        </div>
        <button
          type="button"
          onClick={onStartPhotobooth}
          className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#C82820] text-white text-xs font-semibold hover:bg-[#AA2019] cursor-pointer"
        >
          <Camera className="w-4 h-4" aria-hidden="true" />
          <span>New Booth Session</span>
        </button>
      </div>

      {sessions.length === 0 ? (
        <div className="bg-white rounded-xl border border-stone-200 p-12 text-center space-y-4">
          <FolderOpen className="w-9 h-9 text-stone-400 mx-auto" aria-hidden="true" />
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-lg font-semibold text-[#141413]">No Saved Creations Yet</h2>
            <p className="text-sm text-[#57544E]">
              Take a photobooth sequence and tap Save Creation in Preview to keep it here for 300 DPI PDF exports, printing, and Live Photo replays.
            </p>
          </div>
          <button
            type="button"
            onClick={onStartPhotobooth}
            className="min-h-[46px] px-5 py-2.5 rounded-lg bg-[#141413] text-white text-xs font-semibold hover:bg-stone-800 cursor-pointer"
          >
            Start Photobooth
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {sessions.map((session) => {
            const theme = getThemeById(session.themeId);
            const fmt = OUTPUT_FORMATS[session.outputFormat];
            const hasLive = session.photos.some(
              (p) => (p.liveFrames && p.liveFrames.length > 1) || Boolean(p.liveClipUrl)
            );
            return (
              <div
                key={session.id}
                className="bg-white rounded-xl border border-stone-200 p-4 flex flex-col justify-between gap-4"
              >
                <div className="relative bg-[#F2EFE8] rounded-lg h-60 p-3 flex items-center justify-center overflow-hidden">
                  <img
                    src={session.previewThumbnailUrl}
                    alt={`${theme.name} creation`}
                    className="max-h-full max-w-full object-contain rounded-sm shadow-sm"
                  />
                  {hasLive && (
                    <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-black/75 text-white text-[10px] font-mono">
                      <Film className="w-3 h-3" aria-hidden="true" />
                      <span>LIVE</span>
                    </span>
                  )}
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs text-[#63615C] tabular-nums">
                    <span>{session.photoCount} Photos</span>
                    <span aria-hidden="true">·</span>
                    <span>{fmt.shortLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{new Date(session.createdAt).toLocaleDateString()}</span>
                  </div>
                  <h2 className="text-base font-semibold text-[#141413]">{theme.name}</h2>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenSavedSession(session)}
                    className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#141413] text-white text-xs font-semibold hover:bg-stone-800 cursor-pointer"
                  >
                    <span>Open & Export</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadThumbnail(session)}
                    aria-label={`Quick download ${theme.name} preview`}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-stone-200 text-[#141413] hover:bg-stone-50 cursor-pointer"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenSavedSession(session);
                      setTimeout(() => window.print(), 350);
                    }}
                    aria-label={`Print ${theme.name} creation`}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-stone-200 text-[#141413] hover:bg-stone-50 cursor-pointer"
                  >
                    <Printer className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSavedSession(session.id)}
                    aria-label={`Delete saved ${theme.name} creation`}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-stone-200 text-stone-600 hover:text-red-700 hover:border-red-200 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
