import type { Difficulty, SessionType } from "@/types";

export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

/** Default avatar shown for trainers without a custom photo (OCR Voronezh logo). */
export const TRAINER_AVATAR_FALLBACK = "/trainer-avatar.jpg";

export function stripMarkdown(text: string) {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*>\s?/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*\d+\.\s+/gm, "")
    .replace(/^\s*\|.*\|\s*$/gm, " ")
    .replace(/(\*\*|__)(.*?)\1/g, "$2")
    .replace(/(\*|_)(.*?)\1/g, "$2")
    .replace(/~~(.*?)~~/g, "$1")
    .replace(/^\s*[-*_]{3,}\s*$/gm, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function initials(firstName?: string, lastName?: string) {
  const a = (firstName || "").trim().charAt(0).toUpperCase();
  const b = (lastName || "").trim().charAt(0).toUpperCase();
  return `${a}${b}` || "?";
}

export function formatRub(n: number) {
  return new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    maximumFractionDigits: 0,
  }).format(n);
}

export const SESSION_TYPE_LABEL: Record<SessionType, string> = {
  running: "Бег",
  functional: "Функционал",
  ocr: "OCR",
  yoga: "Йога",
  stretching: "Стретч",
  strength: "Сила",
  trail: "Трейл",
  other: "Другое",
};

export const SESSION_TYPE_EMOJI: Record<SessionType, string> = {
  running: "🏃",
  functional: "💪",
  ocr: "🔥",
  yoga: "🧘",
  stretching: "🤸",
  strength: "🏋️",
  trail: "⛰️",
  other: "•",
};

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  light: "Лёгкая",
  medium: "Средняя",
  hard: "Тяжёлая",
};

export const DIFFICULTY_COLOR: Record<Difficulty, string> = {
  light: "#10B981",
  medium: "#F59E0B",
  hard: "#FF4500",
};

export function getDifficultyDot(difficulty: Difficulty) {
  return DIFFICULTY_COLOR[difficulty];
}

export function ruDayShort(date: Date) {
  return ["ВС", "ПН", "ВТ", "СР", "ЧТ", "ПТ", "СБ"][date.getDay()];
}

export function ruMonthShort(date: Date) {
  return ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"][
    date.getMonth()
  ];
}

export function ruMonthFull(date: Date) {
  return [
    "января",
    "февраля",
    "марта",
    "апреля",
    "мая",
    "июня",
    "июля",
    "августа",
    "сентября",
    "октября",
    "ноября",
    "декабря",
  ][date.getMonth()];
}

export function formatTime(iso: string) {
  const d = new Date(iso);
  return d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
}

export function formatDate(iso: string) {
  const d = new Date(iso);
  return `${d.getDate()} ${ruMonthFull(d)}`;
}

export function formatDateTime(iso: string) {
  return `${formatDate(iso)} • ${formatTime(iso)}`;
}

export function getWeekStrip(anchor: Date = new Date()): Date[] {
  const days: Date[] = [];
  const start = new Date(anchor);
  const day = start.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  start.setDate(start.getDate() + diff);
  start.setHours(0, 0, 0, 0);
  for (let i = 0; i < 14; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    days.push(d);
  }
  return days;
}

export function isSameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function spotBadge(booked: number, capacity: number) {
  const left = capacity - booked;
  if (left <= 0) return { label: "ЛИСТ ОЖИДАНИЯ", tone: "danger" as const };
  if (left <= 3) return { label: `${left} места`, tone: "warning" as const };
  return { label: `${left} мест`, tone: "success" as const };
}

export function durationLabel(min: number) {
  if (min < 60) return `${min} мин`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} ч ${m} мин` : `${h} ч`;
}

export const BOOKING_OPENS_DAYS_BEFORE = 7;
export const BOOKING_OPENS_AT_HOUR = 8;

export function getBookingOpensAt(startsAt: string): Date {
  const d = new Date(startsAt);
  d.setDate(d.getDate() - BOOKING_OPENS_DAYS_BEFORE);
  d.setHours(BOOKING_OPENS_AT_HOUR, 0, 0, 0);
  return d;
}

export function isSessionPast(startsAt: string, durationMin: number): boolean {
  const endsAt = new Date(startsAt);
  endsAt.setMinutes(endsAt.getMinutes() + durationMin);
  return new Date() >= endsAt;
}

export function isBookingOpen(startsAt: string, durationMin: number): boolean {
  return !isSessionPast(startsAt, durationMin) && new Date() >= getBookingOpensAt(startsAt);
}

export function formatBookingOpensAt(startsAt: string): string {
  return formatDateTime(getBookingOpensAt(startsAt).toISOString());
}
