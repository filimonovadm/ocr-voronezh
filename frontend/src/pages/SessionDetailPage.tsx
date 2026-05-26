import { useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  MapPin,
  Clock,
  Users,
  Calendar as CalendarIcon,
  Check,
  Flame,
  ChevronRight,
} from "lucide-react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { useState } from "react";
import { bookingsApi, sessionsApi } from "@/api/endpoints";
import {
  DIFFICULTY_COLOR,
  DIFFICULTY_LABEL,
  SESSION_TYPE_EMOJI,
  SESSION_TYPE_LABEL,
  durationLabel,
  formatDateTime,
  formatRub,
  spotBadge,
} from "@/lib/utils";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { Avatar } from "@/components/ui/Avatar";
import { StarRating } from "@/components/ui/StarRating";
import { useAuthStore } from "@/store/auth";
import { GuestBookingModal } from "@/components/GuestBookingModal";

export function SessionDetailPage() {
  const { id = "" } = useParams();
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuthStore();
  const [guestModalOpen, setGuestModalOpen] = useState(false);

  const { data: session, isLoading } = useQuery({
    queryKey: ["session", id],
    queryFn: () => sessionsApi.getById(id),
    enabled: !!id,
  });

  const bookMut = useMutation({
    mutationFn: (guest?: { name: string; phone: string }) => bookingsApi.create(id, guest),
    onSuccess: (b) => {
      toast.success(b.status === "waitlisted" ? "Вы в листе ожидания" : "Запись подтверждена!");
      setGuestModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ["session", id] });
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
    },
    onError: () => toast.error("Не удалось записаться"),
  });

  if (isLoading) {
    return (
      <div className="page-pad space-y-4">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="page-pad">
        <PageHeader title="Тренировка" />
        <div className="card-surface p-6 text-center text-ink-dim">Тренировка не найдена</div>
      </div>
    );
  }

  const badge = spotBadge(session.bookedCount, session.capacity);
  const dotColor = DIFFICULTY_COLOR[session.difficulty];
  const fullyBooked = session.bookedCount >= session.capacity;
  const progressPct = Math.min(100, (session.bookedCount / session.capacity) * 100);

  return (
    <div className="page-pad">
      <PageHeader title="Тренировка" />

      <div className="card-surface relative overflow-hidden p-5 mb-4 animate-fade-up">
        <div
          aria-hidden
          className="absolute -top-16 -right-16 h-44 w-44 rounded-full blur-3xl opacity-40"
          style={{ background: dotColor }}
        />
        <div className="relative">
          <div className="flex items-center gap-2 mb-3">
            <span className="text-2xl">{SESSION_TYPE_EMOJI[session.type]}</span>
            <span className="badge bg-surface-hover text-ink-dim border border-surface-border">
              {SESSION_TYPE_LABEL[session.type]}
            </span>
            <span
              className="badge border"
              style={{ color: dotColor, borderColor: `${dotColor}55`, backgroundColor: `${dotColor}1A` }}
            >
              {DIFFICULTY_LABEL[session.difficulty]}
            </span>
          </div>

          <h2 className="h-display text-2xl text-ink leading-tight mb-3">{session.title}</h2>

          <div className="grid grid-cols-2 gap-3">
            <Info icon={CalendarIcon} label="Дата и время" value={formatDateTime(session.startsAt)} />
            <Info icon={Clock} label="Длительность" value={durationLabel(session.durationMin)} />
          </div>
        </div>
      </div>

      {session.trainer && (
        <Link
          to={`/trainers/${session.trainer.id}`}
          className="card-surface flex items-center gap-3 p-4 mb-3 hover:border-primary/30 transition animate-fade-up"
          style={{ animationDelay: "60ms" }}
        >
          <Avatar firstName={session.trainer.firstName} lastName={session.trainer.lastName} size={56} />
          <div className="flex-1 min-w-0">
            <div className="section-label">ТРЕНЕР</div>
            <div className="font-bold text-ink">
              {session.trainer.firstName} {session.trainer.lastName}
            </div>
            {session.trainer.rating != null && (
              <div className="flex items-center gap-1.5 mt-0.5">
                <StarRating value={session.trainer.rating} size={12} />
                <span className="text-xs text-ink-dim">{session.trainer.rating.toFixed(1)}</span>
                {session.trainer.reviewsCount != null && (
                  <span className="text-xs text-ink-muted">· {session.trainer.reviewsCount} отзывов</span>
                )}
              </div>
            )}
          </div>
          <ChevronRight className="h-5 w-5 text-ink-muted" />
        </Link>
      )}

      {session.venue && (
        <div className="card-surface p-4 mb-3 animate-fade-up" style={{ animationDelay: "100ms" }}>
          <div className="flex items-start gap-3">
            <div className="h-11 w-11 shrink-0 rounded-xl bg-surface-hover flex items-center justify-center">
              <MapPin className="h-5 w-5 text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="section-label">ЛОКАЦИЯ</div>
              <div className="font-bold text-ink">{session.venue.name}</div>
              <div className="text-xs text-ink-dim mt-0.5">
                {session.venue.cityName ? `${session.venue.cityName} · ` : ""}{session.venue.address}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="card-surface p-4 mb-3 animate-fade-up" style={{ animationDelay: "140ms" }}>
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-ink-dim" />
            <span className="section-label">МЕСТА</span>
          </div>
          <div className="text-sm text-ink">
            <span className="font-bold">{session.bookedCount}</span>
            <span className="text-ink-muted"> / {session.capacity}</span>
          </div>
        </div>
        <div className="h-2 bg-surface-hover rounded-full overflow-hidden">
          <div
            className="h-full rounded-full transition-all"
            style={{
              width: `${progressPct}%`,
              background:
                progressPct >= 100
                  ? "linear-gradient(90deg, #EF4444, #FF4500)"
                  : progressPct >= 80
                    ? "linear-gradient(90deg, #F59E0B, #FF6B35)"
                    : "linear-gradient(90deg, #10B981, #34D399)",
            }}
          />
        </div>
        <div className="flex items-center justify-between mt-2 text-xs">
          <span
            className={
              badge.tone === "success"
                ? "text-success"
                : badge.tone === "warning"
                  ? "text-warning"
                  : "text-danger"
            }
          >
            {badge.label}
          </span>
          {session.waitlistCount ? (
            <span className="text-ink-muted">+{session.waitlistCount} в листе</span>
          ) : null}
        </div>
      </div>

      {session.description && (
        <div className="card-surface p-4 mb-4 animate-fade-up" style={{ animationDelay: "180ms" }}>
          <div className="section-label mb-2">ОПИСАНИЕ</div>
          <p className="text-sm text-ink-dim leading-relaxed whitespace-pre-line">{session.description}</p>
        </div>
      )}

      <div className="flex items-center justify-between mb-3 px-1">
        <div>
          <div className="section-label">ЦЕНА</div>
          <div className="h-display text-2xl text-ink">{formatRub(session.price)}</div>
        </div>
        <div className="text-right">
          <div className="section-label">ОПЛАТА</div>
          <div className="text-xs text-ink-dim">
            Баланс или <span className="text-primary">абонемент</span>
          </div>
        </div>
      </div>

      {session.isUserBooked ? (
        <div className="space-y-2">
          <button disabled className="btn-muted w-full">
            <Check className="inline-block h-5 w-5 mr-1" />
            Вы записаны
          </button>
          <button className="w-full py-2 text-xs text-ink-muted hover:text-danger transition">
            Отменить запись
          </button>
        </div>
      ) : fullyBooked ? (
        <button
          onClick={() => (isAuthenticated ? bookMut.mutate(undefined) : setGuestModalOpen(true))}
          disabled={bookMut.isPending}
          className="btn-warning w-full"
        >
          <Flame className="inline-block h-5 w-5 mr-1" />
          В лист ожидания
        </button>
      ) : (
        <button
          onClick={() => (isAuthenticated ? bookMut.mutate(undefined) : setGuestModalOpen(true))}
          disabled={bookMut.isPending}
          className="btn-success w-full"
        >
          {bookMut.isPending ? "Запись..." : "Записаться"}
        </button>
      )}

      <GuestBookingModal
        open={guestModalOpen}
        onClose={() => setGuestModalOpen(false)}
        onConfirm={(guest) => bookMut.mutate(guest)}
        isPending={bookMut.isPending}
      />
    </div>
  );
}

function Info({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof MapPin;
  label: string;
  value: string;
}) {
  return (
    <div className="bg-surface-hover/40 rounded-xl p-3">
      <div className="flex items-center gap-1.5 text-ink-muted mb-1">
        <Icon className="h-3 w-3" />
        <span className="text-[10px] uppercase tracking-wider font-bold">{label}</span>
      </div>
      <div className="text-sm font-semibold text-ink">{value}</div>
    </div>
  );
}
