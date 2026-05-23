import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useMemo, useRef } from "react";
import { useNavigate, Link } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import {
  Award,
  ChevronRight,
  LogOut,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Shield,
  Wallet,
  Sparkles,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { useAuthStore } from "@/store/auth";
import { familyApi, subscriptionsApi } from "@/api/endpoints";
import { apiClient } from "@/api/client";
import type { Subscription } from "@/types";
import { cn, formatRub, initials } from "@/lib/utils";
import { Skeleton } from "@/components/ui/Skeleton";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";

export function ProfilePage() {
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();
  const queryClient = useQueryClient();

  const { data: subs = [], isLoading: subsLoading } = useQuery({
    queryKey: ["subs"],
    queryFn: subscriptionsApi.my,
  });

  const { data: family = [] } = useQuery({
    queryKey: ["family"],
    queryFn: familyApi.my,
  });

  const [qrNonce, setQrNonce] = useState(0);
  const [showAddFamily, setShowAddFamily] = useState(false);
  const qrPayload = useMemo(() => {
    const t = Date.now();
    return JSON.stringify({ uid: user?.id, t, n: qrNonce });
  }, [user?.id, qrNonce]);

  const freezeMut = useMutation({
    mutationFn: (id: string) => subscriptionsApi.freeze(id),
    onSuccess: () => {
      toast.success("Абонемент заморожен");
      queryClient.invalidateQueries({ queryKey: ["subs"] });
    },
  });

  const unfreezeMut = useMutation({
    mutationFn: (id: string) => subscriptionsApi.unfreeze(id),
    onSuccess: () => {
      toast.success("Абонемент активирован");
      queryClient.invalidateQueries({ queryKey: ["subs"] });
    },
  });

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

      <Section title="АБОНЕМЕНТЫ" delay={140}>
        {subsLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : subs.length === 0 ? (
          <div className="card-surface p-5 text-center text-sm text-ink-dim">
            У тебя пока нет абонементов
          </div>
        ) : (
          <div className="space-y-2.5">
            {subs.map((s, i) => (
              <SubscriptionCard
                key={s.id}
                sub={s}
                delay={i * 40}
                onFreeze={() => freezeMut.mutate(s.id)}
                onUnfreeze={() => unfreezeMut.mutate(s.id)}
              />
            ))}
          </div>
        )}
      </Section>

      <Section title="СЕМЬЯ" delay={200} action={<AddBtn onClick={() => setShowAddFamily(true)} />}>
        {family.length === 0 ? (
          <div className="card-surface p-5 text-center text-sm text-ink-dim">
            Добавь близких, чтобы записывать их на тренировки
          </div>
        ) : (
          <div className="space-y-2">
            {family.map((m) => (
              <div key={m.id} className="card-surface p-3 flex items-center gap-3">
                <Avatar firstName={m.firstName} lastName={m.lastName} size={40} />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-ink text-sm">
                    {m.firstName} {m.lastName}
                  </div>
                  <div className="text-[11px] text-ink-muted">
                    {m.relation}
                    {m.age ? ` · ${m.age} лет` : ""}
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-ink-muted" />
              </div>
            ))}
          </div>
        )}
      </Section>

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
    const firstName = (data.get("firstName") as string).trim();
    const lastName = (data.get("lastName") as string | null)?.trim() ?? "";
    const relation = (data.get("relation") as string).trim();
    if (!firstName || !relation) return;
    setLoading(true);
    try {
      await apiClient.post("/family", { firstName, lastName, relation });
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
            <input name="firstName" required className="input-base" placeholder="Иван" />
          </div>
          <div>
            <label className="section-label block mb-1.5">Фамилия</label>
            <input name="lastName" className="input-base" placeholder="Иванов" />
          </div>
          <div>
            <label className="section-label block mb-1.5">Кем приходится *</label>
            <input name="relation" required className="input-base" placeholder="Ребёнок, Супруг(а)..." />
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

function SubscriptionCard({
  sub,
  delay,
  onFreeze,
  onUnfreeze,
}: {
  sub: Subscription;
  delay: number;
  onFreeze: () => void;
  onUnfreeze: () => void;
}) {
  const expires = new Date(sub.expiresAt);
  const isFrozen = sub.status === "frozen";
  const pct = sub.sessionsTotal ? Math.round(((sub.sessionsLeft || 0) / sub.sessionsTotal) * 100) : 0;

  return (
    <div
      className="relative overflow-hidden card-surface p-4 animate-fade-up"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div
        aria-hidden
        className={cn(
          "absolute -top-16 -right-16 h-40 w-40 rounded-full blur-3xl opacity-30",
          isFrozen ? "bg-info" : "bg-gradient-primary",
        )}
      />
      <div className="relative flex items-start justify-between gap-2 mb-2">
        <div>
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-primary" />
            <div className="h-display text-lg text-ink leading-none">{sub.name}</div>
          </div>
          <div className="text-[10px] uppercase tracking-[0.2em] text-ink-muted mt-1">{sub.level}</div>
        </div>
        <SubStatusBadge status={sub.status} />
      </div>

      {sub.sessionsTotal != null && (
        <div className="relative mb-3 mt-2">
          <div className="flex items-center justify-between text-[11px] mb-1.5">
            <span className="text-ink-dim">Осталось тренировок</span>
            <span className="font-bold text-ink">
              {sub.sessionsLeft} <span className="text-ink-muted font-normal">/ {sub.sessionsTotal}</span>
            </span>
          </div>
          <div className="h-1.5 bg-surface-hover rounded-full overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-primary"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      )}

      <div className="relative flex items-center justify-between text-xs text-ink-dim">
        <span>
          До: <span className="text-ink-dim">{expires.toLocaleDateString("ru-RU")}</span>
        </span>
        {isFrozen ? (
          <button
            onClick={onUnfreeze}
            className="flex items-center gap-1 text-success font-semibold uppercase tracking-wider hover:brightness-110 transition"
          >
            <Play className="h-3 w-3" /> Разморозить
          </button>
        ) : (
          <button
            onClick={onFreeze}
            className="flex items-center gap-1 text-info font-semibold uppercase tracking-wider hover:brightness-110 transition"
          >
            <Pause className="h-3 w-3" /> Заморозить
          </button>
        )}
      </div>
    </div>
  );
}

function SubStatusBadge({ status }: { status: Subscription["status"] }) {
  switch (status) {
    case "active":
      return <Badge tone="success">Активен</Badge>;
    case "frozen":
      return <Badge tone="info">Заморожен</Badge>;
    case "expired":
      return <Badge tone="muted">Истёк</Badge>;
    case "pending":
      return <Badge tone="warning">Ожидает</Badge>;
  }
}

