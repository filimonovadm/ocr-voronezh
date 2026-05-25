import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { CalendarPlus, Clock, MapPin, Plus, Users } from "lucide-react";
import { trainerApi } from "@/api/endpoints";
import { useAuthStore } from "@/store/auth";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import type { TrainingSession } from "@/types";
import { SESSION_TYPE_LABEL, cn, durationLabel, formatDateTime } from "@/lib/utils";

export function TrainerDashboard() {
  const user = useAuthStore((s) => s.user);
  const userId = user?.id ?? "";

  const {
    data: sessions = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["trainer-sessions", userId],
    queryFn: () => trainerApi.mySessions(userId),
    enabled: !!userId,
  });

  const now = Date.now();
  const upcoming = sessions.filter((s) => new Date(s.startsAt).getTime() >= now);
  const past = sessions.filter((s) => new Date(s.startsAt).getTime() < now);

  return (
    <div className="page-pad">
      <PageHeader
        title="Мои тренировки"
        subtitle={user ? `${user.firstName} ${user.lastName}` : "Личный кабинет"}
        showBack={false}
        right={
          <Link
            to="/trainer-area/sessions/new"
            className="hidden sm:inline-flex h-10 items-center gap-1.5 px-3.5 rounded-full bg-gradient-primary text-white text-[11px] font-bold uppercase tracking-[0.14em] shadow-glow-sm hover:shadow-glow transition"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
            Создать тренировку
          </Link>
        }
      />

      <Link
        to="/trainer-area/sessions/new"
        className="sm:hidden card-surface relative overflow-hidden p-4 mb-5 flex items-center gap-3 hover:border-primary/50 transition group animate-fade-up"
      >
        <div className="h-11 w-11 rounded-xl bg-gradient-primary flex items-center justify-center shadow-glow-sm group-hover:shadow-glow transition">
          <Plus className="h-5 w-5 text-white" strokeWidth={2.5} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="h-display text-base text-ink leading-tight">Создать тренировку</div>
          <div className="text-xs text-ink-muted mt-0.5">Открыть форму расписания</div>
        </div>
      </Link>

      <div className="mb-2 px-1 flex items-center justify-between">
        <div className="section-label">РАСПИСАНИЕ</div>
        <div className="text-[10px] uppercase tracking-[0.2em] text-ink-muted">
          {sessions.length}
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-2.5">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : isError ? (
        <EmptyState
          icon={CalendarPlus}
          title="Не удалось загрузить"
          description="Проверь подключение и попробуй обновить."
        />
      ) : sessions.length === 0 ? (
        <EmptyState
          icon={CalendarPlus}
          title="У вас пока нет тренировок"
          description="Создай первую — и она появится в общем расписании."
          action={
            <Link to="/trainer-area/sessions/new" className="btn-primary inline-flex items-center gap-2 px-4 py-2.5 text-sm">
              <Plus className="h-4 w-4" /> Создать тренировку
            </Link>
          }
        />
      ) : (
        <div className="space-y-5">
          {upcoming.length > 0 && (
            <SessionGroup label="Будущие" sessions={upcoming} />
          )}
          {past.length > 0 && (
            <SessionGroup label="Прошедшие" sessions={past} muted />
          )}
        </div>
      )}
    </div>
  );
}

function SessionGroup({
  label,
  sessions,
  muted,
}: {
  label: string;
  sessions: TrainingSession[];
  muted?: boolean;
}) {
  return (
    <div>
      <div className="section-label mb-2 px-1 text-ink-muted">{label}</div>
      <div className="space-y-2.5">
        {sessions.map((s, i) => (
          <TrainerSessionCard key={s.id} session={s} delay={i * 40} muted={muted} />
        ))}
      </div>
    </div>
  );
}

function TrainerSessionCard({
  session,
  delay,
  muted,
}: {
  session: TrainingSession;
  delay: number;
  muted?: boolean;
}) {
  const left = session.capacity - session.bookedCount;
  const tone = left <= 0 ? "full" : left <= 5 ? "low" : "ok";

  return (
    <div
      className={cn(
        "card-surface p-4 animate-fade-up",
        muted && "opacity-70",
      )}
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-start gap-3">
        <div className="shrink-0 flex flex-col items-center min-w-[64px] py-1">
          <div className="h-display text-2xl text-primary leading-none">
            {new Date(session.startsAt).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}
          </div>
          <div className="text-[10px] uppercase tracking-[0.16em] text-ink-muted mt-1.5 flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {durationLabel(session.durationMin)}
          </div>
        </div>

        <div className="w-px self-stretch bg-surface-border" />

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 mb-1 flex-wrap">
            <span className="badge bg-primary/15 text-primary border border-primary/40">
              {SESSION_TYPE_LABEL[session.type]}
            </span>
            <span
              className={cn(
                "badge",
                tone === "ok" && "bg-success/15 text-success border border-success/40",
                tone === "low" && "bg-warning/15 text-warning border border-warning/40",
                tone === "full" && "bg-danger/15 text-danger border border-danger/40",
              )}
            >
              <Users className="h-2.5 w-2.5 inline mr-0.5" />
              {session.bookedCount}/{session.capacity}
            </span>
          </div>
          <div className="font-bold text-ink text-sm leading-snug line-clamp-2">{session.title}</div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-dim mt-1">
            <span>{formatDateTime(session.startsAt)}</span>
            {session.venue && (
              <span className="inline-flex items-center gap-1 truncate">
                <MapPin className="h-3 w-3 text-ink-muted" />
                {session.venue.name}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <Link
          to={`/trainer/sessions/${session.id}/participants`}
          className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 rounded-xl bg-surface-hover border border-surface-border text-[11px] font-bold uppercase tracking-[0.12em] text-ink hover:bg-surface-card hover:border-primary/40 transition"
        >
          <Users className="h-3.5 w-3.5" />
          Участники
          <span className="ml-1 text-ink-muted">·</span>
          <span className="text-primary">{session.bookedCount}</span>
        </Link>
        <Link
          to={`/schedule/${session.id}`}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl bg-surface-raised border border-surface-border text-[11px] font-bold uppercase tracking-[0.12em] text-ink-dim hover:text-ink hover:bg-surface-hover transition"
        >
          Подробно
        </Link>
      </div>
    </div>
  );
}
