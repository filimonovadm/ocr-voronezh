import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
  Activity,
  CalendarPlus,
  CheckCircle2,
  LayoutGrid,
  Loader2,
  Mail,
  Newspaper,
  Plus,
  Shield,
  ShieldCheck,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  Zap,
} from "lucide-react";
import { adminApi } from "@/api/endpoints";
import { cn, formatTime } from "@/lib/utils";
import type { Role, User } from "@/types";
import { PageHeader } from "@/components/ui/PageHeader";
import { Stat } from "@/components/ui/Stat";
import { Skeleton } from "@/components/ui/Skeleton";
import { Badge } from "@/components/ui/Badge";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState } from "@/components/ui/EmptyState";

type Tab = "overview" | "roles";

export function AdminDashboard() {
  const [tab, setTab] = useState<Tab>("overview");

  return (
    <div className="page-pad">
      <PageHeader title="Админ" subtitle="Управление клубом" showBack={false} />

      <div
        role="tablist"
        aria-label="Разделы админки"
        className="inline-flex items-center gap-1 bg-surface-raised border border-surface-border rounded-full p-1 mb-5 animate-fade-up"
      >
        <TabButton active={tab === "overview"} onClick={() => setTab("overview")} icon={LayoutGrid}>
          Обзор
        </TabButton>
        <TabButton active={tab === "roles"} onClick={() => setTab("roles")} icon={ShieldCheck}>
          Управление ролями
        </TabButton>
      </div>

      {tab === "overview" ? <OverviewTab /> : <RolesTab />}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon: Icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: typeof Shield;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        "h-9 px-4 rounded-full inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] transition",
        active ? "bg-primary text-white shadow-glow-sm" : "text-ink-dim hover:text-ink",
      )}
    >
      <Icon className="h-3.5 w-3.5" />
      {children}
    </button>
  );
}

