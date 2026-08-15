"use client";

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  ArrowLeft,
  Sun,
  Moon,
  GraduationCap,
  Presentation,
  Microscope,
} from "lucide-react";
import { useElectrosimStore, type UserRole } from "@/lib/store";

/* ════════════════════════════════════════════════════════════════════════════
 * Role Selector — matches landing page design system exactly
 * Single accent color, same logo, theme carryover
 * ════════════════════════════════════════════════════════════════════════════ */

// ── Same Gestalt logo mark from the landing page ────────────────────────────
function LogoMark({ size = 28, color = "currentColor" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M8 10 L8 38 M8 10 L34 10 M8 24 L26 24 M8 38 L34 38"
        stroke={color}
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M34 10 C36 10, 38 14, 40 24 C42 34, 44 38, 46 38"
        stroke={color}
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
        opacity="0.7"
      />
    </svg>
  );
}

// ── Role data (no per-card colors — single accent only) ─────────────────────
const ROLES: {
  id: UserRole;
  title: string;
  icon: typeof GraduationCap;
  desc: string;
  features: string[];
}[] = [
  {
    id: "student",
    title: "I'm a Student",
    icon: GraduationCap,
    desc: "Learn electrochemistry through interactive simulations and quizzes.",
    features: [
      "Interactive tutorials with live CV updates",
      "Parameter exploration playground",
      "Mechanism identification quizzes",
      "Guided FOWA exercises",
    ],
  },
  {
    id: "professor",
    title: "I'm a Professor",
    icon: Presentation,
    desc: "Create assignments, grade submissions, and deliver interactive lectures.",
    features: [
      "Create & assign CV analysis problems",
      "Auto-grading dashboard with student results",
      "Lecture mode with live annotations",
      "Comparative catalyst benchmarking",
    ],
  },
  {
    id: "researcher",
    title: "I'm a Researcher",
    icon: Microscope,
    desc: "Advanced analysis tools for publication-ready electrocatalysis research.",
    features: [
      "Multi-scan FOWA with consistency checks",
      "Batch processing of multiple CVs",
      "Publication figure export (JACS, ACS Catal.)",
      "Tafel analysis & TOF calculation",
    ],
  },
];

