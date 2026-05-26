import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { Save } from "lucide-react";
import { citiesApi, sessionsApi, trainersApi, venuesApi } from "@/api/endpoints";
import { SESSION_TYPE_LABEL } from "@/lib/utils";
import type { Difficulty, SessionType } from "@/types";
import { PageHeader } from "@/components/ui/PageHeader";
import { useAuthStore } from "@/store/auth";

const schema = z.object({
  title: z.string().min(3, "Минимум 3 символа"),
  type: z.enum(["running", "functional", "ocr", "yoga", "stretching", "strength", "trail", "other"]),
  discipline: z.string().min(1, "Укажите дисциплину"),
  difficulty: z.enum(["light", "medium", "hard"]),
  trainerId: z.string().min(1, "Выберите тренера"),
  venueId: z.string().min(1, "Выберите площадку"),
  cityId: z.string().min(1, "Выберите город"),
  startsAt: z.string().min(1, "Укажите дату и время"),
  durationMin: z.number().int().min(15).max(360),
  capacity: z.number().int().min(1).max(200),
  price: z.number().int().min(0),
  description: z.string().optional(),
});
type Form = z.infer<typeof schema>;

export function CreateSessionPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const isAdmin = user?.role === "admin";
  const backTo = isAdmin ? "/admin" : "/trainer";
  const { data: cities = [] } = useQuery({ queryKey: ["cities"], queryFn: citiesApi.list });
  const { data: venues = [] } = useQuery({ queryKey: ["venues"], queryFn: () => venuesApi.list() });
  const { data: trainers = [] } = useQuery({ queryKey: ["trainers-all"], queryFn: () => trainersApi.list() });

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: "",
      type: "functional",
      discipline: "",
      difficulty: "medium",
      trainerId: "",
      venueId: "",
      cityId: "msk",
      startsAt: "",
      durationMin: 60,
      capacity: 15,
      price: 1000,
      description: "",
    },
  });

  const createMut = useMutation({
    mutationFn: (values: Form) =>
      sessionsApi.create({
        type: values.type,
        discipline: values.discipline,
        difficulty: values.difficulty,
        title: values.title,
        description: values.description,
        trainer_id: values.trainerId,
        venue_id: values.venueId,
        city: cities.find((c) => c.id === values.cityId)?.name ?? values.cityId,
        start_time: new Date(values.startsAt).getTime(),
        duration_minutes: values.durationMin,
        capacity: values.capacity,
        price: values.price,
      }),
    onSuccess: () => {
      toast.success("Тренировка создана");
      queryClient.invalidateQueries({ queryKey: ["sessions"] });
      navigate(backTo);
    },
    onError: () => toast.error("Не удалось создать"),
  });

  const types: SessionType[] = ["running", "functional", "ocr", "yoga", "stretching", "strength", "trail", "other"];
  const diffs: Difficulty[] = ["light", "medium", "hard"];

  return (
    <div className="page-pad">
      <PageHeader title="Новая тренировка" subtitle="Создание расписания" backTo={backTo} />

      <form onSubmit={handleSubmit((v) => createMut.mutate(v))} className="space-y-3 animate-fade-up">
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

        <Field label="ТРЕНЕР" error={errors.trainerId?.message}>
          <select className="input-base appearance-none" {...register("trainerId")}>
            <option value="">Выберите тренера</option>
            {trainers.map((t) => (
              <option key={t.id} value={t.id}>{t.firstName} {t.lastName}</option>
            ))}
          </select>
        </Field>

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

        <button type="submit" disabled={isSubmitting || createMut.isPending} className="btn-primary w-full mt-2">
          <Save className="inline-block h-5 w-5 mr-1.5" />
          {createMut.isPending ? "Сохранение..." : "Создать тренировку"}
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
