"use client";

import Image from "next/image";
import { useState } from "react";
import type { CSSProperties } from "react";

type PlayerImageProps = {
  src?: string;
  alt: string;
  width: number;
  height: number;
  className?: string;
  style?: CSSProperties;
  // Above-the-fold images (e.g. the player page headshot, its largest paint): load
  // immediately at high priority instead of lazily.
  priority?: boolean;
  // Used instead of src from the lg breakpoint (1024px) up, e.g. a larger headshot
  // where the image is shown large on desktop. The browser downloads only one of them.
  desktopSrc?: string;
};

// Tailwind's lg breakpoint.
const DESKTOP_MEDIA = "(min-width: 1024px)";

export default function PlayerImage({
  src,
  alt,
  width,
  height,
  className = "",
  style,
  priority = false,
  desktopSrc,
}: PlayerImageProps) {
  const fallbackSrc = "/blank-player.svg";
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const imageSrc = src && failedSrc !== src ? src : fallbackSrc;

  // Unoptimized: headshots come from the NBA CDN at the size they're shown at (see
  // player-images.ts), so serve them as-is instead of spending Vercel Image
  // Optimization transformations on them.
  const image = (
    <Image
      unoptimized
      src={imageSrc}
      alt={alt}
      width={width}
      height={height}
      className={className}
      style={style}
      loading={priority ? "eager" : undefined}
      fetchPriority={priority ? "high" : undefined}
      onError={() => {
        if (src) {
          setFailedSrc(src);
        }
      }}
    />
  );

  // Once either source has failed, imageSrc is the fallback and the plain image shows.
  if (!desktopSrc || imageSrc !== src) return image;

  return (
    <picture className="contents">
      <source media={DESKTOP_MEDIA} srcSet={desktopSrc} />
      {image}
    </picture>
  );
}
