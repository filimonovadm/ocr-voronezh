import { Link } from "react-router-dom";
import { MapPin, ChevronRight, Users } from "lucide-react";
import type { TrainingSession } from "@/types";
import {
  DIFFICULTY_COLOR,
  DIFFICULTY_LABEL,
  SESSION_TYPE_EMOJI,
  SESSION_TYPE_LABEL,
  formatTime,
  spotBadge,
  ruDayShort,
  ruMonthShort,
} from "@/lib/utils";
import { cn } from "@/lib/utils";

interface Props {
  session: TrainingSession;
  delay?: number;
}

export function SessionCard({ session, delay = 0 }: Props) {
  const badge = spotBadge(session.bookedCount, session.capacity);
  const dotColor = DIFFICULTY_COLOR[session.difficulty];
  const fullyBooked = session.bookedCount >= session.capacity;

  return (
    <Link
      to={`/schedule/${session.id}`}
      className="card-surface relative block p-3.5 group hover:border-primary/40 hover:bg-surface-hover/30 transition-all animate-fade-up"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-stretch gap-3">
        <div className="flex flex-col items-center pt-0.5 w-14 shrink-0 relative">
          <span
            className="h-2.5 w-2.5 rounded-full mb-1.5 shrink-0"
            style={{ background: dotColor, boxShadow: `0 0 10px ${dotColor}80` }}
          />
          <div className="h-display text-xl text-ink leading-none">{formatTime(session.startsAt)}</div>
          <div className="text-[9px] uppercase tracking-wider text-ink-dim mt-0.5 leading-tight">
            {ruDayShort(new Date(session.startsAt))}
          </div>
          <div className="text-[9px] text-ink-muted leading-tight">
            {new Date(session.startsAt).getDate()} {ruMonthShort(new Date(session.startsAt))}
          </div>
          <div className="text-[9px] uppercase tracking-wider text-ink-muted mt-1">{session.durationMin} мин</div>
        </div>

        <div className="w-px self-stretch bg-surface-border" />

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2 mb-1.5">
            <h3 className="font-bold text-ink leading-tight line-clamp-2 text-[15px]">
              {session.title}
            </h3>
            <span className="text-base shrink-0">{SESSION_TYPE_EMOJI[session.type]}</span>
          </div>

          {session.trainer && (
            <div className="text-xs text-ink-dim mb-1.5 truncate">
              <span className="text-ink/80">{session.trainer.firstName} {session.trainer.lastName}</span>
            </div>
          )}

          {session.venue && (
            <div className="flex items-center gap-1 text-[11px] text-ink-muted truncate mb-2">
              <MapPin className="h-3 w-3 shrink-0" />
              <span className="truncate">{session.venue.name}</span>
            </div>
          )}

          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="badge bg-surface-hover text-ink-dim border border-surface-border">
              {SESSION_TYPE_LABEL[session.type]}
            </span>
            <span
              className="badge border"
              style={{
                color: dotColor,
                borderColor: `${dotColor}55`,
                backgroundColor: `${dotColor}1A`,
              }}
            >
              {DIFFICULTY_LABEL[session.difficulty]}
            </span>
            <span
              className={cn(
                "badge",
                badge.tone === "success" && "bg-success/15 text-success border border-success/40",
                badge.tone === "warning" && "bg-warning/15 text-warning border border-warning/40",
                badge.tone === "danger" && "bg-danger/15 text-danger border border-danger/40",
                "ml-auto",
              )}
            >
              <Users className="h-2.5 w-2.5" />
              {fullyBooked ? "ЛИСТ" : `${session.capacity - session.bookedCount} мест`}
            </span>
          </div>

          {session.isUserBooked && (
            <div className="mt-2 inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-success">
              <span className="h-1.5 w-1.5 rounded-full bg-success animate-pulse_glow" />
              Вы записаны
            </div>
          )}
        </div>

        <ChevronRight className="h-4 w-4 text-ink-muted self-center shrink-0 group-hover:text-primary transition" />
      </div>
    </Link>
  );
}
