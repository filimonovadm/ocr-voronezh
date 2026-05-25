import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Save } from "lucide-react";
import { adminApi, citiesApi, trainersApi } from "@/api/endpoints";
import { SESSION_TYPE_LABEL, cn } from "@/lib/utils";
import type { SessionType } from "@/types";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";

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

const schema = z.object({
  firstName: z.string().min(2),
  lastName: z.string().min(2),
  cityId: z.string().min(1),
  bio: z.string().optional(),
  titles: z.string().optional(),
  specializations: z.array(z.string()).min(1, "Выберите хотя бы одну"),
});
type Form = z.infer<typeof schema>;

export function EditTrainerPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: trainer, isLoading } = useQuery({
    queryKey: ["trainer", id],
    queryFn: () => trainersApi.getById(id!),
    enabled: !!id,
  });

  const { data: cities = [] } = useQuery({ queryKey: ["cities"], queryFn: citiesApi.list });

  const { register, handleSubmit, watch, setValue, reset, formState: { errors, isSubmitting } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: {
      firstName: "",
      lastName: "",
      cityId: "",
      bio: "",
      titles: "",
      specializations: [],
    },
  });

  useEffect(() => {
    if (!trainer) return;
    reset({
      firstName: trainer.firstName ?? "",
      lastName: trainer.lastName ?? "",
      cityId: cities.find((c) => c.name === trainer.cityId)?.id ?? trainer.cityId ?? "",
      bio: trainer.bio ?? "",
      titles: Array.isArray(trainer.titles) ? trainer.titles.join(", ") : "",
      specializations: trainer.specializations ?? [],
    });
  }, [trainer, cities, reset]);

  const specs = watch("specializations") || [];

  const updateMut = useMutation({
    mutationFn: (v: Form) => {
      const cityName = cities.find((c) => c.id === v.cityId)?.name ?? v.cityId;
      return adminApi.updateTrainer(id!, {
        name: `${v.firstName} ${v.lastName}`.trim(),
        city: cityName,
        bio: v.bio,
        specializations: v.specializations,
        titles: v.titles ? v.titles.split(",").map((s) => s.trim()).filter(Boolean) : [],
      });
    },
    onSuccess: () => {
      toast.success("Тренер обновлён");
      queryClient.invalidateQueries({ queryKey: ["admin-trainers"] });
      queryClient.invalidateQueries({ queryKey: ["trainers"] });
      queryClient.invalidateQueries({ queryKey: ["trainer", id] });
      navigate("/admin/trainers");
    },
    onError: () => toast.error("Не удалось обновить тренера"),
  });

  if (isLoading) {
    return (
      <div className="page-pad space-y-3">
        <Skeleton className="h-12" />
        <Skeleton className="h-12" />
        <Skeleton className="h-12" />
        <Skeleton className="h-32" />
      </div>
    );
  }

  return (
    <div className="page-pad">
      <PageHeader title="Редактировать тренера" backTo="/admin/trainers" />

      <form onSubmit={handleSubmit((v) => updateMut.mutate(v))} className="space-y-3 animate-fade-up">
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
          <textarea rows={4} className="input-base resize-none" placeholder="Расскажите о тренере..." {...register("bio")} />
        </Field>

        <Field label="СПЕЦИАЛИЗАЦИИ" error={errors.specializations?.message}>
          <div className="flex flex-wrap gap-1.5">
            {ALL_SPECS.map((s) => {
              const active = specs.includes(s);
              return (
                <button
                  type="button"
                  key={s}
                  onClick={() =>
                    setValue(
                      "specializations",
                      active ? specs.filter((x) => x !== s) : [...specs, s],
                      { shouldValidate: true },
                    )
                  }
                  className={cn("chip", active && "chip-active")}
                >
                  {SESSION_TYPE_LABEL[s]}
                </button>
              );
            })}
          </div>
        </Field>

        <button type="submit" disabled={isSubmitting || updateMut.isPending} className="btn-primary w-full mt-2">
          <Save className="inline-block h-5 w-5 mr-1.5" />
          {updateMut.isPending ? "Сохранение..." : "Сохранить изменения"}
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
