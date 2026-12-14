export type Role = "admin" | "trainer" | "athlete";

export type SessionType =
  | "running"
  | "functional"
  | "ocr"
  | "yoga"
  | "stretching"
  | "strength"
  | "trail"
  | "other";

export type Difficulty = "light" | "medium" | "hard";

export type BookingStatus =
  | "booked"
  | "waitlisted"
  | "cancelled"
  | "attended"
  | "no_show";

export type NewsType = "news" | "promo" | "offer";

export interface City {
  id: string;
  name: string;
}

export interface Venue {
  id: string;
  name: string;
  cityId: string;
  cityName?: string;
  address: string;
}

export interface ConsentRecord {
  code: string;
  subject_key: string;
  version?: string;
  granted?: boolean;
}

// Приходит в `consents_required` из GET /api/auth/me — согласия, которых
// бэкенду не хватает: OAuth-регистрация, аккаунты старше 152-ФЗ-релиза.
export interface ConsentRequirement {
  code: string;
  subject_key: string;
  reason?: string;
}

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  role: Role;
  cityId?: string;
  avatarUrl?: string;
  balance: number;
  bonusBalance: number;
  createdAt: string;
  consents?: ConsentRecord[];
  consents_required?: ConsentRequirement[];
}

export interface AuthResponse {
  user: User;
  token: string;
}

// GET /admin/users отдаёт массив под ключом `users`, который интерцептор
// не нормализует — snake_case поля приводим к camelCase вручную в adminApi.
export interface AdminUser extends User {
  name?: string;
  oauthProvider?: string | null;
}

export interface Trainer {
  id: string;
  firstName: string;
  lastName: string;
  avatarUrl?: string;
  cityId: string;
  cityName?: string;
  bio?: string;
  titles?: string[];
  specializations: SessionType[];
  rating?: number;
  reviewsCount?: number;
}

export interface TrainingSession {
  id: string;
  title: string;
  type: SessionType;
  discipline: string;
  difficulty: Difficulty;
  trainerId: string;
  trainer?: Trainer;
  venueId: string;
  venue?: Venue;
  cityId: string;
  startsAt: string;
  durationMin: number;
  capacity: number;
  bookedCount: number;
  waitlistCount?: number;
  price: number;
  description?: string;
  isUserBooked?: boolean;
  isUserWaitlisted?: boolean;
  userBookingId?: string | null;
  recurrenceId?: string;
  status?: "active" | "cancelled";
  cancelledAt?: string | null;
  canManage?: boolean;
}

export interface Booking {
  id: string;
  sessionId: string;
  session?: TrainingSession;
  userId: string;
  status: BookingStatus;
  createdAt: string;
  rating?: number;
  reviewText?: string;
  familyMemberId?: string;
  familyMemberName?: string;
}

export interface FamilyMember {
  id: string;
  name: string;
  relationship?: string;
  birthYear?: number;
  memberUserId?: string | null;
}

export interface NewsItem {
  id: string;
  title: string;
  body: string;
  type: NewsType;
  cityId?: string;
  imageUrl?: string;
  publishedAt: string;
  authorId?: string;
}

export interface Review {
  id: string;
  userId: string;
  userName?: string;
  trainerId?: string;
  sessionId?: string;
  rating: number;
  text: string;
  createdAt: string;
}

export interface AdminStats {
  totalUsers: number;
  sessionsToday: number;
  bookingsToday: number;
  recentBookings: Booking[];
}

export interface ScheduleFilters {
  cityId?: string;
  type?: SessionType | "all";
  difficulty?: Difficulty | "all";
  onlyAvailable?: boolean;
  date?: string;
}
