import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Flame, Gift, Newspaper, Pencil, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import { newsApi } from "@/api/endpoints";
import { formatDate } from "@/lib/utils";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { Markdown } from "@/components/ui/Markdown";
import { useAuthStore, useIsAdmin } from "@/store/auth";

export function NewsDetailPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((s) => s.user);
  const isAdmin = useIsAdmin();

  const { data: item, isLoading } = useQuery({
    queryKey: ["news", id],
    queryFn: () => newsApi.getById(id),
    enabled: !!id,
  });

  const deleteMut = useMutation({
    mutationFn: () => newsApi.remove(id),
    onSuccess: () => {
      toast.success("Новость удалена");
      queryClient.removeQueries({ queryKey: ["news", id] });
      queryClient.invalidateQueries({ queryKey: ["news"], exact: true });
      navigate("/news");
    },
    onError: (e: Error) => {
      toast.error(e.message || "Ошибка удаления");
    },
  });

  const canEdit =
    !!currentUser &&
    (isAdmin || (!!item?.authorId && item.authorId === currentUser.id));

  const handleDelete = () => {
    if (!window.confirm("Удалить эту новость?")) return;
    deleteMut.mutate();
  };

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
          <div className="flex items-start justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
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

            {canEdit && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => navigate(`/news/${id}/edit`)}
                  className="h-8 w-8 rounded-lg bg-surface-2 flex items-center justify-center text-ink-dim hover:text-primary hover:bg-primary/10 transition-colors"
                  title="Редактировать"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  onClick={handleDelete}
                  disabled={deleteMut.isPending}
                  className="h-8 w-8 rounded-lg bg-surface-2 flex items-center justify-center text-ink-dim hover:text-danger hover:bg-danger/10 transition-colors"
                  title="Удалить"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
          <h2 className="h-display text-2xl text-ink leading-tight mb-1">{item.title}</h2>
        </div>
      </div>

      {item.imageUrl && (
        <div className="overflow-hidden rounded-2xl mb-4 animate-fade-up" style={{ animationDelay: "30ms" }}>
          <img src={item.imageUrl} alt="" className="w-full object-cover" />
        </div>
      )}

      <div className="card-surface p-5 animate-fade-up" style={{ animationDelay: "60ms" }}>
        <Markdown content={item.body} />
      </div>
    </div>
  );
}
