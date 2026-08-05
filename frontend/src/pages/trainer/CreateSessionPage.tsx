import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { isAxiosError } from "axios";
import { Save, RefreshCw } from "lucide-react";
import { citiesApi, sessionsApi, trainersApi, venuesApi } from "@/api/endpoints";
import { SESSION_TYPE_LABEL } from "@/lib/utils";
import type { Difficulty, SessionType } from "@/types";
import { PageHeader } from "@/components/ui/PageHeader";
import { useAuthStore, useIsAdmin } from "@/store/auth";

const WEEKDAYS = [
  { label: "Пн", value: 0 },
  { label: "Вт", value: 1 },
  { label: "Ср", value: 2 },
  { label: "Чт", value: 3 },
  { label: "Пт", value: 4 },
  { label: "Сб", value: 5 },
  { label: "Вс", value: 6 },
];

const schema = z
  .object({
    title: z.string().min(3, "Минимум 3 символа"),
    type: z.enum(["running", "functional", "ocr", "yoga", "stretching", "strength", "trail", "other"]),
    discipline: z.string().min(1, "Укажите дисциплину"),
    difficulty: z.enum(["light", "medium", "hard"]),
    trainerId: z.string().optional(),
    venueId: z.string().min(1, "Выберите площадку"),
    cityId: z.string().min(1, "Выберите город"),
    startsAt: z.string().min(1, "Укажите дату и время"),
    durationMin: z.number().int().min(15).max(360),
    capacity: z.number().int().min(1).max(200),
    price: z.number().int().min(0),
    description: z.string().optional(),
    isRecurring: z.boolean(),
    recurrenceDays: z.array(z.number()).optional(),
    recurrenceEndDate: z.string().optional(),
  })
  .superRefine((val, ctx) => {
    if (!val.isRecurring) return;
    if (!val.recurrenceDays || val.recurrenceDays.length === 0) {
      ctx.addIssue({ code: "custom", path: ["recurrenceDays"], message: "Выберите хотя бы один день" });
    }
    if (!val.recurrenceEndDate) {
      ctx.addIssue({ code: "custom", path: ["recurrenceEndDate"], message: "Укажите дату окончания" });
    }
  });

type Form = z.infer<typeof schema>;

