import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { CalendarSync, Link2, Loader2, Pencil, Plus, Trash2, UserCheck } from "lucide-react";
import { adminApi, type AdminTrainerRow } from "@/api/endpoints";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { providerLabel } from "@/lib/adminUser";
import { LinkTrainerAccountModal } from "@/components/admin/LinkTrainerAccountModal";
import { TransferTrainerSessionsModal } from "@/components/admin/TransferTrainerSessionsModal";

export function AdminTrainersPage() {
  const queryClient = useQueryClient();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [linkTarget, setLinkTarget] = useState<AdminTrainerRow | null>(null);
  const [transferSource, setTransferSource] = useState<AdminTrainerRow | null>(null);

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

  const handleDelete = (trainer: AdminTrainerRow) => {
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
            const email = trainer.email?.trim();
            const provider = providerLabel(trainer.oauth_provider);
            return (
              <div key={trainer.id} className="p-3 hover:bg-surface-hover/30 transition">
                <div className="flex items-center gap-3">
                  <Avatar
                    firstName={trainer.firstName}
                    lastName={trainer.lastName}
                    src={trainer.avatarUrl}
                    size={44}
                  />

                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-sm text-ink truncate">
                      {trainer.firstName} {trainer.lastName}
                    </div>
                    <div className="text-[11px] text-ink-muted truncate">{trainer.cityId}</div>
                    <div className="flex flex-wrap items-center gap-1 mt-1">
                      {email ? (
                        <>
                          <span className="text-[10px] text-ink-dim truncate max-w-[150px]">
                            {email}
                          </span>
                          {provider && <Badge tone="warning">{provider}</Badge>}
                        </>
                      ) : (
                        <Badge tone="danger">Нет аккаунта</Badge>
                      )}
                    </div>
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

                <div className="grid grid-cols-2 gap-2 mt-2.5">
                  <button
                    type="button"
                    onClick={() => setLinkTarget(trainer)}
                    className={cn(
                      "min-h-[44px] px-3 rounded-xl flex items-center justify-center gap-1.5",
                      "bg-surface-hover border border-surface-border text-[11px] font-bold uppercase tracking-wider text-ink-dim",
                      "hover:bg-primary/15 hover:border-primary/40 hover:text-primary transition active:scale-95",
                      "focus:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    )}
                  >
                    <Link2 className="h-4 w-4 shrink-0" />
                    Привязать аккаунт
                  </button>

                  <button
                    type="button"
                    onClick={() => setTransferSource(trainer)}
                    className={cn(
                      "min-h-[44px] px-3 rounded-xl flex items-center justify-center gap-1.5",
                      "bg-surface-hover border border-surface-border text-[11px] font-bold uppercase tracking-wider text-ink-dim",
                      "hover:bg-primary/15 hover:border-primary/40 hover:text-primary transition active:scale-95",
                      "focus:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    )}
                  >
                    <CalendarSync className="h-4 w-4 shrink-0" />
                    Перенести занятия
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <LinkTrainerAccountModal trainer={linkTarget} onClose={() => setLinkTarget(null)} />
      <TransferTrainerSessionsModal
        source={transferSource}
        trainers={trainers}
        onClose={() => setTransferSource(null)}
      />
    </div>
  );
}
