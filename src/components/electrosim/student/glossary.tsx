"use client";

import { useMemo, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  BookOpen,
  Search,
  ChevronDown,
  FlaskConical,
  Sliders,
  Activity,
  GitBranch,
  Filter,
  ArrowRight,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useElectrosimStore } from "@/lib/store";

/* ══ Muted taxonomy colors (separate from brand accent) ═════════════════════ */
const TAG_COLORS = {
  Theory: "#7C86A8",
  Parameter: "#5FA8A0",
  Method: "#B08B57",
  Mechanism: "#9B7FC7",
} as const;

const C = {
  bg: "var(--bg)",
  surface: "var(--bg-subtle)",
  border: "var(--border)",
  text: "var(--text-primary)",
  textSec: "var(--text-secondary)",
  textMuted: "var(--text-secondary)",
  accent: "var(--accent)",
};

type Category = "Theory" | "Parameter" | "Method" | "Mechanism";

interface GlossaryEntry {
  id: string;
  term: string;
  category: Category;
  symbol?: string;
  short: string;
  long: string;
  equation?: string;
  related?: string[];
  seeInAction?: { label: string; view: string };
}

const CATEGORY_META: Record<Category, { color: string; icon: typeof FlaskConical }> = {
  Theory: { color: TAG_COLORS.Theory, icon: BookOpen },
  Parameter: { color: TAG_COLORS.Parameter, icon: Sliders },
  Method: { color: TAG_COLORS.Method, icon: Activity },
  Mechanism: { color: TAG_COLORS.Mechanism, icon: GitBranch },
};

