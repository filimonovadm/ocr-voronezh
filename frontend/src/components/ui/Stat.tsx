import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  label: string;
  value: string | number;
  hint?: string;
  icon?: LucideIcon;
  className?: string;
  accent?: boolean;
}

export function Stat({ label, value, hint, icon: Icon, className, accent }: Props) {
  return (
    <div className={cn("card-surface p-4 relative overflow-hidden", className)}>
      {accent && (
        <div className="absolute -top-12 -right-12 h-32 w-32 rounded-full bg-gradient-primary opacity-30 blur-2xl" />
      )}
      <div className="relative flex items-start justify-between mb-2">
        <span className="section-label">{label}</span>
        {Icon && (
          <Icon className={cn("h-4 w-4", accent ? "text-primary" : "text-ink-muted")} />
        )}
      </div>
      <div className="relative h-display text-3xl text-ink">{value}</div>
      {hint && <div className="relative text-xs text-ink-dim mt-1">{hint}</div>}
    </div>
  );
}
