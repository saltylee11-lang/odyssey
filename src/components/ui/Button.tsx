import { cn } from "@/lib/utils/cn";

const variants = {
  primary:
    "ocean-button text-white font-medium disabled:opacity-40",
  secondary:
    "glass-field border border-[var(--line)] font-medium hover:bg-[var(--hover)]",
  ghost: "text-slate-400 hover:text-slate-600",
  danger: "text-[var(--danger)] hover:text-red-500 hover:bg-red-50/50",
} as const;

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof variants;
}

export function Button({ className, variant = "primary", ...props }: ButtonProps) {
  return (
    <button
      className={cn(
        "rounded-full py-3 px-6 text-sm transition-colors cursor-pointer disabled:cursor-not-allowed",
        variants[variant],
        className
      )}
      {...props}
    />
  );
}
