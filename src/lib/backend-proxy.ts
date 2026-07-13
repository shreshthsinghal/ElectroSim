import { spawn } from "child_process";
import { existsSync } from "fs";
import { getBackendUrl } from "@/lib/backend-url";

/**
 * Self-healing backend proxy.
 *
 * In the SANDBOX (dev): the Python uvicorn process on port 8000 is periodically
 * OOM-killed. This helper detects a dead backend and restarts it on-demand
 * inside the Next.js API route. Because the Next.js dev server is never reaped,
 * any process it spawns with `detached: true` + `unref()` survives.
 *
 * In PRODUCTION (Vercel/Railway): the backend is a separate Railway service.
 * Spawning uvicorn locally is impossible (no Python runtime on Vercel serverless,
 * and the paths don't exist). So we skip the self-heal and just return the error
 * — the Railway backend has its own restart policy.
 */

const UVICORN_BIN = "/home/z/.venv/bin/uvicorn";
const PROJECT_DIR = "/home/z/my-project";

/** Only the sandbox has the local uvicorn binary + project dir. */
function canSelfHeal(): boolean {
  return (
    process.env.NODE_ENV !== "production" &&
    getBackendUrl().includes("localhost:8000") &&
    existsSync(UVICORN_BIN) &&
    existsSync(PROJECT_DIR + "/python_api/main.py")
  );
}

let restarting: Promise<void> | null = null;

async function isBackendAlive(): Promise<boolean> {
  try {
    const r = await fetch(`${getBackendUrl()}/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(2000),
    });
    return r.ok;
  } catch {
    return false;
  }
}

/** Spawn uvicorn as a detached, unref'd child so it survives the request. */
function spawnUvicorn(): void {
  const child = spawn(
    UVICORN_BIN,
    ["python_api.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"],
    {
      cwd: PROJECT_DIR,
      detached: true,
      stdio: "ignore",
      env: { ...process.env, PYTHONUNBUFFERED: "1" },
    }
  );
  child.unref(); // allow the Next.js process to exit independently
  console.log(`[backend-proxy] spawned uvicorn (pid ${child.pid})`);
}

/** Ensure the backend is up, spawning it if necessary (sandbox only). */
export async function ensureBackend(): Promise<void> {
  if (await isBackendAlive()) return;

  // In production (Vercel → Railway), we can't spawn uvicorn locally.
  if (!canSelfHeal()) {
    // Backend is down and we can't restart it — let the caller handle the error.
    return;
  }

  // Coalesce concurrent restarts
  if (restarting) {
    await restarting;
    return;
  }
  restarting = (async () => {
    console.log("[backend-proxy] backend down, restarting uvicorn...");
    spawnUvicorn();
    // Poll until ready (max ~15s)
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 500));
      if (await isBackendAlive()) {
        console.log("[backend-proxy] backend is ready");
        return;
      }
    }
    throw new Error("uvicorn failed to start within 15s");
  })();

  try {
    await restarting;
  } finally {
    restarting = null;
  }
}

/**
 * Fetch the backend with auto-restart (sandbox only). In production, this is a
 * plain fetch to the Railway backend URL.
 */
export async function backendFetch(
  path: string,
  init: RequestInit
): Promise<Response> {
  await ensureBackend();
  let resp = await fetch(`${getBackendUrl()}${path}`, init);
  if (!resp.ok && resp.status >= 500 && canSelfHeal()) {
    // Maybe the backend died between ensureBackend() and the fetch — retry once
    await ensureBackend();
    resp = await fetch(`${getBackendUrl()}${path}`, init);
  }
  return resp;
}
