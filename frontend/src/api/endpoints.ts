import { apiClient, resolveMediaUrl } from "./client";
import type { ConsentMutation } from "@/legal/consents";
import type {
  AdminStats,
  AdminUser,
  AuthResponse,
  Booking,
  BookingStatus,
  City,
  FamilyMember,
  NewsItem,
  NewsType,
  Review,
  Role,
  ScheduleFilters,
  Trainer,
  TrainingSession,
  User,
  Venue,
} from "@/types";
import {
  MOCK_ADMIN,
  MOCK_ADMIN_STATS,
  MOCK_BOOKINGS,
  MOCK_CITIES,
  MOCK_FAMILY,
  MOCK_NEWS,
  MOCK_REVIEWS,
  MOCK_SESSIONS,
  MOCK_TRAINER_USER,
  MOCK_TRAINERS,
  MOCK_USER,
  MOCK_USERS_LIST,
  MOCK_VENUES,
} from "./mockData";

const USE_MOCK = (import.meta.env.VITE_USE_MOCK || "true") !== "false";

async function withFallback<T>(
  call: () => Promise<T>,
  fallback: () => T | Promise<T>,
): Promise<T> {
  if (USE_MOCK) {
    return Promise.resolve(fallback());
  }
  try {
    return await call();
  } catch {
    return Promise.resolve(fallback());
  }
}

function delay(ms = 250) {
  return new Promise((r) => setTimeout(r, ms));
}

export interface RegisterConsent {
  code: string;
  version: string;
  accepted: boolean;
}

export interface RegisterPayload {
  email: string;
  password: string;
  firstName: string;
  lastName?: string;
  cityId?: string;
  consents?: RegisterConsent[];
}

export interface UpdateProfilePayload {
  firstName: string;
  lastName?: string;
  phone?: string;
}

interface AvatarResponse {
  avatar_url?: string | null;
  avatarUrl?: string | null;
}

export const authApi = {
  async login(email: string, password: string): Promise<AuthResponse> {
    if (USE_MOCK) {
      await delay(400);
      let user: User;
      if (email.startsWith("admin")) user = MOCK_ADMIN;
      else if (email.startsWith("trainer")) user = MOCK_TRAINER_USER;
      else user = { ...MOCK_USER, email };
      return { user, token: `mock-token-${user.id}-${Date.now()}` };
    }
    return (await apiClient.post<AuthResponse>("/auth/login", { email, password })).data;
  },
  async register(payload: RegisterPayload): Promise<AuthResponse> {
    if (USE_MOCK) {
      await delay(400);
      const user: User = {
        ...MOCK_USER,
        id: `u-${Date.now()}`,
        email: payload.email,
        firstName: payload.firstName,
        lastName: payload.lastName ?? "",
        cityId: payload.cityId || MOCK_USER.cityId,
      };
      return { user, token: `mock-token-${user.id}-${Date.now()}` };
    }
    return (await apiClient.post<AuthResponse>("/auth/register", {
      email: payload.email,
      password: payload.password,
      name: [payload.firstName, payload.lastName].filter(Boolean).join(" "),
      city: payload.cityId,
      ...(payload.consents ? { consents: payload.consents } : {}),
    })).data;
  },
  async me(): Promise<User> {
    if (USE_MOCK) return MOCK_USER;
    return (await apiClient.get<User>("/auth/me")).data;
  },
  async updateMe(payload: UpdateProfilePayload): Promise<void> {
    if (USE_MOCK) {
      await delay(300);
      return;
    }
    await apiClient.put("/auth/me", {
      name: [payload.firstName, payload.lastName].filter(Boolean).join(" "),
      ...(payload.phone ? { phone: payload.phone } : {}),
    });
  },
  async uploadAvatar(file: Blob | File): Promise<string> {
    if (USE_MOCK) {
      await delay(400);
      return URL.createObjectURL(file);
    }
    const form = new FormData();
    form.append("file", file, file instanceof File ? file.name : "avatar.jpg");
    // Content-Type must be cleared: the instance default is application/json, and
    // axios would then serialise the FormData to JSON instead of multipart.
    const { data } = await apiClient.post<AvatarResponse>("/auth/me/avatar", form, {
      headers: { "Content-Type": null },
    });
    const url = resolveMediaUrl(data?.avatar_url ?? data?.avatarUrl);
    if (!url) throw new Error("Сервер не вернул адрес фото");
    return url;
  },
  async deleteAvatar(): Promise<void> {
    if (USE_MOCK) {
      await delay(300);
      return;
    }
    await apiClient.delete("/auth/me/avatar");
  },
};

