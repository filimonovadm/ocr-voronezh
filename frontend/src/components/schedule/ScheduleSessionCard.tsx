import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { useState } from "react";
import { Check, Hourglass, MapPin } from "lucide-react";
import { bookingsApi, familyApi } from "@/api/endpoints";
import type { TrainingSession } from "@/types";
import {
  SESSION_TYPE_LABEL,
  cn,
  formatBookingOpensAt,
  formatRub,
  initials,
  isBookingOpen,
  isSessionPast,
} from "@/lib/utils";
import { useAuthStore } from "@/store/auth";
import { GuestBookingModal } from "@/components/GuestBookingModal";
import { FamilyPickerModal } from "@/components/FamilyPickerModal";

interface Props {
  session: TrainingSession;
  delay?: number;
}

function formatStartTime(iso: string) {
  return new Date(iso).toLocaleTimeString("ru", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function spotsCopy(left: number): string {
  const abs = Math.abs(left) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return `${left} мест`;
  if (last === 1) return `${left} место`;
  if (last >= 2 && last <= 4) return `${left} места`;
  return `${left} мест`;
}

export function ScheduleSessionCard({ session, delay = 0 }: Props) {
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuthStore();
  const [guestModalOpen, setGuestModalOpen] = useState(false);
  const [familyPickerOpen, setFamilyPickerOpen] = useState(false);
  const left = session.capacity - session.bookedCount;
  const fullyBooked = left <= 0;
  const booked = !!session.isUserBooked;
  const waitlisted = !!session.isUserWaitlisted;

  const { data: familyMembers = [] } = useQuery({
    queryKey: ["family"],
    queryFn: familyApi.my,
    enabled: isAuthenticated,
  });

  const bookMut = useMutation({
    mutationFn: (opts?: { guest?: { name: string; phone: string }; familyMemberId?: string }) =>
      bookingsApi.create(session.id, opts),
    onSuccess: (b) => {
      toast.success(
        b.status === "waitlisted" ? "Вы в листе ожидания" : "Запись подтверждена!",
      );
      setGuestModalOpen(false);
      setFamilyPickerOpen(false);
      queryClient.invalidateQueries({ queryKey: ["sessions"] });
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
    },
    onError: () => toast.error("Не удалось записаться"),
  });

  const isPast = isSessionPast(session.startsAt, session.durationMin);
  const bookingOpen = isBookingOpen(session.startsAt, session.durationMin);

  const handleAction = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (booked || waitlisted || bookMut.isPending || !bookingOpen) return;
    if (!isAuthenticated) {
      setGuestModalOpen(true);
      return;
    }
    if (familyMembers.length > 0) {
      setFamilyPickerOpen(true);
      return;
    }
    bookMut.mutate(undefined);
  };

  const spotsTone: "ok" | "low" | "full" = fullyBooked
    ? "full"
    : left <= 3
      ? "low"
      : "ok";

  return (
    <>
    <Link
      to={`/schedule/${session.id}`}
      className={cn(
        "relative block rounded-2xl border bg-surface-card group transition-all animate-fade-up",
        "hover:border-primary/40 hover:bg-surface-hover/30",
        fullyBooked && !booked && !waitlisted
          ? "border-surface-border opacity-70 hover:opacity-90"
          : "border-surface-border",
      )}
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-stretch p-4 gap-4">
        <div className="flex flex-col items-start justify-center w-16 sm:w-20 shrink-0">
          <div
            className={cn(
              "h-display text-3xl sm:text-[34px] leading-none tracking-tight",
              fullyBooked && !booked ? "text-ink-dim" : "text-primary",
            )}
          >
            {formatStartTime(session.startsAt)}
          </div>
          <div className="text-[10px] uppercase tracking-[0.16em] text-ink-muted mt-1.5">
            {session.durationMin} мин
          </div>
        </div>

        <div className="w-px self-stretch bg-surface-border" />

        <div className="flex-1 min-w-0 flex flex-col justify-center gap-1.5">
          <h3 className="font-bold text-ink text-[15px] sm:text-base leading-snug line-clamp-2">
            {session.title}
          </h3>

          {session.trainer && (
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="h-6 w-6 rounded-full bg-gradient-primary flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                aria-hidden
              >
                {initials(session.trainer.firstName, session.trainer.lastName)}
              </span>
              <span className="text-xs text-ink-dim truncate">
                {session.trainer.firstName} {session.trainer.lastName}
              </span>
            </div>
          )}

          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-[0.12em] bg-surface-hover text-ink-dim border border-surface-border">
              {SESSION_TYPE_LABEL[session.type]}
            </span>
            {session.venue && (
              <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-ink-muted truncate max-w-[160px]">
                <MapPin className="h-3 w-3 shrink-0" />
                <span className="truncate">{session.venue.name}</span>
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-col items-end justify-between gap-2 shrink-0 min-w-[96px]">
          <span
            className={cn(
              "inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-[0.1em] border whitespace-nowrap",
              spotsTone === "ok" &&
                "bg-success/10 text-success border-success/30",
              spotsTone === "low" &&
                "bg-warning/10 text-warning border-warning/30",
              spotsTone === "full" &&
                "bg-surface-hover text-ink-muted border-surface-border",
            )}
          >
            {fullyBooked ? "Полно" : spotsCopy(left)}
          </span>

          <div
            className={cn(
              "h-display text-lg leading-none",
              fullyBooked && !booked ? "text-ink-dim" : "text-ink",
            )}
          >
            {formatRub(session.price)}
          </div>

          {isPast ? (
            <span className="inline-flex items-center px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-[0.1em] bg-surface-hover text-ink-muted border border-surface-border cursor-not-allowed">
              Прошла
            </span>
          ) : booked ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-[0.1em] bg-success/15 text-success border border-success/40">
              <Check className="h-3 w-3" />
              Записан
            </span>
          ) : waitlisted ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-[0.1em] bg-warning/15 text-warning border border-warning/40">
              <Hourglass className="h-3 w-3" />
              В листе
            </span>
          ) : fullyBooked ? (
            <button
              type="button"
              onClick={handleAction}
              disabled={bookMut.isPending}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-[0.1em] bg-warning/15 text-warning border border-warning/40 hover:bg-warning/25 transition active:scale-95 disabled:opacity-60"
            >
              <Hourglass className="h-3 w-3" />
              Лист ожидания
            </button>
          ) : bookingOpen ? (
            <button
              type="button"
              onClick={handleAction}
              disabled={bookMut.isPending}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-[0.12em] bg-gradient-primary text-white shadow-glow-sm hover:shadow-glow transition active:scale-95 disabled:opacity-60"
            >
              {bookMut.isPending ? "..." : "Записаться"}
            </button>
          ) : (
            <div className="flex flex-col items-end gap-0.5">
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-[0.12em] bg-surface-hover text-ink-muted border border-surface-border cursor-not-allowed">
                Записаться
              </span>
              <span className="text-[9px] text-ink-muted text-right leading-tight">
                Откроется {formatBookingOpensAt(session.startsAt)}
              </span>
            </div>
          )}
        </div>
      </div>
    </Link>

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
      onPick={(familyMemberId) => bookMut.mutate(familyMemberId ? { familyMemberId } : undefined)}
    />
    </>
  );
}
