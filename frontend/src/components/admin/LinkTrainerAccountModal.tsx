import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { AlertTriangle, ArrowRight, Loader2 } from "lucide-react";
import { adminApi, type AdminTrainerRow } from "@/api/endpoints";
import { Modal } from "@/components/ui/Modal";
import { Badge } from "@/components/ui/Badge";
import { UserPicker } from "@/components/admin/UserPicker";
import { providerLabel, userDisplayName } from "@/lib/adminUser";
import type { AdminUser } from "@/types";

interface Props {
  trainer: AdminTrainerRow | null;
  onClose: () => void;
}

export function LinkTrainerAccountModal({ trainer, onClose }: Props) {
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState<AdminUser | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [demotePrevious, setDemotePrevious] = useState(true);
  const [renameUser, setRenameUser] = useState(true);

  const relinkMut = useMutation({
    mutationFn: ({ trainerId, userId }: { trainerId: string; userId: string }) =>
      adminApi.relinkTrainerUser(trainerId, {
        user_id: userId,
        demote_previous: demotePrevious,
        rename_user: renameUser,
      }),
    onSuccess: (res) => {
      if (res.changed === false) {
        toast.success("Этот аккаунт уже был привязан к профилю тренера");
      } else {
        const extras = [
          res.demoted ? "прежний аккаунт понижен до участника" : null,
          res.renamed ? "имя пользователя обновлено" : null,
        ].filter(Boolean);
        toast.success(
          `Аккаунт привязан: ${picked?.email ?? ""}` +
            (extras.length ? ` (${extras.join(", ")})` : ""),
        );
      }
      queryClient.invalidateQueries({ queryKey: ["admin-trainers"] });
      queryClient.invalidateQueries({ queryKey: ["trainers"] });
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      closeNow();
    },
  });

  const closeNow = () => {
    setPicked(null);
    setConfirming(false);
    setDemotePrevious(true);
    setRenameUser(true);
    onClose();
  };

  const handleClose = () => {
    if (relinkMut.isPending) return;
    closeNow();
  };

  if (!trainer) return null;

  const trainerName = `${trainer.firstName} ${trainer.lastName}`.trim();
  const currentEmail = trainer.email?.trim();
  const currentProvider = providerLabel(trainer.oauth_provider);

  return (
    <Modal open onClose={handleClose} title="Привязать аккаунт">
      <div style={{ paddingBottom: "max(0.25rem, var(--safe-bottom))" }}>
        <div className="card-raised p-3 mb-3">
          <div className="section-label mb-1">ПРОФИЛЬ ТРЕНЕРА</div>
          <div className="font-bold text-ink text-sm">{trainerName || "Без имени"}</div>
          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
            {currentEmail ? (
              <span className="text-[11px] text-ink-dim truncate">{currentEmail}</span>
            ) : (
              <Badge tone="danger">Аккаунт не определён</Badge>
            )}
            {currentProvider && <Badge tone="warning">{currentProvider}</Badge>}
          </div>
        </div>

        {confirming && picked ? (
          <>
            <div className="rounded-xl border border-warning/40 bg-warning/10 p-3 mb-3">
              <div className="flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 text-warning shrink-0 mt-0.5" />
                <div className="text-xs text-ink-dim leading-relaxed">
                  Профиль{" "}
                  <span className="font-bold text-ink">«{trainerName || "без имени"}»</span> будет
                  отвязан от{" "}
                  <span className="font-bold text-ink">{currentEmail || "текущего аккаунта"}</span> и
                  привязан к{" "}
                  <span className="font-bold text-ink">{picked.email || userDisplayName(picked)}</span>.
                  {demotePrevious && " Прежний аккаунт получит роль «участник»."}
                  {renameUser && " Имя пользователя будет заменено на имя из профиля тренера."}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 text-sm text-ink mb-4 px-1">
              <span className="truncate text-ink-dim">{currentEmail || "—"}</span>
              <ArrowRight className="h-4 w-4 text-primary shrink-0" />
              <span className="truncate font-bold">{picked.email || userDisplayName(picked)}</span>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => relinkMut.mutate({ trainerId: trainer.id, userId: picked.id })}
                disabled={relinkMut.isPending}
                className="btn-primary w-full disabled:opacity-60"
              >
                {relinkMut.isPending ? (
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Привязываем...
                  </span>
                ) : (
                  "Подтвердить привязку"
                )}
              </button>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                disabled={relinkMut.isPending}
                className="btn-muted w-full disabled:opacity-60"
              >
                Назад
              </button>
            </div>
          </>
        ) : (
          <>
            <UserPicker
              onSelect={setPicked}
              selectedUserId={picked?.id ?? null}
              label="НОВЫЙ АККАУНТ"
            />

            <div className="space-y-2.5 mt-3">
              <label className="flex items-start gap-2.5 cursor-pointer min-h-[44px] py-1">
                <input
                  type="checkbox"
                  checked={demotePrevious}
                  onChange={(e) => setDemotePrevious(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-surface-border accent-primary shrink-0"
                />
                <span className="text-xs text-ink-dim leading-relaxed">
                  Понизить прежний аккаунт до участника
                </span>
              </label>
              <label className="flex items-start gap-2.5 cursor-pointer min-h-[44px] py-1">
                <input
                  type="checkbox"
                  checked={renameUser}
                  onChange={(e) => setRenameUser(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-surface-border accent-primary shrink-0"
                />
                <span className="text-xs text-ink-dim leading-relaxed">
                  Обновить имя пользователя по профилю тренера
                </span>
              </label>
            </div>

            <button
              type="button"
              onClick={() => setConfirming(true)}
              disabled={!picked}
              className="btn-primary w-full mt-3 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Далее
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}
