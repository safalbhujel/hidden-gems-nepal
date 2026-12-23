'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { ZoomIn, ZoomOut, RotateCcw, Check, X, Loader2, Move } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface AvatarCropModalProps {
  isOpen: boolean;
  imageSrc: string | null;
  onClose: () => void;
  onConfirm: (croppedBlob: Blob) => Promise<void>;
  isUploading?: boolean;
}

export function AvatarCropModal({
  isOpen,
  imageSrc,
  onClose,
  onConfirm,
  isUploading = false,
}: AvatarCropModalProps) {
  if (!isOpen || !imageSrc) return null;

  return (
    <AvatarCropDialogInner
      key={imageSrc}
      imageSrc={imageSrc}
      onClose={onClose}
      onConfirm={onConfirm}
      isUploading={isUploading}
    />
  );
}

function AvatarCropDialogInner({
  imageSrc,
  onClose,
  onConfirm,
  isUploading = false,
}: Omit<AvatarCropModalProps, 'isOpen'> & { imageSrc: string }) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [imageState, setImageState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const dragStartRef = useRef({ x: 0, y: 0 });
  const panStartRef = useRef({ x: 0, y: 0 });
  const imgRef = useRef<HTMLImageElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);

  // Mouse pan handlers
  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY };
    panStartRef.current = { ...pan };
  };

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      setPan({
        x: panStartRef.current.x + dx,
        y: panStartRef.current.y + dy,
      });
    },
    [isDragging]
  );

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  // Touch pan handlers for mobile/tablets
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      setIsDragging(true);
      dragStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      panStartRef.current = { ...pan };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDragging || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - dragStartRef.current.x;
    const dy = e.touches[0].clientY - dragStartRef.current.y;
    setPan({
      x: panStartRef.current.x + dx,
      y: panStartRef.current.y + dy,
    });
  };

  const handleTouchEnd = () => {
    setIsDragging(false);
  };

  useEffect(() => {
    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      return () => {
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [isDragging, handleMouseMove, handleMouseUp]);

  // Export cropped circle to Blob
  const handleApply = async () => {
    const img = imgRef.current;
    const viewportSize = viewportRef.current?.clientWidth;
    if (imageState !== 'ready' || !viewportSize || !img?.naturalWidth || !img.naturalHeight) return;
    const canvas = document.createElement('canvas');
    const outputSize = 512;
    canvas.width = outputSize;
    canvas.height = outputSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Circular crop path
    ctx.beginPath();
    ctx.arc(outputSize / 2, outputSize / 2, outputSize / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();

    // Scale calculation
    const naturalWidth = img.naturalWidth;
    const naturalHeight = img.naturalHeight;

    // Base scale to cover 260px viewport
    const baseScale = Math.max(viewportSize / naturalWidth, viewportSize / naturalHeight);
    const displayedWidth = naturalWidth * baseScale * zoom;
    const displayedHeight = naturalHeight * baseScale * zoom;

    // Viewport to canvas scale ratio
    const ratio = outputSize / viewportSize;

    // Draw offset on canvas
    const drawX = (viewportSize / 2 - displayedWidth / 2 + pan.x) * ratio;
    const drawY = (viewportSize / 2 - displayedHeight / 2 + pan.y) * ratio;
    const drawW = displayedWidth * ratio;
    const drawH = displayedHeight * ratio;

    ctx.drawImage(img, drawX, drawY, drawW, drawH);

    canvas.toBlob(
      async (blob) => {
        if (blob) {
          await onConfirm(blob);
        }
      },
      'image/jpeg',
      0.92
    );
  };

  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open && !isUploading) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Backdrop className="site-dialog-backdrop" />
        <Dialog.Popup className="fixed top-1/2 left-1/2 z-61 max-h-[calc(100dvh-1.5rem)] w-[min(28rem,calc(100%_-_1.5rem))] -translate-x-1/2 -translate-y-1/2 space-y-5 overflow-y-auto rounded-2xl border border-white/10 bg-[#0E1317] p-4 text-white shadow-2xl sm:p-6">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <Dialog.Title className="text-base font-semibold text-white tracking-tight">Crop photo</Dialog.Title>
            <Dialog.Description className="mt-0.5 text-xs text-zinc-400">Drag to move. Use the slider to zoom.</Dialog.Description>
          </div>
          <Dialog.Close
            disabled={isUploading}
            aria-label="Close photo crop"
            className="h-8 w-8 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </Dialog.Close>
        </div>

        {/* Circular Viewport Stage */}
        <div className="flex flex-col items-center justify-center py-2">
          <div
            ref={viewportRef}
            className="relative aspect-square w-full max-w-[260px] touch-none cursor-grab select-none overflow-hidden rounded-full ring-2 ring-primary/60 active:cursor-grabbing"
            onMouseDown={handleMouseDown}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
            {/* Overlay hint badge */}
            <div className="absolute top-2 left-1/2 -translate-x-1/2 z-20 pointer-events-none flex items-center gap-1 rounded-full bg-black/60 backdrop-blur-xs px-2.5 py-0.5 text-[10px] text-zinc-300 border border-white/10">
              <Move className="h-2.5 w-2.5" />
              <span>Drag to move</span>
            </div>

            {/* Image being cropped */}
            <div
              className="absolute inset-0 flex items-center justify-center pointer-events-none"
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px)`,
                transition: isDragging ? 'none' : 'transform 0.05s ease-out',
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                ref={imgRef}
                src={imageSrc}
                decoding="async"
                alt="Crop preview"
                draggable={false}
                onLoad={() => setImageState('ready')}
                onError={() => setImageState('failed')}
                className="size-full object-cover"
                style={{ transform: `scale(${zoom})` }}
              />
            </div>
          </div>
        </div>
        {imageState === 'failed' && <p role="alert" className="text-sm text-amber-200">This image could not be opened. Choose another photo.</p>}

        {/* Zoom Controls */}
        <div className="space-y-3 bg-white/[0.03] p-4 rounded-2xl border border-white/5">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span className="font-medium">Zoom</span>
            <span className="font-mono text-zinc-300">{Math.round(zoom * 100)}%</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setZoom((prev) => Math.max(1, +(prev - 0.1).toFixed(2)))}
              className="h-8 w-8 rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-center text-zinc-300 hover:text-white transition-colors cursor-pointer shrink-0"
              title="Zoom out"
            >
              <ZoomOut className="h-4 w-4" />
            </button>

            <input
              type="range"
              aria-label="Photo zoom"
              min={1}
              max={3}
              step={0.02}
              value={zoom}
              onChange={(e) => setZoom(parseFloat(e.target.value))}
              className="w-full accent-primary h-1.5 bg-zinc-700 rounded-lg cursor-pointer"
            />

            <button
              type="button"
              onClick={() => setZoom((prev) => Math.max(1, +(prev + 0.1).toFixed(2)))}
              className="h-8 w-8 rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-center text-zinc-300 hover:text-white transition-colors cursor-pointer shrink-0"
              title="Zoom in"
            >
              <ZoomIn className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              className="h-8 w-8 rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white transition-colors cursor-pointer shrink-0"
              title="Reset crop"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            disabled={isUploading}
            className="text-xs text-zinc-400 hover:text-white hover:bg-white/5"
          >
            Cancel
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={handleApply}
            disabled={isUploading || imageState !== 'ready'}
            className="gap-2 px-5 text-xs font-semibold bg-primary hover:bg-primary/90 text-primary-foreground shadow-md"
          >
            {isUploading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Saving…</span>
              </>
            ) : (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>Save photo</span>
              </>
            )}
          </Button>
        </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
