import { cn } from "@/lib/utils/cn";
import { GrowingTextarea } from "./GrowingTextarea";

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  glass?: boolean;
  grow?: boolean;
}

export function Textarea({ className, glass, grow, ...props }: TextareaProps) {
  const Field = grow ? GrowingTextarea : "textarea";
  return (
    <Field
      className={cn(
        glass
          ? "backdrop-blur-sm glass-field border border-[var(--line)] rounded-xl p-4 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300 resize-none"
          : "w-full rounded-lg border border-slate-200 glass-field px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300 resize-none",
        className
      )}
      {...props}
    />
  );
}
