import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useNavigate, useLocation } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { RefreshCw, Save } from "lucide-react";
import { citiesApi, newsApi } from "@/api/endpoints";
import { PageHeader } from "@/components/ui/PageHeader";

const schema = z.object({
  title: z.string().min(3),
  body: z.string().min(5),
  type: z.enum(["news", "promo", "offer"]),
  cityId: z.string().optional(),
});
type Form = z.infer<typeof schema>;

export function CreateNewsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const backTo = location.pathname.startsWith("/admin") ? "/admin" : "/news";
  const queryClient = useQueryClient();
  const { data: cities = [] } = useQuery({ queryKey: ["cities"], queryFn: citiesApi.list });
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { title: "", body: "", type: "news", cityId: "" },
  });

  const createMut = useMutation({
    mutationFn: (v: Form) =>
      newsApi.create({
        title: v.title,
        body: v.body,
        type: v.type,
        cityId: v.cityId || undefined,
      }),
    onSuccess: () => {
      toast.success("Опубликовано");
      queryClient.invalidateQueries({ queryKey: ["news"] });
      navigate(backTo);
    },
  });

  const syncMut = useMutation({
    mutationFn: () => newsApi.syncTelegram(),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["news"] });
      if (data.message) {
        toast(data.message);
      } else if (data.synced === 0) {
        toast("Новых постов не найдено");
      } else {
        toast.success(`Синхронизировано: ${data.synced} из ${data.total} постов`);
      }
    },
    onError: (e: Error) => {
      toast.error(e.message || "Ошибка синхронизации");
    },
  });

  return (
    <div className="page-pad">
      <PageHeader title="Новая новость" backTo={backTo} />

      <button
        type="button"
        onClick={() => syncMut.mutate()}
        disabled={syncMut.isPending}
        className="btn-ghost w-full mb-4 flex items-center justify-center gap-2"
      >
        <RefreshCw className={`h-4 w-4 ${syncMut.isPending ? "animate-spin" : ""}`} />
        {syncMut.isPending ? "Синхронизация..." : "Синхронизировать из Telegram"}
      </button>

      <form onSubmit={handleSubmit((v) => createMut.mutate(v))} className="space-y-3 animate-fade-up">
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

        <button type="submit" disabled={isSubmitting || createMut.isPending} className="btn-primary w-full mt-2">
          <Save className="inline-block h-5 w-5 mr-1.5" />
          {createMut.isPending ? "Публикация..." : "Опубликовать"}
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
