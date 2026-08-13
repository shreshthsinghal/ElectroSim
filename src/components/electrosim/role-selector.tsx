"use client";

import { motion } from "framer-motion";
import {
  GraduationCap,
  Presentation,
  Microscope,
  ArrowRight,
  ArrowLeft,
  Sparkles,
} from "lucide-react";
import { useElectrosimStore, type UserRole } from "@/lib/store";
import { cn } from "@/lib/utils";

const ROLES: {
  id: UserRole;
  title: string;
  icon: typeof GraduationCap;
  desc: string;
  features: string[];
  color: string;
  bgGradient: string;
}[] = [
  {
    id: "student",
    title: "I'm a Student",
    icon: GraduationCap,
    desc: "Learn electrochemistry through interactive simulations and quizzes",
    features: [
      "Interactive tutorials with live CV updates",
      "Parameter exploration playground",
      "Mechanism identification quizzes",
      "Guided FOWA exercises",
      "Progress tracking with badges",
    ],
    color: "#3B82F6",
    bgGradient: "from-blue-500/10 to-cyan-500/5",
  },
  {
    id: "professor",
    title: "I'm a Professor",
    icon: Presentation,
    desc: "Create assignments, grade submissions, and deliver interactive lectures",
    features: [
      "Create & assign CV analysis problems",
      "Auto-grading dashboard with student results",
      "Lecture mode with live annotations",
      "Comparative catalyst benchmarking",
      "Custom validation datasets",
    ],
    color: "#8B5CF6",
    bgGradient: "from-violet-500/10 to-purple-500/5",
  },
  {
    id: "researcher",
    title: "I'm a Researcher",
    icon: Microscope,
    desc: "Advanced analysis tools for publication-ready electrocatalysis research",
    features: [
      "Multi-scan FOWA with consistency checks",
      "Batch processing of multiple CVs",
      "Publication figure export (JACS, ACS Catal.)",
      "Tafel analysis & TOF calculation",
      "REST API for integration with Python/MATLAB",
    ],
    color: "#10B981",
    bgGradient: "from-emerald-500/10 to-teal-500/5",
  },
];

export function RoleSelector() {
  const setRole = useElectrosimStore((s) => s.setRole);
  const setView = useElectrosimStore((s) => s.setView);

  const handleSelect = (role: UserRole) => {
    setRole(role);
  };

  const handleBack = () => {
    setView("landing");
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100">
      {/* Header */}
      <header className="border-b border-slate-200 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <button
            onClick={handleBack}
            className="flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </button>
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-cyan-500" />
            <span className="font-bold tracking-tight text-slate-900">ElectroSim</span>
          </div>
        </div>
      </header>

      {/* Main content */}
      <div className="mx-auto max-w-6xl px-6 py-16">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="mb-12 text-center"
        >
          <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
            How will you use ElectroSim?
          </h1>
          <p className="mt-4 text-lg text-slate-600">
            Choose your role to get a tailored experience. You can switch anytime.
          </p>
        </motion.div>

        <div className="grid gap-6 md:grid-cols-3">
          {ROLES.map((role, idx) => (
            <motion.button
              key={role.id}
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: idx * 0.1 }}
              whileHover={{ y: -4 }}
              onClick={() => handleSelect(role.id)}
              className={cn(
                "group relative overflow-hidden rounded-2xl border-2 border-slate-200 bg-white p-8 text-left transition-all hover:border-transparent hover:shadow-xl",
                "focus:outline-none focus:ring-2 focus:ring-offset-2",
              )}
              style={{ ["--role-color" as string]: role.color }}
            >
              {/* Gradient overlay on hover */}
              <div
                className={cn(
                  "absolute inset-0 bg-gradient-to-br opacity-0 transition-opacity group-hover:opacity-100",
                  role.bgGradient,
                )}
              />

              {/* Content */}
              <div className="relative">
                {/* Icon */}
                <div
                  className="mb-6 inline-flex h-14 w-14 items-center justify-center rounded-xl"
                  style={{ backgroundColor: `${role.color}15` }}
                >
                  <role.icon
                    className="h-7 w-7"
                    style={{ color: role.color }}
                  />
                </div>

                {/* Title */}
                <h3 className="mb-2 text-xl font-bold text-slate-900">
                  {role.title}
                </h3>

                {/* Description */}
                <p className="mb-6 text-sm text-slate-600">
                  {role.desc}
                </p>

                {/* Features */}
                <ul className="space-y-2">
                  {role.features.map((feature, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2 text-xs text-slate-700"
                    >
                      <span
                        className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: role.color }}
                      />
                      {feature}
                    </li>
                  ))}
                </ul>

                {/* CTA */}
                <div
                  className="mt-8 flex items-center gap-1 text-sm font-semibold transition-colors"
                  style={{ color: role.color }}
                >
                  Get Started
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </div>
              </div>

              {/* Bottom accent bar */}
              <div
                className="absolute bottom-0 left-0 right-0 h-1 origin-left scale-x-0 transition-transform group-hover:scale-x-100"
                style={{ backgroundColor: role.color }}
              />
            </motion.button>
          ))}
        </div>

        {/* Footer note */}
        <p className="mt-12 text-center text-sm text-slate-500">
          All roles include access to the Simulation Studio and AI Mechanism Analysis.
          <br />
          Role-specific features can be mixed — switch anytime from the sidebar.
        </p>
      </div>
    </div>
  );
}