export function RoleSelector() {
  const setRole = useElectrosimStore((s) => s.setRole);
  const setView = useElectrosimStore((s) => s.setView);

  // Theme — carry over from landing page via a shared event system
  const [theme, setTheme] = useState<"light" | "dark">("dark");

  useEffect(() => {
    if (typeof window === "undefined") return;
    // Check for theme set by the landing page
    const stored = (window as any).__electrosimTheme;
    const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
    const initial = stored || (prefersDark ? "dark" : "light");
    queueMicrotask(() => {
      setTheme(initial as "light" | "dark");
      (window as any).__electrosimTheme = initial;
    });
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "light" ? "dark" : "light";
      if (typeof window !== "undefined") (window as any).__electrosimTheme = next;
      return next;
    });
  }, []);

  const handleSelect = (role: UserRole) => {
    setRole(role);
  };

  const handleBack = () => {
    setView("landing");
  };

  const handleSkip = () => {
    setRole("researcher"); // default to researcher for skip
  };

  const prefersReducedMotion = typeof window !== "undefined"
    && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  // Theme tokens
  const themeVars = theme === "light"
    ? {
        "--bg": "#FFFFFF",
        "--bg-subtle": "#FAFAFA",
        "--text-primary": "#0A0A0A",
        "--text-secondary": "#6B7280",
        "--border": "#E5E7EB",
        "--accent": "#2563EB",
        "--accent-contrast": "#FFFFFF",
      }
    : {
        "--bg": "#0A0A0B",
        "--bg-subtle": "#111113",
        "--text-primary": "#F5F5F5",
        "--text-secondary": "#9CA3AF",
        "--border": "#27272A",
        "--accent": "#3B82F6",
        "--accent-contrast": "#0A0A0B",
      };

  return (
    <div
      data-theme={theme}
      style={{
        ...themeVars,
        background: "var(--bg)",
        color: "var(--text-primary)",
        minHeight: "100vh",
        transition: "background 0.3s, color 0.3s",
      }}
    >
      {/* ── Top bar ──────────────────────────────────────────────────────── */}
      <header
        className="sticky top-0 z-50"
        style={{
          background: "var(--bg)",
          borderBottom: "1px solid var(--border)",
        }}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 h-16">
          {/* Back link */}
          <button
            onClick={handleBack}
            className="flex items-center gap-1.5 text-sm font-medium transition-colors hover:opacity-80"
            style={{ color: "var(--text-secondary)" }}
          >
            <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" />
            Back to Home
          </button>

          {/* Logo + wordmark */}
          <div className="flex items-center gap-2.5">
            <LogoMark size={24} color="var(--text-primary)" />
            <span
              className="font-bold tracking-tight text-base"
              style={{ fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}
            >
              ElectroSim
            </span>
          </div>

          {/* Theme toggle */}
          <button
            onClick={toggleTheme}
            className="relative h-9 w-9 rounded-lg flex items-center justify-center transition-colors hover:bg-[var(--bg-subtle)]"
            aria-label="Toggle theme"
            style={{ border: "1px solid var(--border)" }}
          >
            <AnimatePresence mode="wait">
              {theme === "light" ? (
                <motion.div
                  key="sun"
                  initial={{ rotate: -90, opacity: 0 }}
                  animate={{ rotate: 0, opacity: 1 }}
                  exit={{ rotate: 90, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                >
                  <Sun className="h-4 w-4" style={{ color: "var(--text-primary)" }} />
                </motion.div>
              ) : (
                <motion.div
                  key="moon"
                  initial={{ rotate: 90, opacity: 0 }}
                  animate={{ rotate: 0, opacity: 1 }}
                  exit={{ rotate: -90, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                >
                  <Moon className="h-4 w-4" style={{ color: "var(--text-primary)" }} />
                </motion.div>
              )}
            </AnimatePresence>
          </button>
        </div>
      </header>

      {/* ── Main content ────────────────────────────────────────────────── */}
      <div className="mx-auto max-w-5xl px-5 py-16">
        {/* Header */}
        <motion.div
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="mb-12 text-center"
        >
          <h1
            className="text-4xl sm:text-5xl font-bold tracking-tight mb-3"
            style={{
              color: "var(--text-primary)",
              fontFamily: "var(--font-space-grotesk), system-ui, sans-serif",
            }}
          >
            How will you use ElectroSim?
          </h1>
          <p className="text-base" style={{ color: "var(--text-secondary)" }}>
            Choose your role to get a tailored experience. You can switch anytime.
          </p>
          <p className="mt-1.5 text-sm" style={{ color: "var(--text-secondary)", opacity: 0.85 }}>
            Role sets your default view — every feature remains accessible from any role.
          </p>
        </motion.div>

        {/* Role cards */}
        <div className="grid gap-5 md:grid-cols-3">
          {ROLES.map((role, idx) => (
            <motion.button
              key={role.id}
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.4,
                delay: prefersReducedMotion ? 0 : 0.15 + idx * 0.08,
              }}
              whileHover={prefersReducedMotion ? {} : { y: -2 }}
              onClick={() => handleSelect(role.id)}
              className="group relative rounded-xl p-7 text-left transition-all focus:outline-none focus:ring-2 focus:ring-offset-2"
              style={{
                background: "var(--bg-subtle)",
                border: "1px solid var(--border)",
                // @ts-expect-error — CSS custom property
                "--focus-ring-color": "var(--accent)",
              }}
            >
              {/* Icon badge — same treatment for ALL cards (no per-card hue) */}
              <div
                className="mb-5 inline-flex h-12 w-12 items-center justify-center rounded-lg transition-colors group-hover:border-[var(--accent)]"
                style={{
                  background: "var(--bg)",
                  border: "1px solid var(--border)",
                }}
              >
                <role.icon
                  className="h-5 w-5 transition-colors group-hover:text-[var(--accent)]"
                  style={{ color: "var(--text-secondary)" }}
                />
              </div>

              {/* Title */}
              <h3
                className="mb-2 text-lg font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                {role.title}
              </h3>

              {/* Description */}
              <p className="mb-5 text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                {role.desc}
              </p>

              {/* Features */}
              <ul className="space-y-2 mb-7">
                {role.features.map((feature, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2 text-xs"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <span
                      className="mt-1 h-1 w-1 shrink-0 rounded-full"
                      style={{ background: "var(--accent)" }}
                    />
                    {feature}
                  </li>
                ))}
              </ul>

              {/* Get Started link — same accent for ALL cards */}
              <div
                className="flex items-center gap-1 text-sm font-semibold transition-colors"
                style={{ color: "var(--accent)" }}
              >
                Get Started
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
              </div>

              {/* Hover border accent */}
              <div
                className="absolute bottom-0 left-0 right-0 h-0.5 origin-left scale-x-0 transition-transform duration-300 group-hover:scale-x-100"
                style={{ background: "var(--accent)" }}
              />
            </motion.button>
          ))}
        </div>

        {/* Footnote */}
        <motion.p
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: prefersReducedMotion ? 0 : 0.5 }}
          className="mt-10 text-center text-sm leading-relaxed"
          style={{ color: "var(--text-secondary)" }}
        >
          All roles include access to the Simulation Studio and Automated Mechanism Analysis.
          <br />
          Role-specific features can be mixed — switch anytime from the sidebar.
        </motion.p>

        {/* Skip option */}
        <motion.div
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: prefersReducedMotion ? 0 : 0.6 }}
          className="mt-4 text-center"
        >
          <button
            onClick={handleSkip}
            className="inline-flex items-center gap-1 text-xs font-medium transition-opacity hover:opacity-80"
            style={{ color: "var(--text-secondary)" }}
          >
            Not sure yet? Skip and explore the Studio
            <ArrowRight className="h-3 w-3" />
          </button>
        </motion.div>
      </div>
    </div>
  );
}
