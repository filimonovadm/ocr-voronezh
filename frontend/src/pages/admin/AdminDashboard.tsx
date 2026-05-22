import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  Activity,
  CalendarPlus,
  CheckCircle2,
  Newspaper,
  Plus,
  UserPlus,
  Users,
  Zap,
} from "lucide-react";
import { adminApi } from "@/api/endpoints";
import { formatTime } from "@/lib/utils";
import { PageHeader } from "@/components/ui/PageHeader";
import { Stat } from "@/components/ui/Stat";
import { Skeleton } from "@/components/ui/Skeleton";
import { Badge } from "@/components/ui/Badge";

export function AdminDashboard() {
  const { data: stats, isLoading } = useQuery({
    queryKey: ["admin-stats"],
    queryFn: adminApi.stats,
  });

  return (
    <div className="page-pad">
      <PageHeader title="Админ" subtitle="Управление клубом" showBack={false} />

      <div className="grid grid-cols-2 gap-3 mb-4">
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

      <div className="grid grid-cols-3 gap-2 mb-5">
        <ActionTile to="/admin/sessions/new" label="Тренировка" icon={CalendarPlus} />
        <ActionTile to="/admin/trainers/new" label="Тренер" icon={UserPlus} />
        <ActionTile to="/admin/news/new" label="Новость" icon={Newspaper} />
      </div>

      <div className="mb-3">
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
