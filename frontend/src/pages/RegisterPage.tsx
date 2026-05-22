import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Mail, Lock, User as UserIcon, MapPin } from "lucide-react";
import toast from "react-hot-toast";
import { useAuthStore } from "@/store/auth";
import { citiesApi } from "@/api/endpoints";
import { AuthShell } from "@/components/layout/AuthShell";

const schema = z.object({
  firstName: z.string().min(1, "Введите имя"),
  lastName: z.string().optional(),
  email: z.string().email("Введите корректный email"),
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
    defaultValues: { firstName: "", lastName: "", email: "", cityId: "", password: "" },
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
          <div>
            <label className="section-label mb-1.5 block">ИМЯ</label>
            <div className="relative">
              <UserIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" />
              <input className="input-base pl-10" placeholder="Иван Воин" {...reg("firstName")} />
            </div>
            {errors.firstName && <p className="text-xs text-danger mt-1.5">{errors.firstName.message}</p>}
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

          <div className="relative flex items-center gap-3 py-1">
            <div className="flex-1 h-px bg-surface-border" />
            <span className="text-[11px] uppercase tracking-wider text-ink-muted">или</span>
            <div className="flex-1 h-px bg-surface-border" />
          </div>

          <a
            href={`${import.meta.env.VITE_API_URL?.replace('/api', '') || ''}/api/auth/google`}
            className="flex items-center justify-center gap-3 w-full h-12 rounded-2xl border border-surface-border bg-surface-raised hover:bg-surface-hover transition font-semibold text-sm text-ink"
          >
            <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
            </svg>
            Войти через Google
          </a>

          <div className="text-center pt-1">
            <Link to="/login" className="text-sm text-ink-dim hover:text-ink">
              Уже есть аккаунт? <span className="text-primary font-semibold">Войти</span>
            </Link>
          </div>
        </form>
      </div>
    </AuthShell>
  );
}
