/**
 * Resolves the Python backend base URL.
 *
 * - In dev: defaults to http://localhost:8000 (uvicorn mini-service).
 * - On Vercel / production: set the BACKEND_URL env var to wherever the
 *   Python FastAPI backend is hosted (e.g. https://electrosim-api.example.com).
 *
 * The Next.js API proxy routes use this so the frontend always calls /api/*
 * on its own origin, and the proxy forwards to the backend.
 */
export function getBackendUrl(): string {
  const explicit = process.env.BACKEND_URL;
  if (explicit) return explicit.replace(/\/$/, "");
  return "http://localhost:8000";
}
