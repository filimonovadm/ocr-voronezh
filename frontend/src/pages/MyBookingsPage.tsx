import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { CheckCircle2, Clock3, Calendar, Star, MapPin, X } from "lucide-react";
import toast from "react-hot-toast";
import { bookingsApi } from "@/api/endpoints";
import type { Booking } from "@/types";
import {
  DIFFICULTY_COLOR,
  SESSION_TYPE_EMOJI,
  cn,
  formatDateTime,
  formatTime,
} from "@/lib/utils";
import { Badge } from "@/components/ui/Badge";
import { SkeletonList } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { StarRating } from "@/components/ui/StarRating";

type Tab = "upcoming" | "waitlisted" | "past";
const TABS: Array<{ value: Tab; label: string }> = [
  { value: "upcoming", label: "Будущие" },
  { value: "waitlisted", label: "Лист ожидания" },
  { value: "past", label: "Прошедшие" },
];

export function MyBookingsPage() {
  const [tab, setTab] = useState<Tab>("upcoming");
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [reviewTarget, setReviewTarget] = useState<Booking | null>(null);

  const queryClient = useQueryClient();
  const { data: bookings = [], isLoading } = useQuery({
    queryKey: ["bookings", tab],
    queryFn: () => bookingsApi.my(tab),
  });

  const cancelMut = useMutation({
    mutationFn: (id: string) => bookingsApi.cancel(id),
    onSuccess: () => {
      toast.success("Запись отменена");
      setCancelTarget(null);
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
    },
  });

  return (
    <div className="page-pad">
      <div className="mb-4 animate-fade-up">
        <div className="section-label mb-1">Твои тренировки</div>
        <h1 className="h-display text-display-md text-ink leading-[0.95]">
          МОИ <span className="text-primary">ЗА</span>ПИСИ
        </h1>
      </div>

      <div className="grid grid-cols-3 gap-1 p-1 bg-surface-raised border border-surface-border rounded-2xl mb-4 animate-fade-up">
        {TABS.map((t) => (
          <button
            key={t.value}
            onClick={() => setTab(t.value)}
            className={cn(
              "py-2.5 rounded-xl text-[11px] font-bold uppercase tracking-wider transition",
              tab === t.value
                ? "bg-gradient-primary text-white shadow-glow-sm"
                : "text-ink-dim hover:text-ink",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <SkeletonList count={3} />
      ) : bookings.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title={
            tab === "upcoming"
              ? "Пока нет записей"
              : tab === "waitlisted"
                ? "Нет ожиданий"
                : "Пока ничего не пройдено"
          }
          description="Загляни в расписание и выбери тренировку."
          action={
            <Link to="/schedule" className="btn-primary text-sm py-3 px-5">
              К расписанию
            </Link>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {bookings.map((b, i) => (
            <BookingCard
              key={b.id}
              booking={b}
              delay={i * 40}
              onCancel={() => setCancelTarget(b)}
              onReview={() => setReviewTarget(b)}
              tab={tab}
            />
          ))}
        </div>
      )}

      <Modal open={!!cancelTarget} onClose={() => setCancelTarget(null)} title="Отменить запись?">
        <p className="text-sm text-ink-dim mb-5">
          Место освободится, и оно может уйти другому участнику.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => setCancelTarget(null)} className="btn-ghost">
            Назад
          </button>
          <button
            onClick={() => cancelTarget && cancelMut.mutate(cancelTarget.id)}
            disabled={cancelMut.isPending}
            className="btn-warning"
          >
            Отменить
          </button>
        </div>
      </Modal>

      <ReviewModal
        booking={reviewTarget}
        onClose={() => setReviewTarget(null)}
        onSubmitted={() => {
          setReviewTarget(null);
          queryClient.invalidateQueries({ queryKey: ["bookings"] });
        }}
      />
    </div>
  );
}

function BookingCard({
  booking,
  delay,
  onCancel,
  onReview,
  tab,
}: {
  booking: Booking;
  delay: number;
  onCancel: () => void;
  onReview: () => void;
  tab: Tab;
}) {
  const s = booking.session;
  if (!s) return null;

  const dotColor = DIFFICULTY_COLOR[s.difficulty];

  return (
    <div
      className="card-surface relative overflow-hidden p-4 animate-fade-up"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-start gap-3">
        <div
          className="h-12 w-12 rounded-xl flex items-center justify-center text-xl shrink-0"
          style={{ background: `${dotColor}1A`, border: `1px solid ${dotColor}55` }}
        >
          {SESSION_TYPE_EMOJI[s.type]}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2 mb-1">
            <Link to={`/schedule/${s.id}`} className="font-bold text-ink leading-tight hover:text-primary transition">
              {s.title}
            </Link>
            <BookingStatusBadge status={booking.status} />
          </div>
          <div className="flex items-center gap-1.5 text-xs text-ink-dim mb-0.5">
            <Clock3 className="h-3 w-3" /> {formatDateTime(s.startsAt)}
          </div>
          {s.venue && (
            <div className="flex items-center gap-1.5 text-xs text-ink-muted">
              <MapPin className="h-3 w-3" /> {s.venue.name}
            </div>
          )}
          {booking.familyMemberName && (
            <div className="inline-flex items-center gap-1 mt-0.5 px-2 py-0.5 rounded-md bg-primary/10 text-primary text-[11px] font-semibold border border-primary/20">
              Для: {booking.familyMemberName}
            </div>
          )}
          {s.trainer && (
            <div className="text-xs text-ink-muted mt-0.5">
              Тренер: <span className="text-ink-dim">{s.trainer.firstName} {s.trainer.lastName}</span>
            </div>
          )}

          <div className="flex items-center gap-2 mt-3">
            {tab !== "past" && (
              <button
                onClick={onCancel}
                className="flex items-center gap-1 text-xs text-ink-dim hover:text-danger transition font-semibold uppercase tracking-wider"
              >
                <X className="h-3.5 w-3.5" /> Отменить
              </button>
            )}
            {tab === "past" && booking.status === "attended" && booking.rating == null && (
              <button
                onClick={onReview}
                className="flex items-center gap-1 text-xs text-primary font-semibold uppercase tracking-wider hover:brightness-110 transition"
              >
                <Star className="h-3.5 w-3.5" /> Оценить
              </button>
            )}
            {tab === "past" && booking.rating != null && (
              <div className="flex items-center gap-1">
                <StarRating value={booking.rating} size={12} />
                <span className="text-xs text-ink-dim">Отзыв оставлен</span>
              </div>
            )}
            <div className="ml-auto text-[10px] text-ink-muted uppercase tracking-wider">
              {formatTime(s.startsAt)} · {s.durationMin} мин
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function BookingStatusBadge({ status }: { status: Booking["status"] }) {
  switch (status) {
    case "booked":
      return (
        <Badge tone="success">
          <CheckCircle2 className="h-2.5 w-2.5" /> Записан
        </Badge>
      );
    case "waitlisted":
      return <Badge tone="warning">Лист</Badge>;
    case "attended":
      return <Badge tone="info">Прошла</Badge>;
    case "cancelled":
      return <Badge tone="muted">Отменена</Badge>;
    case "no_show":
      return <Badge tone="danger">Пропуск</Badge>;
  }
}

function ReviewModal({
  booking,
  onClose,
  onSubmitted,
}: {
  booking: Booking | null;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const [rating, setRating] = useState(5);
  const [text, setText] = useState("");

  const submitMut = useMutation({
    mutationFn: () => bookingsApi.review(booking!.id, rating, text),
    onSuccess: () => {
      toast.success("Спасибо за отзыв!");
      onSubmitted();
      setText("");
      setRating(5);
    },
  });

  return (
    <Modal open={!!booking} onClose={onClose} title="Оценить тренировку">
      <div className="mb-4">
        <div className="text-sm text-ink-dim mb-3">Поставь оценку и поделись впечатлениями.</div>
        <div className="flex justify-center mb-4">
          <StarRating value={rating} size={32} interactive onChange={setRating} />
        </div>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Что понравилось?"
          rows={4}
          className="input-base resize-none"
        />
      </div>
      <button
        onClick={() => submitMut.mutate()}
        disabled={submitMut.isPending}
        className="btn-primary w-full"
      >
        {submitMut.isPending ? "Отправка..." : "Отправить отзыв"}
      </button>
    </Modal>
  );
}
