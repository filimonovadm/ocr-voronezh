import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import toast from "react-hot-toast";

const baseURL = import.meta.env.VITE_API_URL || "/api";

export const apiClient = axios.create({
  baseURL,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 15000,
});

const TOKEN_KEY = "hl_auth_token";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = getToken();
  if (token && config.headers) {
    config.headers['X-Auth-Token'] = token;
  }
  return config;
});

/** Only the origin: VITE_API_URL ends with "/api" and media paths already start with "/api/...". */
function getApiOrigin(): string {
  try {
    return new URL(baseURL, window.location.origin).origin;
  } catch {
    return window.location.origin;
  }
}

/** Root-relative media paths → absolute API URLs; already-absolute URLs pass through. */
export function resolveMediaUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/")) return `${getApiOrigin()}${trimmed}`;
  return trimmed;
}

function normalizeUser(raw: Record<string, unknown>): Record<string, unknown> {
  const name = (raw.name as string | undefined) ?? "";
  const parts = name.trim().split(/\s+/);
  return {
    ...raw,
    firstName: parts[0] ?? "",
    lastName: parts.slice(1).join(" "),
    avatarUrl: resolveMediaUrl(raw.avatar_url ?? raw.avatarUrl),
    createdAt: raw.created_at ?? raw.createdAt ?? "",
    balance: raw.balance ?? 0,
    bonusBalance: raw.bonus_balance ?? raw.bonusBalance ?? 0,
  };
}

function normalizeSession(s: Record<string, unknown>): Record<string, unknown> {
  return {
    ...s,
    trainerId: s.trainer_id ?? s.trainerId,
    venueId: s.venue_id ?? s.venueId,
    startsAt: s.start_time ? new Date(Number(s.start_time)).toISOString() : s.startsAt,
    durationMin: s.duration_minutes ?? s.durationMin,
    bookedCount: s.spots_taken ?? s.bookedCount ?? 0,
    waitlistCount: s.waitlist_count ?? s.waitlistCount ?? 0,
    recurrenceId: s.recurrence_id ?? s.recurrenceId ?? undefined,
    canManage: s.can_manage ?? s.canManage ?? false,
    isUserBooked: s.is_user_booked ?? s.isUserBooked,
    isUserWaitlisted: s.is_user_waitlisted ?? s.isUserWaitlisted,
    userBookingId: s.user_booking_id ?? s.userBookingId ?? null,
    trainer: s.trainer_name ? {
      id: s.trainer_id,
      firstName: (s.trainer_name as string).split(" ")[0] ?? "",
      lastName: (s.trainer_name as string).split(" ").slice(1).join(" ") ?? "",
      avatarUrl: s.trainer_photo ?? null,
      rating: s.trainer_rating ?? null,
      specializations: [],
      cityId: "",
    } : s.trainer,
    venue: s.venue_name ? {
      id: s.venue_id,
      name: s.venue_name,
      address: s.venue_address ?? "",
      cityId: "",
    } : s.venue,
  };
}

function normalizeBooking(b: Record<string, unknown>): Record<string, unknown> {
  return {
    id: b.id,
    sessionId: b.session_id ?? b.sessionId,
    status: b.status,
    createdAt: b.created_at ? new Date(Number(b.created_at)).toISOString() : b.createdAt,
    rating: b.rating ?? null,
    reviewText: b.review ?? b.reviewText ?? null,
    familyMemberId: b.family_member_id ?? b.familyMemberId ?? null,
    familyMemberName: b.family_member_name ?? b.familyMemberName ?? null,
    session: (b.session_id || b.title) ? {
      id: b.session_id ?? b.sessionId,
      title: b.title,
      type: b.discipline ?? b.type ?? "group",
      discipline: b.discipline,
      difficulty: b.difficulty ?? "medium",
      city: b.city,
      startsAt: b.start_time ? new Date(Number(b.start_time)).toISOString() : b.startsAt,
      durationMin: b.duration_minutes ?? b.durationMin,
      status: b.session_status ?? "active",
      cancelledAt: b.session_cancelled_at ? new Date(Number(b.session_cancelled_at)).toISOString() : null,
      trainer: b.trainer_name ? {
        id: b.trainer_id ?? null,
        firstName: (b.trainer_name as string).split(" ")[0] ?? "",
        lastName: (b.trainer_name as string).split(" ").slice(1).join(" ") ?? "",
        avatarUrl: b.trainer_photo ?? null,
      } : (b.session as Record<string, unknown> | undefined)?.trainer ?? null,
      venue: b.venue_name ? {
        id: b.venue_id ?? null,
        name: b.venue_name,
        address: b.venue_address ?? "",
      } : (b.session as Record<string, unknown> | undefined)?.venue ?? null,
    } : b.session ?? null,
  };
}

