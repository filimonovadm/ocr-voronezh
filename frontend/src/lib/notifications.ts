import type { Booking, NewsItem } from "@/types";
import { formatDate, formatTime, stripMarkdown } from "./utils";

export type NotificationType = "booking" | "news" | "system";

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  at: string;
  type: NotificationType;
  link?: string;
}

// Окно ленты ограничено, иначе у давнего пользователя вся история записей
// разом окажется непрочитанной и бейдж будет бесполезен.
export const FEED_WINDOW_DAYS = 14;
export const REMINDER_WINDOW_HOURS = 24;
export const MAX_NOTIFICATIONS = 30;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function truncate(text: string, max = 160) {
  const clean = stripMarkdown(text);
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

function pluralRu(n: number, one: string, few: string, many: string) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export function formatRelativeTime(iso: string, now: Date = new Date()): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return "";
  const diff = ts - now.getTime();
  const abs = Math.abs(diff);

  if (abs < 5 * MINUTE) return diff >= 0 ? "вот-вот" : "только что";

  if (abs < HOUR) {
    const min = Math.round(abs / MINUTE);
    return diff > 0 ? `через ${min} мин` : `${min} мин назад`;
  }

  if (abs < DAY) {
    const h = Math.round(abs / HOUR);
    const word = pluralRu(h, "час", "часа", "часов");
    return diff > 0 ? `через ${h} ${word}` : `${h} ${word} назад`;
  }

  if (abs < 2 * DAY) return diff > 0 ? `завтра в ${formatTime(iso)}` : "вчера";

  if (abs < 7 * DAY) {
    const d = Math.round(abs / DAY);
    const word = pluralRu(d, "день", "дня", "дней");
    return diff > 0 ? `через ${d} ${word}` : `${d} ${word} назад`;
  }

  return formatDate(iso);
}

function sessionLabel(booking: Booking): string {
  const session = booking.session;
  if (!session) return "тренировку";
  return `«${session.title}» ${formatDate(session.startsAt)} в ${formatTime(session.startsAt)}`;
}

function who(booking: Booking): string {
  return booking.familyMemberName ? `${booking.familyMemberName} ` : "";
}

// id включает статус: смена статуса брони должна дать новое непрочитанное уведомление.
function bookingNotification(booking: Booking): AppNotification | null {
  const link = booking.sessionId ? `/schedule/${booking.sessionId}` : undefined;
  const target = sessionLabel(booking);
  const name = who(booking);
  const base = { id: `booking:${booking.id}:${booking.status}`, at: booking.createdAt, link };

  if (booking.session?.status === "cancelled") {
    return {
      id: `session-cancelled:${booking.id}`,
      at: booking.session.cancelledAt ?? booking.createdAt,
      link,
      type: "system",
      title: "Тренировка отменена",
      body: name
        ? `Тренировка ${target}, на которую записан(а) ${name.trim()}, отменена`
        : `Тренировка ${target} отменена. Запись снята автоматически`,
    };
  }

  switch (booking.status) {
    case "booked":
      return {
        ...base,
        type: "booking",
        title: "Запись подтверждена",
        body: name ? `${name}записан(а) на ${target}` : `Вы записаны на ${target}`,
      };
    case "waitlisted":
      return {
        ...base,
        type: "booking",
        title: "Лист ожидания",
        body: name
          ? `${name}в листе ожидания на ${target}. Сообщим, если освободится место`
          : `Вы в листе ожидания на ${target}. Сообщим, если освободится место`,
      };
    case "cancelled":
      return {
        ...base,
        type: "booking",
        title: "Запись отменена",
        body: `Запись на ${target} отменена`,
      };
    case "attended":
      return {
        ...base,
        type: "booking",
        title: "Тренировка завершена",
        body: booking.rating
          ? `Спасибо за участие в ${target}`
          : `Вы были на ${target}. Оцените тренировку в разделе «Профиль»`,
      };
    case "no_show":
      return {
        ...base,
        type: "system",
        title: "Пропуск тренировки",
        body: `Отмечен пропуск ${target}`,
      };
    default:
      return null;
  }
}

function reminderNotification(booking: Booking, now: Date): AppNotification | null {
  const session = booking.session;
  if (!session || booking.status !== "booked" || session.status === "cancelled") return null;

  const startsAt = new Date(session.startsAt).getTime();
  if (Number.isNaN(startsAt)) return null;

  const diff = startsAt - now.getTime();
  if (diff <= 0 || diff > REMINDER_WINDOW_HOURS * HOUR) return null;

  const place = session.venue?.name ? `. Место: ${session.venue.name}` : "";
  return {
    id: `reminder:${booking.id}`,
    type: "system",
    title: "Скоро тренировка",
    body: `«${session.title}» начнётся ${formatDate(session.startsAt)} в ${formatTime(session.startsAt)}${place}`,
    at: session.startsAt,
    link: `/schedule/${session.id}`,
  };
}

function newsNotification(item: NewsItem): AppNotification {
  const title =
    item.type === "promo" ? "Акция" : item.type === "offer" ? "Спецпредложение" : "Новость";
  return {
    id: `news:${item.id}`,
    type: "news",
    title: item.title || title,
    body: truncate(item.body || ""),
    at: item.publishedAt,
    link: `/news/${item.id}`,
  };
}

// Отдельного /api/notifications на бэкенде нет — лента выводится из /bookings/my и /news.
export function buildNotifications(
  bookings: Booking[],
  news: NewsItem[],
  now: Date = new Date(),
): AppNotification[] {
  const windowStart = now.getTime() - FEED_WINDOW_DAYS * DAY;
  const items: AppNotification[] = [];

  for (const booking of bookings) {
    const reminder = reminderNotification(booking, now);
    if (reminder) items.push(reminder);

    const event = bookingNotification(booking);
    if (event && new Date(event.at).getTime() >= windowStart) items.push(event);
  }

  for (const item of news) {
    if (new Date(item.publishedAt).getTime() >= windowStart) items.push(newsNotification(item));
  }

  const seen = new Set<string>();
  return items
    .filter((n) => {
      if (seen.has(n.id)) return false;
      seen.add(n.id);
      return !Number.isNaN(new Date(n.at).getTime());
    })
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, MAX_NOTIFICATIONS);
}
