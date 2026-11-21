/* eslint-disable @next/next/no-img-element -- images come from the API host at runtime, outside next/image's configured sources */
import { cn } from "cn";
import { mediaUrl } from "@/lib/api/client";

/** A product or banner image served by the API (or any https URL). Renders a neutral box when there is none. */
export function ApiImage({ src, alt, className }: { src: string | null | undefined; alt: string; className?: string }) {
  const url = mediaUrl(src);
  if (!url) return <span className={cn("block bg-soft", className)} aria-hidden={alt ? undefined : true} />;
  return <img src={url} alt={alt} loading="lazy" className={cn("bg-white object-contain", className)} />;
}
