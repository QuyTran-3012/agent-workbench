import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/components/ui/cn";
import { Spinner } from "@/components/ui/spinner";

export const buttonVariants = cva(
  [
    "inline-flex items-center justify-center gap-2 whitespace-nowrap",
    "rounded-[var(--button-radius)] font-semibold",
    "text-base leading-6 transition-colors",
    "duration-[var(--motion-duration-fast)] ease-[var(--motion-easing-standard)]",
    "min-h-11 px-4 py-2",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2",
    "disabled:pointer-events-none disabled:opacity-50",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  ],
  {
    variants: {
      variant: {
        primary:
          "bg-[var(--button-primary-background)] text-[var(--button-primary-text)] hover:bg-[var(--button-primary-hover)]",
        secondary:
          "border border-[var(--border-control)] bg-[var(--surface-default)] text-[var(--text-primary)] hover:bg-[var(--surface-page)]",
        ghost:
          "bg-transparent text-[var(--text-primary)] hover:bg-[var(--surface-selected)]",
        destructive:
          "bg-[var(--status-danger-text)] text-[var(--palette-white)] hover:opacity-90",
        accent:
          "bg-[var(--public-accent-background)] text-[var(--public-accent-text)] hover:opacity-95",
      },
      size: {
        default: "min-h-11 px-4 py-2",
        sm: "min-h-11 px-3 py-2 text-sm leading-5",
        lg: "min-h-12 px-6 py-3",
        icon: "min-h-11 min-w-11 p-2",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
  loadingText?: string;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      loading = false,
      loadingText,
      disabled,
      type = "button",
      children,
      ...props
    },
    ref
  ) => {
    const isDisabled = Boolean(disabled || loading);

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      >
        {loading ? (
          <>
            <Spinner label={loadingText ?? "Đang xử lý"} />
            <span>{loadingText ?? children}</span>
          </>
        ) : (
          children
        )}
      </button>
    );
  }
);

Button.displayName = "Button";
