"use client";

// This file provides an accessible client-side modal dialog.
import { useEffect, useId, useRef, type MouseEvent, type ReactNode } from "react";

// This interface defines the Modal content and close behavior.
export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}

// This component locks page scroll and handles Escape while open.
export function Modal({ open, onClose, title, description, children, footer }: ModalProps) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  // This effect manages focus, keyboard dismissal, and page scrolling.
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = "hidden";

    // This handler closes on Escape and cycles keyboard focus inside the dialog.
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }

      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusableElements = dialogRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];

      if (!firstElement || !lastElement) {
        event.preventDefault();
        dialogRef.current.focus();
      } else if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    };

    // This cleanup restores the previous focus target and body scroll state.
    const cleanup = () => {
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
      window.removeEventListener("keydown", handleKeyDown);
    };

    dialogRef.current?.focus();
    window.addEventListener("keydown", handleKeyDown);
    return cleanup;
  }, [open, onClose]);

  if (!open) return null;

  // This handler closes only when the backdrop itself is clicked.
  const handleBackdropMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      className="fixed inset-0 z-[100] grid place-items-center bg-primary/60 p-4"
      onMouseDown={handleBackdropMouseDown}
    >
      {/* This panel contains the dialog heading, body, and optional footer. */}
      <div ref={dialogRef} tabIndex={-1} className="w-full max-w-lg rounded-2xl border border-border bg-surface shadow-xl">
        <div className="border-b border-border px-6 py-5">
          <h2 id={titleId} className="font-serif text-2xl font-semibold text-muted">{title}</h2>
          {description ? <p id={descriptionId} className="mt-2 text-sm text-muted">{description}</p> : null}
        </div>
        <div className="px-6 py-5">{children}</div>
        {footer ? <div className="flex justify-end gap-3 border-t border-border px-6 py-4">{footer}</div> : null}
      </div>
    </div>
  );
}
