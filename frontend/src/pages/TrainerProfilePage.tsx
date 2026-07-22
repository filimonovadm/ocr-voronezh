import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Award, MapPin, MessageCircle } from "lucide-react";
import { trainersApi } from "@/api/endpoints";
import { SESSION_TYPE_LABEL, TRAINER_AVATAR_FALLBACK } from "@/lib/utils";
import { PageHeader } from "@/components/ui/PageHeader";
import { Avatar } from "@/components/ui/Avatar";
import { StarRating } from "@/components/ui/StarRating";
import { Skeleton, SkeletonCard } from "@/components/ui/Skeleton";
import { SessionCard } from "@/components/session/SessionCard";
import { EmptyState } from "@/components/ui/EmptyState";

export function TrainerProfilePage() {
  const { id = "" } = useParams();

  const { data: trainer, isLoading: trainerLoading } = useQuery({
    queryKey: ["trainer", id],
    queryFn: () => trainersApi.getById(id),
    enabled: !!id,
  });

  const { data: sessions = [], isLoading: sessionsLoading } = useQuery({
    queryKey: ["trainer", id, "sessions"],
    queryFn: () => trainersApi.upcomingSessions(id),
    enabled: !!id,
  });

  const { data: reviews = [], isLoading: reviewsLoading } = useQuery({
    queryKey: ["trainer", id, "reviews"],
    queryFn: () => trainersApi.reviews(id),
    enabled: !!id,
  });

  if (trainerLoading) {
    return (
      <div className="page-pad space-y-4">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (!trainer) {
    return (
      <div className="page-pad">
        <PageHeader title="Тренер" />
        <div className="card-surface p-6 text-center text-ink-dim">Тренер не найден</div>
      </div>
    );
  }

  return (
    <div className="page-pad">
      <PageHeader title="Тренер" />

      <div className="relative overflow-hidden card-surface p-6 mb-4 animate-fade-up">
        <div
          aria-hidden
          className="absolute -top-20 -right-16 h-56 w-56 rounded-full blur-3xl opacity-40 bg-gradient-primary"
        />
        <div className="relative flex items-start gap-4">
          <Avatar firstName={trainer.firstName} lastName={trainer.lastName} src={trainer.avatarUrl || TRAINER_AVATAR_FALLBACK} size={84} />
          <div className="flex-1 min-w-0">
            <div className="h-display text-2xl text-ink leading-tight">
              {trainer.firstName}
              <br />
              {trainer.lastName}
            </div>
            <div className="flex items-center gap-1.5 mt-1.5 text-xs text-ink-dim">
              <MapPin className="h-3 w-3" />
              {trainer.cityName}
            </div>
            <div className="flex items-center gap-2 mt-2">
              <StarRating value={trainer.rating || 0} size={14} />
              <span className="text-sm text-ink font-semibold">{(trainer.rating || 0).toFixed(1)}</span>
              <span className="text-xs text-ink-muted">· {trainer.reviewsCount || 0} отзывов</span>
            </div>
          </div>
        </div>

        {trainer.titles && trainer.titles.length > 0 && (
          <div className="relative flex flex-wrap gap-1.5 mt-4">
            {trainer.titles.map((t, i) => (
              <span
                key={i}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-primary/15 text-primary border border-primary/40"
              >
                <Award className="h-3 w-3" />
                {t}
              </span>
            ))}
          </div>
        )}

        {trainer.bio && (
          <p className="relative text-sm text-ink-dim leading-relaxed mt-4 whitespace-pre-line">{trainer.bio}</p>
        )}
      </div>

      <div className="mb-4 animate-fade-up" style={{ animationDelay: "60ms" }}>
        <div className="section-label mb-2 px-1">СПЕЦИАЛИЗАЦИИ</div>
        <div className="flex flex-wrap gap-1.5">
          {(trainer.specializations ?? []).map((s) => (
            <span
              key={s}
              className="px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider bg-surface-card text-ink border border-surface-border"
            >
              {SESSION_TYPE_LABEL[s]}
            </span>
          ))}
        </div>
      </div>

      <div className="mb-5 animate-fade-up" style={{ animationDelay: "100ms" }}>
        <div className="flex items-center justify-between mb-3 px-1">
          <div className="section-label">БЛИЖАЙШИЕ ТРЕНИРОВКИ</div>
          <span className="text-[10px] text-ink-muted">{sessions.length}</span>
        </div>
        {sessionsLoading ? (
          <div className="space-y-2">
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : sessions.length === 0 ? (
          <div className="card-surface p-4 text-center text-sm text-ink-dim">
            Пока нет запланированных тренировок
          </div>
        ) : (
          <div className="space-y-2">
            {sessions.map((s, i) => (
              <SessionCard key={s.id} session={s} delay={i * 40} />
            ))}
          </div>
        )}
      </div>

      <div className="animate-fade-up" style={{ animationDelay: "160ms" }}>
        <div className="section-label mb-3 px-1">ОТЗЫВЫ</div>
        {reviewsLoading ? (
          <div className="space-y-2">
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : reviews.length === 0 ? (
          <EmptyState
            icon={MessageCircle}
            title="Пока без отзывов"
            description="Будь первым, кто оценит работу тренера после тренировки."
          />
        ) : (
          <div className="space-y-2">
            {reviews.map((r, i) => (
              <div
                key={r.id}
                className="card-surface p-4 animate-fade-up"
                style={{ animationDelay: `${i * 40}ms` }}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="font-semibold text-ink text-sm">{r.userName || "Аноним"}</div>
                  <StarRating value={r.rating} size={12} />
                </div>
                <p className="text-sm text-ink-dim leading-relaxed">{r.text}</p>
                <div className="text-[10px] text-ink-muted mt-2 uppercase tracking-wider">
                  {new Date(r.createdAt).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
