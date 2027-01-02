"use client";

// This file provides a reusable stock-capped quantity stepper composed from the UI Button primitive.
import { Button } from "@/components/ui";

// This interface defines bounds, accessibility labels, and change callbacks for QuantityStepper.
export interface QuantityStepperProps {
  value: number;
  maxStock: number;
  min?: number;
  disabled?: boolean;
  itemLabel?: string;
  outputId?: string;
  onChange: (nextValue: number) => void;
}

// This component enforces [min, maxStock] bounds cleanly across product, quick-view, and cart flows.
export function QuantityStepper({
  value,
  maxStock,
  min = 1,
  disabled = false,
  itemLabel,
  outputId,
  onChange,
}: QuantityStepperProps) {
  const safeMax = Math.max(min, maxStock);
  const canDecrease = !disabled && value > min;
  const canIncrease = !disabled && value < maxStock;
  const decreaseLabel = itemLabel ? `Decrease quantity for ${itemLabel}` : "Decrease quantity";
  const increaseLabel = itemLabel ? `Increase quantity for ${itemLabel}` : "Increase quantity";

  // This helper clamps any requested value strictly inside [min, safeMax].
  const commit = (next: number) => {
    const clamped = Math.min(safeMax, Math.max(min, next));
    onChange(clamped);
  };

  return (
    <div className="inline-flex items-center gap-2">
      <Button
        size="sm"
        variant="outline"
        aria-label={decreaseLabel}
        disabled={!canDecrease}
        onClick={() => commit(value - 1)}
        className="h-8 w-8 px-0"
      >
        −
      </Button>
      <output
        id={outputId}
        aria-live="polite"
        className="min-w-7 text-center text-sm font-semibold text-primary"
      >
        {value}
      </output>
      <Button
        size="sm"
        variant="outline"
        aria-label={increaseLabel}
        disabled={!canIncrease}
        onClick={() => commit(value + 1)}
        className="h-8 w-8 px-0"
      >
        +
      </Button>
    </div>
  );
}