export const citiesApi = {
  async list(): Promise<City[]> {
    return withFallback(
      async () => (await apiClient.get<City[]>("/cities")).data,
      async () => MOCK_CITIES,
    );
  },
};

export const venuesApi = {
  async list(cityId?: string): Promise<Venue[]> {
    return withFallback(
      async () => (await apiClient.get<Venue[]>("/venues", { params: { cityId } })).data,
      async () => (cityId ? MOCK_VENUES.filter((v) => v.cityId === cityId) : MOCK_VENUES),
    );
  },
};

export const sessionsApi = {
  async list(filters: ScheduleFilters = {}): Promise<TrainingSession[]> {
    return withFallback(
      async () => {
        const params: Record<string, string> = { limit: "500" };
        if (filters.cityId && filters.cityId !== "all") params.city = filters.cityId;
        if (filters.type && filters.type !== "all") params.type = filters.type;
        if (filters.difficulty && filters.difficulty !== "all") params.difficulty = filters.difficulty;
        if (filters.date) params.date = filters.date;
        if (filters.onlyAvailable) params.has_spots = "true";
        return (await apiClient.get<TrainingSession[]>("/schedule", { params })).data;
      },
      async () => {
        let list = [...MOCK_SESSIONS];
        if (filters.cityId) list = list.filter((s) => s.cityId === filters.cityId);
        if (filters.type && filters.type !== "all") list = list.filter((s) => s.type === filters.type);
        if (filters.difficulty && filters.difficulty !== "all")
          list = list.filter((s) => s.difficulty === filters.difficulty);
        if (filters.onlyAvailable) list = list.filter((s) => s.bookedCount < s.capacity);
        if (filters.date) {
          const target = new Date(filters.date);
          list = list.filter((s) => {
            const d = new Date(s.startsAt);
            return (
              d.getFullYear() === target.getFullYear() &&
              d.getMonth() === target.getMonth() &&
              d.getDate() === target.getDate()
            );
          });
        }
        return list.sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
      },
    );
  },

  async getById(id: string): Promise<TrainingSession | undefined> {
    return withFallback(
      async () => (await apiClient.get<TrainingSession>(`/schedule/${id}`)).data,
      async () => MOCK_SESSIONS.find((s) => s.id === id),
    );
  },

  async cancel(id: string, scope: "single" | "series"): Promise<void> {
    await apiClient.delete(`/schedule/${id}`, { params: { scope } });
  },

  async update(
    id: string,
    payload: Record<string, unknown>,
    scope: "single" | "series",
  ): Promise<{ updated: number; promoted: number }> {
    return (
      await apiClient.patch<{ updated: number; promoted: number }>(`/schedule/${id}`, payload, {
        params: { scope },
      })
    ).data;
  },

  async create(payload: Record<string, unknown>): Promise<TrainingSession> {
    return withFallback(
      async () => (await apiClient.post<TrainingSession>("/schedule", payload)).data,
      async () => {
        await delay(400);
        const created: TrainingSession = {
          id: `s-${Date.now()}`,
          title: (payload.title as string) || "Новая тренировка",
          type: (payload.type as TrainingSession["type"]) || "functional",
          discipline: (payload.discipline as string) || "",
          difficulty: (payload.difficulty as TrainingSession["difficulty"]) || "medium",
          trainerId: (payload.trainer_id as string) || MOCK_TRAINERS[0].id,
          trainer: MOCK_TRAINERS.find((t) => t.id === (payload.trainer_id as string)) || MOCK_TRAINERS[0],
          venueId: (payload.venue_id as string) || MOCK_VENUES[0].id,
          venue: MOCK_VENUES.find((v) => v.id === (payload.venue_id as string)) || MOCK_VENUES[0],
          cityId: (payload.city as string) || MOCK_VENUES[0].cityId,
          startsAt: payload.start_time ? new Date(payload.start_time as number).toISOString() : new Date().toISOString(),
          durationMin: (payload.duration_minutes as number) || 60,
          capacity: (payload.capacity as number) || 15,
          bookedCount: 0,
          price: (payload.price as number) || 1000,
          description: payload.description as string | undefined,
        };
        return created;
      },
    );
  },
};

