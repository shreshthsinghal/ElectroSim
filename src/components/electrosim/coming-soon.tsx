"use client";

import { motion } from "framer-motion";
import { Sparkles, Construction } from "lucide-react";

interface ComingSoonProps {
  title: string;
  description: string;
  phase: string;
}

export function ComingSoon({ title, description, phase }: ComingSoonProps) {
  return (
    <div className="min-h-screen p-6 lg:p-10 flex items-center justify-center">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="max-w-lg text-center"
      >
        <div className="mb-6 inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-[#06B6D4]/10 border border-[#06B6D4]/30">
          <Construction className="h-8 w-8 text-[#06B6D4]" />
        </div>

        <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-[#8B5CF6]/30 bg-[#8B5CF6]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#8B5CF6]">
          <Sparkles className="h-3 w-3" />
          {phase}
        </div>

        <h1 className="mb-3 text-2xl font-bold" style={{ color: "var(--text-primary)" }}>
          {title}
        </h1>

        <p className="mb-8 text-[14px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          {description}
        </p>

        <div className="rounded-xl border p-6 text-left" style={{ borderColor: "var(--border)", background: "var(--bg-subtle)" }}>
          <div className="mb-2 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
            What to expect
          </div>
          <p className="text-[13px]" style={{ color: "var(--text-secondary)" }}>
            This feature will return with {phase.toLowerCase()}. The simulator and the
            mechanism analysis work now: open them from the sidebar.
          </p>
        </div>
      </motion.div>
    </div>
  );
}
