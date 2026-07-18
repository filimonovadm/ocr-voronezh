import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useMemo, useRef } from "react";
import { useNavigate, Link } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import {
  LogOut,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  Wallet,
  Sparkles,
  X,
  CheckCircle2,
  Clock3,
  Calendar,
  Star,
  MapPin,
} from "lucide-react";
import toast from "react-hot-toast";
import { useAuthStore } from "@/store/auth";
import { familyApi, bookingsApi } from "@/api/endpoints";
import type { Booking } from "@/types";
import {
  cn,
  formatRub,
  initials,
  DIFFICULTY_COLOR,
  SESSION_TYPE_EMOJI,
  formatDateTime,
  formatTime,
} from "@/lib/utils";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { SkeletonList } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { StarRating } from "@/components/ui/StarRating";

export function ProfilePage() {
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();
  const queryClient = useQueryClient();

  const { data: family = [] } = useQuery({
    queryKey: ["family"],
    queryFn: familyApi.my,
  });

  const [qrNonce, setQrNonce] = useState(0);
  const [showAddFamily, setShowAddFamily] = useState(false);

  async function handleRemoveFamily(id: string) {
    try {
      await familyApi.remove(id);
      queryClient.invalidateQueries({ queryKey: ["family"] });
      toast.success("Участник удалён");
    } catch {
      toast.error("Не удалось удалить участника");
    }
  }
  const qrPayload = useMemo(() => {
    const t = Date.now();
    return JSON.stringify({ uid: user?.id, t, n: qrNonce });
  }, [user?.id, qrNonce]);

  if (!user) return null;

  return (
    <div className="page-pad">
      <div className="flex items-start gap-4 mb-5 animate-fade-up">
        <Avatar firstName={user.firstName} lastName={user.lastName} size={64} />
        <div className="flex-1 min-w-0">
          <div className="h-display text-xl text-ink leading-tight">
            {user.firstName} {user.lastName}
          </div>
          <div className="text-xs text-ink-dim mt-0.5 truncate">{user.email}</div>
          {user.phone && <div className="text-xs text-ink-muted mt-0.5">{user.phone}</div>}
          {user.role === "admin" && (
            <Link
              to="/admin"
              className="inline-flex items-center gap-1 mt-2 px-2.5 py-1 rounded-full bg-primary/15 text-primary border border-primary/40 text-[10px] font-bold uppercase tracking-wider"
            >
              <Shield className="h-3 w-3" /> Админ-доступ
            </Link>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-4 animate-fade-up" style={{ animationDelay: "60ms" }}>
        <BalanceCard label="Баланс" value={formatRub(user.balance)} icon={Wallet} />
        <BalanceCard label="Бонусы" value={user.bonusBalance + " ★"} icon={Sparkles} accent />
      </div>

      <div className="relative overflow-hidden card-surface p-5 mb-4 animate-fade-up" style={{ animationDelay: "100ms" }}>
        <div
          aria-hidden
          className="absolute -top-16 -left-16 h-44 w-44 rounded-full blur-3xl opacity-30 bg-gradient-primary"
        />
        <div className="relative flex items-center justify-between mb-3">
          <div>
            <div className="section-label">QR ДЛЯ ВХОДА</div>
            <div className="text-sm text-ink-dim mt-0.5">Покажи на ресепшене</div>
          </div>
          <button
            onClick={() => setQrNonce((n) => n + 1)}
            className="h-9 w-9 rounded-full bg-surface-hover border border-surface-border flex items-center justify-center hover:bg-surface-card transition"
          >
            <RefreshCw className="h-4 w-4 text-ink" />
          </button>
        </div>
        <div className="relative bg-white rounded-2xl p-5 flex items-center justify-center">
          <QRCodeSVG
            value={qrPayload}
            size={200}
            level="M"
            fgColor="#0a0a0a"
            bgColor="#FFFFFF"
            includeMargin={false}
          />
          <div className="absolute h-14 w-14 rounded-2xl bg-bg flex items-center justify-center shadow-card">
            <span
              className="text-primary font-black text-lg"
              style={{ fontFamily: "Bebas Neue, sans-serif", letterSpacing: "0.02em" }}
            >
              {initials(user.firstName, user.lastName)}
            </span>
          </div>
        </div>
        <div className="relative flex items-center justify-between mt-3">
          <div className="text-[10px] uppercase tracking-[0.2em] text-ink-muted">
            ID: <span className="text-ink-dim font-mono">{user.id}</span>
          </div>
          <div className="text-[10px] uppercase tracking-[0.2em] text-success flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-success animate-pulse_glow" />
            АКТИВЕН
          </div>
        </div>
      </div>

      <Section title="СЕМЬЯ" delay={200} action={<AddBtn onClick={() => setShowAddFamily(true)} />}>
        {family.length === 0 ? (
          <div className="card-surface p-5 text-center text-sm text-ink-dim">
            Добавь близких, чтобы записывать их на тренировки
          </div>
        ) : (
          <div className="space-y-2">
            {family.map((m) => {
              const parts = m.name.trim().split(/\s+/);
              const first = parts[0] ?? "";
              const last = parts.slice(1).join(" ");
              const age = m.birthYear ? new Date().getFullYear() - m.birthYear : undefined;
              return (
                <div key={m.id} className="card-surface p-3 flex items-center gap-3">
                  <Avatar firstName={first} lastName={last} size={40} />
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-ink text-sm">{m.name}</div>
                    <div className="text-[11px] text-ink-muted">
                      {m.relationship}
                      {age ? ` · ${age} лет` : ""}
                    </div>
                  </div>
                  <button
                    onClick={() => handleRemoveFamily(m.id)}
                    className="h-8 w-8 rounded-full flex items-center justify-center text-ink-muted hover:text-danger hover:bg-danger/10 transition"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </Section>

      <BookingsSection />

      <button
        onClick={() => {
          logout();
          toast.success("До встречи на тренировке");
          navigate("/login", { replace: true });
        }}
        className="btn-ghost w-full mt-6 text-danger border-danger/30 hover:bg-danger/10 animate-fade-up"
        style={{ animationDelay: "260ms" }}
      >
        <LogOut className="inline-block h-4 w-4 mr-2" />
        Выйти из аккаунта
      </button>

      {showAddFamily && (
        <AddFamilyModal onClose={() => setShowAddFamily(false)} onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ["family"] });
          setShowAddFamily(false);
        }} />
      )}
    </div>
  );
}

function Section({
  title,
  children,
  action,
  delay = 0,
}: {
  title: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  delay?: number;
}) {
  return (
    <div className="mb-5 animate-fade-up" style={{ animationDelay: `${delay}ms` }}>
      <div className="flex items-center justify-between mb-3 px-1">
        <div className="section-label">{title}</div>
        {action}
      </div>
      {children}
    </div>
  );
}

function AddBtn({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-primary hover:brightness-110 transition"
    >
      <Plus className="h-3 w-3" /> Добавить
    </button>
  );
}

function AddFamilyModal({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const data = new FormData(formRef.current!);
    const name = (data.get("name") as string).trim();
    const relationship = (data.get("relationship") as string).trim();
    const birthYearStr = (data.get("birthYear") as string | null)?.trim();
    if (!name || !relationship) return;
    const birth_year = birthYearStr ? parseInt(birthYearStr, 10) : undefined;
    setLoading(true);
    try {
      await familyApi.add({ name, relationship, birth_year });
      toast.success("Участник добавлен");
      onSuccess();
    } catch {
      toast.error("Не удалось добавить участника");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/70 backdrop-blur-sm" onClick={onClose}>
      <div
        className="relative w-full max-w-sm bg-bg border border-surface-border rounded-t-3xl md:rounded-3xl p-6 animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <div className="h-display text-lg text-ink">Добавить участника</div>
          <button onClick={onClose} className="h-8 w-8 rounded-full bg-surface-hover flex items-center justify-center">
            <X className="h-4 w-4 text-ink-dim" />
          </button>
        </div>
        <form ref={formRef} onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="section-label block mb-1.5">Имя *</label>
            <input name="name" required maxLength={100} className="input-base" placeholder="Артём Петров" />
          </div>
          <div>
            <label className="section-label block mb-1.5">Кем приходится *</label>
            <input name="relationship" required maxLength={50} className="input-base" placeholder="Сын, Дочь, Супруг(а)..." />
          </div>
          <div>
            <label className="section-label block mb-1.5">Год рождения</label>
            <input name="birthYear" type="number" min={1900} max={2100} className="input-base" placeholder="2016" />
          </div>
          <button type="submit" disabled={loading} className="btn-primary w-full mt-2">
            {loading ? "Сохранение..." : "Добавить"}
          </button>
        </form>
      </div>
    </div>
  );
}

function BalanceCard({
  label,
  value,
  icon: Icon,
  accent,
}: {
  label: string;
  value: string;
  icon: typeof Wallet;
  accent?: boolean;
}) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl p-4 border",
        accent
          ? "bg-gradient-to-br from-primary/25 via-primary/5 to-transparent border-primary/40"
          : "card-surface",
      )}
    >
      <Icon className={cn("h-5 w-5 mb-3", accent ? "text-primary" : "text-ink-dim")} />
      <div className="section-label mb-1">{label}</div>
      <div className="h-display text-xl text-ink">{value}</div>
    </div>
  );
}

type BookingTab = "upcoming" | "waitlisted" | "past";
const BOOKING_TABS: Array<{ value: BookingTab; label: string }> = [
  { value: "upcoming", label: "Будущие" },
  { value: "waitlisted", label: "Лист ожидания" },
  { value: "past", label: "Прошедшие" },
];

function BookingsSection() {
  const [tab, setTab] = useState<BookingTab>("upcoming");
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
    <div className="mb-5 animate-fade-up" style={{ animationDelay: "240ms" }}>
      <div className="section-label mb-3 px-1">МОИ ЗАПИСИ</div>

      <div className="grid grid-cols-3 gap-1 p-1 bg-surface-raised border border-surface-border rounded-2xl mb-4">
        {BOOKING_TABS.map((t) => (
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
  tab: BookingTab;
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

