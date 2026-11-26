"use client";

import * as React from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { cn } from "@/components/ui/cn";

export type ToastVariant = "info" | "success" | "warning" | "error";

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant?: ToastVariant;
}

interface ToastContextValue {
  pushToast: (toast: Omit<ToastItem, "id">) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const ctx = React.useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within ToastProvider");
  }
  return ctx;
}

const TOAST_STYLES: Record<ToastVariant, string> = {
  info: "border-[var(--border-subtle)] bg-[var(--surface-default)] text-[var(--text-primary)]",
  success:
    "border-[var(--status-success-text)]/30 bg-[var(--status-success-background)] text-[var(--status-success-text)]",
  warning:
    "border-[var(--status-warning-text)]/30 bg-[var(--status-warning-background)] text-[var(--status-warning-text)]",
  error:
    "border-[var(--status-danger-text)]/30 bg-[var(--status-danger-background)] text-[var(--status-danger-text)]",
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastItem[]>([]);

  const dismissToast = React.useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = React.useCallback(
    (toast: Omit<ToastItem, "id">) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-2), { ...toast, id }]);
      window.setTimeout(() => {
        dismissToast(id);
      }, 5000);
    },
    [dismissToast]
  );

  return (
    <ToastContext.Provider value={{ pushToast, dismissToast }}>
      {children}
      <div
        aria-live="polite"
        aria-label="Thông báo hệ thống"
        className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2"
      >
        {toasts.map((item) => {
          const variant = item.variant ?? "info";
          const Icon =
            variant === "success"
              ? CheckCircle2
              : variant === "error" || variant === "warning"
                ? AlertCircle
                : Info;
          return (
            <div
              key={item.id}
              role={variant === "error" ? "alert" : "status"}
              className={cn(
                "pointer-events-auto flex items-start gap-3 rounded-[var(--radius-card)] border p-4 shadow-md",
                TOAST_STYLES[variant]
              )}
            >
              <Icon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
              <div className="flex flex-1 flex-col gap-0.5">
                <p className="text-sm leading-5 font-semibold">{item.title}</p>
                {item.description ? (
                  <p className="text-sm leading-5">{item.description}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(item.id)}
                aria-label="Đóng thông báo"
                className="inline-flex size-8 items-center justify-center rounded-[var(--radius-control)] hover:bg-black/5"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
