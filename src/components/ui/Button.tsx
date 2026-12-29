// This file defines a typed reusable button primitive for Lumora actions.
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";

// This type restricts Button to supported visual variants.
export type ButtonVariant = "primary" | "secondary" | "outline" | "danger" | "ghost";

// This type restricts Button to supported size presets.
export type ButtonSize = "sm" | "md" | "lg";

// This interface adds Lumora-specific button behavior to native attributes.
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  fullWidth?: boolean;
  leadingIcon?: ReactNode;
}

// This map provides semantic variant classes without component-level color literals.
const variantClasses: Record<ButtonVariant, string> = {
  primary: "border-border bg-primary text-primary-foreground hover:bg-accent hover:text-primary-foreground",
  secondary: "border-border bg-surface text-muted hover:bg-background",
  outline: "border-border bg-background text-muted hover:bg-surface",
  danger: "border-border bg-danger-bg text-danger hover:bg-danger-bg",
  ghost: "border-border bg-background text-muted hover:bg-surface",
};

// This map provides consistent padding and text sizes.
const sizeClasses: Record<ButtonSize, string> = {
  sm: "h-9 px-3 text-xs",
  md: "h-11 px-5 text-sm",
  lg: "h-13 px-7 text-base",
};

// This component renders native buttons with loading and icon states.
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  // This callback renders native buttons with loading and icon states.
  (
    {
      variant = "primary",
      size = "md",
      isLoading = false,
      fullWidth = false,
      leadingIcon,
      className = "",
      disabled,
      children,
      ...props
    },
    ref,
  ) => (
    <button
      ref={ref}
      type={props.type ?? "button"}
      disabled={disabled || isLoading}
      aria-busy={isLoading}
      className={`inline-flex items-center justify-center gap-2 rounded-full border font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${sizeClasses[size]} ${variantClasses[variant]} ${fullWidth ? "w-full" : ""} ${className}`}
      {...props}
    >
      {isLoading ? (
        <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-border border-r-transparent" />
      ) : (
        leadingIcon
      )}
      {children}
    </button>
  ),
);

Button.displayName = "Button";
