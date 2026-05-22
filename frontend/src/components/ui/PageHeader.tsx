import { ChevronLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

interface Props {
  title: string;
  subtitle?: string;
  backTo?: string;
  right?: React.ReactNode;
  showBack?: boolean;
}

export function PageHeader({ title, subtitle, backTo, right, showBack = true }: Props) {
  const navigate = useNavigate();
  return (
    <div className="flex items-center gap-2 mb-4 pt-1">
      {showBack && (
        <button
          onClick={() => (backTo ? navigate(backTo) : navigate(-1))}
          className="h-10 w-10 rounded-full bg-surface-raised border border-surface-border flex items-center justify-center hover:bg-surface-hover transition"
          aria-label="Назад"
        >
          <ChevronLeft className="h-5 w-5 text-ink" />
        </button>
      )}
      <div className="flex-1 min-w-0">
        <h1 className="h-display text-2xl text-ink truncate">{title}</h1>
        {subtitle && <p className="text-xs text-ink-dim truncate">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}
