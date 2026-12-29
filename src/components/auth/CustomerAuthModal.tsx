"use client";

// This file renders the blurred-backdrop editorial customer sign-in and registration modal.
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent, type MouseEvent } from "react";
import { Button, Input } from "@/components/ui";
import { useCustomerAuthModal, type CustomerAuthMode } from "./CustomerAuthModalContext";

// This component provides tabbed customer Sign In and Create Account flows backed by HttpOnly cookies.
export function CustomerAuthModal() {
  const router = useRouter();
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const { isOpen, mode, setMode, closeAuthModal, markAuthenticated } = useCustomerAuthModal();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // This effect resets transient errors whenever the modal opens or switches tabs.
  useEffect(() => {
    setError("");
    setBusy(false);
  }, [isOpen, mode]);

  // This effect locks body scroll, focuses the dialog, and closes on Escape while open.
  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeAuthModal();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, closeAuthModal]);

  // This handler closes the modal only when clicking directly on the blurred backdrop.
  const handleBackdropMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) closeAuthModal();
  };

  // This handler switches between Sign In and Create Account while clearing previous errors.
  const handleModeChange = (nextMode: CustomerAuthMode) => {
    setError("");
    setMode(nextMode);
  };

  // This handler posts customer login or registration payloads to the server cookie endpoints.
  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setBusy(true);

    const form = new FormData(event.currentTarget);
    const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
    const payload = mode === "login"
      ? {
          email: form.get("email"),
          password: form.get("password"),
        }
      : {
          name: form.get("name"),
          email: form.get("email"),
          password: form.get("password"),
          confirmPassword: form.get("confirmPassword"),
        };

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => null);

      if (response.ok) {
        markAuthenticated(result?.data ?? null);
        closeAuthModal();
        router.refresh();
        return;
      }

      setError(
        result?.error?.message
          ?? (mode === "login"
            ? "Unable to sign in. Please try again."
            : "Unable to create your account."),
      );
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {isOpen ? (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            data-testid="auth-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onMouseDown={handleBackdropMouseDown}
            className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-4 backdrop-blur-xl"
          >
            {/* This elevated Theme 1 card hosts the editorial header, segmented tabs, and active form. */}
            <motion.div
              ref={dialogRef}
              tabIndex={-1}
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.97 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="relative w-full max-w-md overflow-hidden rounded-2xl border border-border bg-surface/95 p-6 shadow-2xl sm:p-7"
            >
              <button
                type="button"
                aria-label="Close authentication modal"
                onClick={closeAuthModal}
                className="absolute right-4 top-4 grid size-9 place-items-center rounded-full border border-border bg-background text-primary transition hover:border-accent"
              >
                <X size={16} aria-hidden="true" />
              </button>

              <div className="pr-8">
                <p className="font-display text-sm font-extrabold uppercase tracking-[0.18em] text-accent">
                  LUMORA.
                </p>
                <h2
                  id={titleId}
                  className="mt-1 font-display text-3xl font-extrabold uppercase leading-none tracking-tight text-primary"
                >
                  {mode === "login" ? "WELCOME BACK" : "CREATE ACCOUNT"}
                </h2>
                <p className="mt-1.5 text-xs leading-5 text-muted">
                  {mode === "login"
                    ? "Sign in to access your Lumora profile, saved cart, and orders."
                    : "Join Lumora for seamless checkout and order tracking."}
                </p>
              </div>

              {/* This segmented control animates the active tab pill between Sign In and Create Account. */}
              <div
                role="tablist"
                aria-label="Customer authentication mode"
                className="mt-5 grid grid-cols-2 rounded-full border border-border bg-background p-1"
              >
                {(
                  [
                    { id: "login", label: "Sign In" },
                    { id: "register", label: "Create Account" },
                  ] as const
                ).map((tab) => {
                  const isActive = mode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => handleModeChange(tab.id)}
                      className={`relative h-9 rounded-full text-xs font-bold uppercase tracking-[0.14em] transition ${
                        isActive ? "text-primary-foreground" : "text-muted hover:text-primary"
                      }`}
                    >
                      {isActive ? (
                        <motion.span
                          layoutId="auth-modal-tab"
                          transition={{ type: "spring", stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-full bg-primary"
                        />
                      ) : null}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* This form submits strictly to customer auth endpoints with inline validation feedback. */}
              <form key={mode} onSubmit={handleSubmit} className="mt-5 grid gap-3.5">
                {mode === "register" ? (
                  <Input
                    label="Full name"
                    name="name"
                    autoComplete="name"
                    required
                    minLength={2}
                    placeholder="Your full name"
                  />
                ) : null}

                <Input
                  label="Email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="you@example.com"
                />

                <Input
                  label="Password"
                  name="password"
                  type="password"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  required
                  minLength={mode === "register" ? 8 : undefined}
                  placeholder="Enter password"
                />

                {mode === "register" ? (
                  <Input
                    label="Confirm password"
                    name="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    placeholder="Re-enter password"
                  />
                ) : null}

                {error ? (
                  <p role="alert" className="rounded-xl border border-border bg-danger-bg px-3.5 py-2.5 text-xs text-danger">
                    {error}
                  </p>
                ) : null}

                <Button type="submit" fullWidth isLoading={busy} className="mt-1">
                  {mode === "login"
                    ? busy ? "Signing in…" : "Sign in"
                    : busy ? "Creating account…" : "Create account"}
                </Button>
              </form>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </MotionConfig>
  );
}
