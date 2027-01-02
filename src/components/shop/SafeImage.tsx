"use client";

// This file renders product images with safe-source validation, fade-in reveal, and graceful fallback.
import Image, { type ImageProps } from "next/image";
import { useState } from "react";

// This constant is the local placeholder shown for missing, unsafe, or broken images.
export const IMAGE_FALLBACK = "/images/placeholder.svg";

// This helper accepts only /images paths without traversal and https URLs.
export function isSafeImageSrc(value: unknown): value is string {
  if (typeof value !== "string" || !value) return false;
  if (value.startsWith("/images/")) return !value.split(/[/\\]/).includes("..") && !value.includes("\\");
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

// This component swaps to the placeholder when the source is unsafe or fails and fades in on load.
export function SafeImage({ src, alt, className = "", onLoad, onError, ...rest }: Omit<ImageProps, "src"> & { src?: string | null }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);

  const normalizedSrc = typeof src === "string" ? src : "";
  const usable = failedSrc !== normalizedSrc && isSafeImageSrc(src);
  const finalSrc = usable ? normalizedSrc : IMAGE_FALLBACK;
  const isRevealed = loadedSrc === finalSrc || finalSrc === IMAGE_FALLBACK;

  // This block skips the optimizer for remote URLs because no remote hosts are configured.
  return (
    <Image
      {...rest}
      src={finalSrc}
      alt={alt}
      unoptimized={finalSrc.startsWith("https:")}
      className={`transition-opacity duration-500 ease-out motion-reduce:transition-none ${isRevealed ? "opacity-100" : "opacity-0"} ${className}`}
      onLoad={(event) => {
        setLoadedSrc(finalSrc);
        onLoad?.(event);
      }}
      onError={(event) => {
        setFailedSrc(normalizedSrc);
        setLoadedSrc(IMAGE_FALLBACK);
        onError?.(event);
      }}
    />
  );
}
