import { Bell, CheckCheck } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { useNotifications, type NotificationItem } from "@/hooks/useNotifications";
import { formatRelativeTime, type NotificationType } from "@/lib/notifications";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/auth";

const TYPE_DOT: Record<NotificationType, string> = {
  booking: "bg-success",
  news: "bg-primary",
  system: "bg-info",
};

export function NotificationsPage() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuthStore();
  const { notifications, unreadCount, markRead, markAllRead, isLoading, isError } =
    useNotifications();

  function openNotification(item: NotificationItem) {
    markRead(item.id);
    if (item.link) navigate(item.link);
  }

  return (
    <div className="page-pad max-w-2xl">
      <div className="flex items-center justify-between mb-6 animate-fade-up">
        <div>
          <h1 className="h-display text-2xl text-ink">Уведомления</h1>
          {unreadCount > 0 && (
            <div className="text-xs text-ink-dim mt-1">{unreadCount} непрочитанных</div>
          )}
        </div>
        {unreadCount > 0 && (
          <button
            onClick={markAllRead}
            className="flex items-center gap-1.5 text-xs font-semibold text-primary hover:brightness-110 transition uppercase tracking-wider"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Прочитать все
          </button>
        )}
      </div>

      {!isAuthenticated ? (
        <EmptyState
          icon={Bell}
          title="Нужен вход"
          description="Войдите в аккаунт, чтобы видеть записи на тренировки и новости."
          action={
            <Link to="/login" className="btn-primary">
              Войти
            </Link>
          }
        />
      ) : isLoading ? (
        <div className="space-y-2">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : isError ? (
        <EmptyState
          icon={Bell}
          title="Не удалось загрузить"
          description="Проверьте соединение и обновите страницу."
        />
      ) : notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="Уведомлений пока нет"
          description="Здесь появятся ваши записи на тренировки, напоминания и новости клуба."
        />
      ) : (
        <div className="space-y-2">
          {notifications.map((n, i) => (
            <button
              key={n.id}
              onClick={() => openNotification(n)}
              className={cn(
                "w-full text-left card-surface p-4 flex items-start gap-3 animate-fade-up transition hover:bg-surface-hover",
                !n.read && "border-primary/30 bg-primary/5",
              )}
              style={{ animationDelay: `${i * 40}ms` }}
            >
              <div className="relative mt-1 shrink-0">
                <div className={cn("h-2 w-2 rounded-full", TYPE_DOT[n.type])} />
                {!n.read && (
                  <div
                    className={cn(
                      "absolute inset-0 rounded-full animate-ping opacity-50",
                      TYPE_DOT[n.type],
                    )}
                  />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className={cn("text-sm font-semibold", n.read ? "text-ink-dim" : "text-ink")}>
                  {n.title}
                </div>
                <div className="text-xs text-ink-muted mt-0.5 leading-relaxed">{n.body}</div>
                <div className="text-[10px] text-ink-muted/60 mt-1.5 uppercase tracking-wider">
                  {formatRelativeTime(n.at)}
                </div>
              </div>
              {!n.read && <div className="h-2 w-2 rounded-full bg-primary shrink-0 mt-1.5" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
