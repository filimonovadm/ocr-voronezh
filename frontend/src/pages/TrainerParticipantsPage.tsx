import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import { Calendar, Mail, Phone, Users } from "lucide-react";
import { sessionsApi, trainerApi } from "@/api/endpoints";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { formatDateTime } from "@/lib/utils";

export function TrainerParticipantsPage() {
  const { id = "" } = useParams<{ id: string }>();

  const { data: session } = useQuery({
    queryKey: ["session", id],
    queryFn: () => sessionsApi.getById(id),
    enabled: !!id,
  });

  const {
    data: participants = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["session-participants", id],
    queryFn: () => trainerApi.sessionParticipants(id),
    enabled: !!id,
  });

  return (
    <div className="page-pad">
      <PageHeader
        title="Участники тренировки"
        subtitle={session?.title ?? "Тренировка"}
      />

      {session && (
        <div className="card-surface p-4 mb-4 animate-fade-up">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-primary flex items-center justify-center shadow-glow-sm">
              <Calendar className="h-5 w-5 text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs text-ink-muted uppercase tracking-[0.16em]">
                Начало
              </div>
              <div className="text-sm text-ink font-semibold first-letter:uppercase">
                {formatDateTime(session.startsAt)}
              </div>
            </div>
            <Badge tone="primary">
              <Users className="h-3 w-3 inline mr-1" />
              {session.bookedCount}/{session.capacity}
            </Badge>
          </div>
        </div>
      )}

      <div className="mb-2 px-1 flex items-center justify-between">
        <div className="section-label">УЧАСТНИКИ</div>
        <div className="text-[10px] uppercase tracking-[0.2em] text-ink-muted">
          {participants.length}
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      ) : isError ? (
        <EmptyState
          icon={Users}
          title="Не удалось загрузить участников"
          description="Попробуй обновить страницу позже."
        />
      ) : participants.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Нет записавшихся участников"
          description="Записи появятся, как только кто-то забронирует тренировку."
        />
      ) : (
        <div className="card-surface overflow-hidden divide-y divide-surface-border animate-fade-up">
          {participants.map((p, i) => {
            const [first = "", ...rest] = p.name.split(/\s+/);
            const last = rest.join(" ");
            return (
              <div
                key={p.bookingId || `${p.userId}-${i}`}
                className="p-3 flex items-center gap-3 hover:bg-surface-hover/40 transition"
              >
                <Avatar firstName={first} lastName={last} size={40} />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-ink text-sm truncate">{p.name}</div>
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
                <div className="text-right shrink-0">
                  <ParticipantStatus status={p.status} />
                  {p.bookedAt && (
                    <div className="text-[10px] text-ink-muted mt-0.5">
                      {new Date(p.bookedAt).toLocaleDateString("ru-RU")}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ParticipantStatus({ status }: { status: string }) {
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
