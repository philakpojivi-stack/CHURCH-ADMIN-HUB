import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      aria-hidden="true"
      className={cn("size-10 shrink-0", className)}
    >
      <rect width="48" height="48" rx="12" fill="#4B238A" />
      <rect
        x="3"
        y="3"
        width="42"
        height="42"
        rx="9"
        fill="none"
        stroke="#D4AF37"
        strokeOpacity="0.65"
        strokeWidth="1.5"
      />
      <circle cx="24" cy="24" r="11" fill="none" stroke="#FFFFFF" strokeWidth="3.2" />
      <path
        d="M24 20v8M20.5 23.5h7"
        stroke="#D4AF37"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function BrandLogo({
  variant = "dark",
  showSubtitle = true,
  className,
}: {
  variant?: "light" | "dark";
  showSubtitle?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <BrandMark />
      <div className="leading-tight">
        <p
          className={cn(
            "text-[15px] font-semibold tracking-tight",
            variant === "light" ? "text-white" : "text-brand-charcoal",
          )}
        >
          Oreyo Church Admin Hub
        </p>
        {showSubtitle ? (
          <p
            className={cn(
              "mt-0.5 text-[10px] font-medium uppercase tracking-[0.2em]",
              variant === "light" ? "text-white/60" : "text-muted-foreground",
            )}
          >
            Christ Embassy Oreyo
          </p>
        ) : null}
      </div>
    </div>
  );
}
