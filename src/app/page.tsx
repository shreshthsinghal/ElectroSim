"use client";

import { useEffect } from "react";
import { useElectrosimStore } from "@/lib/store";
import { LandingPage } from "@/components/electrosim/landing-page";
import { RoleSelector } from "@/components/electrosim/role-selector";
import { AppShell } from "@/components/electrosim/app-shell";

export default function Home() {
  const view = useElectrosimStore((s) => s.view);
  const role = useElectrosimStore((s) => s.role);

  // Keep the location hash in sync with the current view so deep-links and
  // browser back button behave naturally. Landing = no hash.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const target = view === "landing" ? "" : `#app=${view}`;
    if (window.location.hash !== target) {
      window.history.replaceState(null, "", window.location.pathname + target);
    }
  }, [view]);

  // If user has a persisted role and is on landing, skip to the app
  useEffect(() => {
    if (role && view === "landing") {
      useElectrosimStore.setState({ view: "studio" });
    }
  }, [role, view]);

  if (view === "landing") {
    return <LandingPage />;
  }

  if (view === "role-select" || (!role && view !== "landing" && view !== "role-select")) {
    return <RoleSelector />;
  }

  return <AppShell />;
}
