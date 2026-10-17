import { useParams, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import {
  MapPin,
  Clock,
  Users,
  Calendar as CalendarIcon,
  Check,
  Flame,
  ChevronRight,
  Mail,
  Phone,
  RefreshCw,
  Pencil,
  Trash2,
  UserCog,
} from "lucide-react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { useState } from "react";
import {
  adminApi,
  bookingsApi,
  familyApi,
  sessionsApi,
  trainerApi,
  type GuestBookingRequest,
} from "@/api/endpoints";
import {
  DIFFICULTY_COLOR,
  DIFFICULTY_LABEL,
  SESSION_TYPE_EMOJI,
  SESSION_TYPE_LABEL,
  cn,
  durationLabel,
  formatBookingOpensAt,
  formatDateTime,
  formatRub,
  isBookingOpen,
  isSessionPast,
  spotBadge,
} from "@/lib/utils";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { Avatar } from "@/components/ui/Avatar";
import { StarRating } from "@/components/ui/StarRating";
import { Badge } from "@/components/ui/Badge";
import { useAuthStore, useIsAdmin } from "@/store/auth";
import { GuestBookingModal } from "@/components/GuestBookingModal";
import { FamilyPickerModal } from "@/components/FamilyPickerModal";

export function SessionDetailPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuthStore();
  const isAdmin = useIsAdmin();
  const [guestModalOpen, setGuestModalOpen] = useState(false);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [familyPickerOpen, setFamilyPickerOpen] = useState(false);
  const [newTrainerId, setNewTrainerId] = useState("");
  const [trainerScope, setTrainerScope] = useState<"single" | "series">("single");
  const [trainerDialogOpen, setTrainerDialogOpen] = useState(false);

  const { data: familyMembers = [] } = useQuery({
    queryKey: ["family"],
    queryFn: familyApi.my,
    enabled: isAuthenticated,
  });

  const { data: session, isLoading } = useQuery({
    queryKey: ["session", id],
    queryFn: () => sessionsApi.getById(id),
    enabled: !!id,
  });

  const canManageSession = session?.canManage ?? false;

  const { data: participants = [], isLoading: participantsLoading } = useQuery({
    queryKey: ["session-participants", id],
    queryFn: () => trainerApi.sessionParticipants(id),
    enabled: !!id && canManageSession,
  });

  const { data: adminTrainers = [] } = useQuery({
    queryKey: ["admin-trainers"],
    queryFn: adminApi.listTrainers,
    enabled: isAdmin,
  });

  const setTrainerMut = useMutation({
    mutationFn: () =>
      adminApi.setSessionTrainer(id, { trainer_id: newTrainerId, scope: trainerScope }),
    onSuccess: (res) => {
      toast.success(`Тренер обновлён. Занятий изменено: ${res.updated}`);
      setTrainerDialogOpen(false);
      setNewTrainerId("");
      setTrainerScope("single");
      queryClient.invalidateQueries({ queryKey: ["session", id] });
      queryClient.invalidateQueries({ queryKey: ["sessions"] });
      queryClient.invalidateQueries({ queryKey: ["trainer-sessions"] });
      queryClient.invalidateQueries({ queryKey: ["admin-trainers"] });
    },
  });

  const bookMut = useMutation({
    mutationFn: (opts?: { guest?: GuestBookingRequest; familyMemberId?: string }) =>
      bookingsApi.create(id, opts),
    onSuccess: (b) => {
      toast.success(b.status === "waitlisted" ? "Вы в листе ожидания" : "Запись подтверждена!");
      setGuestModalOpen(false);
      setFamilyPickerOpen(false);
      queryClient.invalidateQueries({ queryKey: ["session", id] });
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
    },
    onError: () => toast.error("Не удалось записаться"),
  });

  const unbookMut = useMutation({
    mutationFn: () => {
      const bookingId = session?.userBookingId;
      if (!bookingId) return Promise.reject(new Error("No booking to cancel"));
      return bookingsApi.cancel(bookingId);
    },
    onSuccess: () => {
      toast.success("Запись отменена");
      queryClient.invalidateQueries({ queryKey: ["session", id] });
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
    },
    onError: () => toast.error("Не удалось отменить запись"),
  });


  const cancelMut = useMutation({
    mutationFn: (scope: "single" | "series") => sessionsApi.cancel(id, scope),
    onSuccess: (_data, scope) => {
      toast.success(scope === "series" ? "Серия тренировок отменена" : "Тренировка отменена");
      queryClient.invalidateQueries({ queryKey: ["sessions"] });
      queryClient.invalidateQueries({ queryKey: ["trainer-sessions"] });
      setCancelDialogOpen(false);
      navigate(-1);
    },
    onError: (err) => {
      if (!isAxiosError(err) || !err.response) toast.error("Не удалось отменить тренировку");
    },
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
  const selectedTrainer = adminTrainers.find((t) => t.id === newTrainerId);
  const selectedTrainerName = selectedTrainer
    ? `${selectedTrainer.firstName} ${selectedTrainer.lastName}`.trim() || selectedTrainer.email || ""
    : "";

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

      {canManageSession && (
        <div className="card-surface p-4 mb-3 animate-fade-up" style={{ animationDelay: "220ms" }}>
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-ink-dim" />
              <span className="section-label">УЧАСТНИКИ</span>
            </div>
            {!participantsLoading && (
              <span className="text-[10px] uppercase tracking-[0.2em] text-ink-muted">
                {participants.length}
              </span>
            )}
          </div>

          {participantsLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
            </div>
          ) : participants.length === 0 ? (
            <p className="text-sm text-ink-muted text-center py-2">Нет записавшихся</p>
          ) : (
            <div className="divide-y divide-surface-border -mx-4 -mb-4 overflow-hidden rounded-b-2xl">
              {participants.map((p, i) => {
                const [first = "", ...rest] = (p.name ?? "").split(/\s+/);
                const last = rest.join(" ");
                return (
                  <div
                    key={p.bookingId || `${p.userId}-${i}`}
                    className="px-4 py-3 flex items-center gap-3 hover:bg-surface-hover/40 transition"
                  >
                    <Avatar firstName={first} lastName={last} size={36} />
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-ink text-sm truncate">{p.name ?? "—"}</div>
                      {p.contactName && (
                        <div className="text-[11px] text-ink-dim truncate">Родитель: {p.contactName}</div>
                      )}
                      {p.phone && (
                        <a
                          href={`tel:${p.phone.replace(/[^\d+]/g, "")}`}
                          className="flex items-center gap-1.5 text-[11px] text-primary truncate"
                        >
                          <Phone className="h-3 w-3 shrink-0" />
                          {p.phone}
                        </a>
                      )}
                      {p.email !== "—" && (
                        <div className="flex items-center gap-1.5 text-[11px] text-ink-muted truncate">
                          <Mail className="h-3 w-3 shrink-0" />
                          {p.email}
                        </div>
                      )}
                    </div>
                    <ParticipantBadge status={p.status} />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {isAdmin && (
        <div className="card-surface p-4 mb-3 animate-fade-up" style={{ animationDelay: "230ms" }}>
          <div className="flex items-center gap-2 mb-2.5">
            <UserCog className="h-4 w-4 text-ink-dim" />
            <span className="section-label">СМЕНИТЬ ТРЕНЕРА</span>
          </div>

          <label htmlFor="session-trainer" className="sr-only">
            Новый тренер
          </label>
          <select
            id="session-trainer"
            value={newTrainerId}
            onChange={(e) => setNewTrainerId(e.target.value)}
            className="input-base appearance-none"
          >
            <option value="">Выберите тренера</option>
            {adminTrainers.map((t) => (
              <option key={t.id} value={t.id}>
                {`${t.firstName} ${t.lastName}`.trim() || t.email || t.id}
                {t.id === session.trainerId ? " · текущий" : ""}
              </option>
            ))}
          </select>

          {session.recurrenceId && (
            <div className="flex flex-wrap gap-1.5 mt-2.5">
              {([
                ["single", "Только это занятие"],
                ["series", "Вся серия"],
              ] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={trainerScope === value}
                  onClick={() => setTrainerScope(value)}
                  className={cn("chip", trainerScope === value && "chip-active")}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            disabled={!newTrainerId || (newTrainerId === session.trainerId && trainerScope === "single")}
            onClick={() => setTrainerDialogOpen(true)}
            className="w-full mt-3 py-2.5 rounded-xl border border-primary/40 text-primary text-sm font-semibold flex items-center justify-center gap-2 hover:bg-primary/10 transition disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <UserCog className="h-4 w-4" />
            Сменить тренера
          </button>
        </div>
      )}

      {trainerDialogOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm p-4">
          <div
            className="bg-surface w-full max-w-sm rounded-2xl p-5 space-y-3 animate-fade-up"
            style={{ paddingBottom: "max(1.25rem, var(--safe-bottom))" }}
          >
            <h3 className="h-display text-lg text-ink">Сменить тренера?</h3>
            <p className="text-sm text-ink-dim leading-relaxed">
              {trainerScope === "series" ? "Вся серия" : "Занятие"}{" "}
              <span className="font-bold text-ink">«{session.title}»</span>
              {trainerScope === "single" && ` (${formatDateTime(session.startsAt)})`} будет
              переназначено на{" "}
              <span className="font-bold text-ink">
                {selectedTrainerName || "выбранного тренера"}
              </span>
              {trainerScope === "series" && " — изменение затронет все занятия этой серии"}.
            </p>
            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => setTrainerMut.mutate()}
                disabled={setTrainerMut.isPending}
                className="btn-primary w-full disabled:opacity-60"
              >
                {setTrainerMut.isPending ? "Меняем..." : "Подтвердить"}
              </button>
              <button
                type="button"
                onClick={() => setTrainerDialogOpen(false)}
                disabled={setTrainerMut.isPending}
                className="btn-muted w-full disabled:opacity-60"
              >
                Назад
              </button>
            </div>
          </div>
        </div>
      )}

      {canManageSession && (
        <div className="mb-3 grid grid-cols-2 gap-2 animate-fade-up" style={{ animationDelay: "240ms" }}>
          <button
            onClick={() => navigate(`/trainer-area/sessions/${session.id}/edit`)}
            className="py-2.5 rounded-xl border border-surface-border text-ink text-sm font-semibold flex items-center justify-center gap-2 hover:bg-surface-hover transition"
          >
            <Pencil className="h-4 w-4" />
            Редактировать
          </button>
          <button
            onClick={() => setCancelDialogOpen(true)}
            className="py-2.5 rounded-xl border border-danger/40 text-danger text-sm font-semibold flex items-center justify-center gap-2 hover:bg-danger/5 transition"
          >
            <Trash2 className="h-4 w-4" />
            Отменить
          </button>
        </div>
      )}

      {cancelDialogOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-surface w-full max-w-sm rounded-2xl p-5 space-y-3 animate-fade-up">
            <h3 className="h-display text-lg text-ink">Отменить тренировку?</h3>
            <p className="text-sm text-ink-dim">
              {session.recurrenceId
                ? "Это повторяющаяся тренировка. Отменить только эту или всю серию?"
                : "Тренировка будет отменена. Это действие необратимо."}
            </p>
            <div className="space-y-2 pt-1">
              <button
                onClick={() => cancelMut.mutate("single")}
                disabled={cancelMut.isPending}
                className="btn-danger w-full"
              >
                Отменить эту тренировку
              </button>
              {session.recurrenceId && (
                <button
                  onClick={() => cancelMut.mutate("series")}
                  disabled={cancelMut.isPending}
                  className="w-full py-2.5 rounded-xl border border-danger/40 text-danger text-sm font-semibold flex items-center justify-center gap-2 hover:bg-danger/5 transition"
                >
                  <RefreshCw className="h-4 w-4" />
                  Отменить всю серию
                </button>
              )}
              <button
                onClick={() => setCancelDialogOpen(false)}
                disabled={cancelMut.isPending}
                className="btn-muted w-full"
              >
                Назад
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between mb-3 px-1">
        <div>
          <div className="section-label">ЦЕНА</div>
          <div className="h-display text-2xl text-ink">{formatRub(session.price)}</div>
        </div>
        <div className="text-right">
          <div className="section-label">ОПЛАТА</div>
          <div className="text-xs text-ink-dim">Баланс</div>
        </div>
      </div>

      {isSessionPast(session.startsAt, session.durationMin) ? (
        <button disabled className="btn-muted w-full cursor-not-allowed">
          Тренировка уже прошла
        </button>
      ) : session.isUserBooked ? (
        <div className="space-y-2">
          <button disabled className="btn-muted w-full">
            <Check className="inline-block h-5 w-5 mr-1" />
            Вы записаны
          </button>
          <button
            onClick={() => unbookMut.mutate()}
            disabled={unbookMut.isPending}
            className="w-full py-2 text-xs text-ink-muted hover:text-danger transition disabled:opacity-50"
          >
            {unbookMut.isPending ? "Отменяем..." : "Отменить запись"}
          </button>
        </div>
      ) : fullyBooked ? (
        <button
          onClick={() => {
            if (!isAuthenticated) { setGuestModalOpen(true); return; }
            setFamilyPickerOpen(true);
          }}
          disabled={bookMut.isPending}
          className="btn-warning w-full"
        >
          <Flame className="inline-block h-5 w-5 mr-1" />
          В лист ожидания
        </button>
      ) : isBookingOpen(session.startsAt, session.durationMin) ? (
        <button
          onClick={() => {
            if (!isAuthenticated) { setGuestModalOpen(true); return; }
            setFamilyPickerOpen(true);
          }}
          disabled={bookMut.isPending}
          className="btn-success w-full"
        >
          {bookMut.isPending ? "Запись..." : "Записаться"}
        </button>
      ) : (
        <div className="space-y-1.5">
          <button
            disabled
            className="btn-muted w-full cursor-not-allowed opacity-60"
          >
            Записаться
          </button>
          <p className="text-center text-xs text-ink-muted">
            Запись откроется {formatBookingOpensAt(session.startsAt)}
          </p>
        </div>
      )}

      <GuestBookingModal
        open={guestModalOpen}
        onClose={() => setGuestModalOpen(false)}
        onConfirm={(guest) => bookMut.mutate({ guest })}
        isPending={bookMut.isPending}
      />

      <FamilyPickerModal
        open={familyPickerOpen}
        members={familyMembers}
        isPending={bookMut.isPending}
        onClose={() => setFamilyPickerOpen(false)}
        onPick={(familyMemberId) =>
          bookMut.mutate(familyMemberId ? { familyMemberId } : undefined)
        }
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

function ParticipantBadge({ status }: { status: string }) {
  switch (status) {
    case "booked":
      return <Badge tone="success">Записан</Badge>;
    case "waitlisted":
      return <Badge tone="warning">Лист</Badge>;
    case "attended":
      return <Badge tone="info">Был</Badge>;
    case "cancelled":
      return <Badge tone="muted">Отменён</Badge>;
    case "no_show":
      return <Badge tone="danger">Не пришёл</Badge>;
    default:
      return <Badge tone="muted">{status}</Badge>;
  }
}
