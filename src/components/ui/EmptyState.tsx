// This file renders consistent empty and not-found states.
import type { ReactNode } from "react";

// This interface describes an empty-state icon, copy, and action slot.
export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

// This component centers guidance and an optional action.
export function EmptyState({ icon, title, description, action, className = "" }: EmptyStateProps) {
  return (
    <div className={`grid place-items-center rounded-2xl border border-border bg-surface px-6 py-16 text-center ${className}`}>
      {icon ? <div className="mb-4 grid size-12 place-items-center rounded-full bg-accent text-primary-foreground">{icon}</div> : null}
      <h2 className="font-serif text-2xl font-semibold text-muted">{title}</h2>
      {description ? <p className="mt-2 max-w-md text-sm leading-6 text-muted">{description}</p> : null}
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}
