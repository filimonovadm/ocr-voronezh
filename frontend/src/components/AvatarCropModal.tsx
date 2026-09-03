import { Loader2, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { Modal } from "@/components/ui/Modal";
import {
  AVATAR_DECODE_ERROR,
  centeredCropTransform,
  clampCropTransform,
  cropDrawRect,
  cropScaleRange,
  decodeImage,
  exportCrop,
  type CropTransform,
  type DecodedImage,
} from "@/lib/image";

/** Crop circle diameter relative to the editing surface: the margin shows what gets cut off. */
const CIRCLE_RATIO = 0.82;
const WHEEL_SENSITIVITY = 0.0015;

interface Props {
  file: File;
  onCancel: () => void;
  onSubmit: (blob: Blob) => Promise<void>;
}

export function AvatarCropModal({ file, onCancel, onSubmit }: Props) {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{
    distance: number;
    scale: number;
    midX: number;
    midY: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const onCancelRef = useRef(onCancel);

  const [decoded, setDecoded] = useState<DecodedImage | null>(null);
  const [transform, setTransform] = useState<CropTransform>({ scale: 1, offsetX: 0, offsetY: 0 });
  const [surfaceSize, setSurfaceSize] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    onCancelRef.current = onCancel;
  }, [onCancel]);

  useEffect(() => {
    let cancelled = false;
    let handle: DecodedImage | null = null;

    decodeImage(file)
      .then((image) => {
        handle = image;
        if (cancelled) {
          image.release();
          return;
        }
        setDecoded(image);
        setTransform(centeredCropTransform(image.width, image.height));
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        toast.error(err instanceof Error && err.message ? err.message : AVATAR_DECODE_ERROR);
        onCancelRef.current();
      });

    return () => {
      cancelled = true;
      handle?.release();
    };
  }, [file]);

  useEffect(() => {
    const el = surfaceRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (box) setSurfaceSize(Math.round(Math.min(box.width, box.height)));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const range = useMemo(
    () => (decoded ? cropScaleRange(decoded.width, decoded.height) : null),
    [decoded],
  );

  useEffect(() => {
    const el = surfaceRef.current;
    if (!el || !decoded || !range) return;
    // React's onWheel is registered passively on some targets, so preventDefault
    // there cannot reliably stop the page from scrolling under the gesture.
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      setTransform((current) =>
        clampCropTransform(
          decoded,
          { ...current, scale: current.scale * Math.exp(-event.deltaY * WHEEL_SENSITIVITY) },
          range,
        ),
      );
    };
    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [decoded, range]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !decoded || surfaceSize <= 0) return;

    const frame = requestAnimationFrame(() => {
      const dpr = window.devicePixelRatio || 1;
      const px = Math.max(1, Math.round(surfaceSize * dpr));
      if (canvas.width !== px || canvas.height !== px) {
        canvas.width = px;
        canvas.height = px;
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.clearRect(0, 0, px, px);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";

      const unit = px * CIRCLE_RATIO;
      const rect = cropDrawRect(decoded, transform, unit, px / 2, px / 2);
      ctx.drawImage(decoded.source, rect.dx, rect.dy, rect.dw, rect.dh);

      // Full square minus a reverse-wound circle: dims everything outside the crop.
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, px, px);
      ctx.arc(px / 2, px / 2, unit / 2, 0, Math.PI * 2, true);
      ctx.fillStyle = "rgba(0, 0, 0, 0.62)";
      ctx.fill();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(px / 2, px / 2, unit / 2, 0, Math.PI * 2);
      ctx.lineWidth = Math.max(1, dpr);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
      ctx.stroke();
    });

    return () => cancelAnimationFrame(frame);
  }, [decoded, transform, surfaceSize]);

  const cropUnitPx = surfaceSize * CIRCLE_RATIO;
  const zoomDisabled = !range || range.max <= range.min;
  const sliderValue = zoomDisabled
    ? 0
    : Math.log(transform.scale / range.min) / Math.log(range.max / range.min);

  function beginPinch() {
    const [first, second] = Array.from(pointersRef.current.values());
    if (!first || !second) return;
    pinchRef.current = {
      distance: Math.hypot(first.x - second.x, first.y - second.y),
      scale: transform.scale,
      midX: (first.x + second.x) / 2,
      midY: (first.y + second.y) / 2,
      offsetX: transform.offsetX,
      offsetY: transform.offsetY,
    };
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (!decoded || saving) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 2) beginPinch();
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const pointers = pointersRef.current;
    const previous = pointers.get(e.pointerId);
    if (!previous || !decoded || !range || cropUnitPx <= 0) return;

    const current = { x: e.clientX, y: e.clientY };
    pointers.set(e.pointerId, current);

    if (pointers.size >= 2) {
      const pinch = pinchRef.current;
      const [first, second] = Array.from(pointers.values());
      if (!pinch || !first || !second) return;
      const distance = Math.hypot(first.x - second.x, first.y - second.y);
      const midX = (first.x + second.x) / 2;
      const midY = (first.y + second.y) / 2;
      const factor = pinch.distance > 0 ? distance / pinch.distance : 1;
      setTransform(
        clampCropTransform(
          decoded,
          {
            scale: pinch.scale * factor,
            offsetX: pinch.offsetX + (midX - pinch.midX) / cropUnitPx,
            offsetY: pinch.offsetY + (midY - pinch.midY) / cropUnitPx,
          },
          range,
        ),
      );
      return;
    }

    setTransform((state) =>
      clampCropTransform(
        decoded,
        {
          scale: state.scale,
          offsetX: state.offsetX + (current.x - previous.x) / cropUnitPx,
          offsetY: state.offsetY + (current.y - previous.y) / cropUnitPx,
        },
        range,
      ),
    );
  }

  function handlePointerEnd(e: React.PointerEvent<HTMLDivElement>) {
    pointersRef.current.delete(e.pointerId);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (pointersRef.current.size < 2) pinchRef.current = null;
  }

  function handleZoomSlider(e: React.ChangeEvent<HTMLInputElement>) {
    if (!decoded || !range || zoomDisabled) return;
    const ratio = Number(e.target.value);
    setTransform((state) =>
      clampCropTransform(
        decoded,
        { ...state, scale: range.min * Math.pow(range.max / range.min, ratio) },
        range,
      ),
    );
  }

  async function handleSave() {
    if (!decoded || saving) return;
    setSaving(true);
    let blob: Blob;
    try {
      blob = await exportCrop(decoded, transform);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : AVATAR_DECODE_ERROR);
      setSaving(false);
      return;
    }
    await onSubmit(blob);
    setSaving(false);
  }

  return (
    <Modal
      open
      onClose={() => {
        if (!saving) onCancel();
      }}
      title="Фото профиля"
    >
      <div
        ref={surfaceRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        className="relative mx-auto aspect-square w-full max-w-[min(288px,52dvh)] touch-none select-none overflow-hidden rounded-2xl border border-surface-border bg-black/50 cursor-grab active:cursor-grabbing"
      >
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
        {!decoded && (
          <div className="absolute inset-0 flex items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-ink-dim" />
          </div>
        )}
      </div>

      <p className="mt-3 text-center text-xs text-ink-muted">
        Перетащите фото и настройте масштаб — в круг попадёт то, что увидят остальные.
      </p>

      <div className="mt-4">
        <label htmlFor="avatar-zoom" className="section-label mb-1.5 block">
          Масштаб
        </label>
        <div className="flex items-center gap-3">
          <ZoomOut aria-hidden className="h-4 w-4 shrink-0 text-ink-muted" />
          <input
            id="avatar-zoom"
            type="range"
            min={0}
            max={1}
            step={0.001}
            value={sliderValue}
            onChange={handleZoomSlider}
            disabled={zoomDisabled || saving}
            autoFocus
            aria-label="Масштаб фото"
            className="h-1.5 w-full min-w-0 cursor-pointer appearance-none rounded-full bg-surface-hover accent-primary disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
          />
          <ZoomIn aria-hidden className="h-4 w-4 shrink-0 text-ink-muted" />
        </div>
      </div>

      <div className="sticky bottom-0 -mx-5 -mb-5 grid grid-cols-2 gap-2 border-t border-surface-border bg-surface-card px-5 pb-5 pt-4">
        <button type="button" onClick={onCancel} disabled={saving} className="btn-ghost">
          Отмена
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || !decoded}
          className="btn-primary"
        >
          {saving ? "Сохранение..." : "Сохранить"}
        </button>
      </div>
    </Modal>
  );
}
