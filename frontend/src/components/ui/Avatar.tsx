import { initials } from "@/lib/utils";
import { cn } from "@/lib/utils";

interface Props {
  firstName?: string;
  lastName?: string;
  src?: string;
  size?: number;
  className?: string;
}

export function Avatar({ firstName, lastName, src, size = 48, className }: Props) {
  const id = `${firstName || ""}${lastName || ""}`;
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  const hue1 = hash % 360;
  const hue2 = (hue1 + 40) % 360;

  return (
    <div
      className={cn(
        "relative rounded-full overflow-hidden ring-2 ring-surface-border shadow-card flex-shrink-0",
        className,
      )}
      style={{
        width: size,
        height: size,
        background: src
          ? undefined
          : `linear-gradient(135deg, hsl(${hue1} 70% 45%) 0%, hsl(${hue2} 80% 35%) 100%)`,
      }}
    >
      {src ? (
        <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <span
          className="absolute inset-0 flex items-center justify-center text-white font-bold tracking-wide"
          style={{ fontSize: size * 0.36, fontFamily: "Bebas Neue, sans-serif", letterSpacing: 0 }}
        >
          {initials(firstName, lastName)}
        </span>
      )}
    </div>
  );
}
