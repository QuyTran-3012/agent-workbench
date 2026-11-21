import * as React from "react";
import { cn } from "@/lib/cn";

export interface FormFieldProps {
  label: string;
  htmlFor?: string;
  helper?: React.ReactNode;
  error?: React.ReactNode;
  optional?: boolean;
  children: React.ReactNode;
  className?: string;
}

export function FormField({
  label,
  htmlFor,
  helper,
  error,
  optional = false,
  children,
  className,
}: FormFieldProps) {
  const helperId = helper && htmlFor ? `${htmlFor}-helper` : undefined;
  const errorId = error && htmlFor ? `${htmlFor}-error` : undefined;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex items-center justify-between text-sm font-medium text-text-primary">
        <label htmlFor={htmlFor} className="cursor-pointer">
          {label}
        </label>
        {optional && (
          <span className="text-xs font-normal text-text-secondary">
            (tùy chọn)
          </span>
        )}
      </div>
      <div>{children}</div>
      {helper && !error && (
        <p id={helperId} className="text-xs text-text-secondary">
          {helper}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-xs font-medium text-status-danger-text">
          {error}
        </p>
      )}
    </div>
  );
}
