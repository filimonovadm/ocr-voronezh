import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Loader2, Pencil, Plus, Trash2, UserCheck } from "lucide-react";
import { adminApi } from "@/api/endpoints";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { Avatar } from "@/components/ui/Avatar";
import type { Trainer } from "@/types";

export function AdminTrainersPage() {
  const queryClient = useQueryClient();
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const { data: trainers = [], isLoading, isError } = useQuery({
    queryKey: ["admin-trainers"],
    queryFn: adminApi.listTrainers,
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => adminApi.deleteTrainer(id),
    onSuccess: () => {
      toast.success("Тренер удалён");
      queryClient.invalidateQueries({ queryKey: ["admin-trainers"] });
      queryClient.invalidateQueries({ queryKey: ["trainers"] });
      setDeletingId(null);
    },
    onError: () => {
      toast.error("Не удалось удалить тренера");
      setDeletingId(null);
    },
  });

  const handleDelete = (trainer: Trainer & { email?: string }) => {
    const confirmed = window.confirm(
      `Удалить тренера ${trainer.firstName} ${trainer.lastName}? Его аккаунт будет деактивирован.`,
    );
    if (!confirmed) return;
    setDeletingId(trainer.id);
    deleteMut.mutate(trainer.id);
  };

  return (
    <div className="page-pad">
      <PageHeader title="Тренеры" subtitle="Управление тренерами" backTo="/admin" />

      <div className="flex justify-end mb-4 animate-fade-up">
        <Link
          to="/admin/trainers/new"
          className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-gradient-primary text-white text-sm font-bold shadow-glow-sm hover:shadow-glow transition active:scale-95"
        >
          <Plus className="h-4 w-4" />
          Добавить тренера
        </Link>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-20" />)}
        </div>
      ) : isError ? (
        <EmptyState
          icon={UserCheck}
          title="Не удалось загрузить тренеров"
          description="Попробуй обновить страницу."
        />
      ) : trainers.length === 0 ? (
        <EmptyState
          icon={UserCheck}
          title="Тренеров пока нет"
          description="Добавь первого тренера."
        />
      ) : (
        <div className="card-surface overflow-hidden divide-y divide-surface-border animate-fade-up">
          {trainers.map((trainer) => {
            const isPendingDelete = deletingId === trainer.id;
            return (
              <div
                key={trainer.id}
                className="p-3 flex items-center gap-3 hover:bg-surface-hover/30 transition"
              >
                <Avatar firstName={trainer.firstName} lastName={trainer.lastName} size={44} />

                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-sm text-ink truncate">
                    {trainer.firstName} {trainer.lastName}
                  </div>
                  <div className="text-[11px] text-ink-muted truncate">{trainer.cityId}</div>
                  {trainer.email && (
                    <div className="text-[10px] text-ink-dim truncate">{trainer.email}</div>
                  )}
                </div>

                <div className="shrink-0 flex items-center gap-1.5">
                  <Link
                    to={`/admin/trainers/${trainer.id}/edit`}
                    className={cn(
                      "h-9 w-9 rounded-xl flex items-center justify-center",
                      "bg-surface-hover border border-surface-border text-ink-dim",
                      "hover:bg-primary/15 hover:border-primary/40 hover:text-primary transition active:scale-95",
                    )}
                    aria-label="Редактировать"
                  >
                    <Pencil className="h-4 w-4" />
                  </Link>

                  <button
                    type="button"
                    disabled={isPendingDelete}
                    onClick={() => handleDelete(trainer)}
                    className={cn(
                      "h-9 w-9 rounded-xl flex items-center justify-center",
                      "bg-surface-hover border border-surface-border text-ink-dim",
                      "hover:bg-danger/15 hover:border-danger/40 hover:text-danger transition active:scale-95",
                      "disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100",
                    )}
                    aria-label="Удалить"
                  >
                    {isPendingDelete ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
