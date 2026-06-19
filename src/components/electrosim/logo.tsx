"use client";

import { cn } from "@/lib/utils";

type LogoProps = {
  theme?: "light" | "dark";
  size?: number;
  className?: string;
  href?: string;
  withWordmark?: boolean;
};

/**
 * ElectroSim logo — voltammogram-glyph mark + wordmark.
 * Dark sci-fi variant: glowing cyan→plasma gradient mark, neon wordmark.
 */
export function Logo({
  theme = "dark",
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
        theme === "light" ? "text-[#0F172A]" : "text-[#F0F6FC]",
        className
      )}
    >
      Electro
      <span className={theme === "light" ? "text-[#22D3EE]" : "text-[#22D3EE] glow-text-cyan"}>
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
      style={theme === "dark" ? { filter: "drop-shadow(0 0 8px rgba(34, 211, 238, 0.5))" } : undefined}
    >
      <defs>
        <linearGradient id={gradId} x1="6" y1="32" x2="58" y2="32" gradientUnits="userSpaceOnUse">
          <stop stopColor="#22D3EE" />
          <stop offset="0.55" stopColor="#06B6D4" />
          <stop offset="1" stopColor="#00FF94" />
        </linearGradient>
        <linearGradient id={gradId2} x1="6" y1="32" x2="58" y2="32" gradientUnits="userSpaceOnUse">
          <stop stopColor="#00FF94" />
          <stop offset="1" stopColor="#22D3EE" />
        </linearGradient>
      </defs>
      <path
        d="M10 38 C 20 38, 22 18, 32 18 C 42 18, 44 46, 54 46"
        stroke={`url(#${gradId})`}
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <path
        d="M10 46 C 20 46, 22 26, 32 26 C 42 26, 44 38, 54 38"
        stroke={`url(#${gradId2})`}
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        opacity="0.5"
      />
      <circle cx="32" cy="18" r="3" fill="#00FF94" />
    </svg>
  );

  const content = (
    <span className="flex items-center gap-2.5 group">
      <span className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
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