export interface GuestBookingRequest {
  name: string;
  phone: string;
  consents?: RegisterConsent[];
}

export const bookingsApi = {
  async my(status?: BookingStatus | "upcoming" | "past" | "waitlisted"): Promise<Booking[]> {
    return withFallback(
      async () => {
        const all = (await apiClient.get<Booking[]>("/bookings/my")).data;
        if (!status) return all;
        const now = Date.now();
        if (status === "upcoming") {
          return all.filter(
            (b) =>
              b.status === "booked" &&
              b.session &&
              new Date(b.session.startsAt).getTime() > now,
          );
        }
        if (status === "waitlisted") return all.filter((b) => b.status === "waitlisted");
        if (status === "past") {
          return all.filter(
            (b) =>
              b.status === "attended" ||
              b.status === "no_show" ||
              (b.status === "booked" && b.session && new Date(b.session.startsAt).getTime() <= now),
          );
        }
        return all.filter((b) => b.status === status);
      },
      async () => {
        const all = [...MOCK_BOOKINGS];
        if (!status) return all;
        if (status === "upcoming") {
          return all.filter(
            (b) =>
              b.status === "booked" &&
              b.session &&
              new Date(b.session.startsAt).getTime() > Date.now(),
          );
        }
        if (status === "waitlisted") return all.filter((b) => b.status === "waitlisted");
        if (status === "past") {
          return all.filter(
            (b) =>
              b.status === "attended" ||
              b.status === "no_show" ||
              (b.session && new Date(b.session.startsAt).getTime() < Date.now() && b.status === "booked"),
          );
        }
        return all.filter((b) => b.status === status);
      },
    );
  },

  async create(
    sessionId: string,
    options?: { guest?: GuestBookingRequest; familyMemberId?: string },
  ): Promise<Booking> {
    const guest = options?.guest;
    const familyMemberId = options?.familyMemberId;
    return withFallback(
      async () =>
        (
          await apiClient.post<Booking>(`/bookings`, {
            session_id: sessionId,
            ...(guest
              ? {
                  guest_name: guest.name,
                  guest_phone: guest.phone,
                  ...(guest.consents?.length ? { consents: guest.consents } : {}),
                }
              : {}),
            ...(familyMemberId ? { family_member_id: familyMemberId } : {}),
          })
        ).data,
      async () => {
        await delay(400);
        const session = MOCK_SESSIONS.find((s) => s.id === sessionId);
        const status: BookingStatus =
          session && session.bookedCount >= session.capacity ? "waitlisted" : "booked";
        return {
          id: `b-${Date.now()}`,
          sessionId,
          session,
          userId: guest ? `guest:${Date.now()}` : MOCK_USER.id,
          status,
          createdAt: new Date().toISOString(),
          familyMemberId,
          familyMemberName: familyMemberId
            ? MOCK_FAMILY.find((f) => f.id === familyMemberId)?.name
            : undefined,
        };
      },
    );
  },

  async cancel(bookingId: string): Promise<void> {
    return withFallback(
      async () => {
        await apiClient.delete(`/bookings/${bookingId}`);
      },
      async () => {
        await delay(300);
      },
    );
  },

  async review(bookingId: string, rating: number, text: string): Promise<void> {
    return withFallback(
      async () => {
        await apiClient.post(`/bookings/${bookingId}/review`, { rating, text });
      },
      async () => {
        await delay(300);
        void bookingId;
        void rating;
        void text;
      },
    );
  },
};

