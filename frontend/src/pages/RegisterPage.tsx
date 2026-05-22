import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Mail, Lock, User as UserIcon, Phone, MapPin } from "lucide-react";
import toast from "react-hot-toast";
import { useAuthStore } from "@/store/auth";
import { citiesApi } from "@/api/endpoints";
import { AuthShell } from "@/components/layout/AuthShell";

const schema = z.object({
  firstName: z.string().min(2, "Введите имя"),
  lastName: z.string().min(2, "Введите фамилию"),
  email: z.string().email("Введите корректный email"),
  phone: z.string().optional(),
  cityId: z.string().min(1, "Выберите город"),
  password: z.string().min(4, "Минимум 4 символа"),
});
type RegisterForm = z.infer<typeof schema>;

export function RegisterPage() {
  const navigate = useNavigate();
  const register = useAuthStore((s) => s.register);
  const { data: cities = [] } = useQuery({ queryKey: ["cities"], queryFn: citiesApi.list });
  const {
    register: reg,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterForm>({
    resolver: zodResolver(schema),
    defaultValues: { firstName: "", lastName: "", email: "", phone: "", cityId: "msk", password: "" },
  });

  async function onSubmit(values: RegisterForm) {
    try {
      await register(values);
      toast.success("Добро пожаловать в Лигу!");
      navigate("/schedule", { replace: true });
    } catch {
      toast.error("Не удалось создать аккаунт.");
    }
  }

  return (
    <AuthShell>
      <div className="flex-1 flex flex-col">
        <div className="mb-6 animate-fade-up">
          <h1 className="h-display text-display-md text-ink mb-2 leading-[0.95]">
            СТАНЬ
            <br />
            <span className="text-primary">ГЕРОЕМ</span>
          </h1>
          <p className="text-ink-dim text-sm">Создай аккаунт и получи доступ к тренировкам клуба.</p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-3 animate-fade-up">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="section-label mb-1.5 block">ИМЯ</label>
              <div className="relative">
                <UserIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" />
                <input className="input-base pl-10" placeholder="Иван" {...reg("firstName")} />
              </div>
              {errors.firstName && <p className="text-xs text-danger mt-1.5">{errors.firstName.message}</p>}
            </div>
            <div>
              <label className="section-label mb-1.5 block">ФАМИЛИЯ</label>
              <input className="input-base" placeholder="Воин" {...reg("lastName")} />
              {errors.lastName && <p className="text-xs text-danger mt-1.5">{errors.lastName.message}</p>}
            </div>
          </div>

          <div>
            <label className="section-label mb-1.5 block">EMAIL</label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" />
              <input type="email" className="input-base pl-10" placeholder="warrior@hero.ru" {...reg("email")} />
            </div>
            {errors.email && <p className="text-xs text-danger mt-1.5">{errors.email.message}</p>}
          </div>

          <div>
            <label className="section-label mb-1.5 block">ТЕЛЕФОН</label>
            <div className="relative">
              <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" />
              <input type="tel" className="input-base pl-10" placeholder="+7 (999) 123-45-67" {...reg("phone")} />
            </div>
          </div>

          <div>
            <label className="section-label mb-1.5 block">ГОРОД</label>
            <div className="relative">
              <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-primary" />
              <select className="input-base pl-10 appearance-none" {...reg("cityId")}>
                {cities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            {errors.cityId && <p className="text-xs text-danger mt-1.5">{errors.cityId.message}</p>}
          </div>

          <div>
            <label className="section-label mb-1.5 block">ПАРОЛЬ</label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" />
              <input type="password" className="input-base pl-10" placeholder="••••••••" {...reg("password")} />
            </div>
            {errors.password && <p className="text-xs text-danger mt-1.5">{errors.password.message}</p>}
          </div>

          <button type="submit" disabled={isSubmitting} className="btn-primary w-full mt-2">
            <span className="flex items-center justify-center gap-2">
              {isSubmitting ? "Создание..." : "Создать аккаунт"}
              <ArrowRight className="h-5 w-5" />
            </span>
          </button>

          <div className="text-center pt-2">
            <Link to="/login" className="text-sm text-ink-dim hover:text-ink">
              Уже есть аккаунт? <span className="text-primary font-semibold">Войти</span>
            </Link>
          </div>
        </form>
      </div>
    </AuthShell>
  );
}
