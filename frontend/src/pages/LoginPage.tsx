import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Flame, Mail, Lock, ArrowRight } from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { useAuthStore } from "@/store/auth";

const schema = z.object({
  email: z.string().email("Введите корректный email"),
  password: z.string().min(4, "Минимум 4 символа"),
});
type LoginForm = z.infer<typeof schema>;

export function LoginPage() {
  const navigate = useNavigate();
  const login = useAuthStore((s) => s.login);
  const [showPw, setShowPw] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
  });

  async function onSubmit(values: LoginForm) {
    try {
      const user = await login(values.email, values.password);
      toast.success(`Добро пожаловать, ${user.firstName}!`);
      navigate("/schedule", { replace: true });
    } catch {
      toast.error("Не удалось войти. Проверьте email и пароль.");
    }
  }

  return (
    <div className="flex flex-col max-w-md mx-auto w-full px-6 py-8">
      <div className="flex flex-col">
        <div className="mb-7 animate-fade-up">
          <div className="inline-flex items-center gap-1.5 mb-3 px-3 py-1 rounded-full bg-primary/15 border border-primary/30">
            <Flame className="h-3.5 w-3.5 text-primary" />
            <span className="text-[10px] uppercase tracking-[0.2em] text-primary font-bold">Готовься к гонке</span>
          </div>
          <h1 className="h-display text-display-md text-ink mb-2 leading-[0.95]">
            ВОЙДИ
            <br />
            В <span className="text-primary">ЛИГУ</span>
          </h1>
          <p className="text-ink-dim text-sm">
            Расписание тренировок, запись и QR на вход — всё в одном месте.
          </p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-3 animate-fade-up">
          <div>
            <label className="section-label mb-1.5 block">EMAIL</label>
            <div className="relative">
              <Mail className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" />
              <input
                type="email"
                placeholder="warrior@hero.ru"
                autoComplete="email"
                className="input-base pl-11"
                {...register("email")}
              />
            </div>
            {errors.email && <p className="text-xs text-danger mt-1.5">{errors.email.message}</p>}
          </div>

          <div>
            <label className="section-label mb-1.5 block">ПАРОЛЬ</label>
            <div className="relative">
              <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" />
              <input
                type={showPw ? "text" : "password"}
                placeholder="••••••••"
                autoComplete="current-password"
                className="input-base pl-11 pr-11"
                {...register("password")}
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 h-8 w-8 flex items-center justify-center text-ink-muted hover:text-ink"
              >
                {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {errors.password && <p className="text-xs text-danger mt-1.5">{errors.password.message}</p>}
          </div>

          <button type="submit" disabled={isSubmitting} className="btn-primary w-full mt-2">
            <span className="flex items-center justify-center gap-2">
              {isSubmitting ? "Вход..." : "Войти"}
              <ArrowRight className="h-5 w-5" />
            </span>
          </button>

          <div className="relative flex items-center gap-3 py-1">
            <div className="flex-1 h-px bg-surface-border" />
            <span className="text-[11px] uppercase tracking-wider text-ink-muted">или</span>
            <div className="flex-1 h-px bg-surface-border" />
          </div>

          <a
            href={`${import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, '') || ''}/api/auth/google`}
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

          <a
            href={`${import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, '') || ''}/api/auth/yandex`}
            className="flex items-center justify-center gap-3 w-full h-12 rounded-2xl border border-surface-border bg-surface-raised hover:bg-surface-hover transition font-semibold text-sm text-ink"
          >
            <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24">
              <rect width="24" height="24" rx="4" fill="#FC3F1D"/>
              <path fill="#FFFFFF" d="M15 4H10.5C7.5 4 5.5 6 5.5 8.5C5.5 10.5 6.5 12 8.5 12.5L5 20H8L11 13H13V20H15V4Z"/>
            </svg>
            Войти с Яндекс ID
          </a>

          <div className="text-center pt-1">
            <Link to="/register" className="text-sm text-ink-dim hover:text-ink">
              Ещё нет аккаунта? <span className="text-primary font-semibold">Зарегистрироваться</span>
            </Link>
          </div>
        </form>

        <div className="mt-auto pt-8 text-center">
          <div className="text-[10px] uppercase tracking-[0.2em] text-ink-muted mb-2">DEMO ДОСТУП</div>
          <div className="text-xs text-ink-dim space-y-0.5">
            <div>Пользователь: <span className="text-ink font-mono">user@example.com / password123</span></div>
            <div>Тренер: <span className="text-ink font-mono">trainer@heroleague.ru / password123</span></div>
            <div>Админ: <span className="text-ink font-mono">admin@heroleague.ru / password123</span></div>
          </div>
        </div>
      </div>
    </div>
  );
}
