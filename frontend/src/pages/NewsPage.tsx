import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Flame, Gift, Newspaper, Plus } from "lucide-react";
import { newsApi } from "@/api/endpoints";
import { useCityStore } from "@/store/city";
import { useIsTrainerOrAdmin } from "@/store/auth";
import type { NewsItem, NewsType } from "@/types";
import { cn, formatDate, stripMarkdown } from "@/lib/utils";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";

const TYPE_TABS: Array<{ value: NewsType | "all"; label: string }> = [
  { value: "all", label: "Все" },
  { value: "news", label: "Новости" },
  { value: "promo", label: "Промо" },
  { value: "offer", label: "Акции" },
];

export function NewsPage() {
  const { cityId } = useCityStore();
  const [type, setType] = useState<NewsType | "all">("all");
  const isTrainerOrAdmin = useIsTrainerOrAdmin();

  const filters = useMemo(
    () => ({
      type,
      cityId: cityId === "all" ? undefined : cityId,
    }),
    [type, cityId],
  );

  const { data: items = [], isLoading } = useQuery({
    queryKey: ["news", filters],
    queryFn: () => newsApi.list(filters),
  });

  return (
    <div className="page-pad">
      <div className="mb-4 animate-fade-up flex items-start justify-between">
        <div>
          <div className="section-label mb-1">Соревнования</div>
          <h1 className="h-display text-display-md text-ink leading-[0.95]">
            ГОНКА <span className="text-primary">ТИТАНОВ</span>
          </h1>
        </div>
        {isTrainerOrAdmin && (
          <Link
            to="/news/new"
            className="mt-1 flex items-center gap-1.5 btn-primary px-3 py-2 text-xs font-semibold"
          >
            <Plus className="h-4 w-4" />
            Добавить
          </Link>
        )}
      </div>

      <div className="flex gap-1.5 overflow-x-auto hide-scrollbar -mx-4 px-4 pb-2 mb-4">
        {TYPE_TABS.map((c) => (
          <button
            key={c.value}
            onClick={() => setType(c.value)}
            className={cn("chip", type === c.value && "chip-active")}
          >
            {c.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="space-y-3">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : items.length === 0 ? (
        <EmptyState icon={Newspaper} title="Пока тишина" description="Скоро здесь появятся новости." />
      ) : (
        <div className="space-y-3">
          {items.map((n, i) => (
            <NewsCard key={n.id} item={n} delay={i * 40} />
          ))}
        </div>
      )}
    </div>
  );
}

function NewsCard({ item, delay }: { item: NewsItem; delay: number }) {
  const TypeIcon =
    item.type === "promo" ? Flame : item.type === "offer" ? Gift : Newspaper;

  const tone =
    item.type === "promo"
      ? "from-primary/30 via-primary/5"
      : item.type === "offer"
        ? "from-success/30 via-success/5"
        : "from-info/30 via-info/5";

  const iconBg =
    item.type === "promo"
      ? "bg-primary/20 text-primary"
      : item.type === "offer"
        ? "bg-success/20 text-success"
        : "bg-info/20 text-info";

  return (
    <Link
      to={`/news/${item.id}`}
      className="relative overflow-hidden card-surface block p-4 hover:border-primary/30 transition group animate-fade-up"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div
        aria-hidden
        className={cn(
          "absolute -top-16 -right-16 h-40 w-40 rounded-full blur-3xl opacity-40 bg-gradient-to-br to-transparent",
          tone,
        )}
      />
      <div className="relative flex items-start gap-3">
        <div className={cn("h-12 w-12 rounded-xl flex items-center justify-center shrink-0", iconBg)}>
          <TypeIcon className="h-5 w-5" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span
              className={cn(
                "badge",
                item.type === "promo"
                  ? "bg-primary/15 text-primary border border-primary/40"
                  : item.type === "offer"
                    ? "bg-success/15 text-success border border-success/40"
                    : "bg-info/15 text-info border border-info/40",
              )}
            >
              {item.type === "promo" ? "ПРОМО" : item.type === "offer" ? "АКЦИЯ" : "НОВОСТЬ"}
            </span>
            <span className="text-[10px] uppercase tracking-wider text-ink-muted">{formatDate(item.publishedAt)}</span>
          </div>
          <h3 className="font-bold text-ink leading-tight mb-1 group-hover:text-primary transition line-clamp-2">
            {item.title}
          </h3>
          <p className="text-xs text-ink-dim line-clamp-2 leading-relaxed">{stripMarkdown(item.body)}</p>
        </div>
        {item.imageUrl && (
          <img
            src={item.imageUrl}
            alt=""
            loading="lazy"
            className="h-16 w-16 rounded-xl object-cover shrink-0"
          />
        )}
      </div>
    </Link>
  );
}
