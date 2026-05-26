import { Bell, Calendar, CheckSquare, LogIn, Newspaper, User, Users } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { CitySelector } from "./CitySelector";
import { useAuthStore } from "@/store/auth";
import { cn } from "@/lib/utils";

type NavItem = {
  to: string;
  label: string;
  icon?: typeof Calendar;
  end?: boolean;
};

const USER_NAV: NavItem[] = [
  { to: "/schedule", label: "Расписание", icon: Calendar },
  { to: "/trainers", label: "Тренеры", icon: Users },
  { to: "/news", label: "Новости", icon: Newspaper },
];

const ADMIN_NAV: NavItem[] = [
  { to: "/admin", label: "Дашборд", end: true },
  { to: "/trainer-area/sessions/new", label: "Тренировка" },
  { to: "/admin/trainers/new", label: "Тренер" },
  { to: "/admin/news/new", label: "Новость" },
];

function ProfileDropdown() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const initials = `${user?.firstName?.[0] ?? ""}${user?.lastName?.[0] ?? ""}`.toUpperCase();

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  function handleLogout() {
    logout();
    setOpen(false);
    navigate("/schedule");
  }

  return (
    <div ref={ref} className="relative hidden md:block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2.5 pl-1 pr-3 h-10 rounded-full bg-surface-raised border border-surface-border hover:bg-surface-hover transition shrink-0"
      >
        <div className="h-8 w-8 rounded-full bg-gradient-primary flex items-center justify-center overflow-hidden shrink-0">
          {user?.avatarUrl ? (
            <img src={user.avatarUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="text-white font-bold text-xs">{initials || <User className="h-4 w-4" />}</span>
          )}
        </div>
        <span className="text-sm font-semibold text-ink max-w-[110px] truncate">
          {user?.firstName ?? "Профиль"}
        </span>
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-52 rounded-2xl bg-surface-card border border-surface-border shadow-card z-50 animate-scale-in overflow-hidden">
          <Link
            to="/my-bookings"
            onClick={() => setOpen(false)}
            className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-surface-hover transition"
          >
            <CheckSquare className="h-4 w-4 text-ink-dim" />
            <span className="font-semibold text-ink">Записи</span>
          </Link>
          <Link
            to="/profile"
            onClick={() => setOpen(false)}
            className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-surface-hover transition"
          >
            <User className="h-4 w-4 text-ink-dim" />
            <span className="font-semibold text-ink">Профиль</span>
          </Link>
          <div className="divider" />
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-4 py-3 text-sm text-red-400 hover:bg-surface-hover transition"
          >
            <LogIn className="h-4 w-4 rotate-180" />
            <span className="font-semibold">Выйти</span>
          </button>
        </div>
      )}
    </div>
  );
}

export function TopHeader() {
  const { user, isAuthenticated } = useAuthStore();
  const isAdmin = user?.role === "admin";

  return (
    <header className="sticky top-0 z-40 bg-bg/80 backdrop-blur-xl border-b border-surface-border">
      <div className="mx-auto w-full max-w-[1440px] flex items-center gap-3 md:gap-6 px-4 md:px-8 h-14 md:h-16">
        <Link to="/schedule" className="flex items-center gap-2 group shrink-0">
          <img
            src="/hl-logo.png"
            alt="Hero League Training"
            className="h-9 md:h-10 w-auto object-contain"
            onError={(e) => {
              const target = e.currentTarget;
              target.style.display = "none";
              const fallback = target.nextElementSibling as HTMLElement | null;
              if (fallback) fallback.style.display = "flex";
            }}
          />
          <div className="relative h-9 w-9 md:h-10 md:w-10 hidden">
            <div className="absolute inset-0 bg-gradient-primary rounded-xl rotate-3 group-hover:rotate-6 transition-transform" />
            <div className="absolute inset-0 flex items-center justify-center">
              <span
                className="text-white font-black text-base md:text-lg"
                style={{ fontFamily: "Bebas Neue, sans-serif", letterSpacing: "0.02em" }}
              >
                HL
              </span>
            </div>
          </div>
          <div className="leading-none hidden md:block">
            <div className="h-display text-base md:text-lg text-ink leading-none">HERO LEAGUE</div>
            <div className="text-[9px] md:text-[10px] uppercase tracking-[0.3em] text-primary mt-0.5">
              TRAINING
            </div>
          </div>
        </Link>

        <nav className="hidden md:flex items-center gap-1 ml-4 flex-1">
          {USER_NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "relative px-3 lg:px-4 py-2 rounded-xl text-sm font-bold uppercase tracking-wider transition flex items-center gap-2",
                  isActive
                    ? "text-primary bg-primary/5"
                    : "text-ink-dim hover:text-ink hover:bg-surface-hover",
                )
              }
            >
              {({ isActive }) => (
                <>
                  {item.icon && (
                    <item.icon
                      className={cn(
                        "h-4 w-4",
                        isActive && "drop-shadow-[0_0_8px_rgba(255,69,0,0.6)]",
                      )}
                    />
                  )}
                  <span>{item.label}</span>
                  {isActive && (
                    <span className="absolute -bottom-px left-3 right-3 h-0.5 bg-primary rounded-full shadow-glow-sm" />
                  )}
                </>
              )}
            </NavLink>
          ))}
          {isAdmin && (
            <>
              <div className="w-px h-5 bg-surface-border mx-1 shrink-0" />
              {ADMIN_NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      "relative px-3 lg:px-4 py-2 rounded-xl text-sm font-bold uppercase tracking-wider transition flex items-center gap-2",
                      isActive
                        ? "text-primary bg-primary/5"
                        : "text-ink-dim hover:text-ink hover:bg-surface-hover",
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span>{item.label}</span>
                      {isActive && (
                        <span className="absolute -bottom-px left-3 right-3 h-0.5 bg-primary rounded-full shadow-glow-sm" />
                      )}
                    </>
                  )}
                </NavLink>
              ))}
            </>
          )}
        </nav>

        <div className="flex items-center gap-2 md:gap-3 ml-auto">
          <CitySelector />

          {isAuthenticated && (
            <NavLink
              to="/notifications"
              className="h-10 w-10 rounded-full bg-surface-raised border border-surface-border flex items-center justify-center hover:bg-surface-hover transition relative shrink-0"
              aria-label="Уведомления"
            >
              <Bell className="h-4 w-4 text-ink" />
              <span className="absolute top-2 right-2 h-1.5 w-1.5 rounded-full bg-primary animate-pulse_glow" />
            </NavLink>
          )}

          {isAuthenticated ? (
            <ProfileDropdown />
          ) : (
            <Link
              to="/login"
              className="hidden md:flex items-center gap-2 px-4 h-10 rounded-full bg-primary hover:bg-primary/90 transition shrink-0"
            >
              <LogIn className="h-4 w-4 text-white" />
              <span className="text-sm font-bold text-white uppercase tracking-wider">Войти</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
