import { Calendar, Newspaper, User as UserIcon, Users, CheckSquare } from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/auth";

const ITEMS = [
  { to: "/schedule", label: "Расписание", icon: Calendar },
  { to: "/trainers", label: "Тренеры", icon: Users },
  { to: "/my-bookings", label: "Записи", icon: CheckSquare },
  { to: "/news", label: "Новости", icon: Newspaper },
  { to: "/profile", label: "Профиль", icon: UserIcon },
];

export function BottomNav() {
  const { user } = useAuthStore();
  const isAdminPath = useLocation().pathname.startsWith("/admin");
  const isAdmin = user?.role === "admin";
  const isTrainer = user?.role === "trainer";

  return (
    <nav className="sticky bottom-0 left-0 right-0 z-40 bg-bg/90 backdrop-blur-xl border-t border-surface-border md:hidden">
      <div className="grid grid-cols-5 gap-0 px-1 pt-2">
        {ITEMS.map((it) => (
          <NavLink
            key={it.to}
            to={it.to}
            className={({ isActive }) =>
              cn(
                "flex flex-col items-center justify-center gap-1 py-1 rounded-xl transition relative",
                isActive ? "text-primary" : "text-ink-dim hover:text-ink",
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <span className="absolute top-0 left-1/2 -translate-x-1/2 h-0.5 w-8 bg-primary rounded-full shadow-glow-sm" />
                )}
                <it.icon className={cn("h-5 w-5", isActive && "drop-shadow-[0_0_8px_rgba(255,69,0,0.6)]")} strokeWidth={isActive ? 2.5 : 2} />
                <span className="text-[9px] font-bold uppercase tracking-wider">{it.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
      {isAdmin && (
        <div className={cn("grid grid-cols-4 gap-1 px-2 pt-1 bottom-nav-safe border-t border-surface-border/50", isAdminPath ? "border-t border-primary/20" : "")}>
          <AdminTab to="/admin" label="Дашборд" />
          <AdminTab to="/trainer-area/sessions/new" label="Тренировка" />
          <AdminTab to="/admin/trainers/new" label="Тренер" />
          <AdminTab to="/admin/news/new" label="Новость" />
        </div>
      )}
      {isTrainer && (
        <div className="grid grid-cols-2 gap-1 px-2 pt-1 bottom-nav-safe border-t border-surface-border/50">
          <AdminTab to="/trainer" label="Мои тренировки" end />
          <AdminTab to="/trainer-area/sessions/new" label="Создать" />
        </div>
      )}
      {!isAdmin && !isTrainer && <div className="bottom-nav-safe" />}
    </nav>
  );
}

function AdminTab({ to, label, end }: { to: string; label: string; end?: boolean }) {
  return (
    <NavLink
      to={to}
      end={end ?? to === "/admin"}
      className={({ isActive }) =>
        cn(
          "flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl transition text-xs font-bold uppercase tracking-wider relative",
          isActive ? "text-primary" : "text-ink-dim hover:text-ink",
        )
      }
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <span className="absolute top-0 left-1/2 -translate-x-1/2 h-0.5 w-8 bg-primary rounded-full shadow-glow-sm" />
          )}
          <span className="text-[10px]">{label}</span>
        </>
      )}
    </NavLink>
  );
}
