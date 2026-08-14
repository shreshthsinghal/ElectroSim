"use client";

import { useEffect, useState } from "react";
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
  GET: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  POST: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
  PATCH: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  DELETE: "bg-rose-500/15 text-rose-300 border-rose-500/30",
};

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
        <span className="text-[10px] uppercase tracking-wider text-white/40">{lang}</span>
        <button
          onClick={() => {
            navigator.clipboard?.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1200);
          }}
          className="text-[10px] px-2 py-0.5 rounded border border-white/15 bg-white/5 text-white/70 hover:bg-white/10 transition"
        >
          {copied ? "✓ copied" : "copy"}
        </button>
      </div>
      <pre className="text-[11px] leading-relaxed font-mono bg-black/40 border border-white/10 rounded-lg p-3 overflow-x-auto text-white/80">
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
      className="border border-white/10 rounded-xl overflow-hidden bg-[#0D1829]/60"
    >
      <button
        onClick={() => setExpanded((e) => !e)}
        className="w-full flex items-start gap-3 p-4 text-left hover:bg-white/[0.02] transition"
      >
        <span
          className={`shrink-0 inline-flex items-center justify-center min-w-[60px] px-2 py-1 rounded text-[10px] font-bold font-mono border ${METHOD_COLORS[ep.method]}`}
        >
          {ep.method}
        </span>
        <div className="flex-1 min-w-0">
          <code className="text-sm font-mono text-white break-all">{ep.path}</code>
          <p className="text-xs text-white/60 mt-1 leading-relaxed">{ep.description}</p>
        </div>
        <span className="text-white/40 text-xs shrink-0">{expanded ? "−" : "+"}</span>
      </button>

      {expanded && (
        <div className="border-t border-white/10 px-4 py-4 space-y-4 bg-black/20">
          {paramEntries.length > 0 && (
            <div>
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300/80 mb-2">
                Parameters
              </h4>
              <div className="space-y-1.5">
                {paramEntries.map(([name, p]) => (
                  <div key={name} className="grid grid-cols-[1fr_2fr] gap-3 text-xs">
                    <code className="font-mono text-cyan-200/90 break-all">
                      {name}
                      {p.required && <span className="text-rose-400 ml-1">*</span>}
                    </code>
                    <div className="text-white/70">
                      <span className="text-white/40 font-mono text-[10px] mr-2">{p.type}</span>
                      {p.description}
                      {p.default !== undefined && (
                        <span className="text-white/40 ml-2">
                          (default: <code className="font-mono">{String(p.default)}</code>)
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
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300/80 mb-2">
                Response
              </h4>
              <div className="space-y-1.5">
                {responseEntries.map(([name, desc]) => (
                  <div key={name} className="grid grid-cols-[1fr_2fr] gap-3 text-xs">
                    <code className="font-mono text-emerald-200/90 break-all">
                      {name || "(root)"}
                    </code>
                    <span className="text-white/70">{desc}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid md:grid-cols-2 gap-3">
            <div>
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300/80 mb-2">
                Python
              </h4>
              <CodeBlock code={buildPythonExample(ep)} lang="python" />
            </div>
            <div>
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300/80 mb-2">
                JavaScript
              </h4>
              <CodeBlock code={buildJsExample(ep)} lang="javascript" />
            </div>
          </div>

          {ep.example && (
            <div className="text-[11px] text-white/50 border-l-2 border-cyan-500/30 pl-3">
              <strong className="text-white/70">Example:</strong>{" "}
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

  useEffect(() => {
    fetch("/api/docs", { cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => setDocs(d))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-cosmos text-white">
      {/* Header */}
      <header className="border-b border-white/10 bg-black/30 backdrop-blur-md sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-400 to-indigo-500 flex items-center justify-center">
              <span className="text-black font-bold text-sm">E</span>
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight">
                ElectroSim API Docs
              </h1>
              <p className="text-[11px] text-white/50">
                {docs ? `${docs.name} · v${docs.version}` : "loading..."}
              </p>
            </div>
          </div>
          <Link
            href="/"
            className="text-xs text-white/60 hover:text-cyan-300 transition border border-white/15 rounded px-3 py-1.5"
          >
            ← Back to app
          </Link>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8">
        {/* Hero */}
        <section className="mb-10">
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight mb-3">
            <span className="text-gradient-neon">REST API Reference</span>
          </h2>
          {docs && (
            <p className="text-sm text-white/60 max-w-3xl leading-relaxed">
              {docs.description}
            </p>
          )}
          <div className="mt-4 flex items-center gap-4 text-xs text-white/50">
            <span>
              Base URL:{" "}
              <code className="font-mono text-cyan-300">
                {docs?.baseUrl ?? "/api"}
              </code>
            </span>
            <span>·</span>
            <span>All endpoints accept/return JSON</span>
            <span>·</span>
            <span>
              {docs?.endpoints.length ?? 0} endpoints
            </span>
          </div>
        </section>

        {/* Quick navigation */}
        {docs && (
          <nav className="mb-8 flex flex-wrap gap-2">
            {docs.endpoints.map((ep) => (
              <a
                key={`${ep.method}-${ep.path}`}
                href={`#${ep.path.replace(/[\/\[\]]/g, "_").replace(/^_/, "")}`}
                className="text-[11px] font-mono px-2.5 py-1 rounded border border-white/10 bg-white/5 text-white/60 hover:text-cyan-300 hover:border-cyan-500/30 transition"
              >
                <span className="text-white/40 mr-1.5">{ep.method}</span>
                {ep.path}
              </a>
            ))}
          </nav>
        )}

        {/* Endpoints */}
        {loading && (
          <div className="text-white/50 text-sm">Loading documentation...</div>
        )}
        {error && (
          <div className="text-rose-400 text-sm border border-rose-500/30 bg-rose-500/5 rounded-lg p-4">
            Failed to load: {error}
          </div>
        )}
        {docs && (
          <div className="space-y-3">
            {docs.endpoints.map((ep, i) => (
              <EndpointCard key={`${ep.method}-${ep.path}-${i}`} ep={ep} />
            ))}
          </div>
        )}

        {/* Footer */}
        <footer className="mt-12 pt-6 border-t border-white/10 text-xs text-white/40">
          <p>
            ElectroSim — publication-ready electrochemistry, zero coding required.
            Generated from{" "}
            <code className="font-mono text-cyan-300/80">/api/docs</code>.
          </p>
        </footer>
      </main>
    </div>
  );
}
