import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  RefreshCw,
  Users,
  LayoutGrid,
  Rows3,
} from "lucide-react";
import { apiClient } from "@/api/client";
import { bookingsApi, sessionsApi } from "@/api/endpoints";
import { useAuthStore } from "@/store/auth";
import { useCityStore } from "@/store/city";
import type { Booking, Difficulty, SessionType, TrainingSession } from "@/types";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  DIFFICULTY_LABEL,
  SESSION_TYPE_LABEL,
  cn,
  durationLabel,
  formatRub,
  ruMonthFull,
} from "@/lib/utils";

const MSK_TZ = "Europe/Moscow";
const RU_DAYS_SHORT = ["ВС", "ПН", "ВТ", "СР", "ЧТ", "ПТ", "СБ"] as const;
const RU_DAYS_MON_FIRST = ["ПН", "ВТ", "СР", "ЧТ", "ПТ", "СБ", "ВС"] as const;
const RU_MONTHS = ["Январь","Февраль","Март","Апрель","Май","Июнь","Июль","Август","Сентябрь","Октябрь","Ноябрь","Декабрь"] as const;

const USE_MOCK = (import.meta.env.VITE_USE_MOCK || "true") !== "false";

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

function startOfLocalDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function buildWeek(anchor: Date): Date[] {
  const monday = startOfLocalDay(anchor);
  const dow = monday.getDay();
  const diff = dow === 0 ? -6 : 1 - dow;
  monday.setDate(monday.getDate() + diff);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });
}

function mskDayKey(input: Date | string): string {
  const d = typeof input === "string" ? new Date(input) : input;
  return d.toLocaleDateString("en-CA", { timeZone: MSK_TZ });
}

function mskTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: MSK_TZ,
  });
}

function isSameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function buildMonthGrid(year: number, month: number): (Date | null)[] {
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startDow = firstDay.getDay();
  const offset = startDow === 0 ? 6 : startDow - 1;
  const cells: (Date | null)[] = [];
  for (let i = 0; i < offset; i++) cells.push(null);
  for (let d = 1; d <= lastDay.getDate(); d++) cells.push(new Date(year, month, d));
  const remainder = cells.length % 7;
  if (remainder !== 0) for (let i = 0; i < 7 - remainder; i++) cells.push(null);
  return cells;
}

function spotsLabel(left: number): string {
  const abs = Math.abs(left) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return `${left} мест`;
  if (last === 1) return `${left} место`;
  if (last >= 2 && last <= 4) return `${left} места`;
  return `${left} мест`;
}

type SpotsTone = "ok" | "low" | "full";

function spotsTone(left: number): SpotsTone {
  if (left <= 0) return "full";
  if (left <= 5) return "low";
  return "ok";
}

interface BookVariables {
  sessionId: string;
}

interface ApiErrorShape {
  response?: { data?: { message?: string; error?: string } };
  message?: string;
}

function extractErrorMessage(err: unknown): string {
  const e = err as ApiErrorShape;
  return (
    e?.response?.data?.message ||
    e?.response?.data?.error ||
    e?.message ||
    "Не удалось записаться"
  );
}

