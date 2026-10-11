import { AlertTriangle } from "lucide-react";
import { useEffect, useState } from "react";

const USE_MOCK = (import.meta.env.VITE_USE_MOCK || "true") !== "false";
const POLL_MS = 60_000;
const TIMEOUT_MS = 10_000;

/** VITE_API_URL ends with "/api"; health lives at the API origin root. */
function healthUrl(): string {
  const base = import.meta.env.VITE_API_URL || "/api";
  return new URL("/health", new URL(base, window.location.origin)).toString();
}

/**
 * Shown while the backend health check fails (e.g. Yandex Cloud outage).
 * Hides itself once the backend responds again — no redeploy needed.
 */
export function OutageBanner() {
  const [down, setDown] = useState(false);

  useEffect(() => {
    if (USE_MOCK) return;
    let cancelled = false;

    async function check() {
      try {
        const res = await fetch(healthUrl(), {
          cache: "no-store",
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!cancelled) setDown(!res.ok);
      } catch {
        if (!cancelled) setDown(true);
      }
    }

    check();
    const id = window.setInterval(check, POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  if (!down) return null;

  return (
    <div role="alert" className="border-t border-amber-500/30 bg-amber-500/10">
      <div className="mx-auto w-full max-w-[1440px] flex items-start gap-2.5 px-4 md:px-8 py-2.5 text-sm text-amber-200">
        <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-amber-400" />
        <p>
          Из-за масштабной аварии в дата-центрах Yandex Cloud расписание, запись на тренировки
          и вход временно недоступны. Ждём восстановления платформы — сайт заработает
          автоматически.
        </p>
      </div>
    </div>
  );
}
