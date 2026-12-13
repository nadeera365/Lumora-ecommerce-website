// This file standardizes JSON success and error responses for route handlers.
import { NextResponse } from "next/server";

// This helper returns a typed successful JSON response.
export function ok<T>(data: T, status = 200) {
  // This block keeps successful payloads under the shared data property.
  return NextResponse.json({ success: true, data }, { status });
}

// This helper returns a safe standardized API error response.
export function fail(code: string, message: string, status: number) {
  // This block avoids leaking implementation details through API errors.
  return NextResponse.json({ success: false, error: { code, message } }, { status });
}
