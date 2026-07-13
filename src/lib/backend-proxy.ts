import { spawn } from "child_process";
import { getBackendUrl } from "@/lib/backend-url";

/**
 * Self-healing backend proxy.
 *
 * The sandbox OOM-reaper periodically kills the Python uvicorn process (port 8000)
 * when memory is tight. Rather than requiring a separate supervisor daemon (which
 * also gets reaped), this helper detects a dead backend and restarts it on-demand
 * inside the Next.js API route. Because the Next.js dev server (PID 1's child) is
 * never reaped, any process it spawns with `detached: true` + `unref()` survives.
 */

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
    "/home/z/.venv/bin/uvicorn",
    ["python_api.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"],
    {
      cwd: "/home/z/my-project",
      detached: true,
      stdio: "ignore",
      env: { ...process.env, PYTHONUNBUFFERED: "1" },
    }
  );
  child.unref(); // allow the Next.js process to exit independently
  console.log(`[backend-proxy] spawned uvicorn (pid ${child.pid})`);
}

/** Ensure the backend is up, spawning it if necessary. */
export async function ensureBackend(): Promise<void> {
  if (await isBackendAlive()) return;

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
 * Fetch the backend with auto-restart. If the first attempt fails with a
 * connection error, the backend is restarted and the request is retried once.
 */
export async function backendFetch(
  path: string,
  init: RequestInit
): Promise<Response> {
  await ensureBackend();
  let resp = await fetch(`${getBackendUrl()}${path}`, init);
  if (!resp.ok && resp.status >= 500) {
    // Maybe the backend died between ensureBackend() and the fetch — retry once
    await ensureBackend();
    resp = await fetch(`${getBackendUrl()}${path}`, init);
  }
  return resp;
}