export const trainersApi = {
  async list(filters: { cityId?: string; specialization?: string } = {}): Promise<Trainer[]> {
    return withFallback(
      async () => (await apiClient.get<Trainer[]>("/trainers", { params: filters })).data,
      async () => {
        let list = [...MOCK_TRAINERS];
        if (filters.cityId) list = list.filter((t) => t.cityId === filters.cityId);
        if (filters.specialization)
          list = list.filter((t) =>
            t.specializations.includes(filters.specialization as Trainer["specializations"][number]),
          );
        return list;
      },
    );
  },

  async getById(id: string): Promise<Trainer | undefined> {
    return withFallback(
      async () => {
        const data = (await apiClient.get(`/trainers/${id}`)).data as Record<string, unknown>;
        const raw = (data.trainer ?? data) as Record<string, unknown>;
        const parseJsonArray = (v: unknown): string[] => {
          if (Array.isArray(v)) return v as string[];
          if (typeof v === "string") { try { return JSON.parse(v); } catch { return []; } }
          return [];
        };
        const name = (raw.name as string | undefined) ?? "";
        const parts = name.trim().split(/\s+/);
        return {
          ...raw,
          firstName: raw.firstName ?? parts[0] ?? "",
          lastName: raw.lastName ?? (parts.slice(1).join(" ") || parts[0]) ?? "",
          avatarUrl: raw.photo_url ?? raw.avatarUrl ?? null,
          cityId: raw.city ?? raw.cityId ?? "",
          reviewsCount: raw.reviews_count ?? raw.reviewsCount ?? 0,
          specializations: parseJsonArray(raw.specializations),
          titles: parseJsonArray(raw.titles),
        } as unknown as Trainer;
      },
      async () => MOCK_TRAINERS.find((t) => t.id === id),
    );
  },

  async upcomingSessions(trainerId: string): Promise<TrainingSession[]> {
    return withFallback(
      async () => (await apiClient.get<TrainingSession[]>(`/trainers/${trainerId}/sessions`)).data,
      async () =>
        MOCK_SESSIONS.filter((s) => s.trainerId === trainerId)
          .filter((s) => new Date(s.startsAt).getTime() > Date.now())
          .slice(0, 5),
    );
  },

  async reviews(trainerId: string): Promise<Review[]> {
    return withFallback(
      async () => (await apiClient.get<Review[]>(`/trainers/${trainerId}/reviews`)).data,
      async () => MOCK_REVIEWS.filter((r) => r.trainerId === trainerId),
    );
  },

  async create(payload: Partial<Trainer>): Promise<Trainer> {
    return withFallback(
      async () => (await apiClient.post<Trainer>("/trainers", payload)).data,
      async () => {
        await delay(400);
        return {
          id: `t-${Date.now()}`,
          firstName: payload.firstName || "Новый",
          lastName: payload.lastName || "Тренер",
          cityId: payload.cityId || MOCK_CITIES[0].id,
          bio: payload.bio,
          titles: payload.titles || [],
          specializations: payload.specializations || ["functional"],
          rating: 5,
          reviewsCount: 0,
        };
      },
    );
  },
};

export const familyApi = {
  async my(): Promise<FamilyMember[]> {
    return withFallback(
      async () => {
        const res = await apiClient.get<{ success: boolean; data: { members: FamilyMember[] } }>("/family");
        return res.data.data?.members ?? res.data as unknown as FamilyMember[];
      },
      // На реальном API при ошибке возвращаем пустой список, а не мок:
      // фейковые члены семьи ломают выбор «Кого записать?» при бронировании.
      async () => (USE_MOCK ? MOCK_FAMILY : []),
    );
  },
  async add(payload: {
    name: string;
    relationship?: string;
    birth_year?: number;
    consents?: RegisterConsent[];
  }): Promise<{ id: string }> {
    return withFallback(
      async () => (await apiClient.post<{ success: boolean; data: { id: string } }>("/family", payload)).data.data,
      async () => {
        await delay(400);
        return { id: `f-${Date.now()}` };
      },
    );
  },
  async remove(id: string): Promise<void> {
    return withFallback(
      async () => { await apiClient.delete(`/family/${id}`); },
      async () => { await delay(300); },
    );
  },
};

