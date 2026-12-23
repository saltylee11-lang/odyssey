"use client";

import { createContext, useContext, useState, useCallback, type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

interface Toast {
  id: number;
  message: string;
  type: "success" | "error" | "info";
}

interface ToastCtx {
  toast: (message: string, type?: Toast["type"]) => void;
}

const ToastContext = createContext<ToastCtx>({ toast: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const toast = useCallback((message: string, type: Toast["type"] = "info") => {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3500);
  }, []);

  return (
    <ToastContext value={{ toast }}>
      {children}
      <div className="toast-stack fixed bottom-20 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            role={t.type === "error" ? "alert" : "status"}
            key={t.id}
            className={cn(
              "px-4 py-2.5 rounded-3xl text-sm shadow-md backdrop-blur-xl border border-white/40 text-white",
              t.type === "success" && "bg-[#13566b]/90",
              t.type === "error" && "bg-[#80362f]/95",
              t.type === "info" && "bg-[#133850]/90"
            )}
          >
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext>
  );
}
