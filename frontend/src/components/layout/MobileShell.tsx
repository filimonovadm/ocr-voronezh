import { Outlet, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { TopHeader } from "./TopHeader";
import { BottomNav } from "./BottomNav";

export function MobileShell() {
  const location = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [location.pathname]);

  return (
    <div className="mobile-shell flex flex-col">
      <TopHeader />
      <main
        key={location.pathname}
        className="flex-1 w-full max-w-[1280px] mx-auto animate-fade-up"
      >
        <Outlet />
      </main>
      <BottomNav />
    </div>
  );
}
