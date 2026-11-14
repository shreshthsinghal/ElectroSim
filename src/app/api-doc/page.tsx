"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";

/* ════════════════════════════════════════════════════════════════════════════
 * ElectroSim API Documentation Page
 * ════════════════════════════════════════════════════════════════════════════
 * Human-readable rendering of the structured /api/docs endpoint. Includes
 * inline code examples in both Python (requests) and JavaScript (fetch) so
 * researchers can copy-paste working snippets.
 * ════════════════════════════════════════════════════════════════════════════ */

interface ParamDoc {
  type: string;
  required?: boolean;
  default?: string | number;
  description: string;
}
interface EndpointDoc {
  path: string;
  method: "GET" | "POST" | "PATCH" | "DELETE";
  description: string;
  parameters?: Record<string, ParamDoc>;
  response?: Record<string, string>;
  example?: Record<string, unknown>;
}
interface ApiDocs {
  name: string;
  version: string;
  baseUrl: string;
  description: string;
  endpoints: EndpointDoc[];
}

const METHOD_COLORS: Record<string, string> = {
  GET: "#10B981",
  POST: "var(--accent)",
  PATCH: "#F59E0B",
  DELETE: "#EF4444",
};

const LIGHT_VARS = {
  "--bg": "#FFFFFF",
  "--bg-subtle": "#FAFAFA",
  "--text-primary": "#0A0A0A",
  "--text-secondary": "#6B7280",
  "--border": "#E5E7EB",
  "--accent": "#2563EB",
  "--accent-contrast": "#FFFFFF",
} as CSSProperties;

const DARK_VARS = {
  "--bg": "#0A0A0B",
  "--bg-subtle": "#111113",
  "--text-primary": "#F5F5F5",
  "--text-secondary": "#9CA3AF",
  "--border": "#27272A",
  "--accent": "#3B82F6",
  "--accent-contrast": "#0A0A0B",
} as CSSProperties;

const MONO = "var(--font-jetbrains-mono), ui-monospace, monospace";
const DISPLAY = "var(--font-space-grotesk), system-ui, sans-serif";

function LogoMark({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M8 10 L8 38 M8 10 L34 10 M8 24 L26 24 M8 38 L34 38" stroke="var(--text-primary)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M34 10 C36 10, 38 14, 40 24 C42 34, 44 38, 46 38" stroke="var(--text-primary)" strokeWidth="3" strokeLinecap="round" fill="none" opacity="0.7" />
    </svg>
  );
}

function buildPythonExample(ep: EndpointDoc): string {
  const params = ep.parameters ?? {};
  const bodyParams = Object.entries(params)
    .filter(([_, p]) => p.type !== "string (query)" && p.type !== "string (path)")
    .slice(0, 4);

  if (ep.method === "GET") {
    return `import requests

resp = requests.get("${ep.path}")
print(resp.json())`;
  }

  // POST
  const bodyDict = bodyParams
    .map(([k, p]) => {
      const def = p.default ?? (p.type.includes("number") ? "100" : '"value"');
      return `    "${k}": ${def}`;
    })
    .join(",\n");

  return `import requests

resp = requests.post(
    "${ep.path}",
    json={
${bodyDict}
    },
    headers={"Content-Type": "application/json"},
)
data = resp.json()
print(data)`;
}

function buildJsExample(ep: EndpointDoc): string {
  const params = ep.parameters ?? {};
  const bodyParams = Object.entries(params)
    .filter(([_, p]) => p.type !== "string (query)" && p.type !== "string (path)")
    .slice(0, 4);

  if (ep.method === "GET") {
    return `const resp = await fetch("${ep.path}");
const data = await resp.json();
console.log(data);`;
  }

  const bodyObj = bodyParams
    .map(([k, p]) => {
      const def = p.default ?? (p.type.includes("number") ? "100" : '"value"');
      return `  ${k}: ${def}`;
    })
    .join(",\n");

  return `const resp = await fetch("${ep.path}", {
  method: "${ep.method}",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
${bodyObj}
  }),
});
const data = await resp.json();
console.log(data);`;
}

function CodeBlock({ code, lang }: { code: string; lang: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="relative group">
      <div className="absolute top-2 right-2 flex items-center gap-2 opacity-0 group-hover:opacity-100 transition">
        <span className="text-[10px] uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>{lang}</span>
        <button
          onClick={() => {
            navigator.clipboard?.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1200);
          }}
          className="text-[10px] px-2 py-0.5 rounded transition"
          style={{ border: "1px solid var(--border)", background: "var(--bg)", color: "var(--text-secondary)" }}
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre
        className="text-[11px] leading-relaxed rounded-lg p-3 overflow-x-auto"
        style={{ fontFamily: MONO, background: "var(--bg)", border: "1px solid var(--border)", color: "var(--text-primary)" }}
      >
        <code>{code}</code>
      </pre>
    </div>
  );
}

