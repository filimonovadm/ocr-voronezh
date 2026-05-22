import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Flame, Mail, Lock, ArrowRight } from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { useAuthStore } from "@/store/auth";
import { AuthShell } from "@/components/layout/AuthShell";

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
    <AuthShell>
      <div className="flex-1 flex flex-col">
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

          <div className="text-center pt-2">
            <Link to="/register" className="text-sm text-ink-dim hover:text-ink">
              Ещё нет аккаунта? <span className="text-primary font-semibold">Зарегистрироваться</span>
            </Link>
          </div>
        </form>

        <div className="mt-auto pt-8 text-center">
          <div className="text-[10px] uppercase tracking-[0.2em] text-ink-muted mb-2">DEMO ДОСТУП</div>
          <div className="text-xs text-ink-dim space-y-0.5">
            <div>Пользователь: <span className="text-ink font-mono">user@hero.ru / 1234</span></div>
            <div>Админ: <span className="text-ink font-mono">admin@hero.ru / 1234</span></div>
          </div>
        </div>
      </div>
    </AuthShell>
  );
}