/* ══ Glossary data (structured for search/filter/cross-linking) ════════════ */
const GLOSSARY: GlossaryEntry[] = [
  // ── Theory ─────────────────────────────────────────────────────────────────
  { id: "cv", term: "Cyclic Voltammetry", category: "Theory", short: "A potentiodynamic electrochemical measurement where the electrode potential is swept linearly between two limits.", long: "In cyclic voltammetry (CV), the working electrode potential is ramped linearly versus time between a starting potential and a switching potential, then swept back. The resulting current-potential curve reveals redox potentials, electron-transfer kinetics, and coupled chemical mechanisms.", related: ["diffusion", "nernst", "peak-potential", "peak-current"], seeInAction: { label: "Try the Simulation Studio", view: "studio" } },
  { id: "diffusion", term: "Diffusion", category: "Theory", short: "Mass transport driven by a concentration gradient, governed by Fick's laws.", long: "Diffusion is the spontaneous movement of species from high to low concentration. Fick's second law is the PDE that the simulator solves. The diffusion coefficient D sets how quickly analyte reaches the electrode.", equation: "∂C/∂t = D · ∂²C/∂x²", related: ["diffusion-coefficient", "fick"], seeInAction: { label: "Try the Simulation Studio", view: "studio" } },
  { id: "nernst", term: "Nernst Equation", category: "Theory", short: "Relates the reduction potential to the standard potential and species activities.", long: "At 25°C with unit activities: E = E° − (59/n) mV·log₁₀(Q). In CV the Nernst equation pins surface concentrations to the electrode potential.", equation: "E = E° − (RT/nF) · ln(Q)", related: ["formal-potential", "butler-volmer"] },
  { id: "butler-volmer", term: "Butler-Volmer Equation", category: "Theory", short: "Describes how electron-transfer rate depends on electrode potential and transfer coefficient α.", long: "The Butler-Volmer formalism captures quasi-reversible kinetics where the electron-transfer step is rate-limiting. α weights the forward vs backward activation barrier — typically ≈ 0.5 for symmetric barriers.", equation: "i = i₀ · [exp(−αnFη/RT) − exp((1−α)nFη/RT)]", related: ["transfer-coefficient", "standard-rate-constant"] },
  { id: "mass-transport", term: "Mass Transport", category: "Theory", short: "Movement of electroactive species to/from the electrode — diffusion, convection, and migration.", long: "In CV, diffusion is the dominant mass-transport mode. Adding convection (e.g. RDE) or supporting electrolyte (suppresses migration) changes the transport equations.", related: ["diffusion", "levich"] },
  { id: "double-layer", term: "Double Layer", category: "Theory", short: "The charged interfacial region at the electrode surface that stores capacitance.", long: "The double layer is a thin (nm-scale) region where ions accumulate to balance the electrode charge. It produces a capacitive current that is not Faradaic (not from electron transfer).", related: ["capacitive-current", "faradaic-current"] },
  { id: "faradaic-current", term: "Faradaic Current", category: "Theory", short: "Current from actual electron transfer across the electrode-solution interface.", long: "Faradaic current is the signal of interest in CV — it results from oxidation or reduction of the analyte. It follows Faraday's law: Q = n·F·N, where N is the moles of species reacted.", equation: "Q = n · F · N", related: ["capacitive-current", "faraday"] },
  { id: "capacitive-current", term: "Capacitive Current", category: "Theory", short: "Non-Faradaic current from charging the electrode double-layer capacitance.", long: "i_c = C_dl · v, where C_dl is the double-layer capacitance and v is the scan rate. This current is proportional to scan rate (not √v like Faradaic current), which is the basis for distinguishing the two.", equation: "i_c = C_dl · v", related: ["double-layer", "faradaic-current", "scan-rate"] },

  // ── Parameters ─────────────────────────────────────────────────────────────
  { id: "lambda", term: "Lambda", symbol: "λ", category: "Parameter", short: "Dimensionless catalytic parameter controlling the reversible-to-catalytic transition.", long: "λ = k_cat · RT / (nFv). λ ≪ 1: the catalyst behaves as a plain reversible couple (duck-shaped CV). λ ≳ 10: pure kinetic conditions (S-shaped plateau, no return peak). The transition between these regimes is what FOWA analysis exploits.", equation: "λ = k_cat · RT / (nFv)", related: ["kcat", "scan-rate", "fowa"], seeInAction: { label: "Explore λ in the Parameter Explorer", view: "explorer" } },
  { id: "scan-rate", term: "Scan Rate", symbol: "v", category: "Parameter", short: "The speed at which the electrode potential changes, in mV/s.", long: "Scan rate controls the experimental timescale. Higher rates probe faster kinetics but increase capacitive current. Peak current scales with √v for diffusion-controlled processes (Randles-Ševčík).", equation: "i_p ∝ √v", related: ["randles-sevcik", "capacitive-current", "lambda"], seeInAction: { label: "Try the Scan Rate Overlay tool", view: "scan-overlay" } },
  { id: "peak-potential", term: "Peak Potential", symbol: "E_p", category: "Parameter", short: "The potential at which the current reaches its maximum value.", long: "E_pc (cathodic peak) and E_pa (anodic peak) are the key potentials. Their separation ΔE_p is a diagnostic for reversibility.", related: ["peak-separation", "peak-current", "formal-potential"] },
  { id: "peak-current", term: "Peak Current", symbol: "i_p", category: "Parameter", short: "The maximum current at the peak potential.", long: "i_pc (cathodic) and i_pa (anodic). Their ratio |i_pa/i_pc| ≈ 1 for reversible, < 1 for EC, > 1 for CE mechanisms (measured with Nicholson's baseline correction).", related: ["peak-potential", "randles-sevcik", "peak-ratio"] },
  { id: "peak-separation", term: "Peak Separation", symbol: "ΔE_p", category: "Parameter", short: "Voltage difference between anodic and cathodic peaks.", long: "ΔE_p = |E_pa − E_pc|. For a reversible 1-electron process at 25°C: ΔE_p = 59 mV. Larger values indicate quasi-reversible or irreversible kinetics.", equation: "ΔE_p = 59/n mV (reversible, 25°C)", related: ["peak-potential", "nicholson", "reversible"] },
  { id: "peak-ratio", term: "Peak Current Ratio", symbol: "|i_pa/i_pc|", category: "Parameter", short: "Ratio of anodic to cathodic peak currents.", long: "≈ 1.0: reversible. < 1: EC mechanism (product consumed). > 1: CE mechanism (forward current throttled by the preceding chemical step). → 0: catalytic (EC') or ECE.", related: ["peak-current", "ec-mechanism", "ce-mechanism"] },
  { id: "half-wave-potential", term: "Half-Wave Potential", symbol: "E₁/₂", category: "Parameter", short: "The potential at which the current is half the plateau/peak value.", long: "E₁/₂ ≈ E° for reversible systems. Used in FOWA to locate the 'foot of the wave' region for kinetic extraction.", related: ["formal-potential", "fowa"] },
  { id: "diffusion-coefficient", term: "Diffusion Coefficient", symbol: "D", category: "Parameter", short: "How fast molecules move through solution (cm²/s).", long: "Typical values: ~10⁻⁵ cm²/s for small molecules, 10⁻⁶ for larger complexes. Extracted from the Randles-Ševčík equation.", equation: "D = (i_p / (2.69×10⁵ · n^1.5 · A · √v · C))²", related: ["randles-sevcik", "diffusion"], seeInAction: { label: "See D in Kinetic Parameters", view: "studio" } },
  { id: "standard-rate-constant", term: "Standard Rate Constant", symbol: "k₀", category: "Parameter", short: "Intrinsic electron-transfer rate at the formal potential (cm/s).", long: "Extracted via Nicholson's working curve from ΔE_p. k₀ > 0.1 cm/s: reversible. k₀ < 10⁻³ cm/s: irreversible (exact limits depend on scan rate).", related: ["nicholson", "butler-volmer", "transfer-coefficient"], seeInAction: { label: "See k₀ in Kinetic Parameters", view: "studio" } },
  { id: "transfer-coefficient", term: "Transfer Coefficient", symbol: "α", category: "Parameter", short: "Symmetry of the activation energy barrier (0–1, typically ≈ 0.5).", long: "α = 0.5: symmetric barrier. Extracted from the peak shape of an irreversible wave: |E_p − E_p/2| = 47.7/(αn) mV at 25 °C.", equation: "α = 47.7 mV / (n·|E_p − E_p/2|) (irreversible)", related: ["butler-volmer", "standard-rate-constant"], seeInAction: { label: "See α in the Simulation Studio", view: "studio" } },
  { id: "overpotential", term: "Overpotential", symbol: "η", category: "Parameter", short: "Extra potential beyond the thermodynamic value needed to drive a reaction.", long: "η = E − E°. Lower overpotential = better catalyst. The Tafel slope (dη/d log i) measures how quickly current rises with overpotential.", equation: "η = E − E°", related: ["tafel-slope", "formal-potential"] },
  { id: "tafel-slope", term: "Tafel Slope", category: "Parameter", short: "Rate of potential change per decade of current (mV/decade).", long: "Extracted from the rising part of the catalytic wave (log i vs η). Lower Tafel slope = more efficient catalyst. Typical: 30–120 mV/dec.", equation: "slope = dη / d(log i)", related: ["overpotential", "tof"], seeInAction: { label: "See Tafel slope in the Studio", view: "studio" } },
  { id: "tof", term: "Turnover Frequency", symbol: "TOF", category: "Parameter", short: "Catalytic events per second per catalyst molecule (s⁻¹).", long: "TOF = k_cat for EC' mechanism. Extracted via FOWA: TOF = λ · nFv / RT. The key metric for catalyst comparison.", equation: "TOF = k_cat (for EC')", related: ["kcat", "fowa", "lambda"], seeInAction: { label: "See TOF in the Studio", view: "studio" } },

  // ── Methods ───────────────────────────────────────────────────────────────
  { id: "randles-sevcik", term: "Randles-Ševčík Equation", category: "Method", short: "Predicts the reversible peak current from D, v, and C.", long: "i_p = 2.69×10⁵ · n^1.5 · A · D^0.5 · v^0.5 · C. Used to extract D from experimental peak currents, or to validate that a simulated peak matches theory.", equation: "i_p = 2.69×10⁵ · n^1.5 · A · √D · √v · C", related: ["peak-current", "diffusion-coefficient", "scan-rate"], seeInAction: { label: "See validation in the Studio", view: "studio" } },
  { id: "fowa", term: "Foot of the Wave Analysis", category: "Method", short: "Extracts catalytic rate constants from the rising part of the catalytic wave.", long: "Developed by Costentin, Drouet, Robert & Savéant (2012). At the 'foot' of the wave, substrate depletion and side reactions have not set in yet, so the current follows the pure-kinetic EC′ law. Plotting i/i_p⁰ against 1/(1+exp[F(E−E°)/RT]) gives a straight line whose slope yields k_cat; the ideal plateau is ψ_cat = √λ.", equation: "ψ_cat = √λ", related: ["lambda", "kcat", "tof"], seeInAction: { label: "Try the Guided FOWA tutorial", view: "guided-fowa" } },
  { id: "nicholson", term: "Nicholson Working Curve", category: "Method", short: "Relates peak separation ΔE_p to the dimensionless kinetic parameter ψ.", long: "Developed by Nicholson (1965). Maps ΔE_p → ψ → k₀. The standard method for extracting standard rate constants from quasi-reversible CVs.", equation: "k₀ = ψ · √(πDnFv/RT)", related: ["peak-separation", "standard-rate-constant"], seeInAction: { label: "See k₀ in the Studio", view: "studio" } },
  { id: "levich", term: "Levich Equation", category: "Method", short: "Predicts the limiting current at a rotating disk electrode (RDE).", long: "i_L = 0.62 · n · F · A · D^(2/3) · ω^(1/2) · ν^(−1/6) · C. Used in RDE experiments to extract D or study mass-transport-limited catalysis.", equation: "i_L = 0.62 · nFA · D^(2/3) · ω^(1/2) · ν^(−1/6) · C", related: ["diffusion-coefficient", "koutecky-levich"] },
  { id: "koutecky-levich", term: "Koutecký-Levich Analysis", category: "Method", short: "Separates kinetic and mass-transport contributions at different rotation rates.", long: "Plot 1/i vs 1/√ω. The intercept gives the kinetic current i_K (independent of mass transport), from which k_cat can be extracted.", equation: "1/i = 1/i_K + 1/(0.62·nFA·D^(2/3)·ω^(1/2)·ν^(−1/6)·C)", related: ["levich", "tof"] },
  { id: "fwhm", term: "Full Width at Half Maximum", symbol: "FWHM", category: "Method", short: "Peak width at half the peak current — a diagnostic for reversibility.", long: "For a diffusing species the usual width measure is |E_p − E_p/2|: 56.5/n mV when reversible and 47.7/(αn) mV when irreversible (25 °C). A full width at half maximum of 90.6/n mV applies to a reversible surface-confined (adsorbed) couple.", equation: "|E_p − E_p/2| = 56.5/n mV (reversible, diffusing)", related: ["transfer-coefficient", "peak-potential"] },

  // ── Mechanisms ────────────────────────────────────────────────────────────
  { id: "reversible", term: "Reversible (E)", category: "Mechanism", short: "Single, clean electron transfer with no coupled chemistry.", long: "O + e⁻ ⇌ R. ΔE_p = 59/n mV, |i_pa/i_pc| = 1.0. The benchmark for all other mechanisms.", equation: "O + e⁻ ⇌ R", related: ["peak-separation", "peak-ratio", "randles-sevcik"], seeInAction: { label: "Try the Mechanism Quiz", view: "quiz" } },
  { id: "quasi-e", term: "Quasi-Reversible (Quasi-E)", category: "Mechanism", short: "Sluggish electron transfer — ΔE_p > 59 mV but ratio ≈ 1.", long: "Same as E but with slow interfacial kinetics. Peak separation increases with scan rate. Nicholson's working curve is used to extract k₀.", related: ["nicholson", "standard-rate-constant", "peak-separation"], seeInAction: { label: "Try the Mechanism Quiz", view: "quiz" } },
  { id: "ec-mechanism", term: "Following Chemical Reaction (EC)", category: "Mechanism", short: "Product R is consumed by a chemical reaction after electron transfer.", long: "O + e⁻ → R → P. The anodic return peak shrinks or disappears. |i_pa/i_pc| < 1. The rate of the chemical step can be extracted from the peak ratio.", equation: "O + e⁻ → R → P", related: ["peak-ratio", "ce-mechanism"], seeInAction: { label: "Try the Mechanism Quiz", view: "quiz" } },
  { id: "ce-mechanism", term: "Preceding Chemical Reaction (CE)", category: "Mechanism", short: "A chemical equilibrium produces the electroactive species before electron transfer.", long: "Z ⇌ O, then O + e⁻ → R. The forward current is throttled by the chemical step, so the wave flattens into a kinetic plateau below the pure-E peak, and the return peak looks large relative to it (i_pa/i_pc > 1). Slower scans give the equilibrium time to keep up and the wave grows toward pure E.", equation: "Z ⇌ O, then O + e⁻ → R", related: ["ec-mechanism", "peak-separation"], seeInAction: { label: "Try the Mechanism Quiz", view: "quiz" } },
  { id: "ece-mechanism", term: "Multi-Step (ECE)", category: "Mechanism", short: "Two electron transfers separated by a chemical step.", long: "O + e⁻ → R, R → P (chemical), P + e⁻ → Q. If P is easier to reduce, both electrons flow in one enhanced forward wave (up to twice the one-electron current); if it is harder, a second wave appears at more negative potential. The first couple's return peak shrinks; a return peak for P/Q may appear.", equation: "O →(e⁻) R →(chem) P →(e⁻) Q", related: ["ec-mechanism", "peak-separation"], seeInAction: { label: "Try the Mechanism Quiz", view: "quiz" } },
  { id: "ee-mechanism", term: "Consecutive (EE)", category: "Mechanism", short: "Two independent electron transfers at different potentials.", long: "O + e⁻ ⇌ R₁, R₁ + e⁻ ⇌ R₂. When the two formal potentials are well separated (≳ 150 mV), the CV shows two distinct peaks on both the forward and reverse scans.", equation: "O →(e⁻) R₁ →(e⁻) R₂", related: ["reversible"], seeInAction: { label: "Try the Mechanism Quiz", view: "quiz" } },
  { id: "ec-prime", term: "Catalytic Regeneration (EC')", category: "Mechanism", short: "Product R regenerates O via reaction with substrate Z.", long: "O + e⁻ → R, then R + Z → O + P. The current reaches a catalytic plateau (S-shaped). λ > 100: total catalysis. This is the mechanism FOWA was designed for.", equation: "O + e⁻ → R; R + Z → O + P", related: ["lambda", "fowa", "tof"], seeInAction: { label: "Try the Guided FOWA tutorial", view: "guided-fowa" } },
  { id: "ecec", term: "Multi-Step Catalysis (ECEC)", category: "Mechanism", short: "Complex multi-step catalytic mechanism with multiple turnovers.", long: "Two E steps and two C steps in sequence. Produces very high catalytic currents. Typical of robust molecular electrocatalysts like Fe-porphyrins for CO₂ reduction.", equation: "E-C-E-C cycle", related: ["ec-prime", "tof"], seeInAction: { label: "Try the Mechanism Quiz", view: "quiz" } },
];

