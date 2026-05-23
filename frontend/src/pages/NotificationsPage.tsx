import { Bell, CheckCheck } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

type Notification = {
  id: string;
  title: string;
  body: string;
  time: string;
  read: boolean;
  type: "booking" | "news" | "system";
};

const MOCK_NOTIFICATIONS: Notification[] = [
  {
    id: "1",
    title: "Запись подтверждена",
    body: "Вы записаны на «Функциональный тренинг» 26 мая в 10:00",
    time: "2 ч назад",
    read: false,
    type: "booking",
  },
  {
    id: "2",
    title: "Новая тренировка",
    body: "Добавлена новая групповая тренировка по боксу на следующей неделе",
    time: "Вчера",
    read: false,
    type: "news",
  },
  {
    id: "3",
    title: "Напоминание",
    body: "Тренировка «Силовой» начнётся через 1 час. Не опаздывай!",
    time: "3 дня назад",
    read: true,
    type: "system",
  },
  {
    id: "4",
    title: "Абонемент активирован",
    body: "Ваш абонемент «Безлимит» активирован. Приступайте к тренировкам!",
    time: "1 нед назад",
    read: true,
    type: "system",
  },
];

const TYPE_DOT: Record<Notification["type"], string> = {
  booking: "bg-success",
  news: "bg-primary",
  system: "bg-info",
};

export function NotificationsPage() {
  const [items, setItems] = useState(MOCK_NOTIFICATIONS);
  const unreadCount = items.filter((n) => !n.read).length;

  function markAllRead() {
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
  }

  function markRead(id: string) {
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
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

      {items.length === 0 ? (
        <div className="card-surface p-10 text-center animate-fade-up">
          <Bell className="h-10 w-10 text-ink-muted mx-auto mb-3" />
          <div className="text-ink-dim text-sm">Уведомлений пока нет</div>
        </div>
      ) : (
        <div className="space-y-2">
          {items.map((n, i) => (
            <button
              key={n.id}
              onClick={() => markRead(n.id)}
              className={cn(
                "w-full text-left card-surface p-4 flex items-start gap-3 animate-fade-up transition hover:bg-surface-hover",
                !n.read && "border-primary/30 bg-primary/5",
              )}
              style={{ animationDelay: `${i * 40}ms` }}
            >
              <div className="relative mt-1 shrink-0">
                <div className={cn("h-2 w-2 rounded-full", TYPE_DOT[n.type])} />
                {!n.read && (
                  <div className={cn("absolute inset-0 rounded-full animate-ping opacity-50", TYPE_DOT[n.type])} />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className={cn("text-sm font-semibold", n.read ? "text-ink-dim" : "text-ink")}>
                  {n.title}
                </div>
                <div className="text-xs text-ink-muted mt-0.5 leading-relaxed">{n.body}</div>
                <div className="text-[10px] text-ink-muted/60 mt-1.5 uppercase tracking-wider">{n.time}</div>
              </div>
              {!n.read && (
                <div className="h-2 w-2 rounded-full bg-primary shrink-0 mt-1.5" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
