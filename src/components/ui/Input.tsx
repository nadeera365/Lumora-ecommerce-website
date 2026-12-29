// This file defines a forward-ref text input with accessible field messaging.
import { forwardRef, type InputHTMLAttributes, useId } from "react";

// This interface describes Lumora input labels and validation messaging.
export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
}

// This component associates labels and status text with a native input.
export const Input = forwardRef<HTMLInputElement, InputProps>(
  // This callback associates labels and status text with a native input.
  ({ label, error, helperText, id, className = "", ...props }, ref) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const messageId = `${inputId}-message`;
    return (
      <div className="grid gap-2">
        {label ? <label htmlFor={inputId} className="text-sm font-semibold text-muted">{label}</label> : null}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={Boolean(error)}
          aria-describedby={error || helperText ? messageId : undefined}
          className={`h-11 w-full rounded-xl border border-border bg-surface px-4 text-sm text-muted outline-none transition placeholder:text-muted aria-invalid:text-danger focus-visible:outline-2 focus-visible:outline-offset-2 ${className}`}
          {...props}
        />
        {error ? <p id={messageId} className="text-xs text-danger">{error}</p> : null}
        {!error && helperText ? <p id={messageId} className="text-xs text-muted">{helperText}</p> : null}
      </div>
    );
  },
);

Input.displayName = "Input";
