import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Eye, EyeOff, Save } from "lucide-react";
import { useState } from "react";
import { adminApi, citiesApi } from "@/api/endpoints";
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
  email: z.string().email("Введите корректный email"),
  password: z.string().min(6, "Минимум 6 символов"),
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
  const [showPassword, setShowPassword] = useState(false);
  const { data: cities = [] } = useQuery({ queryKey: ["cities"], queryFn: citiesApi.list });

  const { register, handleSubmit, watch, setValue, formState: { errors, isSubmitting } } = useForm<Form>({
    resolver: zodResolver(schema),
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
  const cityId = watch("cityId");

  const createMut = useMutation({
    mutationFn: (v: Form) => {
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
    onError: (err: { response?: { data?: { error?: string } } }) => {
      const msg = err.response?.data?.error ?? "Не удалось создать тренера";
      toast.error(msg);
    },
  });

  void cityId;

  return (
    <div className="page-pad">
      <PageHeader title="Новый тренер" backTo="/admin/trainers" />

      <form onSubmit={handleSubmit((v) => createMut.mutate(v))} className="space-y-3 animate-fade-up">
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
