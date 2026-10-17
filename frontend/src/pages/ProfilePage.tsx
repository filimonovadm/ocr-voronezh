import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useState, useRef } from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  Camera,
  Loader2,
  LogOut,
  Plus,
  Shield,
  Trash2,
  X,
  CheckCircle2,
  Clock3,
  Calendar,
  Star,
  MapPin,
  AlertTriangle,
  FileText,
  Pencil,
} from "lucide-react";
import toast from "react-hot-toast";
import { isAxiosError } from "axios";
import { useAuthStore } from "@/store/auth";
import { familyApi, bookingsApi, consentsApi } from "@/api/endpoints";
import type { Booking, FamilyMember } from "@/types";
import {
  LEGAL_DOCUMENTS,
  currentVersionOf,
  getLegalMeta,
  legalPath,
  type ConsentCode,
} from "@/legal";
import { familyMemberSubjectKey, isConsentGranted, userSubjectKey } from "@/legal/consents";
import { Checkbox } from "@/components/ui/Checkbox";
import {
  cn,
  DIFFICULTY_COLOR,
  SESSION_TYPE_EMOJI,
  formatDateTime,
  formatTime,
} from "@/lib/utils";
import { validateAvatarFile } from "@/lib/image";
import { AvatarCropModal } from "@/components/AvatarCropModal";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { SkeletonList } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { StarRating } from "@/components/ui/StarRating";

