/** Fire-and-forget: count an export on the dashboard ("Reports Generated"). */
export function logReport(name: string): void {
  try {
    void fetch("/api/dashboard/activity", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* ignore */
  }
}
