import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  value: number;
  size?: number;
  className?: string;
  interactive?: boolean;
  onChange?: (v: number) => void;
}

export function StarRating({ value, size = 16, className, interactive, onChange }: Props) {
  return (
    <div className={cn("inline-flex items-center gap-0.5", className)}>
      {[1, 2, 3, 4, 5].map((i) => {
        const filled = i <= Math.round(value);
        const partial = !filled && i - 1 < value && i > value;
        const Cmp = interactive ? "button" : "span";
        return (
          <Cmp
            key={i}
            type={interactive ? "button" : undefined}
            onClick={interactive ? () => onChange?.(i) : undefined}
            className={cn(
              interactive && "cursor-pointer transition-transform hover:scale-110 active:scale-95",
            )}
          >
            <Star
              className={cn(
                filled ? "fill-warning text-warning" : partial ? "fill-warning/50 text-warning" : "text-surface-border",
              )}
              style={{ width: size, height: size }}
              strokeWidth={1.5}
            />
          </Cmp>
        );
      })}
    </div>
  );
}
