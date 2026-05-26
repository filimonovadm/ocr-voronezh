import { useQuery } from "@tanstack/react-query";
import { ChevronDown, MapPin } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { citiesApi } from "@/api/endpoints";
import { useCityStore } from "@/store/city";
import { cn } from "@/lib/utils";

export function CitySelector() {
  const { cityId, cityName, setCity } = useCityStore();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const { data: cities = [] } = useQuery({
    queryKey: ["cities"],
    queryFn: citiesApi.list,
    staleTime: Infinity,
  });

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const current =
    cityId === "all"
      ? "Все города"
      : cities.find((c) => c.id === cityId)?.name ?? cityName ?? "Воронеж";

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 px-3 py-2 rounded-full bg-surface-raised border border-surface-border hover:bg-surface-hover text-sm transition"
      >
        <MapPin className="h-3.5 w-3.5 text-primary" />
        <span className="font-semibold text-ink max-w-[110px] truncate">{current}</span>
        <ChevronDown className={cn("h-3.5 w-3.5 text-ink-dim transition", open && "rotate-180")} />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-56 rounded-2xl bg-surface-card border border-surface-border shadow-card z-50 animate-scale-in overflow-hidden">
          <button
            onClick={() => {
              setCity("all");
              setOpen(false);
            }}
            className={cn(
              "w-full text-left px-4 py-3 text-sm hover:bg-surface-hover transition flex items-center justify-between",
              cityId === "all" && "text-primary",
            )}
          >
            <span>Все города</span>
            {cityId === "all" && <span className="h-1.5 w-1.5 rounded-full bg-primary" />}
          </button>
          <div className="divider" />
          {cities.map((c) => (
            <button
              key={c.id}
              onClick={() => {
                setCity(c.id, c.name);
                setOpen(false);
              }}
              className={cn(
                "w-full text-left px-4 py-3 text-sm hover:bg-surface-hover transition flex items-center justify-between",
                cityId === c.id && "text-primary",
              )}
            >
              <span>{c.name}</span>
              {cityId === c.id && <span className="h-1.5 w-1.5 rounded-full bg-primary" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
