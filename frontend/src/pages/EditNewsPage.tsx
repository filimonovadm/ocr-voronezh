import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Save } from "lucide-react";
import { citiesApi, newsApi } from "@/api/endpoints";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";

const schema = z.object({
  title: z.string().min(3),
  body: z.string().min(5),
  type: z.enum(["news", "promo", "offer"]),
  cityId: z.string().optional(),
});
type Form = z.infer<typeof schema>;

export function EditNewsPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: item, isLoading } = useQuery({
    queryKey: ["news", id],
    queryFn: () => newsApi.getById(id),
    enabled: !!id,
  });

  const { data: cities = [] } = useQuery({ queryKey: ["cities"], queryFn: citiesApi.list });

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Form>({
    resolver: zodResolver(schema),
    values: item
      ? { title: item.title, body: item.body, type: item.type, cityId: item.cityId ?? "" }
      : undefined,
  });

  const updateMut = useMutation({
    mutationFn: (v: Form) =>
      newsApi.update(id, {
        title: v.title,
        body: v.body,
        type: v.type,
        cityId: v.cityId || undefined,
      }),
    onSuccess: () => {
      toast.success("Сохранено");
      queryClient.invalidateQueries({ queryKey: ["news"] });
      navigate(`/news/${id}`);
    },
    onError: (e: Error) => {
      toast.error(e.message || "Ошибка сохранения");
    },
  });

  if (isLoading) {
    return (
      <div className="page-pad space-y-3">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (!item) {
    return (
      <div className="page-pad">
        <PageHeader title="Редактирование" backTo="/news" />
        <div className="card-surface p-6 text-center text-ink-dim">Новость не найдена</div>
      </div>
    );
  }

  return (
    <div className="page-pad">
      <PageHeader title="Редактирование" backTo={`/news/${id}`} />

      <form onSubmit={handleSubmit((v) => updateMut.mutate(v))} className="space-y-3 animate-fade-up">
        <Field label="ЗАГОЛОВОК" error={errors.title?.message}>
          <input className="input-base" placeholder="Старт сезона..." {...register("title")} />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="ТИП">
            <select className="input-base appearance-none" {...register("type")}>
              <option value="news">Новость</option>
              <option value="promo">Промо</option>
              <option value="offer">Акция</option>
            </select>
          </Field>
          <Field label="ГОРОД (опционально)">
            <select className="input-base appearance-none" {...register("cityId")}>
              <option value="">Все города</option>
              {cities.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="ТЕКСТ" error={errors.body?.message}>
          <textarea rows={8} className="input-base resize-none" placeholder="Полный текст..." {...register("body")} />
        </Field>

        <button type="submit" disabled={isSubmitting || updateMut.isPending} className="btn-primary w-full mt-2">
          <Save className="inline-block h-5 w-5 mr-1.5" />
          {updateMut.isPending ? "Сохранение..." : "Сохранить"}
        </button>
      </form>
    </div>
  );
}

function Field({
  label,
  children,
  error,
}: {
  label: string;
  children: React.ReactNode;
  error?: string;
}) {
  return (
    <div>
      <label className="section-label mb-1.5 block">{label}</label>
      {children}
      {error && <p className="text-xs text-danger mt-1.5">{error}</p>}
    </div>
  );
}
