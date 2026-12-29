"use client";

// This file renders product images with safe-source validation and a graceful fallback.
import Image, { type ImageProps } from "next/image";
import { useState } from "react";

// This constant is the local placeholder shown for missing, unsafe, or broken images.
export const IMAGE_FALLBACK = "/images/placeholder.svg";

// This helper accepts only /images paths without traversal and https URLs.
export function isSafeImageSrc(value: unknown): value is string {
  if (typeof value !== "string" || !value) return false;
  if (value.startsWith("/images/")) return !value.split(/[/\\]/).includes("..") && !value.includes("\\");
  try { return new URL(value).protocol === "https:"; } catch { return false; }
}

// This component swaps to the placeholder when the source is unsafe or fails to load.
export function SafeImage({ src, alt, ...rest }: Omit<ImageProps, "src"> & { src?: string | null }) {
  const [failed, setFailed] = useState(false);
  const usable = !failed && isSafeImageSrc(src);
  const finalSrc = usable ? (src as string) : IMAGE_FALLBACK;
  // This block skips the optimizer for remote URLs because no remote hosts are configured.
  return <Image {...rest} src={finalSrc} alt={alt} unoptimized={finalSrc.startsWith("https:")} onError={() => setFailed(true)} />;
}
