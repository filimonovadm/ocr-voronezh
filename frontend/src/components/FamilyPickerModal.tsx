import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Users } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { initials } from "@/lib/utils";
import { useAuthStore } from "@/store/auth";
import type { FamilyMember } from "@/types";

interface Props {
  open: boolean;
  members: FamilyMember[];
  isPending: boolean;
  onClose: () => void;
  /** familyMemberId === undefined → записать себя */
  onPick: (familyMemberId?: string) => void;
}

export function FamilyPickerModal({ open, members, isPending, onClose, onPick }: Props) {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const [rulesAccepted, setRulesAccepted] = useState(false);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm"
      style={{ height: "100dvh" }}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        className="bg-surface w-full max-w-sm rounded-t-2xl sm:rounded-2xl p-5 space-y-3 animate-fade-up max-h-[85dvh] overflow-y-auto"
        style={{ paddingBottom: "max(1.25rem, var(--safe-bottom))" }}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        <h3 className="h-display text-lg text-ink">Кого записать?</h3>
        <label className="flex items-start gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={rulesAccepted}
            onChange={(e) => setRulesAccepted(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-surface-border accent-primary shrink-0"
          />
          <span className="text-xs text-ink-dim leading-relaxed">
            С{" "}
            <Link
              to="/rules"
              className="text-primary underline underline-offset-2 hover:brightness-110"
              onClick={(e) => e.stopPropagation()}
            >
              правилами посещения
            </Link>{" "}
            ознакомлен(а)
          </span>
        </label>
        <div className="space-y-2">
          <button
            onClick={() => onPick(undefined)}
            disabled={isPending || !rulesAccepted}
            className="w-full text-left card-surface p-3 rounded-xl hover:border-primary/30 transition flex items-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <div className="h-9 w-9 rounded-full bg-gradient-primary flex items-center justify-center text-xs font-bold text-white">
              {initials(user?.firstName, user?.lastName)}
            </div>
            <span className="font-semibold text-ink text-sm">Себя</span>
          </button>
          {members.map((m) => {
            const parts = m.name.trim().split(/\s+/);
            const first = parts[0] ?? "";
            const last = parts.slice(1).join(" ");
            return (
              <button
                key={m.id}
                onClick={() => onPick(m.id)}
                disabled={isPending || !rulesAccepted}
                className="w-full text-left card-surface p-3 rounded-xl hover:border-primary/30 transition flex items-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Avatar firstName={first} lastName={last} size={36} />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-ink text-sm">{m.name}</div>
                  {m.relationship && (
                    <div className="text-[11px] text-ink-muted">{m.relationship}</div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
        {members.length === 0 && (
          <button
            type="button"
            onClick={() => {
              onClose();
              navigate("/profile");
            }}
            className="w-full flex items-center gap-2.5 rounded-xl border border-dashed border-primary/30 bg-primary/5 px-4 py-3 text-left transition hover:border-primary/50 hover:bg-primary/10"
          >
            <Users className="h-4 w-4 text-primary shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-primary">Добавить члена семьи</div>
              <div className="text-xs text-ink-muted">Вы можете записывать членов семьи на тренировки</div>
            </div>
          </button>
        )}
        <button onClick={onClose} className="btn-muted w-full">
          Отмена
        </button>
      </div>
    </div>
  );
}
