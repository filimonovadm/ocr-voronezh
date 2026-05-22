import { cn } from "@/lib/utils";

export type BadgeTone = "primary" | "success" | "warning" | "danger" | "info" | "muted";

const TONE: Record<BadgeTone, string> = {
  primary: "bg-primary/15 text-primary border border-primary/40",
  success: "bg-success/15 text-success border border-success/40",
  warning: "bg-warning/15 text-warning border border-warning/40",
  danger: "bg-danger/15 text-danger border border-danger/40",
  info: "bg-info/15 text-info border border-info/40",
  muted: "bg-surface-hover text-ink-dim border border-surface-border",
};

interface Props {
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
}

export function Badge({ tone = "muted", children, className }: Props) {
  return <span className={cn("badge", TONE[tone], className)}>{children}</span>;
}
