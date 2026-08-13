"use client";

import { useMemo, useState } from "react";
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
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/* ══ Palette ══════════════════════════════════════════════════════════════════ */
const C = {
  bg: "#0A0E1A",
  surface: "#0F1421",
  border: "#1F2937",
  text: "#E5E5E5",
  textSec: "#A3A3A3",
  textMuted: "#737373",
  textDim: "#525252",
  theory: "#3B82F6",     // blue
  parameter: "#06B6D4",  // cyan
  method: "#10B981",     // emerald
  mechanism: "#8B5CF6",  // violet
};

type Category = "Theory" | "Parameter" | "Method" | "Mechanism";

interface GlossaryEntry {
  term: string;
  category: Category;
  symbol?: string;
  short: string;
  long: string;
}

const CATEGORY_META: Record<Category, { color: string; icon: typeof FlaskConical }> = {
  Theory: { color: C.theory, icon: BookOpen },
  Parameter: { color: C.parameter, icon: Sliders },
  Method: { color: C.method, icon: Activity },
  Mechanism: { color: C.mechanism, icon: GitBranch },
};

/* ══ Glossary entries (24 total — exceeds the minimum 20) ════════════════════ */
const GLOSSARY: GlossaryEntry[] = [
  // ── Theory ─────────────────────────────────────────────────────────────────
  {
    term: "Cyclic Voltammetry",
    category: "Theory",
    short: "A potentiodynamic electrochemical measurement where the electrode potential is swept linearly between two limits.",
    long: "In cyclic voltammetry (CV), the working electrode potential is ramped linearly versus time between a starting potential and a switching potential, then swept back. The resulting current-potential curve (a 'voltammogram') reveals redox potentials, electron-transfer kinetics, and coupled chemical mechanisms. CV is the workhorse technique for initial electrochemical characterisation — peak shape, separation, and ratio encode mechanism information.",
  },
  {
    term: "Diffusion",
    category: "Theory",
    short: "Mass transport driven by a concentration gradient, governed by Fick's laws.",
    long: "Diffusion is the spontaneous movement of species from high to low concentration. In CV it is the dominant mass-transport mode (in the absence of convection). Fick's second law (∂C/∂t = D·∂²C/∂x²) is the partial differential equation that the simulator solves. The diffusion coefficient D (cm²/s) sets how quickly analyte reaches the electrode and thus how large the current is.",
  },
  {
    term: "Nernst Equation",
    category: "Theory",
    short: "Relates the reduction potential of a half-cell to the standard potential and the redox species activities.",
    long: "E = E° − (RT/nF)·ln(Q), where Q is the reaction quotient. At 25 °C with unit activities the equation reduces to E = E° − (59/n) mV·log₁₀(Q). In CV the Nernst equation pins the surface concentrations of oxidised/reduced species to the electrode potential, providing the boundary condition for the diffusion PDE.",
  },
  {
    term: "Butler-Volmer Equation",
    category: "Theory",
    short: "Describes how the electron-transfer rate depends on electrode potential and transfer coefficient α.",
    long: "k = k₀·[exp(−α·n·F·η/RT) − exp((1−α)·n·F·η/RT)] for the net current. The Butler-Volmer formalism captures quasi-reversible kinetics where the electron-transfer step is rate-limiting. α (transfer coefficient, 0–1) weights the forward vs backward activation barrier — typically ≈ 0.5 for symmetric barriers.",
  },
  {
    term: "Mass Transport",
    category: "Theory",
    short: "Movement of electroactive species to/from the electrode — diffusion, convection, and migration.",
    long: "Current is limited by how fast analyte reaches the electrode. Three modes contribute: diffusion (concentration gradient), convection (fluid flow, e.g. RDE), and migration (electric field). In a typical CV with supporting electrolyte, migration is suppressed and diffusion dominates — yielding iₚ ∝ √v.",
  },
  {
    term: "Double Layer",
    category: "Theory",
    short: "The charged interfacial layer at the electrode–electrolyte boundary; source of capacitive current.",
    long: "When the electrode is polarised, ions accumulate at the interface forming the electrical double layer (Helmholtz–Perrin, then Gouy–Chapman–Stern). Charging/discharging this layer produces a non-Faradaic capacitive current (i_c = C_dl·v). The double-layer capacitance C_dl (~10–40 µF/cm²) sets the background current that subtracts from the Faradaic signal.",
  },
  {
    term: "Faradaic Current",
    category: "Theory",
    short: "Current due to redox (electron-transfer) reactions at the electrode, obeying Faraday's law.",
    long: "Faradaic current arises from actual electron transfer across the electrode–electrolyte interface. By Faraday's law, the charge passed Q = n·F·N, where N is moles of analyte reacted. This is the signal of interest — peak currents in CV are Faradaic. Contrast with capacitive (non-Faradaic) current which is purely electrostatic.",
  },
  {
    term: "Capacitive Current",
    category: "Theory",
    short: "Non-Faradaic background current from charging/discharging the double-layer capacitance.",
    long: "i_c = C_dl · v. The capacitive current scales linearly with scan rate (not √v like Faradaic current), so at very high scan rates it can swamp the Faradaic signal. Strategies to suppress it: subtract a blank CV, use pulse techniques (DPV, SWV), or work at slower scan rates. The ratio i_F/i_c ∝ 1/√v is a key figure of merit for high-speed CV.",
  },

  // ── Parameters ─────────────────────────────────────────────────────────────
  {
    term: "Lambda (λ)",
    symbol: "λ",
    category: "Parameter",
    short: "Dimensionless kinetic parameter = (RT/nF)·(k_cat/v); distinguishes reversible (λ<0.5) from catalytic (λ≥0.5) regimes.",
    long: "λ = (RT / nF) · (k_cat / v). It is the ratio of the catalytic timescale (1/k_cat) to the experimental timescale (RT/nFv). When λ → 0 the wave is reversible (Nernstian); when λ → ∞ the wave becomes S-shaped (pure catalytic). The crossover λ ≈ 0.5 marks the reversible-to-catalytic transition — this is the threshold used by the ElectroSim engine to select Randles-Ševčík vs FOWA validation.",
  },
  {
    term: "Scan Rate",
    symbol: "v",
    category: "Parameter",
    short: "Rate of potential sweep, in mV/s. Controls how much time the analyte has to react.",
    long: "The scan rate v (mV/s) sets the experimental timescale. At slow scan rates, diffusion layers grow thick and peaks broaden; at fast scan rates, peaks sharpen and grow (iₚ ∝ √v for diffusion-controlled processes). Scan rate is the primary knob for distinguishing diffusion-controlled (iₚ ∝ √v) from surface-confined (iₚ ∝ v) mechanisms.",
  },
  {
    term: "Peak Potential",
    symbol: "Eₚ",
    category: "Parameter",
    short: "The potential at which the CV current reaches its maximum (cathodic E_pc or anodic E_pa).",
    long: "Eₚ is the potential of the current maximum in a CV peak. For a reversible system E_pc and E_pa are independent of scan rate. For a quasi-reversible system ΔEₚ grows with v. For a catalytic (S-shaped) wave, Eₚ is replaced by the half-wave potential E½ of the sigmoid.",
  },
  {
    term: "Peak Current",
    symbol: "iₚ",
    category: "Parameter",
    short: "Maximum current observed at a CV peak (cathodic i_pc or anodic i_pa).",
    long: "iₚ is the peak current. For a reversible diffusion-controlled system iₚ = 0.4463·n·F·A·C*·√(D·n·F·v/RT) (Randles-Ševčík). The ratio i_pa/i_pc ≈ 1 indicates reversibility; deviations indicate chemical follow-up reactions. Catalytic waves have a plateau current i_plateau instead of a peak.",
  },
  {
    term: "Peak Separation",
    symbol: "ΔEₚ",
    category: "Parameter",
    short: "|E_pa − E_pc|; ≈ 59/n mV for a reversible system at 25 °C.",
    long: "ΔEₚ = |E_pa − E_pc|. For a reversible 1e⁻ process at 25 °C, ΔEₚ ≈ 59 mV (the 'Nicholson criterion'). Quasi-reversible kinetics or iR drop widen ΔEₚ beyond 59 mV. ΔEₚ is one of the most reliable quick diagnostics for electrochemical reversibility — but it must be combined with scan-rate independence to be conclusive.",
  },
  {
    term: "Half-Wave Potential",
    symbol: "E½",
    category: "Parameter",
    short: "The potential at which the current equals half the plateau (for catalytic waves) or half iₚ.",
    long: "E½ is the potential at which i = i_lim/2 (for sigmoidal catalytic waves) or where the wave is half-complete. E½ ≈ E° for a reversible system. For FOWA, ε½ is the dimensionless half-wave potential used in the sigmoid fit ψ = ψ_cat/(1+exp(ε−ε½)).",
  },
  {
    term: "Diffusion Coefficient",
    symbol: "D",
    category: "Parameter",
    short: "How quickly a species diffuses (cm²/s). Typically 10⁻⁶–10⁻⁹ cm²/s for small molecules.",
    long: "D appears in Fick's laws and sets the diffusion-layer thickness δ ~ √(D·t). Larger D → larger currents. D can be extracted from Randles-Ševčík slope (iₚ/√v) or from chronoamperometry (Cottrell equation: i = nFA C*√(D/πt)). For typical solution species D ≈ 1×10⁻⁵ cm²/s; for proteins, ~10⁻⁷ cm²/s.",
  },
  {
    term: "Standard Rate Constant",
    symbol: "k₀",
    category: "Parameter",
    short: "The heterogeneous electron-transfer rate constant at E = E° (cm/s).",
    long: "k₀ quantifies the intrinsic speed of the electron-transfer step at zero driving force. k₀ > 0.1 cm/s → reversible (Nernstian); 10⁻² to 10⁻⁵ cm/s → quasi-reversible; < 10⁻⁵ → irreversible. Extracted via Nicholson's working curve (ΔEₚ vs ψ) or by full simulation fitting.",
  },
  {
    term: "Transfer Coefficient",
    symbol: "α",
    category: "Parameter",
    short: "Symmetry factor for the electron-transfer barrier (0–1, typically 0.5).",
    long: "α measures how the applied potential biases the forward vs backward activation barrier. α = 0.5 → symmetric barrier (Butler-Volmer ideal). α ≠ 0.5 indicates an asymmetric transition state. α appears in Tafel slope (2.303·RT/αnF) and in Butler-Volmer kinetics. In ElectroSim α is accepted but not yet used by the solver (Bug 4 — to be patched).",
  },
  {
    term: "Overpotential",
    symbol: "η",
    category: "Parameter",
    short: "The extra potential beyond the thermodynamic E° required to drive a reaction at a given rate.",
    long: "η = E − E°_eq. Overpotential is the kinetic 'tax' paid to drive current. Lower overpotential at fixed current = better catalyst. Electrocatalysis benchmarking compares catalysts at a reference current density (e.g. 10 mA/cm² for OER/HER). Tafel plots (η vs log i) reveal the rate-determining step.",
  },
  {
    term: "Tafel Slope",
    category: "Parameter",
    short: "dη/d(log i); reveals the rate-determining step (RDS) of a multi-step catalytic reaction.",
    long: "Tafel slope = 2.303·RT/(α·n_a·F), where n_a is the number of electrons transferred before the RDS. Typical values: 60 mV/dec (fast first electron transfer, chemical RDS), 40 mV/dec (pre-equilibrium + 1e⁻ RDS), 30 mV/dec (fast 1e⁻, then slow 1e⁻ RDS after pre-equilibrium), 120 mV/dec (1e⁻ RDS with no pre-equilibrium). The slope identifies which step limits catalysis.",
  },
  {
    term: "Turnover Frequency",
    symbol: "TOF",
    category: "Parameter",
    short: "Catalytic events per active site per second (s⁻¹). The intrinsic activity metric.",
    long: "TOF = (catalytic rate) / (number of active sites). For molecular catalysts, TOF is computed from k_cat directly. For heterogeneous catalysts, TOF requires estimating the active-site density (often via ECSA or stripping). TOF isolates intrinsic activity from loading effects — a fair catalyst comparison metric.",
  },

  // ── Methods ────────────────────────────────────────────────────────────────
  {
    term: "Randles-Ševčík Equation",
    category: "Method",
    short: "iₚ = 0.4463·n·F·A·C*·√(D·n·F·v/RT) — peak current for a reversible diffusion-controlled CV.",
    long: "The Randles-Ševčík equation predicts the peak current of a reversible (Nernstian) diffusion-controlled CV. It predicts iₚ ∝ √v; the linearity of iₚ vs √v with R² > 0.95 is the standard test for diffusion control. The slope yields the diffusion coefficient D if C*, A, n are known. ElectroSim's multi-scan endpoint reports the linear-fit slope, intercept, and R² automatically.",
  },
  {
    term: "Foot of the Wave Analysis",
    category: "Method",
    short: "FOWA: extract k_cat by fitting the rising foot of a catalytic wave to a sigmoid ψ = ψ_cat/(1+exp(ε−ε½)).",
    long: "FOWA (Costentin, Drouet, Robert & Savéant, Science 2012) extracts the intrinsic k_cat from a catalytic CV. The 'foot' is the rising part of the wave before the plateau — kinetically pure because currents are small (no ohmic drop, no substrate depletion). ψ_cat from the fit gives λ = ψ_cat² and k_cat = λ·n·F·v/(RT). FOWA is robust even when the wave is distorted at high currents.",
  },
  {
    term: "Nicholson Working Curve",
    category: "Method",
    short: "Maps peak separation ΔEₚ → kinetic parameter ψ → k₀ for quasi-reversible systems.",
    long: "Nicholson (Anal. Chem. 1965) tabulated a working curve relating ΔEₚ to a dimensionless kinetic parameter ψ. Once ψ is known, k₀ = ψ·√(D·π·n·F·v/RT)·(D_O/D_R)^(α/2). The method requires only ΔEₚ measurements at varying scan rates — no full simulation needed. Best for 10⁻² < k₀ < 10⁻¹ cm/s.",
  },
  {
    term: "Levich Equation",
    category: "Method",
    short: "i_L = 0.62·n·F·A·D^(2/3)·ω^(1/2)·ν^(−1/6)·C* — limiting current at a rotating disk electrode.",
    long: "For an RDE under laminar flow, the Levich equation gives the mass-transport-limited current i_L ∝ ω^(1/2). The slope of i_L vs √ω yields D if C* is known. Levich analysis probes whether the catalysis is mass-transport-limited or kinetically-limited — fundamental for electrocatalysis benchmarking.",
  },
  {
    term: "Koutecký-Levich Analysis",
    category: "Method",
    short: "1/i = 1/i_K + 1/i_L — separates kinetic from mass-transport contributions at an RDE.",
    long: "Koutecký-Levich plots 1/i vs 1/√ω. The intercept gives i_K (the kinetic current, extrapolated to infinite rotation — pure kinetics). i_K yields the intrinsic rate constant, free of mass-transport masking. The slope gives the number of electrons n. K-L is the gold standard for separating intrinsic catalytic activity from transport effects.",
  },

  // ── Mechanisms ─────────────────────────────────────────────────────────────
  {
    term: "E (Reversible)",
    category: "Mechanism",
    short: "A single fast electron transfer with no coupled chemistry. Symmetric 'duck' CV.",
    long: "E mechanism: O + ne⁻ ⇌ R. No chemical step. The CV shows a symmetric duck with i_pa/i_pc ≈ 1, ΔEₚ ≈ 59/n mV, and peaks growing linearly with √v. This is the textbook baseline. All deviations from this ideal indicate coupled chemistry or sluggish kinetics.",
  },
  {
    term: "Quasi-E",
    category: "Mechanism",
    short: "Single electron transfer with sluggish kinetics. Duck shape preserved but ΔEₚ > 59 mV.",
    long: "Quasi-reversible E: same O + ne⁻ ⇌ R reaction but k₀ is small enough that Nernst equilibrium isn't maintained at the surface. ΔEₚ widens with scan rate (Nicholson analysis applies). At very fast scan rates or very small k₀ the wave becomes irreversible (no return peak).",
  },
  {
    term: "EC",
    category: "Mechanism",
    short: "Electron transfer followed by an irreversible chemical step consuming the product.",
    long: "EC: O + ne⁻ → R, then R → P (irreversible). The chemical step consumes R, so the return peak shrinks (i_pa/i_pc < 1). At high scan rates the chemical step has less time to act and i_pa/i_pc → 1, allowing extraction of the chemical rate constant. EC is one of the simplest 'coupled-chemistry' mechanisms.",
  },
  {
    term: "CE",
    category: "Mechanism",
    short: "Chemical pre-equilibrium precedes the electron transfer.",
    long: "CE: Y ⇌ O (pre-equilibrium), then O + ne⁻ → R. Only O is electroactive; Y is electro-inactive. The current is limited by how much O is produced by the pre-equilibrium, so peaks are smaller than a pure E wave. Kinetically controlled at slow scan rates; reversible behaviour at fast scan rates (pre-equilibrium can't keep up).",
  },
  {
    term: "ECE",
    category: "Mechanism",
    short: "Electron transfer, chemical step, then a second electron transfer.",
    long: "ECE: O + e⁻ → R; R → P; P + e⁻ → Q. The second electron transfer occurs at a different potential (often easier), so the two waves may merge or appear as a single wave with shifted Eₚ. The return peak is reduced because the intermediate R is consumed. ECE often appears catalytic-like at high k_cat.",
  },
  {
    term: "EE",
    category: "Mechanism",
    short: "Two sequential electron transfers at distinct potentials.",
    long: "EE: O + e⁻ → R; R + e⁻ → P. Two one-electron transfers at potentials E₁° and E₂°. If ΔE° > 200 mV two well-separated peaks appear; if ΔE° < 100 mV the waves merge into a single 2e⁻ wave. The order (E₁° > E₂° or vice versa) determines whether R is a stable intermediate.",
  },
  {
    term: "EC' (Catalytic)",
    category: "Mechanism",
    short: "Electron transfer followed by a chemical step that regenerates the starting material — S-shaped wave.",
    long: "EC': O + e⁻ → R; R + Z → O + P (regeneration). The catalyst O is regenerated, so the wave is S-shaped with a plateau current i_plateau ∝ √(k_cat·C_Z) — independent of v at slow scan rates. No return peak. EC' is the canonical catalytic mechanism; FOWA extracts k_cat from its plateau. λ = (RT/nF)·(k_cat/v) determines whether the wave is reversible (small λ) or fully catalytic (large λ).",
  },
  {
    term: "ECEC",
    category: "Mechanism",
    short: "Alternating electron-transfer and chemical steps: E-C-E-C. Common for 2e⁻/2H⁺ catalysis.",
    long: "ECEC: O + e⁻ → R; R + H⁺ → RH; RH + e⁻ → RH⁻; RH⁻ + H⁺ → R + H₂ (e.g. for HER). ECEC is the typical mechanism for proton-coupled electron transfer (PCET) catalysis — H₂ evolution, O₂ reduction, N₂ fixation. The rate-limiting step (any of the four) determines the Tafel slope and reveals catalytic design principles.",
  },
];

