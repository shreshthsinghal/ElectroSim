"use client";

import { useEffect } from "react";
import { useElectrosimStore } from "@/lib/store";
import { useBodyTheme } from "@/lib/theme";
import { LandingPage } from "@/components/electrosim/landing-page";
import { RoleSelector } from "@/components/electrosim/role-selector";
import { AppShell } from "@/components/electrosim/app-shell";

export default function Home() {
  const view = useElectrosimStore((s) => s.view);
  const role = useElectrosimStore((s) => s.role);
  useBodyTheme();


  // Runs before the hash-sync effect below (effects run in order), so the
  // hash is read before it is rewritten.
  // A plain visit (no #app=… in the URL) always starts on the landing page.
  // A refresh inside the app (#app=<view>) returns to that view when a role is
  // remembered, so reloading a screen does not throw the user out.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const m = window.location.hash.match(/^#app=([a-z-]+)$/);
    const st = useElectrosimStore.getState();
    if (m && st.role && m[1] !== "landing") {
      useElectrosimStore.setState({ view: m[1] as typeof st.view });
    }
  }, []);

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

  if (view === "role-select" || !role) {
    return <RoleSelector />;
  }

  return <AppShell />;
}