function normalizeNewsItem(n: Record<string, unknown>): Record<string, unknown> {
  const raw = n.published_at ?? n.publishedAt;
  const publishedAt =
    typeof raw === "number"
      ? new Date(raw).toISOString()
      : typeof raw === "string"
        ? raw
        : new Date().toISOString();
  return {
    ...n,
    publishedAt,
    cityId: n.city ?? n.cityId ?? undefined,
    authorId: n.author_id ?? n.authorId ?? undefined,
    imageUrl: n.image_url ?? n.imageUrl ?? undefined,
  };
}

function normalizeTrainer(t: Record<string, unknown>): Record<string, unknown> {
  const name = (t.name as string | undefined) ?? "";
  const parts = name.trim().split(/\s+/);
  return {
    ...t,
    firstName: t.firstName ?? parts[0] ?? "",
    lastName: t.lastName ?? ((parts.slice(1).join(" ") || parts[0]) ?? ""),
    avatarUrl: t.photo_url ?? t.avatarUrl ?? null,
    cityId: t.city ?? t.cityId ?? "",
    reviewsCount: t.reviews_count ?? t.reviewsCount ?? 0,
    specializations: (() => {
      const sp = t.specializations;
      if (Array.isArray(sp)) return sp;
      if (typeof sp === "string") { try { return JSON.parse(sp); } catch { return []; } }
      return [];
    })(),
    titles: (() => {
      const ti = t.titles;
      if (Array.isArray(ti)) return ti;
      if (typeof ti === "string") { try { return JSON.parse(ti); } catch { return []; } }
      return [];
    })(),
  };
}

apiClient.interceptors.response.use(
  (response) => {
    const d = response.data;
    if (d && typeof d === "object" && "success" in d && "data" in d) {
      const inner = (d as { success: boolean; data: unknown }).data;
      if (inner && typeof inner === "object" && !Array.isArray(inner)) {
        const obj = inner as Record<string, unknown>;
        if ("user" in obj && "token" in obj) {
          response.data = { ...obj, user: normalizeUser(obj.user as Record<string, unknown>) };
        } else if ("id" in obj && "start_time" in obj) {
          response.data = normalizeSession(obj);
        } else if ("id" in obj && "specializations" in obj) {
          response.data = normalizeTrainer(obj);
        } else if ("id" in obj && "email" in obj) {
          response.data = normalizeUser(obj);
        } else if ("id" in obj && "body" in obj && "published_at" in obj) {
          response.data = normalizeNewsItem(obj);
        } else {
          const arrayKeys = Object.keys(obj).filter((k) => Array.isArray(obj[k]));
          if (arrayKeys.length === 1) {
            const key = arrayKeys[0];
            const arr = obj[key] as Record<string, unknown>[];
            if (key === "sessions") response.data = arr.map(normalizeSession);
            else if (key === "trainers") response.data = arr.map(normalizeTrainer);
            else if (key === "bookings") response.data = arr.map(normalizeBooking);
            else if (key === "news") response.data = arr.map(normalizeNewsItem);
            else response.data = arr;
          } else {
            response.data = obj;
          }
        }
      } else {
        response.data = inner;
      }
    }
    return response;
  },
  (error: AxiosError<{ message?: string; error?: string; code?: string }>) => {
    const status = error.response?.status;
    const code = error.response?.data?.code;
    const message =
      error.response?.data?.message ||
      error.response?.data?.error ||
      error.message ||
      "Сетевая ошибка";

    if (status === 401) {
      const currentToken = getToken();
      if (currentToken) {
        setToken(null);
        const hash = window.location.hash;
        const isAuthRoute = hash === "#/login" || hash === "#/register" || hash === "" || hash === "#/";
        if (!isAuthRoute) {
          window.dispatchEvent(new CustomEvent("hl:unauthorized"));
        }
      }
    } else if (status && status >= 500) {
      toast.error("Сервер недоступен. Попробуйте позже.");
    } else if (status && status !== 401) {
      if (code === "ROLE_STALE_TOKEN") {
        window.dispatchEvent(new CustomEvent("hl:role-stale"));
      }
      toast.error(message);
    }

    return Promise.reject(error);
  },
);
