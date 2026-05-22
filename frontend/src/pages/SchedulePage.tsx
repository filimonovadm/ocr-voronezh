import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Calendar, RefreshCw, Sparkles } from "lucide-react";
import { sessionsApi } from "@/api/endpoints";
import { useCityStore } from "@/store/city";
import type { Difficulty, SessionType } from "@/types";
import { cn, ruDayShort } from "@/lib/utils";
import { WeekStrip } from "@/components/schedule/WeekStrip";
import { ScheduleSessionCard } from "@/components/schedule/ScheduleSessionCard";
import { SkeletonList } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";

const TYPE_CHIPS: Array<{ value: SessionType | "all"; label: string }> = [
  { value: "all", label: "Все" },
  { value: "running", label: "Бег" },
  { value: "functional", label: "Функционал" },
  { value: "ocr", label: "OCR" },
  { value: "strength", label: "Сила" },
  { value: "yoga", label: "Йога" },
  { value: "stretching", label: "Стретч" },
  { value: "trail", label: "Трейл" },
];

const DIFF_CHIPS: Array<{ value: Difficulty | "all"; label: string }> = [
  { value: "all", label: "Любая" },
  { value: "light", label: "Лёгкая" },
  { value: "medium", label: "Средняя" },
  { value: "hard", label: "Тяжёлая" },
];

export function SchedulePage() {
  const { cityId } = useCityStore();
  const [selectedDate, setSelectedDate] = useState(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const [type, setType] = useState<SessionType | "all">("all");
  const [difficulty, setDifficulty] = useState<Difficulty | "all">("all");
  const [onlyAvailable, setOnlyAvailable] = useState(false);

  const filters = useMemo(
    () => ({
      cityId: cityId === "all" ? undefined : cityId,
      type,
      difficulty,
      onlyAvailable,
      date: selectedDate.toISOString(),
    }),
    [cityId, type, difficulty, onlyAvailable, selectedDate],
  );

  const { data: sessions = [], isLoading, isFetching, refetch } = useQuery({
    queryKey: ["sessions", filters],
    queryFn: () => sessionsApi.list(filters),
  });

  const sortedSessions = useMemo(
    () =>
      [...sessions].sort(
        (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
      ),
    [sessions],
  );

  const hasActiveFilters = type !== "all" || difficulty !== "all" || onlyAvailable;
  const handleResetFilters = () => {
    setType("all");
    setDifficulty("all");
    setOnlyAvailable(false);
  };

  return (
    <div className="page-pad">
      <div className="flex items-end justify-between mb-3 animate-fade-up">
        <div>
          <div className="section-label mb-1">
            {ruDayShort(selectedDate)} •{" "}
            {selectedDate.toLocaleDateString("ru-RU", {
              day: "numeric",
              month: "long",
            })}
          </div>
          <h1 className="h-display text-display-md text-ink leading-[0.95]">
            РАС<span className="text-primary">ПИ</span>САНИЕ
          </h1>
        </div>
        <button
          onClick={() => refetch()}
          className={cn(
            "h-10 w-10 rounded-full bg-surface-raised border border-surface-border flex items-center justify-center hover:bg-surface-hover transition",
            isFetching && "animate-spin",
          )}
          aria-label="Обновить"
        >
          <RefreshCw className="h-4 w-4 text-ink" />
        </button>
      </div>

      <WeekStrip
        selectedDate={selectedDate}
        onSelect={setSelectedDate}
        className="mb-4"
      />

      <div className="flex gap-1.5 overflow-x-auto hide-scrollbar -mx-6 md:-mx-8 px-6 md:px-8 pb-2 mb-2">
        {TYPE_CHIPS.map((c) => (
          <button
            key={c.value}
            onClick={() => setType(c.value)}
            className={cn("chip shrink-0", type === c.value && "chip-active")}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2 mb-4 flex-wrap">
        <div className="flex gap-1.5 flex-wrap">
          {DIFF_CHIPS.map((c) => (
            <button
              key={c.value}
              onClick={() => setDifficulty(c.value)}
              className={cn(
                "px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider transition border",
                difficulty === c.value
                  ? "bg-primary text-white border-primary"
                  : "bg-surface-raised text-ink-dim border-surface-border hover:bg-surface-hover",
              )}
            >
              {c.label}
            </button>
          ))}
        </div>
        <button
          onClick={() => setOnlyAvailable((v) => !v)}
          className={cn(
            "ml-auto flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider transition border",
            onlyAvailable
              ? "bg-success/15 text-success border-success/40"
              : "bg-surface-raised text-ink-dim border-surface-border hover:bg-surface-hover",
          )}
        >
          <span
            className={cn(
              "h-3 w-5 rounded-full p-0.5 transition",
              onlyAvailable ? "bg-success" : "bg-surface-hover",
            )}
          >
            <span
              className={cn(
                "h-2 w-2 rounded-full bg-white transition-transform",
                onlyAvailable ? "translate-x-2" : "translate-x-0",
              )}
            />
          </span>
          Есть места
        </button>
      </div>

      {isLoading ? (
        <SkeletonList count={4} />
      ) : sortedSessions.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title="Нет тренировок"
          description={
            hasActiveFilters
              ? "Попробуй сбросить фильтры — возможно, что-то найдётся."
              : "На этот день тренировок не запланировано."
          }
          action={
            hasActiveFilters && (
              <button
                onClick={handleResetFilters}
                className="btn-ghost text-sm py-2.5 px-5"
              >
                <Sparkles className="inline-block h-4 w-4 mr-1.5" />
                Сбросить фильтры
              </button>
            )
          }
        />
      ) : (
        <div className="space-y-2.5">
          {sortedSessions.map((s, i) => (
            <ScheduleSessionCard key={s.id} session={s} delay={i * 40} />
          ))}
        </div>
      )}
    </div>
  );
}
