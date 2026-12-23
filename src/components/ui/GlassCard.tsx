import { cn } from "@/lib/utils/cn";

export function GlassCard({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "glass-pane",
        className
      )}
      {...props}
    />
  );
}
