"use client";

import { cn } from "@/lib/utils";

type LogoProps = {
  /** Visual variant for the wordmark. Mark keeps its cyan→teal gradient in both. */
  theme?: "light" | "dark";
  /** Size of the glyph mark in pixels (width = height). Default 36. */
  size?: number;
  /** Optional className applied to the wrapping anchor/span. */
  className?: string;
  /** Render as an <a> when href is provided, otherwise a <span>. */
  href?: string;
  /** Show the wordmark text next to the mark. Default true. */
  withWordmark?: boolean;
};

/**
 * ElectroSim logo — voltammogram-glyph mark + wordmark.
 *
 * The mark is a stylised cyclic voltammogram (forward + reverse sweep) rendered
 * with a cyan→teal gradient that reads on both light and dark backgrounds.
 * The wordmark colour adapts to the theme:
 *   - light: "Electro" in dark slate (#0F172A), "Sim" in deepened cyan (#0891A8)
 *   - dark:  "Electro" in near-white (#E6EDF3), "Sim" in bright cyan (#22D3EE)
 */
export function Logo({
  theme = "light",
  size = 36,
  className,
  href,
  withWordmark = true,
}: LogoProps) {
  const gradId = `es-logo-grad-${theme}`;
  const gradId2 = `es-logo-grad2-${theme}`;

  const wordmark = (
    <span
      className={cn(
        "text-[17px] font-semibold tracking-tight font-display",
        theme === "light" ? "text-[#0F172A]" : "text-[#E6EDF3]",
        className
      )}
    >
      Electro
      <span className={theme === "light" ? "text-[#0891A8]" : "text-[#22D3EE]"}>
        Sim
      </span>
    </span>
  );

  const mark = (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="transition-transform duration-300 group-hover:scale-105 shrink-0"
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={gradId}
          x1="6"
          y1="32"
          x2="58"
          y2="32"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#0891A8" />
          <stop offset="0.55" stopColor="#0B7E92" />
          <stop offset="1" stopColor="#0D9F7C" />
        </linearGradient>
        <linearGradient
          id={gradId2}
          x1="6"
          y1="32"
          x2="58"
          y2="32"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#0D9F7C" />
          <stop offset="1" stopColor="#0891A8" />
        </linearGradient>
      </defs>
      {/* Forward (cathodic) sweep */}
      <path
        d="M10 38 C 20 38, 22 18, 32 18 C 42 18, 44 46, 54 46"
        stroke={`url(#${gradId})`}
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      {/* Reverse (anodic) sweep — lighter */}
      <path
        d="M10 46 C 20 46, 22 26, 32 26 C 42 26, 44 38, 54 38"
        stroke={`url(#${gradId2})`}
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        opacity="0.5"
      />
      {/* Peak marker */}
      <circle cx="32" cy="18" r="3" fill="#0D9F7C" />
    </svg>
  );

  const content = (
    <span className="flex items-center gap-2.5 group">
      <span
        className="relative inline-flex items-center justify-center"
        style={{ width: size, height: size }}
      >
        {mark}
      </span>
      {withWordmark && wordmark}
    </span>
  );

  if (href) {
    return (
      <a href={href} className={cn("inline-flex", className)} aria-label="ElectroSim home">
        {content}
      </a>
    );
  }
  return (
    <span className={cn("inline-flex", className)} aria-label="ElectroSim">
      {content}
    </span>
  );
}
