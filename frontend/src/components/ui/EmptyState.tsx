import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({ icon: Icon, title, description, action, className }: Props) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center py-14 px-6 animate-fade-up",
        className,
      )}
    >
      {Icon && (
        <div className="relative mb-5">
          <div className="absolute inset-0 bg-gradient-primary blur-2xl opacity-30 rounded-full" />
          <div className="relative h-20 w-20 rounded-full bg-surface-card border border-surface-border flex items-center justify-center">
            <Icon className="h-9 w-9 text-primary" strokeWidth={1.5} />
          </div>
        </div>
      )}
      <h3 className="h-display text-xl text-ink mb-2">{title}</h3>
      {description && <p className="text-ink-dim text-sm max-w-[280px] mb-5">{description}</p>}
      {action}
    </div>
  );
}