function EndpointCard({ ep }: { ep: EndpointDoc }) {
  const [expanded, setExpanded] = useState(false);
  const params = ep.parameters ?? {};
  const response = ep.response ?? {};
  const paramEntries = Object.entries(params);
  const responseEntries = Object.entries(response);

  return (
    <div
      id={ep.path.replace(/[\/\[\]]/g, "_").replace(/^_/, "")}
      className="rounded-xl overflow-hidden scroll-mt-20"
      style={{ border: "1px solid var(--border)", background: "var(--bg-subtle)" }}
    >
      <button
        onClick={() => setExpanded((e) => !e)}
        className="w-full flex items-start gap-3 p-4 text-left transition-colors hover:bg-[var(--bg)]"
      >
        <span
          className="shrink-0 inline-flex items-center justify-center min-w-[60px] px-2 py-1 rounded text-[10px] font-bold"
          style={{ fontFamily: MONO, color: METHOD_COLORS[ep.method], border: `1px solid ${METHOD_COLORS[ep.method]}` }}
        >
          {ep.method}
        </span>
        <div className="flex-1 min-w-0">
          <code className="text-sm break-all" style={{ fontFamily: MONO, color: "var(--text-primary)" }}>{ep.path}</code>
          <p className="text-xs mt-1 leading-relaxed" style={{ color: "var(--text-secondary)" }}>{ep.description}</p>
        </div>
        <span className="text-xs shrink-0" style={{ color: "var(--text-secondary)" }}>{expanded ? "−" : "+"}</span>
      </button>

      {expanded && (
        <div className="px-4 py-4 space-y-4" style={{ borderTop: "1px solid var(--border)" }}>
          {paramEntries.length > 0 && (
            <div>
              <h4 className="text-[11px] font-semibold uppercase tracking-wider mb-2" style={{ color: "var(--text-secondary)" }}>
                Parameters
              </h4>
              <div className="space-y-1.5">
                {paramEntries.map(([name, p]) => (
                  <div key={name} className="grid grid-cols-[1fr_2fr] gap-3 text-xs">
                    <code className="break-all" style={{ fontFamily: MONO, color: "var(--text-primary)" }}>
                      {name}
                      {p.required && <span className="ml-1" style={{ color: "var(--accent)" }} title="Required">*</span>}
                    </code>
                    <div style={{ color: "var(--text-secondary)" }}>
                      <span className="text-[10px] mr-2" style={{ fontFamily: MONO, opacity: 0.75 }}>{p.type}</span>
                      {p.description}
                      {p.default !== undefined && (
                        <span className="ml-2" style={{ opacity: 0.75 }}>
                          (default: <code style={{ fontFamily: MONO }}>{String(p.default)}</code>)
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {responseEntries.length > 0 && (
            <div>
              <h4 className="text-[11px] font-semibold uppercase tracking-wider mb-2" style={{ color: "var(--text-secondary)" }}>
                Response
              </h4>
              <div className="space-y-1.5">
                {responseEntries.map(([name, desc]) => (
                  <div key={name} className="grid grid-cols-[1fr_2fr] gap-3 text-xs">
                    <code className="break-all" style={{ fontFamily: MONO, color: "var(--text-primary)" }}>
                      {name || "(root)"}
                    </code>
                    <span style={{ color: "var(--text-secondary)" }}>{desc}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid md:grid-cols-2 gap-3">
            <div>
              <h4 className="text-[11px] font-semibold uppercase tracking-wider mb-2" style={{ color: "var(--text-secondary)" }}>
                Python
              </h4>
              <CodeBlock code={buildPythonExample(ep)} lang="python" />
            </div>
            <div>
              <h4 className="text-[11px] font-semibold uppercase tracking-wider mb-2" style={{ color: "var(--text-secondary)" }}>
                JavaScript
              </h4>
              <CodeBlock code={buildJsExample(ep)} lang="javascript" />
            </div>
          </div>

          {ep.example && (
            <div className="text-[11px] pl-3" style={{ color: "var(--text-secondary)", borderLeft: "2px solid var(--accent)" }}>
              <strong style={{ color: "var(--text-primary)" }}>Example:</strong>{" "}
              {typeof ep.example.note === "string" ? ep.example.note : ""}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function ApiDocPage() {
  const [docs, setDocs] = useState<ApiDocs | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [theme, setTheme] = useState<"light" | "dark">("dark");

  useEffect(() => {
    const shared = (window as any).__electrosimTheme as "light" | "dark" | undefined;
    const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
    queueMicrotask(() => setTheme(shared ?? (prefersDark ? "dark" : "light")));
  }, []);

  useEffect(() => {
    fetch("/api/docs", { cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => setDocs(d))
      .catch(() => setError("We couldn't load the API reference right now."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div
      data-theme={theme}
      className="min-h-screen"
      style={{ ...(theme === "light" ? LIGHT_VARS : DARK_VARS), background: "var(--bg)", color: "var(--text-primary)", transition: "background 0.3s, color 0.3s" }}
    >
      <header className="sticky top-0 z-10" style={{ background: "var(--bg)", borderBottom: "1px solid var(--border)" }}>
        <div className="max-w-5xl mx-auto px-5 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <LogoMark size={26} />
            <span className="font-bold tracking-tight" style={{ fontFamily: DISPLAY }}>ElectroSim</span>
            <span className="text-sm" style={{ color: "var(--text-secondary)" }}>/ API</span>
          </Link>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
              className="h-9 px-3 rounded-lg text-xs font-medium transition-colors hover:bg-[var(--bg-subtle)]"
              style={{ border: "1px solid var(--border)", color: "var(--text-secondary)" }}
              aria-label="Toggle theme"
            >
              {theme === "light" ? "Dark" : "Light"}
            </button>
            <Link
              href="/"
              className="h-9 inline-flex items-center px-3 rounded-lg text-xs font-semibold"
              style={{ background: "var(--accent)", color: "var(--accent-contrast)" }}
            >
              Back to app
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-5 py-10">
        <section className="mb-10">
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight mb-3" style={{ fontFamily: DISPLAY }}>
            API reference
          </h1>
          {docs && (
            <p className="text-sm max-w-3xl leading-relaxed" style={{ color: "var(--text-secondary)" }}>
              {docs.description}
            </p>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs" style={{ color: "var(--text-secondary)" }}>
            <span>
              Base URL: <code style={{ fontFamily: MONO, color: "var(--text-primary)" }}>{docs?.baseUrl ?? "/api"}</code>
            </span>
            <span>·</span>
            <span>JSON in, JSON out</span>
            {docs && (
              <>
                <span>·</span>
                <span>{docs.endpoints.length} endpoints</span>
                <span>·</span>
                <span>v{docs.version}</span>
              </>
            )}
          </div>
        </section>

        {docs && (
          <nav className="mb-8 flex flex-wrap gap-2">
            {docs.endpoints.map((ep) => (
              <a
                key={`${ep.method}-${ep.path}`}
                href={`#${ep.path.replace(/[\/\[\]]/g, "_").replace(/^_/, "")}`}
                className="text-[11px] px-2.5 py-1 rounded transition-colors hover:bg-[var(--bg-subtle)]"
                style={{ fontFamily: MONO, border: "1px solid var(--border)", color: "var(--text-secondary)" }}
              >
                <span className="mr-1.5" style={{ color: METHOD_COLORS[ep.method] }}>{ep.method}</span>
                {ep.path}
              </a>
            ))}
          </nav>
        )}

        {loading && (
          <div className="text-sm" style={{ color: "var(--text-secondary)" }}>Loading the API reference…</div>
        )}
        {error && (
          <div className="text-sm rounded-lg p-4 flex items-center justify-between gap-3" style={{ border: "1px solid var(--border)", background: "var(--bg-subtle)" }}>
            <span>{error}</span>
            <button
              onClick={() => window.location.reload()}
              className="text-xs font-semibold rounded-lg px-3 py-1.5"
              style={{ background: "var(--accent)", color: "var(--accent-contrast)" }}
            >
              Retry
            </button>
          </div>
        )}
        {docs && (
          <div className="space-y-3">
            {docs.endpoints.map((ep, i) => (
              <EndpointCard key={`${ep.method}-${ep.path}-${i}`} ep={ep} />
            ))}
          </div>
        )}

        <footer className="mt-12 pt-6 text-xs" style={{ borderTop: "1px solid var(--border)", color: "var(--text-secondary)" }}>
          ElectroSim · free &amp; open-source. This page is generated from{" "}
          <code style={{ fontFamily: MONO }}>/api/docs</code>.
        </footer>
      </main>
    </div>
  );
}
