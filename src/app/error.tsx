"use client";

// This file renders a safe Theme 1 App Router error boundary without exposing internal diagnostics.
import { AlertTriangle, RotateCcw } from "lucide-react";
import { PillAction } from "@/components/common";
import { Button, Card, CardContent } from "@/components/ui";

// This interface defines the Next.js error boundary recovery props.
interface AppErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

// This component offers a safe retry action and homepage link while hiding raw error details.
export default function AppError({ reset }: AppErrorProps) {
  return (
    <main className="grid min-h-screen place-items-center bg-background px-6 py-16 text-muted">
      <Card className="w-full max-w-lg border-border bg-surface text-center">
        <CardContent className="grid justify-items-center gap-4 px-6 py-12 sm:px-10">
          <div className="grid size-12 place-items-center rounded-full border border-border bg-danger-bg text-danger">
            <AlertTriangle size={22} aria-hidden="true" />
          </div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent">Lumora</p>
          <h1 className="font-serif text-3xl font-semibold text-primary">Something went wrong</h1>
          <p className="max-w-md text-sm leading-6 text-muted">
            We could not load this page right now. Please try again or return to the Lumora homepage.
          </p>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
            <Button
              type="button"
              variant="primary"
              leadingIcon={<RotateCcw size={15} aria-hidden="true" />}
              onClick={() => reset()}
            >
              Try again
            </Button>
            <PillAction href="/" variant="outline" size="md" showArrow={false}>
              Return home
            </PillAction>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