/* ══ Helper: highlight matching substring ═════════════════════════════════ */
function highlightMatch(text: string, query: string): React.ReactNode {
  if (!query.trim()) return text;
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark style={{ background: "var(--accent)", color: "var(--accent-contrast)", borderRadius: 2, padding: "0 2px" }}>
        {text.slice(idx, idx + query.length)}
      </mark>
      {text.slice(idx + query.length)}
    </>
  );
}

export function Glossary() {
  const setView = useElectrosimStore((s) => s.setView);
  const [query, setQuery] = useState("");
  const [activeCats, setActiveCats] = useState<Set<Category>>(new Set());
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const toggleCat = useCallback((c: Category) => {
    setActiveCats((prev) => {
      const next = new Set(prev);
      if (next.has(c)) next.delete(c); else next.add(c);
      return next;
    });
  }, []);

  const toggleExpand = useCallback((id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, []);

  // Filtered results
  const filtered = useMemo(() => {
    return GLOSSARY.filter((g) => {
      if (activeCats.size > 0 && !activeCats.has(g.category)) return false;
      if (!query.trim()) return true;
      const q = query.toLowerCase();
      return g.term.toLowerCase().includes(q) || g.short.toLowerCase().includes(q) || (g.symbol || "").toLowerCase().includes(q);
    });
  }, [query, activeCats]);

  // Dynamic category counts (reflecting current search)
  const counts = useMemo(() => {
    const map: Record<Category, number> = { Theory: 0, Parameter: 0, Method: 0, Mechanism: 0 };
    for (const g of filtered) map[g.category] += 1;
    return map;
  }, [filtered]);

  const scrollToTerm = useCallback((id: string) => {
    setExpanded((prev) => new Set(prev).add(id));
    setTimeout(() => {
      const el = document.getElementById(`glossary-${id}`);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 100);
  }, []);

  const prefersReducedMotion = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  return (
    <div className="min-h-screen" style={{ background: C.bg, color: C.text, fontFamily: "system-ui, sans-serif" }}>
      {/* Header */}
      <header className="border-b px-4 lg:px-8 py-5" style={{ borderColor: C.border, background: C.surface }}>
        <div className="mx-auto max-w-7xl">
          <div className="flex items-center gap-2.5 mb-1.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg" style={{ background: "var(--accent)", color: "var(--accent-contrast)" }}>
              <BookOpen className="h-4.5 w-4.5" />
            </div>
            <h1 className="text-xl font-bold tracking-tight">Concept Glossary</h1>
            <span className="ml-1 text-[11px] font-medium" style={{ color: C.textSec }}>{GLOSSARY.length} terms</span>
          </div>
          <p className="text-[13px] ml-11" style={{ color: C.textSec }}>
            Searchable reference for electrochemistry terms · click any card to expand
          </p>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 lg:px-8 py-6 space-y-5">
        {/* Search + filter bar */}
        <div className="rounded-xl border p-4 space-y-3" style={{ borderColor: C.border, background: C.surface }}>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4" style={{ color: C.textMuted }} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by term, symbol, or description…"
              className="w-full rounded-lg border pl-9 pr-3 py-2.5 text-[13px] outline-none transition-colors"
              style={{ background: C.bg, color: C.text, borderColor: C.border, fontFamily: "system-ui, sans-serif" }}
              onFocus={(e) => { e.target.style.borderColor = C.accent; }}
              onBlur={(e) => { e.target.style.borderColor = C.border; }}
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 text-[11px] mr-1" style={{ color: C.textMuted }}>
              <Filter className="h-3 w-3" /> Filter:
            </div>
            {(Object.keys(CATEGORY_META) as Category[]).map((c) => {
              const meta = CATEGORY_META[c];
              const Icon = meta.icon;
              const active = activeCats.has(c);
              return (
                <button
                  key={c}
                  onClick={() => toggleCat(c)}
                  className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px] font-medium transition-all"
                  style={{
                    borderColor: active ? meta.color : C.border,
                    background: active ? `${meta.color}15` : "transparent",
                    color: active ? meta.color : C.textMuted,
                  }}
                >
                  <Icon className="h-3 w-3" />
                  {c}
                  <span className="ml-1 inline-flex items-center justify-center rounded-full px-1.5 text-[9.5px]" style={{ background: active ? `${meta.color}25` : C.border, color: active ? meta.color : C.textMuted }}>
                    {counts[c]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Results count */}
        <div className="flex items-center justify-between px-1">
          <div className="text-[11.5px]" style={{ color: C.textSec, fontFamily: "system-ui, sans-serif" }}>
            Showing <span style={{ color: C.text }}>{filtered.length}</span> of {GLOSSARY.length} terms
          </div>
          {expanded.size > 0 && (
            <button onClick={() => setExpanded(new Set())} className="text-[11px] transition-colors hover:opacity-70" style={{ color: C.textMuted }}>
              Collapse all
            </button>
          )}
        </div>

        {/* Term grid */}
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed p-10 text-center" style={{ borderColor: C.border }}>
            <Search className="mx-auto h-7 w-7" style={{ color: C.textMuted }} />
            <p className="mt-2 text-[13px]" style={{ color: C.textSec }}>No terms match your search.</p>
          </div>
        ) : (
          <motion.div layout className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((g) => {
              const meta = CATEGORY_META[g.category];
              const Icon = meta.icon;
              const isExpanded = expanded.has(g.id);
              return (
                <motion.div
                  key={g.id}
                  id={`glossary-${g.id}`}
                  layout
                  initial={prefersReducedMotion ? {} : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? {} : { opacity: 0 }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
                  className="rounded-xl border p-4 cursor-pointer transition-all"
                  style={{ borderColor: isExpanded ? `${meta.color}60` : C.border, background: C.surface }}
                  onClick={() => toggleExpand(g.id)}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg shrink-0" style={{ background: `${meta.color}15`, color: meta.color }}>
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-semibold truncate flex items-center gap-1.5" style={{ color: C.text, fontFamily: "system-ui, sans-serif" }}>
                          {highlightMatch(g.term, query)}
                          {g.symbol && <span className="text-[11px]" style={{ color: C.textMuted }}>({g.symbol})</span>}
                        </div>
                        <span className="inline-block text-[9.5px] font-semibold uppercase tracking-wider mt-0.5" style={{ color: meta.color }}>
                          {g.category}
                        </span>
                      </div>
                    </div>
                    <ChevronDown className={cn("h-4 w-4 transition-transform shrink-0", isExpanded && "rotate-180")} style={{ color: C.textMuted }} />
                  </div>

                  <p className="mt-2 text-[11.5px] leading-relaxed" style={{ color: C.textSec, fontFamily: "system-ui, sans-serif" }}>
                    {highlightMatch(g.short, query)}
                  </p>

                  <AnimatePresence initial={false}>
                    {isExpanded && (
                      <motion.div
                        initial={prefersReducedMotion ? {} : { opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={prefersReducedMotion ? {} : { opacity: 0, height: 0 }}
                        transition={{ duration: prefersReducedMotion ? 0 : 0.25 }}
                        className="overflow-hidden"
                      >
                        <div className="mt-3 pt-3 border-t text-[11.5px] leading-relaxed space-y-3" style={{ borderColor: `${meta.color}30`, color: C.textSec, fontFamily: "system-ui, sans-serif" }}>
                          {/* Full definition */}
                          <p>{g.long}</p>

                          {/* Equation */}
                          {g.equation && (
                            <div className="rounded-lg p-3 text-center" style={{ background: C.bg, border: `1px solid ${C.border}` }}>
                              <div className="text-[10px] uppercase tracking-wider mb-1" style={{ color: C.textMuted }}>Equation</div>
                              <div className="text-[13px] font-semibold" style={{ color: C.text, fontFamily: "system-ui, sans-serif" }}>{g.equation}</div>
                            </div>
                          )}

                          {/* Related terms */}
                          {g.related && g.related.length > 0 && (
                            <div>
                              <div className="text-[10px] uppercase tracking-wider mb-1.5" style={{ color: C.textMuted }}>Related terms</div>
                              <div className="flex flex-wrap gap-1.5">
                                {g.related.map((rid) => {
                                  const related = GLOSSARY.find((x) => x.id === rid);
                                  if (!related) return null;
                                  return (
                                    <button
                                      key={rid}
                                      onClick={(e) => { e.stopPropagation(); scrollToTerm(rid); }}
                                      className="inline-flex items-center rounded-md border px-2 py-0.5 text-[10.5px] font-medium transition-colors hover:opacity-70"
                                      style={{ borderColor: C.border, color: C.textSec, background: C.bg }}
                                    >
                                      {related.term}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* See in action */}
                          {g.seeInAction && (
                            <button
                              onClick={(e) => { e.stopPropagation(); setView(g.seeInAction!.view as any); }}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold transition-opacity hover:opacity-70"
                              style={{ color: C.accent }}
                            >
                              {g.seeInAction.label} <ArrowRight className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </div>
    </div>
  );
}
