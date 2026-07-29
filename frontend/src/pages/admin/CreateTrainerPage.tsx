import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { AlertTriangle, ArrowRight, Eye, EyeOff, Save } from "lucide-react";
import { useState } from "react";
import { adminApi, citiesApi } from "@/api/endpoints";
import { SESSION_TYPE_LABEL, cn } from "@/lib/utils";
import type { AdminUser, City, SessionType } from "@/types";
import { PageHeader } from "@/components/ui/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Avatar } from "@/components/ui/Avatar";
import { UserPicker } from "@/components/admin/UserPicker";
import { providerLabel, userDisplayName } from "@/lib/adminUser";

const ALL_SPECS: SessionType[] = [
  "running",
  "functional",
  "ocr",
  "strength",
  "yoga",
  "stretching",
  "trail",
  "other",
];

type Mode = "from-user" | "new-account";

interface ApiError {
  response?: {
    status?: number;
    data?: { error?: string; message?: string; trainer_id?: string };
  };
}

export function CreateTrainerPage() {
  const [mode, setMode] = useState<Mode>("from-user");
  const { data: cities = [] } = useQuery({ queryKey: ["cities"], queryFn: citiesApi.list });

  return (
    <div className="page-pad">
      <PageHeader title="Новый тренер" backTo="/admin/trainers" />

      <div
        role="radiogroup"
        aria-label="Способ создания тренера"
        className="grid grid-cols-2 gap-1 p-1 mb-4 rounded-xl bg-surface-raised border border-surface-border animate-fade-up"
      >
        {([
          ["from-user", "Из пользователя"],
          ["new-account", "Новый аккаунт"],
        ] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={mode === value}
            onClick={() => setMode(value)}
            className={cn(
              "min-h-[44px] px-3 rounded-lg text-[11px] font-bold uppercase tracking-[0.12em] transition active:scale-95",
              "focus:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              mode === value
                ? "bg-gradient-primary text-white shadow-glow-sm"
                : "text-ink-dim hover:bg-surface-hover hover:text-ink",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === "from-user" ? (
        <FromUserForm cities={cities} />
      ) : (
        <NewAccountForm cities={cities} />
      )}
    </div>
  );
}

const fromUserSchema = z.object({
  name: z.string().min(2, "Укажите имя тренера"),
  cityId: z.string().min(1, "Выберите город"),
  bio: z.string().optional(),
  titles: z.string().optional(),
  photoUrl: z.string().optional(),
  specializations: z.array(z.string()).min(1, "Выберите хотя бы одну"),
});
type FromUserFormValues = z.infer<typeof fromUserSchema>;

function FromUserForm({ cities }: { cities: City[] }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState<AdminUser | null>(null);
  const [conflict, setConflict] = useState<{ message: string; trainerId?: string } | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<FromUserFormValues>({
    resolver: zodResolver(fromUserSchema),
    defaultValues: {
      name: "",
      cityId: "msk",
      bio: "",
      titles: "",
      photoUrl: "",
      specializations: ["functional"],
    },
  });

  const specs = watch("specializations") || [];

  const handlePick = (user: AdminUser) => {
    setPicked(user);
    setConflict(null);
    setValue("name", userDisplayName(user), { shouldValidate: true });
    if (user.cityId) setValue("cityId", user.cityId);
  };

  const createMut = useMutation({
    mutationFn: (v: FromUserFormValues) => {
      if (!picked) return Promise.reject(new Error("Аккаунт не выбран"));
      const cityName = cities.find((c) => c.id === v.cityId)?.name ?? v.cityId;
      return adminApi.createTrainerFromUser({
        user_id: picked.id,
        name: v.name.trim(),
        city: cityName,
        bio: v.bio || undefined,
        specializations: v.specializations,
        titles: v.titles ? v.titles.split(",").map((s) => s.trim()).filter(Boolean) : [],
        photo_url: v.photoUrl || undefined,
      });
    },
    onSuccess: (res) => {
      toast.success(
        res.reactivated
          ? "Профиль тренера восстановлен и привязан к аккаунту"
          : "Тренер создан из существующего аккаунта",
      );
      queryClient.invalidateQueries({ queryKey: ["admin-trainers"] });
      queryClient.invalidateQueries({ queryKey: ["trainers"] });
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      navigate("/admin/trainers");
    },
    onError: (err: ApiError) => {
      if (err.response?.status === 409) {
        setConflict({
          message: "У этого пользователя уже есть профиль тренера.",
          trainerId: err.response.data?.trainer_id,
        });
        return;
      }
      setConflict(null);
    },
  });

  const provider = picked ? providerLabel(picked.oauthProvider) : null;

  return (
    <form
      onSubmit={handleSubmit((v) => createMut.mutate(v))}
      className="space-y-3 animate-fade-up"
    >
      <p className="text-xs text-ink-dim leading-relaxed">
        Рекомендуемый способ: профиль тренера привязывается к аккаунту, под которым он уже входит
        (в том числе через Yandex ID) — придумывать e-mail и пароль не нужно.
      </p>

      {picked ? (
        <div className="card-raised p-3 flex items-center gap-3">
          <Avatar
            firstName={picked.firstName}
            lastName={picked.lastName}
            src={picked.avatarUrl}
            size={40}
          />
          <div className="flex-1 min-w-0">
            <div className="section-label">ВЫБРАННЫЙ АККАУНТ</div>
            <div className="font-bold text-sm text-ink truncate">{userDisplayName(picked)}</div>
            <div className="flex flex-wrap items-center gap-1 mt-1">
              <span className="text-[11px] text-ink-muted truncate">{picked.email}</span>
              {provider && <Badge tone="warning">{provider}</Badge>}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPicked(null)}
            className="min-h-[44px] px-3 rounded-xl bg-surface-hover border border-surface-border text-[11px] font-bold uppercase tracking-wider text-ink-dim hover:text-ink transition active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Сменить
          </button>
        </div>
      ) : (
        <UserPicker onSelect={handlePick} label="АККАУНТ ТРЕНЕРА" />
      )}

      {conflict && (
        <div className="rounded-xl border border-danger/40 bg-danger/15 p-3">
          <div className="flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 text-danger shrink-0 mt-0.5" />
            <div className="text-xs text-ink-dim leading-relaxed">
              {conflict.message}
              {conflict.trainerId && (
                <Link
                  to={`/admin/trainers/${conflict.trainerId}/edit`}
                  className="inline-flex items-center gap-1 mt-1.5 text-primary font-semibold underline underline-offset-2"
                >
                  Открыть профиль тренера
                  <ArrowRight className="h-3 w-3" />
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      <Field label="ИМЯ ТРЕНЕРА" error={errors.name?.message}>
        <input className="input-base" placeholder="Алексей Громов" {...register("name")} />
      </Field>

      <Field label="ГОРОД" error={errors.cityId?.message}>
        <select className="input-base appearance-none" {...register("cityId")}>
          {cities.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </Field>

      <Field label="ТИТУЛЫ (через запятую)">
        <input className="input-base" placeholder="МС, Чемпион OCR..." {...register("titles")} />
      </Field>

      <Field label="ФОТО (ССЫЛКА)">
        <input className="input-base" placeholder="https://..." {...register("photoUrl")} />
      </Field>

      <Field label="БИО">
        <textarea
          rows={4}
          className="input-base resize-none"
          placeholder="Расскажите о тренере..."
          {...register("bio")}
        />
      </Field>

      <Field label="СПЕЦИАЛИЗАЦИИ" error={errors.specializations?.message}>
        <SpecPicker
          specs={specs}
          onToggle={(next) => setValue("specializations", next, { shouldValidate: true })}
        />
      </Field>

      <button
        type="submit"
        disabled={!picked || createMut.isPending}
        className="btn-primary w-full mt-2 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <Save className="inline-block h-5 w-5 mr-1.5" />
        {createMut.isPending ? "Сохранение..." : "Создать тренера"}
      </button>
      {!picked && (
        <p className="text-xs text-ink-muted text-center">Сначала выберите аккаунт пользователя.</p>
      )}
    </form>
  );
}

const newAccountSchema = z.object({
  email: z.string().email("Введите корректный email"),
  password: z.string().min(6, "Минимум 6 символов"),
  firstName: z.string().min(2),
  lastName: z.string().min(2),
  cityId: z.string().min(1),
  bio: z.string().optional(),
  titles: z.string().optional(),
  specializations: z.array(z.string()).min(1, "Выберите хотя бы одну"),
});
type NewAccountFormValues = z.infer<typeof newAccountSchema>;

function NewAccountForm({ cities }: { cities: City[] }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [showPassword, setShowPassword] = useState(false);

  const { register, handleSubmit, watch, setValue, formState: { errors, isSubmitting } } =
    useForm<NewAccountFormValues>({
      resolver: zodResolver(newAccountSchema),
      defaultValues: {
        email: "",
        password: "",
        firstName: "",
        lastName: "",
        cityId: "msk",
        bio: "",
        titles: "",
        specializations: ["functional"],
      },
    });

  const specs = watch("specializations") || [];

  const createMut = useMutation({
    mutationFn: (v: NewAccountFormValues) => {
      const cityName = cities.find((c) => c.id === v.cityId)?.name ?? v.cityId;
      return adminApi.createTrainer({
        email: v.email,
        password: v.password,
        name: `${v.firstName} ${v.lastName}`.trim(),
        city: cityName,
        bio: v.bio,
        specializations: v.specializations,
        titles: v.titles ? v.titles.split(",").map((s) => s.trim()).filter(Boolean) : [],
      });
    },
    onSuccess: () => {
      toast.success("Тренер создан");
      queryClient.invalidateQueries({ queryKey: ["admin-trainers"] });
      queryClient.invalidateQueries({ queryKey: ["trainers"] });
      navigate("/admin/trainers");
    },
    onError: (err: ApiError) => {
      const msg = err.response?.data?.error ?? "Не удалось создать тренера";
      toast.error(msg);
    },
  });

  return (
    <form onSubmit={handleSubmit((v) => createMut.mutate(v))} className="space-y-3 animate-fade-up">
      <p className="text-xs text-ink-dim leading-relaxed">
        Резервный способ: создаётся новый аккаунт с логином и паролем. Используйте, только если у
        тренера ещё нет аккаунта в приложении.
      </p>

      <Field label="EMAIL" error={errors.email?.message}>
        <input
          className="input-base"
          type="email"
          placeholder="trainer@heroleague.ru"
          {...register("email")}
        />
      </Field>

      <Field label="ПАРОЛЬ" error={errors.password?.message}>
        <div className="relative">
          <input
            className="input-base pr-11"
            type={showPassword ? "text" : "password"}
            placeholder="Минимум 6 символов"
            {...register("password")}
          />
          <button
            type="button"
            onClick={() => setShowPassword((p) => !p)}
            aria-label={showPassword ? "Скрыть пароль" : "Показать пароль"}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink transition"
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="ИМЯ" error={errors.firstName?.message}>
          <input className="input-base" placeholder="Алексей" {...register("firstName")} />
        </Field>
        <Field label="ФАМИЛИЯ" error={errors.lastName?.message}>
          <input className="input-base" placeholder="Громов" {...register("lastName")} />
        </Field>
      </div>

      <Field label="ГОРОД">
        <select className="input-base appearance-none" {...register("cityId")}>
          {cities.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </Field>

      <Field label="ТИТУЛЫ (через запятую)">
        <input className="input-base" placeholder="МС, Чемпион OCR..." {...register("titles")} />
      </Field>

      <Field label="БИО">
        <textarea
          rows={4}
          className="input-base resize-none"
          placeholder="Расскажите о тренере..."
          {...register("bio")}
        />
      </Field>

      <Field label="СПЕЦИАЛИЗАЦИИ" error={errors.specializations?.message}>
        <SpecPicker
          specs={specs}
          onToggle={(next) => setValue("specializations", next, { shouldValidate: true })}
        />
      </Field>

      <button
        type="submit"
        disabled={isSubmitting || createMut.isPending}
        className="btn-primary w-full mt-2"
      >
        <Save className="inline-block h-5 w-5 mr-1.5" />
        {createMut.isPending ? "Сохранение..." : "Создать тренера"}
      </button>
    </form>
  );
}

function SpecPicker({
  specs,
  onToggle,
}: {
  specs: string[];
  onToggle: (next: string[]) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {ALL_SPECS.map((s) => {
        const active = specs.includes(s);
        return (
          <button
            type="button"
            key={s}
            aria-pressed={active}
            onClick={() => onToggle(active ? specs.filter((x) => x !== s) : [...specs, s])}
            className={cn("chip", active && "chip-active")}
          >
            {SESSION_TYPE_LABEL[s]}
          </button>
        );
      })}
    </div>
  );
}

function Field({
  label,
  children,
  error,
}: {
  label: string;
  children: React.ReactNode;
  error?: string;
}) {
  return (
    <div>
      <label className="section-label mb-1.5 block">{label}</label>
      {children}
      {error && <p className="text-xs text-danger mt-1.5">{error}</p>}
    </div>
  );
}
