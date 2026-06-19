"use client";

import { useEffect } from "react";
import { useElectrosimStore } from "@/lib/store";
import { LandingPage } from "@/components/electrosim/landing-page";
import { AppShell } from "@/components/electrosim/app-shell";

export default function Home() {
  const view = useElectrosimStore((s) => s.view);

  // Keep the location hash in sync with the current view so deep-links and
  // browser back button behave naturally. Landing = no hash.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const target = view === "landing" ? "" : `#app=${view}`;
    if (window.location.hash !== target) {
      window.history.replaceState(null, "", window.location.pathname + target);
    }
  }, [view]);

  if (view === "landing") {
    return <LandingPage />;
  }
  return <AppShell />;
}