export function TrainerCreateSessionPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const isAdmin = useIsAdmin();
  const { data: cities = [] } = useQuery({ queryKey: ["cities"], queryFn: citiesApi.list });
  const { data: venues = [] } = useQuery({ queryKey: ["venues"], queryFn: () => venuesApi.list() });
  const { data: trainers = [] } = useQuery({
    queryKey: ["trainers-all"],
    queryFn: () => trainersApi.list(),
    enabled: isAdmin,
  });

  const [recurrenceDays, setRecurrenceDays] = useState<number[]>([]);

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: "",
      type: "functional",
      discipline: "",
      difficulty: "medium",
      trainerId: "",
      venueId: "",
      cityId: user?.cityId ?? "msk",
      startsAt: "",
      durationMin: 60,
      capacity: 15,
      price: 1000,
      description: "",
      isRecurring: false,
      recurrenceDays: [],
      recurrenceEndDate: "",
    },
  });

  const isRecurring = watch("isRecurring");

  const toggleDay = (day: number) => {
    const next = recurrenceDays.includes(day)
      ? recurrenceDays.filter((d) => d !== day)
      : [...recurrenceDays, day];
    setRecurrenceDays(next);
    setValue("recurrenceDays", next, { shouldValidate: true });
  };

  const createMut = useMutation({
    mutationFn: (values: Form) => {
      const payload: Record<string, unknown> = {
        type: values.type,
        discipline: values.discipline,
        difficulty: values.difficulty,
        title: values.title,
        description: values.description,
        venue_id: values.venueId,
        city: cities.find((c) => c.id === values.cityId)?.name ?? values.cityId,
        start_time: new Date(values.startsAt).getTime(),
        duration_minutes: values.durationMin,
        capacity: values.capacity,
        price: values.price,
      };
      if (isAdmin && values.trainerId) {
        payload.trainer_id = values.trainerId;
      }
      if (values.isRecurring && values.recurrenceDays?.length && values.recurrenceEndDate) {
        payload.recurrence = { type: "weekly", days: values.recurrenceDays };
        payload.recurrence_end_date = values.recurrenceEndDate;
      }
      return sessionsApi.create(payload);
    },
    onSuccess: (_data, _values) => {
      const count = ((_data as unknown) as { count?: number }).count;
      toast.success(count ? `Создано ${count} тренировок` : "Тренировка создана");
      queryClient.invalidateQueries({ queryKey: ["sessions"] });
      queryClient.invalidateQueries({ queryKey: ["trainer-sessions"] });
      navigate("/trainer");
    },
    onError: (err) => {
      if (!isAxiosError(err) || !err.response) toast.error("Не удалось создать тренировку");
    },
  });

  const types: SessionType[] = ["running", "functional", "ocr", "yoga", "stretching", "strength", "trail", "other"];
  const diffs: Difficulty[] = ["light", "medium", "hard"];

  return (
    <div className="page-pad">
      <PageHeader title="Новая тренировка" subtitle="Создание расписания" backTo="/trainer" />

      <form
        onSubmit={handleSubmit((v) => {
          if (isAdmin && !v.trainerId) {
            setError("trainerId", { message: "Выберите тренера" });
            return;
          }
          createMut.mutate(v);
        })}
        className="space-y-3 animate-fade-up"
      >
        <Field label="НАЗВАНИЕ" error={errors.title?.message}>
          <input className="input-base" placeholder="OCR Intensive" {...register("title")} />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="ТИП">
            <select className="input-base appearance-none" {...register("type")}>
              {types.map((t) => (
                <option key={t} value={t}>{SESSION_TYPE_LABEL[t]}</option>
              ))}
            </select>
          </Field>
          <Field label="СЛОЖНОСТЬ">
            <select className="input-base appearance-none" {...register("difficulty")}>
              {diffs.map((d) => (
                <option key={d} value={d}>{d === "light" ? "Лёгкая" : d === "medium" ? "Средняя" : "Тяжёлая"}</option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="ДИСЦИПЛИНА" error={errors.discipline?.message}>
          <input className="input-base" placeholder="Бег, OCR, Йога..." {...register("discipline")} />
        </Field>

        {isAdmin && (
          <Field label="ТРЕНЕР" error={errors.trainerId?.message}>
            <select className="input-base appearance-none" {...register("trainerId")}>
              <option value="">Выберите тренера</option>
              {trainers.map((t) => (
                <option key={t.id} value={t.id}>{t.firstName} {t.lastName}</option>
              ))}
            </select>
          </Field>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="ГОРОД">
            <select className="input-base appearance-none" {...register("cityId")}>
              {cities.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </Field>
          <Field label="ПЛОЩАДКА" error={errors.venueId?.message}>
            <select className="input-base appearance-none" {...register("venueId")}>
              <option value="">Выберите</option>
              {venues.map((v) => (
                <option key={v.id} value={v.id}>{v.name}</option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="ДАТА И ВРЕМЯ" error={errors.startsAt?.message}>
          <input type="datetime-local" className="input-base" {...register("startsAt")} />
        </Field>

        <div className="grid grid-cols-3 gap-3">
          <Field label="МИНУТ">
            <input type="number" className="input-base" {...register("durationMin", { valueAsNumber: true })} />
          </Field>
          <Field label="МЕСТ">
            <input type="number" className="input-base" {...register("capacity", { valueAsNumber: true })} />
          </Field>
          <Field label="ЦЕНА">
            <input type="number" className="input-base" {...register("price", { valueAsNumber: true })} />
          </Field>
        </div>

        <Field label="ОПИСАНИЕ">
          <textarea rows={4} className="input-base resize-none" placeholder="Что будет на тренировке..." {...register("description")} />
        </Field>

        <div className="card-surface p-4 space-y-3">
          <label className="flex items-center gap-3 cursor-pointer">
            <div className="relative">
              <input type="checkbox" className="sr-only" {...register("isRecurring")} />
              <div className={`w-11 h-6 rounded-full transition-colors ${isRecurring ? "bg-primary" : "bg-surface-hover"}`} />
              <div className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${isRecurring ? "translate-x-5" : ""}`} />
            </div>
            <div className="flex items-center gap-2">
              <RefreshCw className="h-4 w-4 text-ink-dim" />
              <span className="text-sm font-semibold text-ink">Повторяющаяся тренировка</span>
            </div>
          </label>

          {isRecurring && (
            <div className="space-y-3 pt-1">
              <div>
                <div className="section-label mb-2">ДНИ НЕДЕЛИ</div>
                <div className="flex gap-1.5 flex-wrap">
                  {WEEKDAYS.map((wd) => (
                    <button
                      key={wd.value}
                      type="button"
                      onClick={() => toggleDay(wd.value)}
                      className={`h-9 w-9 rounded-xl text-xs font-bold transition-colors ${
                        recurrenceDays.includes(wd.value)
                          ? "bg-primary text-white"
                          : "bg-surface-hover text-ink-dim hover:bg-surface-border"
                      }`}
                    >
                      {wd.label}
                    </button>
                  ))}
                </div>
                {errors.recurrenceDays && (
                  <p className="text-xs text-danger mt-1.5">{errors.recurrenceDays.message}</p>
                )}
              </div>

              <Field label="ДАТА ОКОНЧАНИЯ" error={errors.recurrenceEndDate?.message}>
                <input type="date" className="input-base" {...register("recurrenceEndDate")} />
              </Field>
            </div>
          )}
        </div>

        <button type="submit" disabled={isSubmitting || createMut.isPending} className="btn-primary w-full mt-2">
          <Save className="inline-block h-5 w-5 mr-1.5" />
          {createMut.isPending ? "Сохранение..." : isRecurring ? "Создать серию тренировок" : "Создать тренировку"}
        </button>
      </form>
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
