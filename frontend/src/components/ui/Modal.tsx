import { X } from "lucide-react";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

interface Props {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  className?: string;
}

export function Modal({ open, onClose, title, children, className }: Props) {
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;

  // Порталим в body: анимация animate-fade-up стоит на половине страниц и держит
  // transform после завершения (fill-mode both), а любой transform делает элемент
  // containing block для position: fixed. Без портала оверлей схлопывается до
  // размеров анимированного родителя, и модалка уезжает за экран.
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center sm:p-4 animate-fade-in">
      <button
        onClick={onClose}
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        aria-label="Закрыть"
      />
      <div
        className={cn(
          "relative w-full max-w-[480px] mx-auto max-h-[92dvh] overflow-y-auto overscroll-contain bg-surface-card border-t border-surface-border sm:border rounded-t-3xl sm:rounded-3xl shadow-card animate-scale-in",
          className,
        )}
      >
        <div className="flex items-center justify-between p-5 pb-3">
          <h3 className="h-display text-xl text-ink">{title}</h3>
          <button
            onClick={onClose}
            className="h-9 w-9 rounded-full bg-surface-hover flex items-center justify-center text-ink-dim hover:text-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-5 pt-2">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
