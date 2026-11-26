import * as React from "react";
import { AlertCircle } from "lucide-react";
import { cn } from "@/components/ui/cn";

export function FieldGroup({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("flex flex-col gap-4", className)} {...props} />
  );
}

export interface FieldProps extends React.HTMLAttributes<HTMLDivElement> {
  invalid?: boolean;
  disabled?: boolean;
}

export function Field({
  className,
  invalid = false,
  disabled = false,
  ...props
}: FieldProps) {
  return (
    <div
      data-invalid={invalid ? "true" : undefined}
      data-disabled={disabled ? "true" : undefined}
      className={cn("flex flex-col gap-1.5", className)}
      {...props}
    />
  );
}

export interface FieldLabelProps
  extends React.LabelHTMLAttributes<HTMLLabelElement> {
  required?: boolean;
  optional?: boolean;
}

export function FieldLabel({
  className,
  required = false,
  optional = false,
  children,
  ...props
}: FieldLabelProps) {
  return (
    <label
      className={cn(
        "text-sm leading-5 font-semibold text-[var(--text-primary)]",
        className
      )}
      {...props}
    >
      <span>{children}</span>
      {required ? (
        <span
          aria-hidden="true"
          className="ml-1 text-[var(--status-danger-text)]"
        >
          *
        </span>
      ) : null}
      {optional ? (
        <span className="ml-1.5 font-normal text-[var(--text-secondary)]">
          (tùy chọn)
        </span>
      ) : null}
    </label>
  );
}

export function FieldDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={cn("text-sm leading-5 text-[var(--text-secondary)]", className)}
      {...props}
    />
  );
}

export function FieldError({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  if (!children) return null;
  return (
    <p
      role="alert"
      className={cn(
        "flex items-center gap-1.5 text-sm leading-5 font-medium text-[var(--status-danger-text)]",
        className
      )}
      {...props}
    >
      <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

export interface ErrorSummaryItem {
  id: string;
  label: string;
  message: string;
}

export function ErrorSummary({
  title = "Vui lòng kiểm tra lại thông tin bên dưới",
  errors,
  className,
}: {
  title?: string;
  errors: ErrorSummaryItem[];
  className?: string;
}) {
  if (errors.length === 0) return null;

  return (
    <div
      role="alert"
      aria-labelledby="error-summary-title"
      className={cn(
        "rounded-[var(--radius-card)] border border-[var(--status-danger-text)]/30 bg-[var(--status-danger-background)] p-4 text-[var(--status-danger-text)]",
        className
      )}
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <div className="flex flex-1 flex-col gap-2">
          <p id="error-summary-title" className="text-sm leading-5 font-semibold">
            {title}
          </p>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm leading-5">
            {errors.map((err) => (
              <li key={err.id}>
                <a
                  href={`#${err.id}`}
                  className="underline underline-offset-2 hover:opacity-80"
                >
                  {err.label}: {err.message}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

const controlBaseClasses = [
  "w-full min-h-11 rounded-[var(--field-radius)] border border-[var(--field-border)]",
  "bg-[var(--field-background)] px-3 py-2 text-base leading-6 text-[var(--text-primary)]",
  "placeholder:text-[var(--text-secondary)]",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2",
  "disabled:cursor-not-allowed disabled:bg-[var(--surface-page)] disabled:opacity-60",
  "read-only:bg-[var(--surface-page)] read-only:text-[var(--text-secondary)]",
  "aria-[invalid=true]:border-[var(--field-border-error)]",
].join(" ");

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input ref={ref} className={cn(controlBaseClasses, className)} {...props} />
));
Input.displayName = "Input";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(controlBaseClasses, "min-h-24 resize-y", className)}
    {...props}
  />
));
Textarea.displayName = "Textarea";

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => (
  <select ref={ref} className={cn(controlBaseClasses, className)} {...props}>
    {children}
  </select>
));
Select.displayName = "Select";
