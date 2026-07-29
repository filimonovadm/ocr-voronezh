import type { BadgeTone } from "@/components/ui/Badge";
import type { Role } from "@/types";

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Админ",
  trainer: "Тренер",
  athlete: "Атлет",
};

export const ROLE_TONE: Record<Role, BadgeTone> = {
  admin: "info",
  trainer: "primary",
  athlete: "muted",
};

const PROVIDER_LABEL: Record<string, string> = {
  yandex: "Yandex ID",
  google: "Google",
};

export function providerLabel(provider?: string | null): string | null {
  if (!provider) return null;
  return PROVIDER_LABEL[provider.toLowerCase()] ?? provider;
}

export function userDisplayName(user: {
  name?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
}): string {
  const full = user.name?.trim() || [user.firstName, user.lastName].filter(Boolean).join(" ").trim();
  return full || user.email || "Без имени";
}