function OverviewTab() {
  const { data: stats, isLoading } = useQuery({
    queryKey: ["admin-stats"],
    queryFn: adminApi.stats,
  });

  return (
    <>
      <div className="grid grid-cols-2 gap-3 mb-4 animate-fade-up">
        {isLoading || !stats ? (
          <>
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </>
        ) : (
          <>
            <Stat label="Юзеров" value={stats.totalUsers.toLocaleString("ru-RU")} icon={Users} accent />
            <Stat label="Тренировок сегодня" value={stats.sessionsToday} icon={Activity} />
            <Stat label="Записей сегодня" value={stats.bookingsToday} icon={CheckCircle2} accent />
            <Stat label="Заполнение" value="78%" hint="Средняя загрузка зала" icon={Zap} />
          </>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2 mb-2 animate-fade-up" style={{ animationDelay: "60ms" }}>
        <ActionTile to="/trainer-area/sessions/new" label="Тренировка" icon={CalendarPlus} />
        <ActionTile to="/admin/trainers/new" label="Тренер" icon={UserPlus} />
        <ActionTile to="/admin/news/new" label="Новость" icon={Newspaper} />
      </div>

      <div className="mb-5 animate-fade-up" style={{ animationDelay: "80ms" }}>
        <Link
          to="/admin/trainers"
          className="flex items-center gap-3 p-3.5 card-surface hover:border-primary/40 hover:bg-surface-hover/30 transition group"
        >
          <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center shrink-0 group-hover:bg-primary/20 transition">
            <UserCheck className="h-4.5 w-4.5 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold text-ink">Управление тренерами</div>
            <div className="text-[11px] text-ink-muted">Список, редактирование, удаление</div>
          </div>
          <div className="text-ink-dim text-xs font-bold tracking-wider">→</div>
        </Link>
      </div>

      <div className="mb-3 animate-fade-up" style={{ animationDelay: "120ms" }}>
        <div className="section-label mb-2 px-1">ПОСЛЕДНИЕ ЗАПИСИ</div>
        {isLoading || !stats ? (
          <div className="space-y-2">
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
          </div>
        ) : (
          <div className="card-surface overflow-hidden divide-y divide-surface-border">
            {stats.recentBookings.map((b) => (
              <div key={b.id} className="p-3 flex items-center gap-3 hover:bg-surface-hover/40 transition">
                <div className="h-9 w-9 rounded-lg bg-surface-hover flex items-center justify-center">
                  <CheckCircle2 className="h-4 w-4 text-success" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-sm text-ink truncate">{b.session?.title || "—"}</div>
                  <div className="text-[11px] text-ink-muted">
                    {b.session ? formatTime(b.session.startsAt) : ""}
                  </div>
                </div>
                {b.status === "booked" && <Badge tone="success">Запись</Badge>}
                {b.status === "waitlisted" && <Badge tone="warning">Лист</Badge>}
                {b.status === "attended" && <Badge tone="info">Прошла</Badge>}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function RolesTab() {
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | User["role"]>("all");

  const {
    data,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => adminApi.users(),
  });
  const users: User[] = data?.data ?? [];

  const promoteMut = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: Role }) =>
      adminApi.updateUserRole(userId, role),
    onSuccess: () => {
      toast.success("Роль обновлена");
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: () => toast.error("Не удалось изменить роль"),
  });

  const counts = {
    all: users.length,
    admin: users.filter((u) => u.role === "admin").length,
    trainer: users.filter((u) => u.role === "trainer").length,
    athlete: users.filter((u) => u.role === "athlete").length,
  };

  const q = query.trim().toLowerCase();
  const filtered = users.filter((u) => {
    if (filter !== "all" && u.role !== filter) return false;
    if (!q) return true;
    return (
      u.email.toLowerCase().includes(q) ||
      `${u.firstName} ${u.lastName}`.toLowerCase().includes(q)
    );
  });

  return (
    <>
      <div className="grid grid-cols-3 gap-3 mb-4 animate-fade-up">
        <RoleStat
          label="Тренеры"
          value={counts.trainer}
          icon={ShieldCheck}
          tone="primary"
        />
        <RoleStat label="Атлеты" value={counts.athlete} icon={Users} />
        <RoleStat label="Админы" value={counts.admin} icon={Shield} tone="info" />
      </div>

      <div className="flex flex-col gap-2 mb-3 animate-fade-up" style={{ animationDelay: "40ms" }}>
        <div className="relative">
          <Mail className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск по имени или email"
            className="input-base pl-11"
          />
        </div>
        <div className="flex gap-1.5 overflow-x-auto hide-scrollbar py-0.5">
          {(["all", "athlete", "trainer", "admin"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={cn(
                "px-3 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-[0.12em] border whitespace-nowrap transition active:scale-95",
                filter === f
                  ? "bg-primary border-primary text-white shadow-glow-sm"
                  : "bg-surface-raised border-surface-border text-ink-dim hover:bg-surface-hover hover:text-ink",
              )}
              aria-pressed={filter === f}
            >
              {f === "all" && `Все · ${counts.all}`}
              {f === "athlete" && `Атлеты · ${counts.athlete}`}
              {f === "trainer" && `Тренеры · ${counts.trainer}`}
              {f === "admin" && `Админы · ${counts.admin}`}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      ) : isError ? (
        <EmptyState
          icon={Users}
          title="Не удалось загрузить пользователей"
          description="Попробуй обновить страницу позже."
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Никого не нашли"
          description="Попробуй изменить запрос или фильтр."
        />
      ) : (
        <div className="card-surface overflow-hidden divide-y divide-surface-border animate-fade-up">
          {filtered.map((u) => {
            const isPending = promoteMut.isPending && promoteMut.variables?.userId === u.id;
            return (
              <div
                key={u.id}
                className="p-3 flex items-center gap-3 hover:bg-surface-hover/30 transition"
              >
                <Avatar firstName={u.firstName} lastName={u.lastName} size={40} />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-ink text-sm truncate">
                    {u.firstName} {u.lastName}
                  </div>
                  <div className="text-[11px] text-ink-muted truncate flex items-center gap-1">
                    <Mail className="h-3 w-3 shrink-0" />
                    {u.email}
                  </div>
                </div>
                <div className="shrink-0 flex items-center gap-2">
                  <RoleBadge role={u.role} />
                  {u.role === "athlete" && (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => promoteMut.mutate({ userId: u.id, role: "trainer" })}
                      className={cn(
                        "inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-[11px] font-bold uppercase tracking-[0.12em]",
                        "bg-gradient-primary text-white shadow-glow-sm hover:shadow-glow transition active:scale-95",
                        "disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100",
                      )}
                    >
                      {isPending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ShieldCheck className="h-3.5 w-3.5" />
                      )}
                      Сделать тренером
                    </button>
                  )}
                  {u.role === "trainer" && (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => promoteMut.mutate({ userId: u.id, role: "athlete" })}
                      className={cn(
                        "inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-[11px] font-bold uppercase tracking-[0.12em]",
                        "bg-surface-hover border border-surface-border text-ink-dim hover:bg-danger/15 hover:border-danger/40 hover:text-danger transition active:scale-95",
                        "disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100",
                      )}
                    >
                      {isPending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <UserMinus className="h-3.5 w-3.5" />
                      )}
                      Снять роль
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

function RoleBadge({ role }: { role: User["role"] }) {
  if (role === "admin") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-danger/15 text-danger border border-danger/40 text-[10px] font-bold uppercase tracking-[0.12em]">
        <Shield className="h-3 w-3" />
        Администратор
      </span>
    );
  }
  if (role === "trainer") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary/15 text-primary border border-primary/40 text-[10px] font-bold uppercase tracking-[0.12em]">
        <ShieldCheck className="h-3 w-3" />
        Тренер
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-info/15 text-info border border-info/40 text-[10px] font-bold uppercase tracking-[0.12em]">
      Атлет
    </span>
  );
}

function RoleStat({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: number;
  icon: typeof Shield;
  tone?: "primary" | "info";
}) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl p-3.5 border",
        tone === "primary"
          ? "bg-gradient-to-br from-primary/20 via-primary/5 to-transparent border-primary/40"
          : tone === "info"
            ? "bg-gradient-to-br from-info/15 via-info/5 to-transparent border-info/40"
            : "card-surface",
      )}
    >
      <Icon
        className={cn(
          "h-4 w-4 mb-2",
          tone === "primary" ? "text-primary" : tone === "info" ? "text-info" : "text-ink-dim",
        )}
      />
      <div className="section-label text-[9px] mb-0.5">{label}</div>
      <div className="h-display text-xl text-ink leading-none">{value}</div>
    </div>
  );
}

function ActionTile({
  to,
  label,
  icon: Icon,
}: {
  to: string;
  label: string;
  icon: typeof Plus;
}) {
  return (
    <Link
      to={to}
      className="relative overflow-hidden card-surface flex flex-col items-center justify-center gap-2 p-4 hover:border-primary/40 hover:bg-surface-hover/30 transition group"
    >
      <div className="h-10 w-10 rounded-xl bg-gradient-primary flex items-center justify-center shadow-glow-sm group-hover:shadow-glow transition">
        <Icon className="h-5 w-5 text-white" />
      </div>
      <span className="text-[10px] uppercase tracking-wider font-bold text-ink">{label}</span>
    </Link>
  );
}
