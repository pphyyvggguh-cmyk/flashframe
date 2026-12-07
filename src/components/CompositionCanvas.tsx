import { useEffect, useRef, useState } from 'react';
import { renderCompositionToCanvas } from '../engine/compositionRenderer';
import { computeComposition } from '../engine/layoutEngine';
import type {
  AcquiredAssetRecord,
  CapturedPhoto,
  F1TeamLineupConfig,
  OutputFormat,
  PhotoCount,
  ThemeAssetMap,
  ThemeId,
} from '../types/photobooth';

interface CompositionCanvasProps {
  themeId: ThemeId;
  photoCount: PhotoCount;
  outputFormat: OutputFormat;
  photos: CapturedPhoto[];
  assets: ThemeAssetMap;
  assetRecords?: Record<string, AcquiredAssetRecord>;
  lineups: F1TeamLineupConfig;
  selectedWindowIndex?: number | null;
  previewPlaceholderMode?: boolean;
  onSelectWindow?: (index: number) => void;
  className?: string;
  testId?: string;
}

export function CompositionCanvas({
  themeId,
  photoCount,
  outputFormat,
  photos,
  assets,
  assetRecords,
  lineups,
  selectedWindowIndex = null,
  previewPlaceholderMode = false,
  onSelectWindow,
  className = '',
  testId,
}: CompositionCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [rendering, setRendering] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const composition = computeComposition(themeId, photoCount, outputFormat, 'preview', false);

  useEffect(() => {
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas) return;

    setRendering(true);
    setError(null);

    renderCompositionToCanvas(canvas, {
      composition,
      photos,
      assets,
      assetRecords,
      lineups,
      selectedWindowIndex,
      previewPlaceholderMode,
    })
      .then(() => {
        if (!cancelled) setRendering(false);
      })
      .catch((err) => {
        if (!cancelled) {
          setRendering(false);
          setError(err instanceof Error ? err.message : 'Preview render failed');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [composition, photos, assets, assetRecords, lineups, selectedWindowIndex, previewPlaceholderMode]);

  function handleCanvasClick(event: React.MouseEvent<HTMLCanvasElement>) {
    if (!onSelectWindow || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const nx = (event.clientX - rect.left) / Math.max(1, rect.width);
    const ny = (event.clientY - rect.top) / Math.max(1, rect.height);

    for (const win of composition.windows) {
      if (nx >= win.x && nx <= win.x + win.width && ny >= win.y && ny <= win.y + win.height) {
        onSelectWindow(win.index);
        return;
      }
    }
  }

  return (
    <div className={`relative flex items-center justify-center ${className}`}>
      <canvas
        ref={canvasRef}
        data-testid={testId}
        onClick={handleCanvasClick}
        style={{
          aspectRatio: `${composition.canvasWidth} / ${composition.canvasHeight}`,
        }}
        className={`max-h-full max-w-full w-auto h-auto rounded-sm shadow-sm ${
          onSelectWindow ? 'cursor-pointer' : ''
        }`}
        aria-label={`${composition.theme.name} ${photoCount}-photo ${composition.formatSpec.label} composition`}
      />
      {rendering && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-stone-100/40">
          <span className="text-xs font-medium text-stone-700 bg-white/90 px-2.5 py-1 rounded">
            Rendering...
          </span>
        </div>
      )}
      {error && (
        <div className="absolute inset-0 flex items-center justify-center bg-stone-100 p-4 text-center">
          <p className="text-xs text-red-700">{error}</p>
        </div>
      )}
    </div>
  );
}
