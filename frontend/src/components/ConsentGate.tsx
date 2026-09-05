import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertTriangle, LogIn, ShieldCheck } from "lucide-react";
import { consentsApi } from "@/api/endpoints";
import { Checkbox } from "@/components/ui/Checkbox";
import { currentVersionOf, getLegalMeta, legalPath, type ConsentCode } from "@/legal";
import { isConsentCode } from "@/legal/consents";
import { useAuthStore } from "@/store/auth";
import ocrCatLogo from "@/assets/ocr-cat-logo.jpg";

interface PendingConsent {
  code: ConsentCode;
  subjectKey: string;
}

const consentKey = (code: string, subjectKey: string) => `${code}|${subjectKey}`;

export function ConsentGate() {
  const requirements = useAuthStore((s) => s.user?.consents_required);
  const refreshMe = useAuthStore((s) => s.refreshMe);
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();

  const [accepted, setAccepted] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { pending, unsupportedCodes } = useMemo(() => {
    const supported: PendingConsent[] = [];
    const unsupported: string[] = [];
    for (const item of requirements ?? []) {
      if (isConsentCode(item.code)) supported.push({ code: item.code, subjectKey: item.subject_key });
      else unsupported.push(item.code);
    }
    return { pending: supported, unsupportedCodes: unsupported };
  }, [requirements]);

  const allAccepted =
    pending.length > 0 && pending.every((p) => accepted[consentKey(p.code, p.subjectKey)]);
  const canSubmit = allAccepted && unsupportedCodes.length === 0 && !submitting;

  function handleLogout() {
    logout();
    navigate("/schedule", { replace: true });
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      for (const item of pending) {
        await consentsApi.set({
          code: item.code,
          subject_key: item.subjectKey,
          action: "grant",
          version: currentVersionOf(item.code),
        });
      }
      await refreshMe();
    } catch (err) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      setError(
        status === 409
          ? "Документы обновились. Перезагрузите страницу и подтвердите актуальную редакцию."
          : "Не удалось сохранить согласие. Проверьте связь и попробуйте ещё раз.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mobile-shell flex flex-col">
      <header className="safe-top sticky top-0 z-40 border-b border-surface-border bg-bg/80 backdrop-blur-xl">
        <div className="mx-auto flex h-14 w-full max-w-[1440px] items-center gap-3 px-4 md:h-16 md:px-8">
          <img src={ocrCatLogo} alt="OCR Voronezh" className="h-12 w-auto rounded-lg object-contain md:h-14" />
          <button
            type="button"
            onClick={handleLogout}
            className="ml-auto flex h-10 shrink-0 items-center gap-2 rounded-full border border-surface-border bg-surface-raised px-4 text-sm font-bold uppercase tracking-wider text-ink-dim transition hover:bg-surface-hover hover:text-ink"
          >
            <LogIn className="h-4 w-4 rotate-180" />
            Выйти
          </button>
        </div>
      </header>

      <main className="page-pad mx-auto w-full max-w-md flex-1">
        <div className="mb-5 animate-fade-up">
          <div className="section-label mb-1">Требуется подтверждение</div>
          <h1 className="h-display text-display-md leading-[0.95] text-ink">
            СОГЛА<span className="text-primary">СИ</span>Е
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-dim">
            Мы не можем обрабатывать ваши персональные данные без согласия. Подтвердите его, чтобы
            вернуться к расписанию и записям.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="animate-fade-up" style={{ animationDelay: "80ms" }}>
          <fieldset
            disabled={submitting}
            className="rounded-xl2 border border-surface-border bg-surface-raised/60 p-4"
          >
            <legend className="section-label px-1.5">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                Обязательно
              </span>
            </legend>

            <div className="space-y-3.5">
              {pending.map((item) => {
                const meta = getLegalMeta(item.code);
                return (
                  <Checkbox
                    key={consentKey(item.code, item.subjectKey)}
                    checked={accepted[consentKey(item.code, item.subjectKey)] ?? false}
                    onChange={(e) =>
                      setAccepted((prev) => ({
                        ...prev,
                        [consentKey(item.code, item.subjectKey)]: e.target.checked,
                      }))
                    }
                    labelClassName="text-[13px] text-ink"
                    description={meta.linkHint}
                    label={
                      <>
                        Даю{" "}
                        <Link
                          to={legalPath(item.code)}
                          className="text-primary underline underline-offset-2 hover:brightness-110"
                        >
                          {meta.linkTitle.toLowerCase()}
                        </Link>
                        .
                      </>
                    }
                  />
                );
              })}
            </div>
          </fieldset>

          {unsupportedCodes.length > 0 && (
            <div className="card-surface mt-3 flex items-start gap-3 border-warning/40 bg-warning/10 p-4">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
              <p className="min-w-0 text-xs leading-relaxed text-ink-dim">
                <span className="font-bold text-warning">Приложение устарело.</span> Обновите
                страницу — появились документы, которых нет в этой версии сайта.
              </p>
            </div>
          )}

          {error && (
            <p role="alert" className="mt-3 text-xs font-semibold text-danger">
              {error}
            </p>
          )}

          <button type="submit" disabled={!canSubmit} className="btn-primary mt-4 w-full">
            {submitting ? "Сохраняем..." : "Подтвердить и продолжить"}
          </button>

          <p className="mt-3 text-center text-[11px] leading-relaxed text-ink-muted">
            Согласие можно отозвать в профиле или письмом Оператору — порядок описан в документе.
          </p>
        </form>
      </main>
    </div>
  );
}