export function SchedulePage() {
  const queryClient = useQueryClient();
  const { cityId } = useCityStore();
  const { isAuthenticated } = useAuthStore();

  const today = useMemo(() => startOfLocalDay(new Date()), []);
  const [selectedDate, setSelectedDate] = useState<Date>(today);
  const [weekAnchor, setWeekAnchor] = useState<Date>(today);
  const [calendarView, setCalendarView] = useState<"month" | "week">("week");
  const [monthAnchor, setMonthAnchor] = useState<Date>(() => {
    const d = new Date(); d.setDate(1); return startOfLocalDay(d);
  });
  const [typeFilter, setTypeFilter] = useState<SessionType | "all">("all");
  const [diffFilter, setDiffFilter] = useState<Difficulty | "all">("all");

  const weekDays = useMemo(() => buildWeek(weekAnchor), [weekAnchor]);
  const monthGrid = useMemo(
    () => buildMonthGrid(monthAnchor.getFullYear(), monthAnchor.getMonth()),
    [monthAnchor],
  );

  const monthSessionsQuery = useQuery({
    queryKey: ["sessions-month", monthAnchor.getFullYear(), monthAnchor.getMonth(), cityId],
    queryFn: () => sessionsApi.list({ cityId: cityId === "all" ? undefined : cityId }),
    enabled: calendarView === "month",
  });

  const sessionsByDay = useMemo(() => {
    const map: Record<string, number> = {};
    for (const s of monthSessionsQuery.data ?? []) {
      const key = mskDayKey(s.startsAt);
      map[key] = (map[key] ?? 0) + 1;
    }
    return map;
  }, [monthSessionsQuery.data]);

  const queryFilters = useMemo(
    () => ({
      cityId: cityId === "all" ? undefined : cityId,
      type: typeFilter,
      difficulty: diffFilter,
      date: selectedDate.toISOString(),
    }),
    [cityId, typeFilter, diffFilter, selectedDate],
  );

  const {
    data: sessions = [],
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["sessions", queryFilters],
    queryFn: () => sessionsApi.list(queryFilters),
  });

  const daySessions = useMemo(() => {
    const targetKey = mskDayKey(selectedDate);
    return [...sessions]
      .filter((s) => mskDayKey(s.startsAt) === targetKey)
      .sort(
        (a, b) =>
          new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
      );
  }, [sessions, selectedDate]);

  const bookMut = useMutation<Booking, unknown, BookVariables>({
    mutationFn: async ({ sessionId }) => {
      if (USE_MOCK) {
        return bookingsApi.create(sessionId);
      }
      const res = await apiClient.post<Booking>("/bookings", {
        session_id: sessionId,
        city_id: cityId === "all" ? undefined : cityId,
      });
      return res.data;
    },
    onSuccess: (booking) => {
      toast.success(
        booking?.status === "waitlisted"
          ? "Вы в листе ожидания"
          : "Запись подтверждена!",
      );
      queryClient.invalidateQueries({ queryKey: ["sessions"] });
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
    },
    onError: (err) => {
      toast.error(extractErrorMessage(err));
    },
  });

  const prevWeek = () => {
    const a = new Date(weekAnchor);
    a.setDate(a.getDate() - 7);
    setWeekAnchor(startOfLocalDay(a));
  };

  const nextWeek = () => {
    const a = new Date(weekAnchor);
    a.setDate(a.getDate() + 7);
    setWeekAnchor(startOfLocalDay(a));
  };

  const prevMonth = () => {
    const a = new Date(monthAnchor);
    a.setMonth(a.getMonth() - 1);
    setMonthAnchor(a);
  };

  const nextMonth = () => {
    const a = new Date(monthAnchor);
    a.setMonth(a.getMonth() + 1);
    setMonthAnchor(a);
  };

  const selectDayFromMonth = (d: Date) => {
    setSelectedDate(d);
    setWeekAnchor(d);
    setCalendarView("week");
  };

  const jumpToToday = () => {
    setSelectedDate(today);
    setWeekAnchor(today);
    const m = new Date(); m.setDate(1);
    setMonthAnchor(startOfLocalDay(m));
  };

  const weekLabel = useMemo(() => {
    const first = weekDays[0];
    const last = weekDays[6];
    if (first.getMonth() === last.getMonth()) {
      return `${ruMonthFull(first)} ${first.getFullYear()}`;
    }
    return `${ruMonthFull(first)} — ${ruMonthFull(last)} ${last.getFullYear()}`;
  }, [weekDays]);

  const selectedDayLabel = useMemo(
    () =>
      selectedDate.toLocaleDateString("ru-RU", {
        weekday: "long",
        day: "numeric",
        month: "long",
      }),
    [selectedDate],
  );

  const filtersActive = typeFilter !== "all" || diffFilter !== "all";

  return (
    <div className="page-pad max-w-5xl mx-auto">
      <header className="mb-5 md:mb-6 animate-fade-up">
        <div className="flex items-end justify-between gap-4 mb-1.5">
          <div className="min-w-0">
            <div className="section-label mb-1.5">{weekLabel.toUpperCase()}</div>
            <h1 className="h-display text-display-md md:text-display-lg text-ink leading-[0.95]">
              РАС<span className="text-primary">ПИ</span>САНИЕ
            </h1>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={jumpToToday}
              className="hidden sm:inline-flex h-10 items-center gap-1.5 px-3.5 rounded-full bg-surface-raised border border-surface-border text-[11px] font-bold uppercase tracking-[0.14em] text-ink-dim hover:bg-surface-hover hover:text-ink transition"
            >
              <CalendarIcon className="h-3.5 w-3.5" />
              Сегодня
            </button>
            <button
              type="button"
              onClick={() => refetch()}
              aria-label="Обновить"
              className={cn(
                "h-10 w-10 rounded-full bg-surface-raised border border-surface-border flex items-center justify-center text-ink-dim hover:bg-surface-hover hover:text-ink transition",
                isFetching && "animate-spin text-primary",
              )}
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="text-xs text-ink-muted first-letter:uppercase">
          {selectedDayLabel}
        </div>
      </header>

      <div className="sticky top-0 z-30 -mx-6 md:-mx-8 px-6 md:px-8 pt-3 pb-3 mb-4 bg-bg/85 backdrop-blur-xl border-b border-surface-border/60">
        <div className="flex items-center justify-between gap-3 mb-3">
          <button
            type="button"
            onClick={calendarView === "week" ? prevWeek : prevMonth}
            aria-label="Назад"
            className="h-9 w-9 shrink-0 rounded-full bg-surface-raised border border-surface-border flex items-center justify-center text-ink-dim hover:bg-surface-hover hover:text-ink hover:border-primary/40 transition"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="flex-1 text-center h-display text-sm md:text-base text-ink tracking-[0.18em]">
            {calendarView === "week"
              ? weekLabel
              : `${RU_MONTHS[monthAnchor.getMonth()]} ${monthAnchor.getFullYear()}`}
          </div>
          <button
            type="button"
            onClick={calendarView === "week" ? nextWeek : nextMonth}
            aria-label="Вперёд"
            className="h-9 w-9 shrink-0 rounded-full bg-surface-raised border border-surface-border flex items-center justify-center text-ink-dim hover:bg-surface-hover hover:text-ink hover:border-primary/40 transition"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <div className="flex rounded-xl border border-surface-border overflow-hidden shrink-0 ml-1">
            <button
              type="button"
              onClick={() => setCalendarView("week")}
              title="Неделя"
              className={cn(
                "h-9 w-9 flex items-center justify-center transition",
                calendarView === "week" ? "bg-primary text-white" : "bg-surface-raised text-ink-dim hover:bg-surface-hover"
              )}
            >
              <Rows3 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setCalendarView("month")}
              title="Месяц"
              className={cn(
                "h-9 w-9 flex items-center justify-center transition",
                calendarView === "month" ? "bg-primary text-white" : "bg-surface-raised text-ink-dim hover:bg-surface-hover"
              )}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
          </div>
        </div>

        {calendarView === "week" ? (
          <div className="grid grid-cols-7 gap-1.5 md:gap-2.5">
            {weekDays.map((d, i) => {
              const active = isSameLocalDay(d, selectedDate);
              const isToday = isSameLocalDay(d, today);
              return (
                <button
                  key={d.toISOString()}
                  type="button"
                  onClick={() => setSelectedDate(d)}
                  className={cn(
                    "relative flex flex-col items-center justify-center rounded-2xl py-2.5 md:py-3 transition-all duration-200 animate-fade-up",
                    active
                      ? "bg-gradient-primary border border-primary text-white shadow-glow-sm"
                      : isToday
                        ? "bg-surface-card border border-primary/45 text-ink hover:border-primary/70"
                        : "bg-surface-card border border-surface-border text-ink-dim hover:bg-surface-hover hover:text-ink",
                  )}
                  style={{ animationDelay: `${i * 25}ms` }}
                  aria-pressed={active}
                >
                  <span
                    className={cn(
                      "text-[10px] md:text-[11px] font-bold uppercase tracking-[0.18em]",
                      active ? "text-white/85" : isToday ? "text-primary" : "text-ink-muted",
                    )}
                  >
                    {RU_DAYS_SHORT[d.getDay()]}
                  </span>
                  <span className={cn("h-display text-2xl md:text-3xl leading-none mt-1.5", active ? "text-white" : "text-ink")}>
                    {d.getDate()}
                  </span>
                  {isToday && !active && (
                    <span className="absolute bottom-1.5 h-1 w-1 rounded-full bg-primary" />
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div>
            <div className="grid grid-cols-7 mb-1">
              {RU_DAYS_MON_FIRST.map((label) => (
                <div key={label} className="text-center text-[9px] uppercase tracking-[0.15em] text-ink-muted font-bold py-1">
                  {label}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-px">
              {monthGrid.map((d, i) => {
                if (!d) return <div key={`empty-${i}`} className="h-9 md:h-10" />;
                const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
                const active = isSameLocalDay(d, selectedDate);
                const isToday = isSameLocalDay(d, today);
                const hasSessions = (sessionsByDay[key] ?? 0) > 0;
                return (
                  <button
                    key={d.toISOString()}
                    type="button"
                    onClick={() => selectDayFromMonth(d)}
                    className={cn(
                      "relative h-9 md:h-10 flex flex-col items-center justify-center rounded-lg transition-all",
                      active
                        ? "bg-gradient-primary text-white shadow-glow-sm"
                        : isToday
                          ? "bg-surface-card border border-primary/45 text-ink"
                          : "text-ink-dim hover:bg-surface-hover hover:text-ink",
                    )}
                    aria-pressed={active}
                  >
                    <span className={cn("text-xs md:text-sm font-semibold leading-none", active && "text-white", isToday && !active && "text-primary font-bold")}>
                      {d.getDate()}
                    </span>
                    {hasSessions && (
                      <span className={cn("h-1 w-1 rounded-full mt-0.5", active ? "bg-white/80" : "bg-primary")} />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="space-y-2 mb-5">
        <FilterRow
          label="Тип"
          items={TYPE_CHIPS}
          value={typeFilter}
          onChange={setTypeFilter}
        />
        <FilterRow
          label="Сложность"
          items={DIFF_CHIPS}
          value={diffFilter}
          onChange={setDiffFilter}
        />
      </div>

      {isLoading ? (
        <SessionSkeletons />
      ) : isError ? (
        <EmptyState
          icon={CalendarIcon}
          title="Не удалось загрузить расписание"
          description="Попробуй обновить страницу или проверь подключение."
          action={
            <button
              type="button"
              onClick={() => refetch()}
              className="btn-ghost text-sm py-2.5 px-5"
            >
              <RefreshCw className="inline-block h-4 w-4 mr-1.5" />
              Повторить
            </button>
          }
        />
      ) : daySessions.length === 0 ? (
        <EmptyState
          icon={CalendarIcon}
          title="Нет тренировок на этот день"
          description={
            filtersActive
              ? "Сбрось фильтры — возможно, тренировки есть."
              : "Выбери другой день или загляни позже."
          }
          action={
            filtersActive ? (
              <button
                type="button"
                onClick={() => {
                  setTypeFilter("all");
                  setDiffFilter("all");
                }}
                className="btn-ghost text-sm py-2.5 px-5"
              >
                Сбросить фильтры
              </button>
            ) : null
          }
        />
      ) : (
        <div className="space-y-3">
          {daySessions.map((s, i) => (
            <SessionRow
              key={s.id}
              session={s}
              delay={i * 40}
              isAuthenticated={isAuthenticated}
              busy={bookMut.isPending && bookMut.variables?.sessionId === s.id}
              onBook={(id) => bookMut.mutate({ sessionId: id })}
            />
          ))}
        </div>
      )}
    </div>
  );
}

interface FilterRowProps<T extends string> {
  label: string;
  items: Array<{ value: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
}

function FilterRow<T extends string>({
  label,
  items,
  value,
  onChange,
}: FilterRowProps<T>) {
  return (
    <div className="flex items-center gap-3 -mx-6 md:mx-0 px-6 md:px-0">
      <span className="section-label shrink-0 hidden md:inline-block w-24">
        {label}
      </span>
      <div className="flex gap-1.5 overflow-x-auto hide-scrollbar md:flex-wrap md:overflow-visible py-0.5">
        {items.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => onChange(item.value)}
            className={cn(
              "px-3 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-[0.12em] border whitespace-nowrap transition active:scale-95",
              value === item.value
                ? "bg-primary border-primary text-white shadow-glow-sm"
                : "bg-surface-raised border-surface-border text-ink-dim hover:bg-surface-hover hover:text-ink",
            )}
            aria-pressed={value === item.value}
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}

interface SessionRowProps {
  session: TrainingSession;
  delay: number;
  isAuthenticated: boolean;
  busy: boolean;
  onBook: (sessionId: string) => void;
}

function SessionRow({
  session,
  delay,
  isAuthenticated,
  busy,
  onBook,
}: SessionRowProps) {
  const left = session.capacity - session.bookedCount;
  const isFull = left <= 0;
  const isBooked = !!session.isUserBooked;
  const isWaitlisted = !!session.isUserWaitlisted;
  const tone = spotsTone(left);

  const handleBookClick: React.MouseEventHandler<HTMLButtonElement> = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (busy || isFull) return;
    onBook(session.id);
  };

  return (
    <Link
      to={`/schedule/${session.id}`}
      className="card-surface relative block overflow-hidden group hover:border-primary/35 hover:shadow-card transition-all animate-fade-up"
      style={{ animationDelay: `${delay}ms` }}
    >
      <span
        aria-hidden
        className={cn(
          "absolute left-0 top-0 bottom-0 w-1",
          tone === "ok" && "bg-success",
          tone === "low" && "bg-warning",
          tone === "full" && "bg-danger/70",
        )}
      />
      <div className="flex flex-col md:flex-row md:items-stretch p-4 md:p-5 pl-5 md:pl-6 gap-4 md:gap-0">
        <div className="flex md:flex-col items-center md:items-start gap-3 md:gap-1.5 md:w-28 shrink-0 md:pr-5">
          <div className="h-display text-3xl md:text-[40px] text-primary leading-none">
            {mskTime(session.startsAt)}
          </div>
          <div className="flex items-center gap-1 text-[10px] md:text-[11px] font-bold uppercase tracking-[0.16em] text-ink-muted">
            <Clock className="h-3 w-3" />
            {durationLabel(session.durationMin)}
          </div>
        </div>

        <div className="hidden md:block w-px self-stretch bg-surface-border" />

        <div className="flex-1 min-w-0 md:px-5 flex flex-col justify-center gap-1.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="badge bg-primary/15 text-primary border border-primary/40">
              {SESSION_TYPE_LABEL[session.type]}
            </span>
            <span className="badge bg-surface-hover text-ink-dim border border-surface-border">
              {DIFFICULTY_LABEL[session.difficulty]}
            </span>
            {session.discipline ? (
              <span className="badge bg-surface-hover/60 text-ink-muted border border-surface-border">
                {session.discipline}
              </span>
            ) : null}
          </div>
          <h3 className="font-bold text-ink text-base md:text-lg leading-snug line-clamp-2 group-hover:text-primary transition">
            {session.title}
          </h3>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-ink-dim mt-0.5">
            {session.trainer ? (
              <div className="flex items-center gap-1.5 min-w-0">
                <Avatar
                  firstName={session.trainer.firstName}
                  lastName={session.trainer.lastName}
                  src={session.trainer.avatarUrl}
                  size={22}
                />
                <span className="truncate">
                  {session.trainer.firstName} {session.trainer.lastName}
                </span>
              </div>
            ) : null}
            {session.venue ? (
              <div className="flex items-center gap-1 min-w-0">
                <MapPin className="h-3 w-3 text-ink-muted shrink-0" />
                <span className="truncate max-w-[220px]">
                  {session.venue.name}
                </span>
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex md:flex-col items-center md:items-end justify-between md:justify-center gap-3 md:gap-2.5 md:w-44 shrink-0 md:border-l md:border-surface-border md:pl-5 pt-3 md:pt-0 border-t md:border-t-0 border-surface-border">
          <div className="flex flex-col items-start md:items-end gap-1.5">
            <span
              className={cn(
                "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-[0.12em] border whitespace-nowrap",
                tone === "ok" && "bg-success/15 text-success border-success/40",
                tone === "low" &&
                  "bg-warning/15 text-warning border-warning/40",
                tone === "full" && "bg-danger/15 text-danger border-danger/40",
              )}
            >
              <Users className="h-2.5 w-2.5" />
              {isFull ? "Лист ожидания" : spotsLabel(left)}
            </span>
            <div className="h-display text-xl md:text-2xl text-ink leading-none">
              {formatRub(session.price)}
            </div>
          </div>

          {isBooked ? (
            <span className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-[11px] font-bold uppercase tracking-[0.12em] bg-success/15 text-success border border-success/40 min-w-[128px]">
              Вы записаны
            </span>
          ) : isWaitlisted ? (
            <span className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-[11px] font-bold uppercase tracking-[0.12em] bg-warning/15 text-warning border border-warning/40 min-w-[128px]">
              В листе ожидания
            </span>
          ) : !isAuthenticated ? (
            <span
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-[11px] font-bold uppercase tracking-[0.12em] bg-surface-hover text-ink-dim border border-surface-border min-w-[128px]"
              aria-label="Требуется вход"
            >
              Войдите, чтобы записаться
            </span>
          ) : (
            <button
              type="button"
              disabled={busy || isFull}
              onClick={handleBookClick}
              className={cn(
                "inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-[11px] font-bold uppercase tracking-[0.12em] transition active:scale-95 min-w-[128px]",
                "disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100",
                isFull
                  ? "bg-warning/15 text-warning border border-warning/40"
                  : "bg-gradient-primary text-white shadow-glow-sm hover:shadow-glow",
              )}
              aria-label={isFull ? "Лист ожидания" : "Записаться"}
            >
              {busy ? "..." : isFull ? "Лист ожидания" : "Записаться"}
            </button>
          )}
        </div>
      </div>
    </Link>
  );
}

function SessionSkeletons() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 4 }).map((_, i) => (
        <div
          key={i}
          className="card-surface p-4 md:p-5 pl-5 md:pl-6 animate-fade-up"
          style={{ animationDelay: `${i * 60}ms` }}
        >
          <div className="flex flex-col md:flex-row md:items-stretch gap-4 md:gap-0">
            <div className="flex md:flex-col items-center md:items-start gap-3 md:gap-2 md:w-28 shrink-0 md:pr-5">
              <Skeleton className="h-8 w-20" />
              <Skeleton className="h-3 w-14" />
            </div>
            <div className="hidden md:block w-px self-stretch bg-surface-border" />
            <div className="flex-1 space-y-2 md:px-5">
              <div className="flex gap-1.5">
                <Skeleton className="h-4 w-16" />
                <Skeleton className="h-4 w-20" />
              </div>
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
            <div className="md:w-44 flex flex-col items-end gap-2 md:border-l md:border-surface-border md:pl-5 pt-3 md:pt-0 border-t md:border-t-0 border-surface-border">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-7 w-20" />
              <Skeleton className="h-9 w-32" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
