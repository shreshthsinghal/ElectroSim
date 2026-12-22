"use client";

import { useState, useEffect, useRef } from "react";
import {
  AlertCircle,
  RefreshCw,
  Loader2,
  ClipboardList,
  Plus,
  Inbox,
} from "lucide-react";
import { cn } from "@/lib/utils";

/* ════════════════════════════════════════════════════════════════════════════
 * Shared theme tokens - used by Professor and Researcher screens.
 * These resolve to CSS custom properties injected by the AppShell root
 * wrapper for both light & dark themes.
 * ════════════════════════════════════════════════════════════════════════════ */
export const T = {
  bg: "var(--bg)",
  surface: "var(--bg-subtle)",
  surfaceAlt: "var(--bg-subtle)",
  border: "var(--border)",
  text: "var(--text-primary)",
  textSec: "var(--text-secondary)",
  textMuted: "var(--text-secondary)",
  textDim: "var(--text-secondary)",
  accent: "var(--accent)",
  accentContrast: "var(--accent-contrast)",
  success: "#10B981",
  danger: "#EF4444",
  warning: "#F59E0B",
};

export const SYS_FONT = "system-ui, sans-serif";
export const EASE = [0.25, 1, 0.5, 1] as const;

/* ══ Reduced-motion detection ═══════════════════════════════════════════ */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

/* ══ Count-up animation hook ═══════════════════════════════════════════ */
export function useCountUp(value: number, duration = 600): number {
  const reduced = usePrefersReducedMotion();
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);
  const rafRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (reduced) {
      fromRef.current = value;
      return;
    }
    const from = fromRef.current;
    const to = value;
    if (from === to) return;
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(from + (to - from) * eased));
      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        fromRef.current = to;
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      fromRef.current = value;
    };
  }, [value, duration, reduced]);

  return reduced ? value : display;
}

/* ════════════════════════════════════════════════════════════════════════════
 * Shared Breadcrumb - neutral pill, icon differs per section.
 * ════════════════════════════════════════════════════════════════════════════ */
export function Breadcrumb({
  icon: Icon,
  label,
}: {
  icon: typeof ClipboardList;
  label: string;
}) {
  return (
    <div
      className="mb-1.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
      style={{
        background: T.surface,
        color: T.textSec,
        border: `1px solid ${T.border}`,
        fontFamily: SYS_FONT,
      }}
    >
      <Icon className="h-3 w-3" style={{ color: T.textSec }} />
      {label}
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * Shared PageWrapper - min-h-full flex col, no dead space below content.
 * ════════════════════════════════════════════════════════════════════════════ */
export function PageWrapper({
  children,
  className,
  maxWidth = "max-w-6xl",
}: {
  children: React.ReactNode;
  className?: string;
  maxWidth?: string;
}) {
  return (
    <div
      className={cn("flex min-h-full flex-col", className)}
      style={{ background: T.bg, color: T.text, fontFamily: SYS_FONT }}
    >
      <div className={cn("mx-auto w-full flex-1 px-4 py-6 lg:px-8 lg:py-8", maxWidth)}>
        {children}
      </div>
    </div>
  );
}