export const consentsApi = {
  async set(payload: ConsentMutation): Promise<void> {
    if (USE_MOCK) {
      await delay(250);
      return;
    }
    await apiClient.post("/consents", payload);
  },
};

export const newsApi = {
  async list(filters: { type?: NewsType | "all"; cityId?: string } = {}): Promise<NewsItem[]> {
    return withFallback(
      async () => {
        const params: Record<string, string> = {};
        if (filters.type && filters.type !== "all") params.type = filters.type;
        if (filters.cityId) params.city = filters.cityId;
        return (await apiClient.get<NewsItem[]>("/news", { params })).data;
      },
      async () => {
        let list = [...MOCK_NEWS];
        if (filters.type && filters.type !== "all") list = list.filter((n) => n.type === filters.type);
        if (filters.cityId) list = list.filter((n) => !n.cityId || n.cityId === filters.cityId);
        return list.sort(
          (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
        );
      },
    );
  },
  async getById(id: string): Promise<NewsItem | undefined> {
    return withFallback(
      async () => (await apiClient.get<NewsItem>(`/news/${id}`)).data,
      async () => MOCK_NEWS.find((n) => n.id === id),
    );
  },
  async create(payload: Partial<NewsItem>): Promise<NewsItem> {
    return withFallback(
      async () => (await apiClient.post<NewsItem>("/news", payload)).data,
      async () => {
        await delay(300);
        return {
          id: `n-${Date.now()}`,
          title: payload.title || "Новость",
          body: payload.body || "",
          type: payload.type || "news",
          cityId: payload.cityId,
          publishedAt: new Date().toISOString(),
        };
      },
    );
  },
  async update(id: string, payload: Partial<Pick<NewsItem, 'title' | 'body' | 'type' | 'cityId'>>): Promise<void> {
    if (USE_MOCK) return;
    await apiClient.patch(`/news/${id}`, {
      title: payload.title,
      body: payload.body,
      type: payload.type,
      city: payload.cityId,
    });
  },
  async remove(id: string): Promise<void> {
    if (USE_MOCK) return;
    await apiClient.delete(`/news/${id}`);
  },
  async syncTelegram(): Promise<{ synced: number; total: number; message?: string }> {
    if (USE_MOCK) return { synced: 0, total: 0, message: 'Mock mode' };
    return (await apiClient.post<{ synced: number; total: number; message?: string }>("/news/sync/telegram")).data;
  },
};

export interface AdminTrainerRow extends Trainer {
  email?: string | null;
  user_id?: string | null;
  oauth_provider?: string | null;
  is_active?: boolean;
}

export interface CreateTrainerFromUserResult {
  id: string;
  user_id: string;
  email: string;
  role: Role;
  reactivated: boolean;
}

export interface RelinkTrainerUserResult {
  id: string;
  user_id: string;
  previous_user_id: string;
  changed: boolean;
  demoted: boolean;
  renamed: boolean;
}

export interface SetSessionTrainerResult {
  updated: number;
  scope: string;
}

export interface ReassignTrainerSessionsResult {
  updated: number;
  truncated: boolean;
}

interface AdminUserRaw {
  id: string;
  email?: string | null;
  phone?: string | null;
  name?: string | null;
  city?: string | null;
  role: Role;
  created_at?: string | number | null;
  oauth_provider?: string | null;
  avatar_url?: string | null;
}

function toAdminUser(raw: AdminUserRaw): AdminUser {
  const name = (raw.name ?? "").trim();
  const parts = name ? name.split(/\s+/) : [];
  const createdAt = raw.created_at;
  return {
    id: raw.id,
    email: raw.email ?? "",
    firstName: parts[0] ?? "",
    lastName: parts.slice(1).join(" "),
    phone: raw.phone ?? undefined,
    role: raw.role,
    cityId: raw.city ?? undefined,
    avatarUrl: raw.avatar_url ?? undefined,
    balance: 0,
    bonusBalance: 0,
    createdAt:
      typeof createdAt === "number"
        ? new Date(createdAt).toISOString()
        : (createdAt ?? ""),
    name,
    oauthProvider: raw.oauth_provider ?? null,
  };
}

export const adminApi = {
  async stats(): Promise<AdminStats> {
    return withFallback(
      async () => (await apiClient.get<{ success: boolean; data: AdminStats }>("/admin/stats")).data.data,
      async () => MOCK_ADMIN_STATS,
    );
  },
  users: () => apiClient.get<User[]>("/admin/users"),
  updateUserRole: (id: string, role: Role) =>
    apiClient.patch(`/admin/users/${id}/role`, { role }),
  async listUsers(): Promise<User[]> {
    return withFallback(
      async () => (await apiClient.get<User[]>("/admin/users")).data,
      async () => MOCK_USERS_LIST,
    );
  },
  async changeUserRole(userId: string, role: User["role"]): Promise<User> {
    return withFallback(
      async () =>
        (await apiClient.patch<User>(`/admin/users/${userId}/role`, { role })).data,
      async () => {
        await delay(300);
        const idx = MOCK_USERS_LIST.findIndex((u) => u.id === userId);
        if (idx >= 0) {
          MOCK_USERS_LIST[idx] = { ...MOCK_USERS_LIST[idx], role };
          return MOCK_USERS_LIST[idx];
        }
        return { ...MOCK_USER, id: userId, role };
      },
    );
  },
  async listTrainers(): Promise<AdminTrainerRow[]> {
    return withFallback(
      async () => {
        const res = (await apiClient.get<AdminTrainerRow[]>("/admin/trainers")).data;
        return Array.isArray(res) ? res : [];
      },
      async () => MOCK_TRAINERS.map((t) => ({ ...t, email: `${t.firstName.toLowerCase()}@heroleague.ru` })),
    );
  },
  // Без withFallback: подмена мок-данными при сбое сети позволила бы админу
  // привязать профиль тренера к несуществующему аккаунту.
  async searchUsers(params: { search?: string; role?: string; limit?: number } = {}): Promise<AdminUser[]> {
    const res = await apiClient.get<AdminUserRaw[]>("/admin/users", {
      params: {
        ...(params.search ? { search: params.search } : {}),
        ...(params.role ? { role: params.role } : {}),
        limit: params.limit ?? 20,
      },
    });
    return Array.isArray(res.data) ? res.data.map(toAdminUser) : [];
  },
  async createTrainerFromUser(payload: {
    user_id: string;
    name?: string;
    city: string;
    bio?: string;
    specializations?: string[];
    titles?: string[];
    photo_url?: string;
  }): Promise<CreateTrainerFromUserResult> {
    return (
      await apiClient.post<CreateTrainerFromUserResult>("/admin/trainers/from-user", payload)
    ).data;
  },
  async relinkTrainerUser(
    trainerId: string,
    payload: { user_id: string; demote_previous?: boolean; rename_user?: boolean },
  ): Promise<RelinkTrainerUserResult> {
    return (
      await apiClient.patch<RelinkTrainerUserResult>(`/admin/trainers/${trainerId}/user`, payload)
    ).data;
  },
  async setSessionTrainer(
    sessionId: string,
    payload: { trainer_id: string; scope?: "single" | "series" },
  ): Promise<SetSessionTrainerResult> {
    return (
      await apiClient.patch<SetSessionTrainerResult>(`/admin/sessions/${sessionId}/trainer`, payload)
    ).data;
  },
  async reassignTrainerSessions(payload: {
    from_trainer_id: string;
    to_trainer_id: string;
    only_upcoming?: boolean;
    include_cancelled?: boolean;
  }): Promise<ReassignTrainerSessionsResult> {
    return (
      await apiClient.post<ReassignTrainerSessionsResult>(
        "/admin/sessions/reassign-trainer",
        payload,
      )
    ).data;
  },
  async createTrainer(payload: {
    email: string;
    password: string;
    name: string;
    city: string;
    bio?: string;
    specializations?: string[];
    titles?: string[];
    photo_url?: string;
  }): Promise<{ id: string; userId: string; email: string }> {
    return withFallback(
      async () => (await apiClient.post<{ id: string; userId: string; email: string }>("/admin/trainers", payload)).data,
      async () => {
        await delay(400);
        return { id: `t-${Date.now()}`, userId: `u-${Date.now()}`, email: payload.email };
      },
    );
  },
  async updateTrainer(id: string, payload: Partial<{
    name: string;
    city: string;
    bio: string;
    specializations: string[];
    titles: string[];
    photo_url: string;
  }>): Promise<void> {
    return withFallback(
      async () => { await apiClient.put(`/admin/trainers/${id}`, payload); },
      async () => { await delay(300); },
    );
  },
  async deleteTrainer(id: string): Promise<void> {
    return withFallback(
      async () => { await apiClient.delete(`/admin/trainers/${id}`); },
      async () => { await delay(300); },
    );
  },
};

export const trainerApi = {
  async mySessions(trainerUserId: string): Promise<TrainingSession[]> {
    return withFallback(
      async () =>
        (await apiClient.get<TrainingSession[]>("/schedule", { params: { trainer_id: "me" } })).data,
      async () => {
        void trainerUserId;
        const matchedTrainer = MOCK_TRAINERS.find(
          (t) => `${t.firstName} ${t.lastName}` === `${MOCK_TRAINER_USER.firstName} ${MOCK_TRAINER_USER.lastName}`,
        );
        const trainerId = matchedTrainer?.id ?? MOCK_TRAINERS[0].id;
        return MOCK_SESSIONS.filter((s) => s.trainerId === trainerId).sort(
          (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
        );
      },
    );
  },
  async sessionParticipants(sessionId: string): Promise<Array<{
    bookingId: string;
    userId: string;
    name: string;
    contactName: string | null;
    email: string;
    phone: string | null;
    status: string;
    bookedAt: string;
  }>> {
    return withFallback(
      async () => {
        const res = await apiClient.get<Array<{
          bookingId?: string;
          id?: string;
          userId?: string;
          user_id?: string;
          name: string;
          contactName?: string | null;
          email: string;
          phone?: string | null;
          status: string;
          bookedAt?: string;
          booked_at?: string;
        }>>(`/schedule/${sessionId}/participants`);
        return res.data.map((p) => ({
          bookingId: p.bookingId ?? p.id ?? "",
          userId: p.userId ?? p.user_id ?? "",
          name: p.name,
          contactName: p.contactName ?? null,
          email: p.email,
          phone: p.phone ?? null,
          status: p.status,
          bookedAt: p.bookedAt ?? p.booked_at ?? "",
        }));
      },
      async () => {
        await delay(250);
        const session = MOCK_SESSIONS.find((s) => s.id === sessionId);
        const count = session?.bookedCount ?? 0;
        const candidates = MOCK_USERS_LIST.filter((u) => u.role === "athlete");
        return Array.from({ length: Math.min(count, candidates.length) }).map((_, i) => {
          const u = candidates[i % candidates.length];
          return {
            bookingId: `b-${sessionId}-${u.id}`,
            userId: u.id,
            name: `${u.firstName} ${u.lastName}`,
            contactName: null,
            email: u.email,
            phone: u.phone ?? null,
            status: "booked",
            bookedAt: new Date(Date.now() - (i + 1) * 86400000).toISOString(),
          };
        });
      },
    );
  },
};
