import { cn } from "@/lib/utils";

export function AuthShell({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className="mobile-shell relative overflow-hidden min-h-screen">
      <div
        aria-hidden
        className="absolute -top-32 -right-40 h-[460px] w-[460px] rounded-full opacity-50 blur-3xl"
        style={{ background: "radial-gradient(closest-side, #FF6B35, transparent 70%)" }}
      />
      <div
        aria-hidden
        className="absolute -bottom-40 -left-32 h-[400px] w-[400px] rounded-full opacity-40 blur-3xl"
        style={{ background: "radial-gradient(closest-side, #FF4500, transparent 70%)" }}
      />
      <div
        aria-hidden
        className="absolute inset-0 opacity-[0.05] pointer-events-none"
        style={{
          backgroundImage:
            "radial-gradient(rgba(255,255,255,0.6) 1px, transparent 1px)",
          backgroundSize: "24px 24px",
        }}
      />

      <div className={cn("relative flex flex-col min-h-screen px-6 py-8 max-w-md mx-auto w-full", className)}>
        <div className="flex items-center gap-3 mb-10">
          <img
            src="/hl-logo.png"
            alt="Hero League Training"
            className="h-12 w-auto object-contain"
            onError={(e) => {
              const target = e.currentTarget;
              target.style.display = "none";
              const fallback = target.nextElementSibling as HTMLElement | null;
              if (fallback) fallback.style.display = "flex";
            }}
          />
          <div className="relative h-12 w-12 hidden">
            <div className="absolute inset-0 bg-gradient-primary rounded-2xl rotate-6 shadow-glow" />
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-white font-black text-xl" style={{ fontFamily: "Bebas Neue, sans-serif" }}>HL</span>
            </div>
          </div>
        </div>

        {children}
      </div>
    </div>
  );
}
