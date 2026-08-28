import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Mail, Lock, User as UserIcon, MapPin } from "lucide-react";
import toast from "react-hot-toast";
import { useAuthStore } from "@/store/auth";
import { citiesApi } from "@/api/endpoints";
import { Checkbox } from "@/components/ui/Checkbox";
import { legalPath, type LegalCode } from "@/legal";
import { registrationConsents } from "@/legal/consents";

const schema = z.object({
  firstName: z.string().min(1, "Введите имя"),
  lastName: z.string().optional(),
  email: z.string().email("Введите корректный email"),
  cityId: z.string().min(1, "Выберите город"),
  password: z.string().min(4, "Минимум 4 символа"),
  consentPd: z
    .boolean()
    .refine((v) => v, "Без этого согласия регистрация невозможна"),
  consentPhoto: z.boolean(),
  consentMarketing: z.boolean(),
});
type RegisterForm = z.infer<typeof schema>;

function LegalLink({ code, children }: { code: LegalCode; children: React.ReactNode }) {
  return (
    <a
      href={`#${legalPath(code)}`}
      target="_blank"
      rel="noopener noreferrer"
      className="text-primary underline underline-offset-2 hover:brightness-110"
    >
      {children}
    </a>
  );
}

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
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      cityId: "",
      password: "",
      consentPd: false,
      consentPhoto: false,
      consentMarketing: false,
    },
  });

  async function onSubmit(values: RegisterForm) {
    try {
      await register({
        firstName: values.firstName,
        lastName: values.lastName,
        email: values.email,
        cityId: values.cityId,
        password: values.password,
        consents: registrationConsents({
          "consent-pd": values.consentPd,
          "consent-photo": values.consentPhoto,
          "consent-marketing": values.consentMarketing,
        }),
      });
      toast.success("Добро пожаловать в Лигу!");
      navigate("/schedule", { replace: true });
    } catch {
      toast.error("Не удалось создать аккаунт.");
    }
  }

  return (
    <div className="flex flex-col max-w-md mx-auto w-full px-6 py-8">
      <div className="flex flex-col">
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

          <fieldset className="mt-5 rounded-xl2 border border-surface-border bg-surface-raised/60 p-4 space-y-3.5">
            <legend className="section-label px-1.5">Согласия</legend>

            <Checkbox
              {...reg("consentPd")}
              error={errors.consentPd?.message}
              labelClassName="text-[13px] text-ink"
              label={
                <>
                  Даю{" "}
                  <LegalLink code="consent-pd">
                    согласие на обработку моих персональных данных и персональных данных ребёнка
                  </LegalLink>{" "}
                  в соответствии с{" "}
                  <LegalLink code="privacy-policy">
                    Политикой обработки персональных данных
                  </LegalLink>
                  .
                  <span className="ml-1.5 inline-block whitespace-nowrap rounded-md bg-primary/15 px-1.5 py-px align-middle text-[10px] font-bold uppercase tracking-wider text-primary">
                    Обязательно
                  </span>
                </>
              }
            />

            <div className="h-px bg-surface-border" />

            <Checkbox
              {...reg("consentPhoto")}
              label={
                <>
                  Как законный представитель ребёнка даю{" "}
                  <LegalLink code="consent-photo">
                    согласие на обработку и распространение фотографий и видеозаписей
                  </LegalLink>{" "}
                  с изображением ребёнка, сделанных во время тренировок и спортивных мероприятий
                  Оператора, включая размещение на сайте, в социальных сетях, мессенджерах и
                  рекламных материалах Оператора.
                </>
              }
            />

            <Checkbox
              {...reg("consentMarketing")}
              label={
                <>
                  Согласен(на) получать{" "}
                  <LegalLink code="consent-marketing">
                    рекламные и информационные рассылки
                  </LegalLink>{" "}
                  Оператора о тренировках, спортивных мероприятиях, акциях и услугах.
                </>
              }
            />

            <p className="pt-0.5 text-[11px] leading-relaxed text-ink-muted">
              Два последних согласия необязательны — их можно включить или отозвать позже в профиле.
            </p>
          </fieldset>

          <button type="submit" disabled={isSubmitting} className="btn-primary w-full mt-2">
            <span className="flex items-center justify-center gap-2">
              {isSubmitting ? "Создание..." : "Создать аккаунт"}
              <ArrowRight className="h-5 w-5" />
            </span>
          </button>

          <div className="text-center pt-1">
            <Link to="/login" className="text-sm text-ink-dim hover:text-ink">
              Уже есть аккаунт? <span className="text-primary font-semibold">Войти</span>
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
