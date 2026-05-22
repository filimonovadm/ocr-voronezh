import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Save } from "lucide-react";
import { citiesApi, trainersApi } from "@/api/endpoints";
import { SESSION_TYPE_LABEL, cn } from "@/lib/utils";
import type { SessionType } from "@/types";
import { PageHeader } from "@/components/ui/PageHeader";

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

export function CreateTrainerPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: cities = [] } = useQuery({ queryKey: ["cities"], queryFn: citiesApi.list });

  const { register, handleSubmit, watch, setValue, formState: { errors, isSubmitting } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: {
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
    mutationFn: (v: Form) =>
      trainersApi.create({
        firstName: v.firstName,
        lastName: v.lastName,
        cityId: v.cityId,
        bio: v.bio,
        titles: v.titles ? v.titles.split(",").map((s) => s.trim()).filter(Boolean) : [],
        specializations: v.specializations as SessionType[],
      }),
    onSuccess: () => {
      toast.success("Тренер добавлен");
      queryClient.invalidateQueries({ queryKey: ["trainers"] });
      navigate("/admin");
    },
  });

  return (
    <div className="page-pad">
      <PageHeader title="Новый тренер" backTo="/admin" />

      <form onSubmit={handleSubmit((v) => createMut.mutate(v))} className="space-y-3 animate-fade-up">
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
          <input className="input-base" placeholder="МС, Чемпион ОCR..." {...register("titles")} />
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

        <button type="submit" disabled={isSubmitting || createMut.isPending} className="btn-primary w-full mt-2">
          <Save className="inline-block h-5 w-5 mr-1.5" />
          {createMut.isPending ? "Сохранение..." : "Создать тренера"}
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
