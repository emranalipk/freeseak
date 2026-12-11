'use client';

import { useRef, useState } from 'react';
import { ChevronsLeftRight, RefreshCw } from 'lucide-react';

interface CompareSliderProps {
  beforeSrc: string;
  /** null while the first preview is still processing */
  afterSrc: string | null;
  width: number;
  height: number;
  busy?: boolean;
  /** when true, show the untouched original instead of the result */
  peek?: boolean;
  /** v1.10.0: "fit" scales the image into the viewer; "full" shows the
      natural resolution at fullW wide (before/after share dimensions) */
  zoom?: 'fit' | 'full';
  /** natural (100%) width used in "full" zoom */
  fullW?: number;
}

function clampPos(v: number) {
  return Math.min(100, Math.max(0, v));
}

export function CompareSlider({
  beforeSrc,
  afterSrc,
  width,
  height,
  busy,
  peek,
  zoom = 'fit',
  fullW,
}: CompareSliderProps) {
  const [pos, setPos] = useState(50);
  /* the content box the pointer math anchors to: the whole viewer in
     "fit", the scrollable natural-size image in "full" */
  const contentRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const isFull = zoom === 'full';
  const iw = Math.max(1, isFull ? (fullW ?? width) : width);

  const updateFromClientX = (clientX: number) => {
    const el = contentRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0) return;
    setPos(clampPos(((clientX - rect.left) / rect.width) * 100));
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromClientX(e.clientX);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging.current) updateFromClientX(e.clientX);
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    dragging.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // pointer capture already released
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 2;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setPos((p) => clampPos(p - step));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setPos((p) => clampPos(p + step));
    }
  };

  const imgClass = isFull
    ? 'pointer-events-none block h-auto w-full'
    : 'pointer-events-none absolute inset-0 h-full w-full object-contain';

  return (
    <div
      className={`relative w-full cursor-ew-resize select-none rounded-xl border border-border bg-muted ${
        isFull ? 'max-h-[70vh] overflow-auto' : 'overflow-hidden'
      }`}
      style={isFull ? undefined : { aspectRatio: `${Math.max(1, width)} / ${Math.max(1, height)}`, touchAction: 'none' }}
      data-testid="compare-slider"
    >
      <div
        ref={contentRef}
        className={isFull ? 'relative w-full' : 'absolute inset-0'}
        style={isFull ? { width: iw } : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <img
          src={beforeSrc}
          alt="Original image, before enhancement"
          draggable={false}
          className={imgClass}
        />
        {afterSrc && !peek ? (
          <div className="absolute inset-0" style={{ clipPath: `inset(0 0 0 ${pos}%)` }}>
            <img
              src={afterSrc}
              alt="Enhanced image, after processing"
              draggable={false}
              className={imgClass}
            />
          </div>
        ) : null}

        {/* Divider handle */}
        <div className="absolute inset-y-0" style={{ left: `${pos}%` }}>
          <div className="absolute inset-y-0 left-0 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_6px_rgba(0,0,0,0.35)]" />
          <button
            type="button"
            role="slider"
            aria-label="Comparison position"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(pos)}
            aria-orientation="horizontal"
            onKeyDown={onKeyDown}
            className="absolute top-1/2 left-0 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-md transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <ChevronsLeftRight className="size-5" aria-hidden />
          </button>
        </div>

        {/* Labels */}
        {peek ? (
          <span className="absolute left-2 top-2 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white">
            Original (unedited)
          </span>
        ) : (
          <>
            <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white">
              Before
            </span>
            <span className="absolute right-2 top-2 rounded-full bg-mint px-2.5 py-1 text-[11px] font-semibold text-white">
              After
            </span>
          </>
        )}

        {busy ? (
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 bg-black/55 py-2 text-[13px] text-white">
            <RefreshCw className="size-3.5 animate-spin" aria-hidden />
            Enhancing preview…
          </div>
        ) : null}
      </div>
    </div>
  );
}
