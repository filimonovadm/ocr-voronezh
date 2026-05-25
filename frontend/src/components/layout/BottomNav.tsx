import { Calendar, Newspaper, User as UserIcon, Users, CheckSquare, Shield } from "lucide-react";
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

  if (isAdminPath) {
    return (
      <nav className="sticky bottom-0 left-0 right-0 z-40 bg-bg/90 backdrop-blur-xl border-t border-surface-border md:hidden">
        <div className="grid grid-cols-4 gap-1 px-2 pt-2 bottom-nav-safe">
          <AdminTab to="/admin" label="Дашборд" />
          <AdminTab to="/trainer-area/sessions/new" label="Тренировка" />
          <AdminTab to="/admin/trainers/new" label="Тренер" />
          <AdminTab to="/admin/news/new" label="Новость" />
        </div>
      </nav>
    );
  }

  return (
    <nav className="sticky bottom-0 left-0 right-0 z-40 bg-bg/90 backdrop-blur-xl border-t border-surface-border md:hidden">
      <div className="grid grid-cols-5 gap-0 px-1 pt-2 bottom-nav-safe">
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
      {user?.role === "admin" && (
        <NavLink
          to="/admin"
          className="absolute -top-12 right-3 h-10 px-3 rounded-full bg-gradient-primary text-white text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 shadow-glow"
        >
          <Shield className="h-3.5 w-3.5" />
          Админ
        </NavLink>
      )}
    </nav>
  );
}

function AdminTab({ to, label }: { to: string; label: string }) {
  return (
    <NavLink
      to={to}
      end={to === "/admin"}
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
