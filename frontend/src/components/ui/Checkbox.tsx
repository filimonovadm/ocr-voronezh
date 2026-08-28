import { forwardRef, useId } from "react";
import { cn } from "@/lib/utils";

export interface CheckboxProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "children"> {
  label: React.ReactNode;
  description?: React.ReactNode;
  error?: string;
  containerClassName?: string;
  labelClassName?: string;
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, description, error, className, containerClassName, labelClassName, id, ...inputProps },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? `checkbox-${autoId}`;
  const descriptionId = description ? `${inputId}-description` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = [descriptionId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cn("min-w-0", containerClassName)}>
      <div className="flex items-start gap-2.5">
        <input
          {...inputProps}
          ref={ref}
          id={inputId}
          type="checkbox"
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          className={cn(
            "mt-0.5 h-4 w-4 rounded border-surface-border accent-primary shrink-0 cursor-pointer",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
            "focus-visible:ring-offset-2 focus-visible:ring-offset-bg",
            "disabled:cursor-not-allowed disabled:opacity-50",
            error && "outline outline-1 outline-offset-1 outline-danger",
            className,
          )}
        />
        <label
          htmlFor={inputId}
          className={cn(
            "min-w-0 flex-1 leading-relaxed cursor-pointer select-none break-words",
            // labelClassName полностью заменяет размер/цвет: иначе конфликтующие
            // Tailwind-утилиты разрешались бы порядком в CSS, а не намерением вызова.
            labelClassName ? labelClassName : "text-xs text-ink-dim",
          )}
        >
          {label}
          {description && (
            <span id={descriptionId} className="mt-1 block text-[11px] leading-relaxed text-ink-muted">
              {description}
            </span>
          )}
        </label>
      </div>
      {error && (
        <p id={errorId} role="alert" className="mt-1.5 pl-[26px] text-xs font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  );
});
