import { useMemo } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn, isSameDay } from "@/lib/utils";

const DAY_SHORT = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
const MONTH_FULL = [
  "ЯНВАРЬ",
  "ФЕВРАЛЬ",
  "МАРТ",
  "АПРЕЛЬ",
  "МАЙ",
  "ИЮНЬ",
  "ИЮЛЬ",
  "АВГУСТ",
  "СЕНТЯБРЬ",
  "ОКТЯБРЬ",
  "НОЯБРЬ",
  "ДЕКАБРЬ",
];

function startOfISOWeek(date: Date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function buildWeek(anchor: Date): Date[] {
  const start = startOfISOWeek(anchor);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
}

function monthLabel(week: Date[]): string {
  const first = week[0];
  const last = week[6];
  if (first.getMonth() === last.getMonth()) {
    return `${MONTH_FULL[first.getMonth()]} ${first.getFullYear()}`;
  }
  const a = MONTH_FULL[first.getMonth()].slice(0, 3);
  const b = MONTH_FULL[last.getMonth()].slice(0, 3);
  return `${a} — ${b} ${last.getFullYear()}`;
}

interface WeekStripProps {
  selectedDate: Date;
  onSelect: (date: Date) => void;
  className?: string;
}

export function WeekStrip({ selectedDate, onSelect, className }: WeekStripProps) {
  const week = useMemo(() => buildWeek(selectedDate), [selectedDate]);
  const today = useMemo(() => {
    const t = new Date();
    t.setHours(0, 0, 0, 0);
    return t;
  }, []);

  const goPrev = () => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() - 7);
    onSelect(d);
  };
  const goNext = () => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() + 7);
    onSelect(d);
  };
  const goToday = () => onSelect(today);

  const showTodayJump = !week.some((d) => isSameDay(d, today));

  return (
    <div
      className={cn(
        "sticky top-14 md:top-16 z-30 -mx-6 md:-mx-8 px-6 md:px-8",
        "bg-bg/85 backdrop-blur-xl border-b border-surface-border",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3 pt-3 pb-2">
        <button
          type="button"
          onClick={goPrev}
          aria-label="Предыдущая неделя"
          className="h-9 w-9 rounded-full bg-surface-raised border border-surface-border flex items-center justify-center text-ink-dim hover:text-ink hover:bg-surface-hover hover:border-primary/40 transition active:scale-95"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <span className="h-display text-base md:text-lg text-ink tracking-wide truncate">
            {monthLabel(week)}
          </span>
          {showTodayJump && (
            <button
              type="button"
              onClick={goToday}
              className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary px-2 py-0.5 rounded-full border border-primary/40 hover:bg-primary/10 transition"
            >
              Сегодня
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={goNext}
          aria-label="Следующая неделя"
          className="h-9 w-9 rounded-full bg-surface-raised border border-surface-border flex items-center justify-center text-ink-dim hover:text-ink hover:bg-surface-hover hover:border-primary/40 transition active:scale-95"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 pb-3">
        {week.map((d, i) => {
          const selected = isSameDay(d, selectedDate);
          const isToday = isSameDay(d, today);
          return (
            <button
              key={d.toISOString()}
              type="button"
              onClick={() => onSelect(d)}
              className={cn(
                "group relative flex flex-col items-center justify-start gap-1.5 py-2 rounded-2xl transition-all",
                "hover:bg-surface-hover/60 active:scale-[0.97]",
                selected && "bg-surface-raised/40",
              )}
              aria-pressed={selected}
              aria-label={`${DAY_SHORT[i]} ${d.getDate()}`}
            >
              <span
                className={cn(
                  "text-[10px] font-bold uppercase tracking-[0.16em]",
                  selected ? "text-primary" : "text-ink-muted",
                )}
              >
                {DAY_SHORT[i]}
              </span>
              <span
                className={cn(
                  "relative h-9 w-9 md:h-10 md:w-10 flex items-center justify-center rounded-full transition-all",
                  selected
                    ? "bg-gradient-primary text-white shadow-glow-sm"
                    : "text-ink group-hover:bg-surface-hover",
                )}
              >
                <span className="h-display text-lg md:text-xl leading-none">{d.getDate()}</span>
              </span>
              <span
                aria-hidden
                className={cn(
                  "h-1 w-1 rounded-full transition-opacity",
                  isToday && !selected ? "bg-primary opacity-100" : "opacity-0",
                )}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