/* ════════════════════════════════════════════════════════════════════════════
 * Glossary main component
 * ════════════════════════════════════════════════════════════════════════════ */
export function Glossary() {
  const [query, setQuery] = useState("");
  const [activeCats, setActiveCats] = useState<Set<Category>>(new Set(["Theory", "Parameter", "Method", "Mechanism"]));
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GLOSSARY.filter((g) => {
      if (!activeCats.has(g.category)) return false;
      if (!q) return true;
      return (
        g.term.toLowerCase().includes(q) ||
        g.short.toLowerCase().includes(q) ||
        g.long.toLowerCase().includes(q) ||
        (g.symbol?.toLowerCase().includes(q) ?? false)
      );
    }).sort((a, b) => a.term.localeCompare(b.term));
  }, [query, activeCats]);

  const toggleCat = (c: Category) => {
    setActiveCats((prev) => {
      const next = new Set(prev);
      if (next.has(c)) next.delete(c);
      else next.add(c);
      return next;
    });
  };

  const toggleExpand = (term: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(term)) next.delete(term);
      else next.add(term);
      return next;
    });
  };

  const counts = useMemo(() => {
    const map: Record<Category, number> = { Theory: 0, Parameter: 0, Method: 0, Mechanism: 0 };
    for (const g of GLOSSARY) map[g.category] += 1;
    return map;
  }, []);

  /* ══ Render ════════════════════════════════════════════════════════════════ */
  return (
    <div className="min-h-screen bg-[#0A0E1A] text-[#E5E5E5]">
      {/* Header */}
      <header className="border-b border-[#1F2937] bg-gradient-to-r from-[#3B82F6]/10 via-transparent to-[#8B5CF6]/10 px-4 lg:px-8 py-5">
        <div className="mx-auto max-w-7xl">
          <div className="flex items-center gap-2.5 mb-1.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#3B82F6]/15 border border-[#3B82F6]/30">
              <BookOpen className="h-4.5 w-4.5 text-[#3B82F6]" />
            </div>
            <h1 className="text-xl font-bold tracking-tight">Concept Glossary</h1>
            <Badge variant="outline" className="ml-1 border-[#1F2937] bg-[#0F1421] text-[10.5px] font-mono text-[#737373]">
              Phase 2.8 · {GLOSSARY.length} terms
            </Badge>
          </div>
          <p className="text-[13px] text-[#737373] ml-11">
            Searchable reference for electrochemistry terms · Theory, Parameters, Methods, and Mechanisms · click any card to expand
          </p>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 lg:px-8 py-6 space-y-5">
        {/* Search + filter bar */}
        <div className="rounded-2xl border border-[#1F2937] bg-[#0F1421] p-4 space-y-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#525252]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by term, symbol, or description…"
              className="w-full rounded-lg border border-[#1F2937] bg-[#0A0E1A] pl-9 pr-3 py-2.5 text-[13px] text-[#E5E5E5] placeholder:text-[#525252] focus:outline-none focus:border-[#3B82F6]/50 focus:ring-1 focus:ring-[#3B82F6]/30"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 text-[11px] text-[#525252] mr-1">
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
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px] font-medium transition-all",
                    active ? "text-white" : "text-[#525252] border-[#1F2937] bg-transparent hover:text-[#A3A3A3]"
                  )}
                  style={
                    active
                      ? { borderColor: meta.color, background: `${meta.color}20`, color: meta.color }
                      : undefined
                  }
                >
                  <Icon className="h-3 w-3" />
                  {c}
                  <span
                    className="ml-1 inline-flex items-center justify-center rounded-full px-1.5 text-[9.5px] font-mono"
                    style={{
                      background: active ? `${meta.color}30` : "#1F2937",
                      color: active ? meta.color : C.textMuted,
                    }}
                  >
                    {counts[c]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Results count */}
        <div className="flex items-center justify-between px-1">
          <div className="text-[11.5px] text-[#737373]">
            Showing <span className="font-mono text-[#A3A3A3]">{filtered.length}</span> of{" "}
            <span className="font-mono text-[#A3A3A3]">{GLOSSARY.length}</span> terms
          </div>
          {expanded.size > 0 && (
            <button
              onClick={() => setExpanded(new Set())}
              className="text-[11px] text-[#737373] hover:text-[#A3A3A3] transition-colors"
            >
              Collapse all
            </button>
          )}
        </div>

        {/* Term grid */}
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#1F2937] bg-[#0A0E1A]/50 p-10 text-center">
            <Search className="mx-auto h-7 w-7 text-[#525252]" />
            <p className="mt-2 text-[13px] text-[#737373]">No terms match your search.</p>
          </div>
        ) : (
          <motion.div layout className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((g) => {
              const meta = CATEGORY_META[g.category];
              const Icon = meta.icon;
              const isExpanded = expanded.has(g.term);
              return (
                <motion.div
                  key={g.term}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className={cn(
                    "rounded-xl border bg-[#0F1421] p-4 cursor-pointer transition-all hover:bg-[#161B2C]"
                  )}
                  style={{ borderColor: isExpanded ? `${meta.color}60` : C.border }}
                  onClick={() => toggleExpand(g.term)}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="flex h-7 w-7 items-center justify-center rounded-lg shrink-0"
                        style={{ background: `${meta.color}15`, color: meta.color }}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-semibold text-[#E5E5E5] truncate flex items-center gap-1.5">
                          {g.term}
                          {g.symbol && (
                            <span className="text-[11px] font-mono text-[#525252]">({g.symbol})</span>
                          )}
                        </div>
                        <span
                          className="inline-block text-[9.5px] font-semibold uppercase tracking-wider mt-0.5"
                          style={{ color: meta.color }}
                        >
                          {g.category}
                        </span>
                      </div>
                    </div>
                    <ChevronDown
                      className={cn("h-4 w-4 text-[#525252] transition-transform shrink-0", isExpanded && "rotate-180")}
                    />
                  </div>

                  <p className="mt-2 text-[11.5px] leading-relaxed text-[#A3A3A3]">{g.short}</p>

                  <AnimatePresence initial={false}>
                    {isExpanded && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden"
                      >
                        <div
                          className="mt-3 pt-3 border-t text-[11.5px] leading-relaxed text-[#737373]"
                          style={{ borderColor: `${meta.color}30` }}
                        >
                          {g.long}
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
