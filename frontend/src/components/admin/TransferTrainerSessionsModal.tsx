import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { AlertTriangle, ArrowRight, Check, Loader2, Users } from "lucide-react";
import { adminApi, type AdminTrainerRow } from "@/api/endpoints";
import { cn } from "@/lib/utils";
import { Modal } from "@/components/ui/Modal";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState } from "@/components/ui/EmptyState";

interface Props {
  source: AdminTrainerRow | null;
  trainers: AdminTrainerRow[];
  onClose: () => void;
}

export function TransferTrainerSessionsModal({ source, trainers, onClose }: Props) {
  const queryClient = useQueryClient();
  const [targetId, setTargetId] = useState<string | null>(null);
  const [onlyUpcoming, setOnlyUpcoming] = useState(true);
  const [confirming, setConfirming] = useState(false);

  const reassignMut = useMutation({
    mutationFn: ({ fromId, toId }: { fromId: string; toId: string }) =>
      adminApi.reassignTrainerSessions({
        from_trainer_id: fromId,
        to_trainer_id: toId,
        only_upcoming: onlyUpcoming,
      }),
    onSuccess: (res) => {
      toast.success(`Перенесено занятий: ${res.updated}`);
      if (res.truncated) {
        toast("Перенесены не все занятия — повторите операцию", { icon: "⚠️" });
      }
      queryClient.invalidateQueries({ queryKey: ["admin-trainers"] });
      queryClient.invalidateQueries({ queryKey: ["trainers"] });
      queryClient.invalidateQueries({ queryKey: ["sessions"] });
      queryClient.invalidateQueries({ queryKey: ["session"] });
      queryClient.invalidateQueries({ queryKey: ["trainer-sessions"] });
      closeNow();
    },
  });

  const closeNow = () => {
    setTargetId(null);
    setOnlyUpcoming(true);
    setConfirming(false);
    onClose();
  };

  const handleClose = () => {
    if (reassignMut.isPending) return;
    closeNow();
  };

  if (!source) return null;

  const candidates = trainers.filter((t) => t.id !== source.id);
  const target = candidates.find((t) => t.id === targetId) ?? null;
  const sourceName = `${source.firstName} ${source.lastName}`.trim() || "без имени";
  const targetName = target ? `${target.firstName} ${target.lastName}`.trim() || "без имени" : "";

  return (
    <Modal open onClose={handleClose} title="Перенести занятия">
      <div style={{ paddingBottom: "max(0.25rem, var(--safe-bottom))" }}>
        {confirming && target ? (
          <>
            <div className="rounded-xl border border-warning/40 bg-warning/10 p-3 mb-3">
              <div className="flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 text-warning shrink-0 mt-0.5" />
                <div className="text-xs text-ink-dim leading-relaxed">
                  {onlyUpcoming ? "Все будущие занятия" : "Все занятия"} тренера{" "}
                  <span className="font-bold text-ink">«{sourceName}»</span> будут переназначены на{" "}
                  <span className="font-bold text-ink">«{targetName}»</span>. Записи участников
                  сохранятся.
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 text-sm text-ink mb-4 px-1">
              <span className="truncate text-ink-dim">{sourceName}</span>
              <ArrowRight className="h-4 w-4 text-primary shrink-0" />
              <span className="truncate font-bold">{targetName}</span>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => reassignMut.mutate({ fromId: source.id, toId: target.id })}
                disabled={reassignMut.isPending}
                className="btn-primary w-full disabled:opacity-60"
              >
                {reassignMut.isPending ? (
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Переносим...
                  </span>
                ) : (
                  "Подтвердить перенос"
                )}
              </button>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                disabled={reassignMut.isPending}
                className="btn-muted w-full disabled:opacity-60"
              >
                Назад
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="card-raised p-3 mb-3">
              <div className="section-label mb-1">ОТКУДА</div>
              <div className="font-bold text-ink text-sm">{sourceName}</div>
            </div>

            <div className="section-label mb-1.5">КОМУ ПЕРЕДАТЬ</div>
            {candidates.length === 0 ? (
              <EmptyState
                icon={Users}
                title="Нет других тренеров"
                description="Добавьте второго тренера, чтобы переносить занятия."
              />
            ) : (
              <div className="max-h-[240px] overflow-y-auto rounded-xl border border-surface-border bg-surface-raised/40">
                <ul className="divide-y divide-surface-border">
                  {candidates.map((t) => {
                    const selected = targetId === t.id;
                    return (
                      <li key={t.id}>
                        <button
                          type="button"
                          onClick={() => setTargetId(t.id)}
                          aria-pressed={selected}
                          className={cn(
                            "w-full min-h-[56px] px-3 py-2.5 flex items-center gap-3 text-left transition",
                            "focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset",
                            selected
                              ? "bg-primary/15"
                              : "hover:bg-surface-hover/50 active:bg-surface-hover",
                          )}
                        >
                          <Avatar
                            firstName={t.firstName}
                            lastName={t.lastName}
                            src={t.avatarUrl}
                            size={40}
                          />
                          <div className="flex-1 min-w-0">
                            <div className="font-semibold text-sm text-ink truncate">
                              {`${t.firstName} ${t.lastName}`.trim() || "Без имени"}
                            </div>
                            <div className="text-[11px] text-ink-muted truncate">
                              {t.email || t.cityId || "—"}
                            </div>
                          </div>
                          {selected && <Check className="h-5 w-5 text-primary shrink-0" />}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            <label className="flex items-start gap-2.5 cursor-pointer min-h-[44px] py-1 mt-3">
              <input
                type="checkbox"
                checked={onlyUpcoming}
                onChange={(e) => setOnlyUpcoming(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-surface-border accent-primary shrink-0"
              />
              <span className="text-xs text-ink-dim leading-relaxed">
                Только будущие занятия
              </span>
            </label>

            <button
              type="button"
              onClick={() => setConfirming(true)}
              disabled={!target}
              className="btn-primary w-full mt-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Далее
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}
