import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Users, Search } from "lucide-react";
import { trainersApi } from "@/api/endpoints";
import { useCityStore } from "@/store/city";
import type { SessionType } from "@/types";
import { SESSION_TYPE_LABEL, cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/Avatar";
import { StarRating } from "@/components/ui/StarRating";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";

const SPEC_CHIPS: Array<{ value: SessionType | "all"; label: string }> = [
  { value: "all", label: "Все" },
  { value: "running", label: "Бег" },
  { value: "functional", label: "Функционал" },
  { value: "ocr", label: "OCR" },
  { value: "strength", label: "Сила" },
  { value: "yoga", label: "Йога" },
  { value: "trail", label: "Трейл" },
];

export function TrainersPage() {
  const { cityId } = useCityStore();
  const [spec, setSpec] = useState<SessionType | "all">("all");
  const [search, setSearch] = useState("");

  const params = useMemo(
    () => ({
      cityId: cityId === "all" ? undefined : cityId,
      specialization: spec === "all" ? undefined : spec,
    }),
    [cityId, spec],
  );

  const { data: trainers = [], isLoading } = useQuery({
    queryKey: ["trainers", params],
    queryFn: () => trainersApi.list(params),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return trainers;
    return trainers.filter((t) =>
      `${t.firstName} ${t.lastName}`.toLowerCase().includes(q),
    );
  }, [trainers, search]);

  return (
    <div className="page-pad">
      <div className="mb-4 animate-fade-up">
        <div className="section-label mb-1">Команда клуба</div>
        <h1 className="h-display text-display-md text-ink leading-[0.95]">
          ТРЕ<span className="text-primary">НЕ</span>РЫ
        </h1>
      </div>

      <div className="relative mb-3 animate-fade-up">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Поиск по имени..."
          className="input-base pl-11"
        />
      </div>

      <div className="flex gap-1.5 overflow-x-auto hide-scrollbar -mx-4 px-4 pb-2 mb-4">
        {SPEC_CHIPS.map((c) => (
          <button
            key={c.value}
            onClick={() => setSpec(c.value)}
            className={cn("chip", spec === c.value && "chip-active")}
          >
            {c.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Тренеры не найдены"
          description="Попробуй сменить город или специализацию."
        />
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {filtered.map((t, i) => (
            <Link
              key={t.id}
              to={`/trainers/${t.id}`}
              className="card-surface relative overflow-hidden p-4 group hover:border-primary/40 transition animate-fade-up"
              style={{ animationDelay: `${i * 40}ms` }}
            >
              <div
                aria-hidden
                className="absolute -top-10 -right-10 h-28 w-28 rounded-full blur-2xl opacity-30 bg-gradient-primary group-hover:opacity-50 transition"
              />
              <div className="relative">
                <Avatar
                  firstName={t.firstName}
                  lastName={t.lastName}
                  size={64}
                  className="mb-3"
                />
                <div className="font-bold text-ink leading-tight">
                  {t.firstName}
                  <br />
                  {t.lastName}
                </div>
                <div className="text-[11px] text-ink-muted mt-1">{t.cityName}</div>

                <div className="flex items-center gap-1 mt-2">
                  <StarRating value={t.rating || 0} size={11} />
                  <span className="text-[10px] text-ink-dim">{(t.rating || 0).toFixed(1)}</span>
                </div>

                <div className="flex flex-wrap gap-1 mt-2">
                  {t.specializations.slice(0, 2).map((s) => (
                    <span
                      key={s}
                      className="px-2 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wider bg-surface-hover text-ink-dim border border-surface-border"
                    >
                      {SESSION_TYPE_LABEL[s]}
                    </span>
                  ))}
                  {t.specializations.length > 2 && (
                    <span className="px-2 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wider bg-primary/15 text-primary border border-primary/40">
                      +{t.specializations.length - 2}
                    </span>
                  )}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
