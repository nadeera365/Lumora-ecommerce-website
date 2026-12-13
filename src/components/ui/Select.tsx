// This file defines a forward-ref select field with typed options.
import { forwardRef, type SelectHTMLAttributes, useId } from "react";

// This type defines each selectable label/value pair.
export interface SelectOption {
  label: string;
  value: string;
}

// This interface describes Lumora select labels and validation messaging.
export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  options: SelectOption[];
  placeholder?: string;
  error?: string;
}

// This component renders a native accessible select.
export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  // This callback renders a native accessible select field.
  ({ label, options, placeholder, error, id, className = "", ...props }, ref) => {
    const generatedId = useId();
    const selectId = id ?? generatedId;
    const errorId = `${selectId}-error`;
    // This constant renders every typed option as a native option element.
    const optionElements = options.map((option) => (
      <option key={option.value} value={option.value}>{option.label}</option>
    ));

    return (
      <div className="grid gap-2">
        {label ? <label htmlFor={selectId} className="text-sm font-semibold text-muted">{label}</label> : null}
        <select
          ref={ref}
          id={selectId}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className={`h-11 w-full rounded-xl border border-border bg-surface px-4 text-sm text-muted outline-none transition aria-invalid:text-danger focus-visible:outline-2 focus-visible:outline-offset-2 ${className}`}
          {...props}
        >
          {placeholder ? <option value="">{placeholder}</option> : null}
          {optionElements}
        </select>
        {error ? <p id={errorId} className="text-xs text-danger">{error}</p> : null}
      </div>
    );
  },
);

Select.displayName = "Select";
