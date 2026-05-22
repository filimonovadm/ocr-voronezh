import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Flame, Gift, Newspaper } from "lucide-react";
import { newsApi } from "@/api/endpoints";
import { formatDate } from "@/lib/utils";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";

export function NewsDetailPage() {
  const { id = "" } = useParams();
  const { data: item, isLoading } = useQuery({
    queryKey: ["news", id],
    queryFn: () => newsApi.getById(id),
    enabled: !!id,
  });

  if (isLoading) {
    return (
      <div className="page-pad space-y-3">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-full" />
      </div>
    );
  }

  if (!item) {
    return (
      <div className="page-pad">
        <PageHeader title="Новость" />
        <div className="card-surface p-6 text-center text-ink-dim">Новость не найдена</div>
      </div>
    );
  }

  const TypeIcon = item.type === "promo" ? Flame : item.type === "offer" ? Gift : Newspaper;

  return (
    <div className="page-pad">
      <PageHeader title="Новость" />

      <div className="relative overflow-hidden card-surface p-6 mb-4 animate-fade-up">
        <div
          aria-hidden
          className="absolute -top-20 -right-16 h-56 w-56 rounded-full blur-3xl opacity-40 bg-gradient-primary"
        />
        <div className="relative">
          <div className="flex items-center gap-2 mb-3">
            <div className="h-10 w-10 rounded-xl bg-primary/15 flex items-center justify-center">
              <TypeIcon className="h-5 w-5 text-primary" />
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-[0.2em] text-primary font-bold">
                {item.type === "promo" ? "ПРОМО" : item.type === "offer" ? "АКЦИЯ" : "НОВОСТЬ"}
              </div>
              <div className="text-[10px] uppercase tracking-wider text-ink-muted mt-0.5">
                {formatDate(item.publishedAt)}
              </div>
            </div>
          </div>
          <h2 className="h-display text-2xl text-ink leading-tight mb-1">{item.title}</h2>
        </div>
      </div>

      <div className="card-surface p-5 animate-fade-up" style={{ animationDelay: "60ms" }}>
        <p className="text-sm text-ink-dim leading-relaxed whitespace-pre-line">{item.body}</p>
      </div>
    </div>
  );
}
