import { cn } from "@/shared/lib/cn";

const tones = {
  neutral: "bg-secondary text-secondary-foreground",
  brand: "bg-brand-soft text-foreground",
  danger: "bg-destructive/10 text-destructive",
} as const;

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: React.ReactNode;
  tone?: keyof typeof tones;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center rounded-full px-2 py-0.5 text-xs font-semibold",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
