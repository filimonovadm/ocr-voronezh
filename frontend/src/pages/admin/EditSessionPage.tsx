import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router-dom";
import { isAxiosError } from "axios";
import toast from "react-hot-toast";
import { Save, Users } from "lucide-react";
import { sessionsApi, venuesApi } from "@/api/endpoints";
import { SESSION_TYPE_LABEL } from "@/lib/utils";
import type { Difficulty, SessionType, TrainingSession } from "@/types";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAuthStore } from "@/store/auth";

const schema = z.object({
  title: z.string().min(3, "Минимум 3 символа"),
  type: z.enum(["running", "functional", "ocr", "yoga", "stretching", "strength", "trail", "other"]),
  discipline: z.string().min(1, "Укажите дисциплину"),
  difficulty: z.enum(["light", "medium", "hard"]),
  venueId: z.string().min(1, "Выберите площадку"),
  startsAt: z.string().min(1, "Укажите дату и время"),
  durationMin: z.number().int().min(15).max(360),
  capacity: z.number().int().min(1).max(200),
  price: z.number().int().min(0),
  description: z.string().optional(),
});

type Form = z.infer<typeof schema>;

function toDateTimeLocal(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function sessionToForm(session: TrainingSession): Form {
  return {
    title: session.title,
    type: session.type,
    discipline: session.discipline,
    difficulty: session.difficulty,
    venueId: session.venueId ?? "",
    startsAt: toDateTimeLocal(session.startsAt),
    durationMin: session.durationMin,
    capacity: session.capacity,
    price: session.price,
    description: session.description ?? "",
  };
}

export function EditSessionPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const backTo = user?.role === "admin" ? "/admin" : "/trainer";

  const [scope, setScope] = useState<"single" | "series">("single");

  const { data: session, isLoading } = useQuery({
    queryKey: ["session", id],
    queryFn: () => sessionsApi.getById(id),
    enabled: !!id,
  });

  const { data: venues = [] } = useQuery({ queryKey: ["venues"], queryFn: () => venuesApi.list() });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<Form>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (session) reset(sessionToForm(session));
  }, [session, reset]);

  const updateMut = useMutation({
    mutationFn: (values: Form) => {
      const initial = sessionToForm(session!);
      const payload: Record<string, unknown> = {};

      if (values.title !== initial.title) payload.title = values.title;
      if (values.type !== initial.type) payload.type = values.type;
      if (values.discipline !== initial.discipline) payload.discipline = values.discipline;
      if (values.difficulty !== initial.difficulty) payload.difficulty = values.difficulty;
      if (values.venueId !== initial.venueId) payload.venue_id = values.venueId;
      if (values.durationMin !== initial.durationMin) payload.duration_minutes = values.durationMin;
      if (values.capacity !== initial.capacity) payload.capacity = values.capacity;
      if (values.price !== initial.price) payload.price = values.price;
      if ((values.description ?? "") !== (initial.description ?? "")) {
        payload.description = values.description ?? "";
      }
      const startTimeIsPerSessionOnly = scope === "single";
      if (startTimeIsPerSessionOnly && values.startsAt !== initial.startsAt) {
        payload.start_time = new Date(values.startsAt).getTime();
      }

      if (Object.keys(payload).length === 0) {
        return Promise.reject(new Error("NO_CHANGES"));
      }
      return sessionsApi.update(id, payload, scope);
    },
    onSuccess: (res) => {
      const base = scope === "series" ? `Обновлено занятий: ${res.updated}` : "Тренировка обновлена";
      toast.success(res.promoted > 0 ? `${base}. Из листа ожидания записано: ${res.promoted}` : base);
      queryClient.invalidateQueries({ queryKey: ["session", id] });
      queryClient.invalidateQueries({ queryKey: ["sessions"] });
      queryClient.invalidateQueries({ queryKey: ["trainer-sessions"] });
      queryClient.invalidateQueries({ queryKey: ["session-participants", id] });
      navigate(-1);
    },
    onError: (err) => {
      if (err instanceof Error && err.message === "NO_CHANGES") {
        toast("Изменений нет");
        return;
      }
      if (!isAxiosError(err) || !err.response) toast.error("Не удалось сохранить");
    },
  });

  if (isLoading) {
    return (
      <div className="page-pad space-y-3">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="page-pad">
        <PageHeader title="Тренировка" subtitle="Не найдена" backTo={backTo} />
        <p className="text-sm text-ink-dim">Тренировка не найдена или была отменена.</p>
      </div>
    );
  }

  if (!session.canManage) {
    return (
      <div className="page-pad">
        <PageHeader title="Тренировка" subtitle="Нет доступа" backTo={backTo} />
        <p className="text-sm text-ink-dim">Это занятие ведёт другой тренер.</p>
      </div>
    );
  }

  const types: SessionType[] = ["running", "functional", "ocr", "yoga", "stretching", "strength", "trail", "other"];
  const diffs: Difficulty[] = ["light", "medium", "hard"];
  const waitlistCount = session.waitlistCount ?? 0;

  return (
    <div className="page-pad">
      <PageHeader title="Редактирование" subtitle={session.title} backTo={backTo} />

      <div className="card-surface p-4 mb-3 animate-fade-up">
        <div className="flex items-center gap-2 text-sm text-ink">
          <Users className="h-4 w-4 text-ink-dim" />
          <span>
            Записано {session.bookedCount} из {session.capacity}
          </span>
        </div>
        {waitlistCount > 0 && (
          <p className="text-xs text-ink-dim mt-1.5">
            В листе ожидания: {waitlistCount}. Они запишутся автоматически, если увеличить число мест.
          </p>
        )}
        <p className="text-xs text-ink-dim mt-1.5">
          Уменьшить число мест ниже {session.bookedCount} нельзя — сначала отмените записи.
        </p>
      </div>

      {session.recurrenceId && (
        <div className="card-surface p-4 mb-3 animate-fade-up">
          <div className="section-label mb-2">ПРИМЕНИТЬ К</div>
          <div className="grid grid-cols-2 gap-2">
            {(["single", "series"] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setScope(value)}
                className={`py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                  scope === value
                    ? "bg-primary text-white"
                    : "bg-surface-hover text-ink-dim hover:bg-surface-border"
                }`}
              >
                {value === "single" ? "Этой тренировке" : "Всей серии"}
              </button>
            ))}
          </div>
          {scope === "series" && (
            <p className="text-xs text-ink-dim mt-2">
              Дата и время не меняются для серии — у каждого занятия они свои.
            </p>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit((v) => updateMut.mutate(v))} className="space-y-3 animate-fade-up">
        <Field label="НАЗВАНИЕ" error={errors.title?.message}>
          <input className="input-base" {...register("title")} />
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
          <input className="input-base" {...register("discipline")} />
        </Field>

        <Field label="ПЛОЩАДКА" error={errors.venueId?.message}>
          <select className="input-base appearance-none" {...register("venueId")}>
            <option value="">Выберите</option>
            {venues.map((v) => (
              <option key={v.id} value={v.id}>{v.name}</option>
            ))}
          </select>
        </Field>

        <Field label="ДАТА И ВРЕМЯ" error={errors.startsAt?.message}>
          <input
            type="datetime-local"
            className="input-base disabled:opacity-50"
            disabled={scope === "series"}
            {...register("startsAt")}
          />
        </Field>

        <div className="grid grid-cols-3 gap-3">
          <Field label="МИНУТ" error={errors.durationMin?.message}>
            <input type="number" className="input-base" {...register("durationMin", { valueAsNumber: true })} />
          </Field>
          <Field label="МЕСТ" error={errors.capacity?.message}>
            <input type="number" className="input-base" {...register("capacity", { valueAsNumber: true })} />
          </Field>
          <Field label="ЦЕНА" error={errors.price?.message}>
            <input type="number" className="input-base" {...register("price", { valueAsNumber: true })} />
          </Field>
        </div>

        <Field label="ОПИСАНИЕ">
          <textarea rows={4} className="input-base resize-none" {...register("description")} />
        </Field>

        <button type="submit" disabled={isSubmitting || updateMut.isPending} className="btn-primary w-full mt-2">
          <Save className="inline-block h-5 w-5 mr-1.5" />
          {updateMut.isPending ? "Сохранение..." : scope === "series" ? "Сохранить для серии" : "Сохранить"}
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