export function ProfilePage() {
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();
  const queryClient = useQueryClient();

  const { data: family = [] } = useQuery({
    queryKey: ["family"],
    queryFn: familyApi.my,
  });

  const [showAddFamily, setShowAddFamily] = useState(false);
  const [showEditName, setShowEditName] = useState(false);

  async function handleRemoveFamily(id: string) {
    try {
      await familyApi.remove(id);
      queryClient.invalidateQueries({ queryKey: ["family"] });
      toast.success("Участник удалён");
    } catch {
      toast.error("Не удалось удалить участника");
    }
  }

  if (!user) return null;

  return (
    <div className="page-pad">
      <div className="flex items-start gap-4 mb-5 animate-fade-up">
        <AvatarUploader
          firstName={user.firstName}
          lastName={user.lastName}
          avatarUrl={user.avatarUrl}
        />
        <div className="flex-1 min-w-0">
          <div className="h-display text-xl text-ink leading-tight">
            {`${user.firstName} ${user.lastName}`.trim() || "Без имени"}
          </div>
          <div className="text-xs text-ink-dim mt-0.5 truncate">{user.email}</div>
          {user.phone ? (
            <div className="text-xs text-ink-muted mt-0.5">{user.phone}</div>
          ) : (
            family.length > 0 && (
              <button
                type="button"
                onClick={() => setShowEditName(true)}
                className="text-left text-[11px] text-primary mt-1 leading-snug"
              >
                Добавьте телефон, чтобы тренер мог сообщить об отмене тренировки
              </button>
            )
          )}
          {user.role === "admin" && (
            <Link
              to="/admin"
              className="inline-flex items-center gap-1 mt-2 px-2.5 py-1 rounded-full bg-primary/15 text-primary border border-primary/40 text-[10px] font-bold uppercase tracking-wider"
            >
              <Shield className="h-3 w-3" /> Админ-доступ
            </Link>
          )}
        </div>
        <button
          onClick={() => setShowEditName(true)}
          aria-label="Редактировать имя, фамилию и телефон"
          className="h-9 w-9 shrink-0 rounded-full bg-surface-hover border border-surface-border flex items-center justify-center text-ink-dim hover:text-primary hover:border-primary/40 transition"
        >
          <Pencil className="h-4 w-4" />
        </button>
      </div>

      <Section title="СЕМЬЯ" delay={200} action={<AddBtn onClick={() => setShowAddFamily(true)} />}>
        {family.length === 0 ? (
          <div className="card-surface p-5 text-center text-sm text-ink-dim">
            Добавь близких, чтобы записывать их на тренировки
          </div>
        ) : (
          <div className="space-y-2">
            {family.map((m) => {
              const parts = m.name.trim().split(/\s+/);
              const first = parts[0] ?? "";
              const last = parts.slice(1).join(" ");
              const age = m.birthYear ? new Date().getFullYear() - m.birthYear : undefined;
              return (
                <div key={m.id} className="card-surface p-3 flex items-center gap-3">
                  <Avatar firstName={first} lastName={last} size={40} />
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-ink text-sm">{m.name}</div>
                    <div className="text-[11px] text-ink-muted">
                      {m.relationship}
                      {age ? ` · ${age} лет` : ""}
                    </div>
                  </div>
                  <button
                    onClick={() => handleRemoveFamily(m.id)}
                    className="h-8 w-8 rounded-full flex items-center justify-center text-ink-muted hover:text-danger hover:bg-danger/10 transition"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </Section>

      <ConsentsSection family={family} />

      <BookingsSection />

      <button
        onClick={() => {
          logout();
          toast.success("До встречи на тренировке");
          navigate("/login", { replace: true });
        }}
        className="btn-ghost w-full mt-6 text-danger border-danger/30 hover:bg-danger/10 animate-fade-up"
        style={{ animationDelay: "260ms" }}
      >
        <LogOut className="inline-block h-4 w-4 mr-2" />
        Выйти из аккаунта
      </button>

      {showEditName && <EditNameModal onClose={() => setShowEditName(false)} />}

      {showAddFamily && (
        <AddFamilyModal onClose={() => setShowAddFamily(false)} onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ["family"] });
          setShowAddFamily(false);
        }} />
      )}
    </div>
  );
}

function AvatarUploader({
  firstName,
  lastName,
  avatarUrl,
}: {
  firstName: string;
  lastName: string;
  avatarUrl?: string;
}) {
  const { uploadAvatar, removeAvatar } = useAuthStore();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [showActions, setShowActions] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);

  const hasAvatar = Boolean(avatarUrl);

  function openPicker() {
    setShowActions(false);
    inputRef.current?.click();
  }

  function handleTrigger() {
    if (busy) return;
    if (hasAvatar) setShowActions(true);
    else openPicker();
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // Reset early so picking the same file twice still fires onChange.
    e.target.value = "";
    if (!file) return;

    const validationError = validateAvatarFile(file);
    if (validationError) {
      toast.error(validationError);
      return;
    }
    setPendingFile(file);
  }

  const handleCropped = useCallback(
    async (blob: Blob) => {
      setBusy(true);
      try {
        await uploadAvatar(blob);
        toast.success("Фото обновлено");
        setPendingFile(null);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Не удалось загрузить фото");
      } finally {
        setBusy(false);
      }
    },
    [uploadAvatar],
  );

  const handleCropCancel = useCallback(() => setPendingFile(null), []);

  async function handleRemove() {
    setShowActions(false);
    setBusy(true);
    try {
      await removeAvatar();
      toast.success("Фото удалено");
    } catch {
      toast.error("Не удалось удалить фото");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="shrink-0">
      <button
        type="button"
        onClick={handleTrigger}
        disabled={busy}
        aria-busy={busy}
        aria-label={hasAvatar ? "Изменить или удалить фото профиля" : "Загрузить фото профиля"}
        className={cn(
          "relative block rounded-full transition active:scale-95",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
          "focus-visible:ring-offset-2 focus-visible:ring-offset-bg",
          busy && "cursor-wait",
        )}
      >
        <Avatar firstName={firstName} lastName={lastName} src={avatarUrl} size={64} />
        {busy && (
          <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/60">
            <Loader2 className="h-5 w-5 animate-spin text-white" />
          </span>
        )}
        <span
          aria-hidden
          className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-gradient-primary border-2 border-bg shadow-glow-sm"
        >
          <Camera className="h-3 w-3 text-white" />
        </span>
      </button>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
        onChange={handleFileChange}
      />

      <Modal open={showActions} onClose={() => setShowActions(false)} title="Фото профиля">
        <div className="space-y-2">
          <button type="button" onClick={openPicker} className="btn-primary w-full">
            Загрузить новое
          </button>
          <button
            type="button"
            onClick={handleRemove}
            className="btn-ghost w-full text-danger border-danger/30 hover:bg-danger/10"
          >
            <Trash2 className="inline-block h-4 w-4 mr-2" />
            Удалить фото
          </button>
        </div>
      </Modal>

      {pendingFile && (
        <AvatarCropModal
          file={pendingFile}
          onCancel={handleCropCancel}
          onSubmit={handleCropped}
        />
      )}
    </div>
  );
}

function Section({
  title,
  children,
  action,
  delay = 0,
}: {
  title: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  delay?: number;
}) {
  return (
    <div className="mb-5 animate-fade-up" style={{ animationDelay: `${delay}ms` }}>
      <div className="flex items-center justify-between mb-3 px-1">
        <div className="section-label">{title}</div>
        {action}
      </div>
      {children}
    </div>
  );
}

function AddBtn({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-primary hover:brightness-110 transition"
    >
      <Plus className="h-3 w-3" /> Добавить
    </button>
  );
}

function ConsentSwitch({
  id,
  checked,
  disabled,
  onToggle,
  title,
  description,
}: {
  id: string;
  checked: boolean;
  disabled: boolean;
  onToggle: (next: boolean) => void;
  title: string;
  description: React.ReactNode;
}) {
  const labelId = `${id}-label`;
  const descriptionId = `${id}-description`;

  return (
    <div className="flex items-start gap-4">
      <div className="min-w-0 flex-1">
        <div id={labelId} className="text-sm font-semibold text-ink">
          {title}
        </div>
        <p id={descriptionId} className="mt-0.5 text-xs leading-relaxed text-ink-muted">
          {description}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelId}
        aria-describedby={descriptionId}
        disabled={disabled}
        onClick={() => onToggle(!checked)}
        className={cn(
          "relative mt-0.5 h-6 w-11 shrink-0 rounded-full border transition-colors duration-200",
          "before:absolute before:-inset-y-2.5 before:inset-x-0 before:content-['']",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
          "focus-visible:ring-offset-2 focus-visible:ring-offset-bg",
          "disabled:cursor-not-allowed disabled:opacity-50",
          checked
            ? "bg-gradient-primary border-primary/60 shadow-glow-sm"
            : "bg-surface-hover border-surface-border",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "absolute top-1/2 h-[18px] w-[18px] -translate-y-1/2 rounded-full bg-white transition-transform duration-200",
            checked ? "translate-x-[23px]" : "translate-x-[3px]",
          )}
          style={{ left: 0 }}
        />
      </button>
    </div>
  );
}

function ConsentsSection({ family }: { family: FamilyMember[] }) {
  const { user, refreshMe } = useAuthStore();
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [bundleStale, setBundleStale] = useState(false);

  if (!user) return null;

  const consentKey = (code: ConsentCode, subjectKey: string) => `${code}|${subjectKey}`;

  const isGranted = (code: ConsentCode, subjectKey: string) =>
    overrides[consentKey(code, subjectKey)] ?? isConsentGranted(user.consents, code, subjectKey);

  async function toggle(code: ConsentCode, subjectKey: string, next: boolean) {
    const key = consentKey(code, subjectKey);
    setPendingKey(key);
    try {
      await consentsApi.set({
        code,
        subject_key: subjectKey,
        action: next ? "grant" : "withdraw",
        version: currentVersionOf(code),
      });
      setOverrides((prev) => ({ ...prev, [key]: next }));
      setBundleStale(false);
      toast.success(next ? "Согласие сохранено" : "Согласие отозвано");
      refreshMe();
    } catch (err) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 409) setBundleStale(true);
    } finally {
      setPendingKey(null);
    }
  }

  const marketingSubject = userSubjectKey(user.id);

  return (
    <Section title="СОГЛАСИЯ" delay={220}>
      {bundleStale && (
        <div className="card-surface mb-2 flex items-start gap-3 border-warning/40 bg-warning/10 p-4">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <div className="min-w-0 text-xs leading-relaxed text-ink-dim">
            <span className="font-bold text-warning">Документы обновились.</span> Перезагрузите
            страницу, чтобы согласиться с актуальной редакцией.
          </div>
        </div>
      )}

      <div className="card-surface divide-y divide-surface-border">
        <div className="p-4">
          <ConsentSwitch
            id="consent-marketing"
            checked={isGranted("consent-marketing", marketingSubject)}
            disabled={pendingKey === consentKey("consent-marketing", marketingSubject)}
            onToggle={(next) => toggle("consent-marketing", marketingSubject, next)}
            title="Рекламные рассылки"
            description="Новости, акции и спецпредложения о тренировках и мероприятиях."
          />
        </div>

        <div className="p-4">
          <div className="section-label mb-3">Фото и видео детей</div>
          {family.length === 0 ? (
            <p className="text-xs leading-relaxed text-ink-muted">
              Добавьте ребёнка в разделе «Семья» — согласие на съёмку настраивается для каждого
              отдельно.
            </p>
          ) : (
            <div className="space-y-4">
              {family.map((member) => {
                const subject = familyMemberSubjectKey(member.id);
                return (
                  <ConsentSwitch
                    key={member.id}
                    id={`consent-photo-${member.id}`}
                    checked={isGranted("consent-photo", subject)}
                    disabled={pendingKey === consentKey("consent-photo", subject)}
                    onToggle={(next) => toggle("consent-photo", subject, next)}
                    title={member.name}
                    description="Публикация фотографий и видеозаписей с тренировок и соревнований."
                  />
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-x-4 gap-y-1.5 p-4">
          {LEGAL_DOCUMENTS.map((doc) => (
            <Link
              key={doc.code}
              to={legalPath(doc.code)}
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-ink-dim transition hover:text-primary"
            >
              <FileText className="h-3 w-3 text-primary" />
              {getLegalMeta(doc.code).linkTitle}
            </Link>
          ))}
        </div>
      </div>
    </Section>
  );
}

const MAX_FULL_NAME_LENGTH = 100;

function EditNameModal({ onClose }: { onClose: () => void }) {
  const { user, updateProfile } = useAuthStore();
  const [firstName, setFirstName] = useState(user?.firstName ?? "");
  const [lastName, setLastName] = useState(user?.lastName ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const first = firstName.trim().replace(/\s+/g, " ");
    const last = lastName.trim().replace(/\s+/g, " ");

    if (!first) {
      setError("Укажите имя");
      return;
    }
    // Имя и фамилия хранятся на бэкенде одной строкой и разделяются по первому
    // пробелу, поэтому имя должно быть одним словом.
    if (first.includes(" ")) {
      setError("Имя должно быть одним словом");
      return;
    }
    if (`${first} ${last}`.trim().length > MAX_FULL_NAME_LENGTH) {
      setError(`Имя и фамилия вместе — не длиннее ${MAX_FULL_NAME_LENGTH} символов`);
      return;
    }
    const normalizedPhone = phone.trim().replace(/\s+/g, " ");
    if (
      normalizedPhone &&
      (!/^\+?[0-9\s()-]+$/.test(normalizedPhone) || normalizedPhone.replace(/\D/g, "").length < 10)
    ) {
      setError("Укажите телефон в формате +7 900 123-45-67");
      return;
    }

    setError(null);
    setSaving(true);
    try {
      await updateProfile({
        firstName: first,
        lastName: last || undefined,
        phone: normalizedPhone || undefined,
      });
      toast.success("Данные обновлены");
      onClose();
    } catch (err) {
      setError(
        isAxiosError(err) && err.response?.status === 409
          ? "Этот телефон уже используется другим аккаунтом"
          : "Не удалось сохранить. Попробуйте ещё раз",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="Личные данные">
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label htmlFor="profile-first-name" className="section-label block mb-1.5">
            Имя *
          </label>
          <input
            id="profile-first-name"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            autoFocus
            maxLength={50}
            className="input-base"
            placeholder="Иван"
          />
        </div>
        <div>
          <label htmlFor="profile-last-name" className="section-label block mb-1.5">
            Фамилия
          </label>
          <input
            id="profile-last-name"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            maxLength={50}
            className="input-base"
            placeholder="Петров"
          />
        </div>
        <div>
          <label htmlFor="profile-phone" className="section-label block mb-1.5">
            Телефон
          </label>
          <input
            id="profile-phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            maxLength={32}
            className="input-base"
            placeholder="+7 900 123-45-67"
          />
          <div className="text-[11px] text-ink-muted mt-1">
            Тренер увидит его в списке участников и сможет связаться, если тренировку отменят
          </div>
        </div>

        {error && <div className="text-xs text-danger">{error}</div>}

        <div className="grid grid-cols-2 gap-2 pt-2">
          <button type="button" onClick={onClose} className="btn-ghost">
            Отмена
          </button>
          <button type="submit" disabled={saving} className="btn-primary">
            {saving ? "Сохранение..." : "Сохранить"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function AddFamilyModal({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [loading, setLoading] = useState(false);
  const [photoConsent, setPhotoConsent] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const data = new FormData(formRef.current!);
    const name = (data.get("name") as string).trim();
    const relationship = (data.get("relationship") as string).trim();
    const birthYearStr = (data.get("birthYear") as string | null)?.trim();
    if (!name || !relationship) return;
    const birth_year = birthYearStr ? parseInt(birthYearStr, 10) : undefined;
    setLoading(true);
    try {
      await familyApi.add({
        name,
        relationship,
        birth_year,
        consents: [
          {
            code: "consent-photo",
            version: currentVersionOf("consent-photo"),
            accepted: photoConsent,
          },
        ],
      });
      toast.success("Участник добавлен");
      onSuccess();
    } catch {
      toast.error("Не удалось добавить участника");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/70 backdrop-blur-sm" onClick={onClose}>
      <div
        className="relative w-full max-w-sm bg-bg border border-surface-border rounded-t-3xl md:rounded-3xl p-6 animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <div className="h-display text-lg text-ink">Добавить участника</div>
          <button onClick={onClose} className="h-8 w-8 rounded-full bg-surface-hover flex items-center justify-center">
            <X className="h-4 w-4 text-ink-dim" />
          </button>
        </div>
        <form ref={formRef} onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="section-label block mb-1.5">Имя *</label>
            <input name="name" required maxLength={100} className="input-base" placeholder="Артём Петров" />
          </div>
          <div>
            <label className="section-label block mb-1.5">Кем приходится *</label>
            <input name="relationship" required maxLength={50} className="input-base" placeholder="Сын, Дочь, Супруг(а)..." />
          </div>
          <div>
            <label className="section-label block mb-1.5">Год рождения</label>
            <input name="birthYear" type="number" min={1900} max={2100} className="input-base" placeholder="2016" />
          </div>

          <div className="rounded-xl2 border border-surface-border bg-surface-raised/60 p-3.5">
            <Checkbox
              checked={photoConsent}
              onChange={(e) => setPhotoConsent(e.target.checked)}
              label={
                <>
                  Даю{" "}
                  <a
                    href={`#${legalPath("consent-photo")}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary underline underline-offset-2 hover:brightness-110"
                  >
                    согласие на обработку и распространение фотографий и видеозаписей
                  </a>{" "}
                  с изображением ребёнка, сделанных во время тренировок и спортивных мероприятий
                  Оператора.
                </>
              }
              description="Необязательно. Можно изменить позже в разделе «Согласия»."
            />
          </div>

          <button type="submit" disabled={loading} className="btn-primary w-full mt-2">
            {loading ? "Сохранение..." : "Добавить"}
          </button>
        </form>
      </div>
    </div>
  );
}

type BookingTab = "upcoming" | "waitlisted" | "past";
const BOOKING_TABS: Array<{ value: BookingTab; label: string }> = [
  { value: "upcoming", label: "Будущие" },
  { value: "waitlisted", label: "Лист ожидания" },
  { value: "past", label: "Прошедшие" },
];

function BookingsSection() {
  const [tab, setTab] = useState<BookingTab>("upcoming");
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [reviewTarget, setReviewTarget] = useState<Booking | null>(null);

  const queryClient = useQueryClient();
  const { data: bookings = [], isLoading } = useQuery({
    queryKey: ["bookings", tab],
    queryFn: () => bookingsApi.my(tab),
  });

  const cancelMut = useMutation({
    mutationFn: (id: string) => bookingsApi.cancel(id),
    onSuccess: () => {
      toast.success("Запись отменена");
      setCancelTarget(null);
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
    },
  });

  return (
    <div className="mb-5 animate-fade-up" style={{ animationDelay: "240ms" }}>
      <div className="section-label mb-3 px-1">МОИ ЗАПИСИ</div>

      <div className="grid grid-cols-3 gap-1 p-1 bg-surface-raised border border-surface-border rounded-2xl mb-4">
        {BOOKING_TABS.map((t) => (
          <button
            key={t.value}
            onClick={() => setTab(t.value)}
            className={cn(
              "py-2.5 rounded-xl text-[11px] font-bold uppercase tracking-wider transition",
              tab === t.value
                ? "bg-gradient-primary text-white shadow-glow-sm"
                : "text-ink-dim hover:text-ink",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <SkeletonList count={3} />
      ) : bookings.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title={
            tab === "upcoming"
              ? "Пока нет записей"
              : tab === "waitlisted"
                ? "Нет ожиданий"
                : "Пока ничего не пройдено"
          }
          description="Загляни в расписание и выбери тренировку."
          action={
            <Link to="/schedule" className="btn-primary text-sm py-3 px-5">
              К расписанию
            </Link>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {bookings.map((b, i) => (
            <BookingCard
              key={b.id}
              booking={b}
              delay={i * 40}
              onCancel={() => setCancelTarget(b)}
              onReview={() => setReviewTarget(b)}
              tab={tab}
            />
          ))}
        </div>
      )}

      <Modal open={!!cancelTarget} onClose={() => setCancelTarget(null)} title="Отменить запись?">
        <p className="text-sm text-ink-dim mb-5">
          Место освободится, и оно может уйти другому участнику.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => setCancelTarget(null)} className="btn-ghost">
            Назад
          </button>
          <button
            onClick={() => cancelTarget && cancelMut.mutate(cancelTarget.id)}
            disabled={cancelMut.isPending}
            className="btn-warning"
          >
            Отменить
          </button>
        </div>
      </Modal>

      <ReviewModal
        booking={reviewTarget}
        onClose={() => setReviewTarget(null)}
        onSubmitted={() => {
          setReviewTarget(null);
          queryClient.invalidateQueries({ queryKey: ["bookings"] });
        }}
      />
    </div>
  );
}

function BookingCard({
  booking,
  delay,
  onCancel,
  onReview,
  tab,
}: {
  booking: Booking;
  delay: number;
  onCancel: () => void;
  onReview: () => void;
  tab: BookingTab;
}) {
  const s = booking.session;
  if (!s) return null;

  const dotColor = DIFFICULTY_COLOR[s.difficulty];

  return (
    <div
      className="card-surface relative overflow-hidden p-4 animate-fade-up"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-start gap-3">
        <div
          className="h-12 w-12 rounded-xl flex items-center justify-center text-xl shrink-0"
          style={{ background: `${dotColor}1A`, border: `1px solid ${dotColor}55` }}
        >
          {SESSION_TYPE_EMOJI[s.type]}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2 mb-1">
            <Link to={`/schedule/${s.id}`} className="font-bold text-ink leading-tight hover:text-primary transition">
              {s.title}
            </Link>
            <BookingStatusBadge status={booking.status} />
          </div>
          <div className="flex items-center gap-1.5 text-xs text-ink-dim mb-0.5">
            <Clock3 className="h-3 w-3" /> {formatDateTime(s.startsAt)}
          </div>
          {s.venue && (
            <div className="flex items-center gap-1.5 text-xs text-ink-muted">
              <MapPin className="h-3 w-3" /> {s.venue.name}
            </div>
          )}
          {booking.familyMemberName && (
            <div className="inline-flex items-center gap-1 mt-0.5 px-2 py-0.5 rounded-md bg-primary/10 text-primary text-[11px] font-semibold border border-primary/20">
              Для: {booking.familyMemberName}
            </div>
          )}
          {s.trainer && (
            <div className="text-xs text-ink-muted mt-0.5">
              Тренер: <span className="text-ink-dim">{s.trainer.firstName} {s.trainer.lastName}</span>
            </div>
          )}

          <div className="flex items-center gap-2 mt-3">
            {tab !== "past" && (
              <button
                onClick={onCancel}
                className="flex items-center gap-1 text-xs text-ink-dim hover:text-danger transition font-semibold uppercase tracking-wider"
              >
                <X className="h-3.5 w-3.5" /> Отменить
              </button>
            )}
            {tab === "past" && booking.status === "attended" && booking.rating == null && (
              <button
                onClick={onReview}
                className="flex items-center gap-1 text-xs text-primary font-semibold uppercase tracking-wider hover:brightness-110 transition"
              >
                <Star className="h-3.5 w-3.5" /> Оценить
              </button>
            )}
            {tab === "past" && booking.rating != null && (
              <div className="flex items-center gap-1">
                <StarRating value={booking.rating} size={12} />
                <span className="text-xs text-ink-dim">Отзыв оставлен</span>
              </div>
            )}
            <div className="ml-auto text-[10px] text-ink-muted uppercase tracking-wider">
              {formatTime(s.startsAt)} · {s.durationMin} мин
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function BookingStatusBadge({ status }: { status: Booking["status"] }) {
  switch (status) {
    case "booked":
      return (
        <Badge tone="success">
          <CheckCircle2 className="h-2.5 w-2.5" /> Записан
        </Badge>
      );
    case "waitlisted":
      return <Badge tone="warning">Лист</Badge>;
    case "attended":
      return <Badge tone="info">Прошла</Badge>;
    case "cancelled":
      return <Badge tone="muted">Отменена</Badge>;
    case "no_show":
      return <Badge tone="danger">Пропуск</Badge>;
  }
}

function ReviewModal({
  booking,
  onClose,
  onSubmitted,
}: {
  booking: Booking | null;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const [rating, setRating] = useState(5);
  const [text, setText] = useState("");

  const submitMut = useMutation({
    mutationFn: () => bookingsApi.review(booking!.id, rating, text),
    onSuccess: () => {
      toast.success("Спасибо за отзыв!");
      onSubmitted();
      setText("");
      setRating(5);
    },
  });

  return (
    <Modal open={!!booking} onClose={onClose} title="Оценить тренировку">
      <div className="mb-4">
        <div className="text-sm text-ink-dim mb-3">Поставь оценку и поделись впечатлениями.</div>
        <div className="flex justify-center mb-4">
          <StarRating value={rating} size={32} interactive onChange={setRating} />
        </div>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Что понравилось?"
          rows={4}
          className="input-base resize-none"
        />
      </div>
      <button
        onClick={() => submitMut.mutate()}
        disabled={submitMut.isPending}
        className="btn-primary w-full"
      >
        {submitMut.isPending ? "Отправка..." : "Отправить отзыв"}
      </button>
    </Modal>
  );
}

