// This file owns whole-LKR formatting for the application.
export function formatLkr(amountLkr: number): string {
  // This block rejects fractional LKR values and formats whole integers consistently.
  if (!Number.isInteger(amountLkr)) {
    throw new RangeError("LKR amounts must be whole integers.");
  }

  return `Rs. ${new Intl.NumberFormat("en-LK", {
    maximumFractionDigits: 0,
  }).format(amountLkr)}`;
}
