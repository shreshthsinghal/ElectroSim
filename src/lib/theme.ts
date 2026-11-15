"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { useEffect } from "react";

export type Theme = "light" | "dark";

interface ThemeState {
  theme: Theme;
  setTheme: (t: Theme) => void;
  toggleTheme: () => void;
}

/**
 * One theme for every page (landing, role picker, app, API docs).
 * Light by default; the visitor's own choice is remembered in localStorage.
 */
export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      theme: "light",
      setTheme: (theme) => set({ theme }),
      toggleTheme: () => set((s) => ({ theme: s.theme === "light" ? "dark" : "light" })),
    }),
    // Read the saved choice only after mount, so the server (always light) and
    // the browser's first render match; useBodyTheme triggers the read.
    { name: "electrosim-theme", skipHydration: true }
  )
);

/** Keep the page behind every view (overscroll, short pages) in the theme. */
export function useBodyTheme(): void {
  const theme = useThemeStore((s) => s.theme);
  useEffect(() => {
    void useThemeStore.persist.rehydrate();
  }, []);
  useEffect(() => {
    const bg = theme === "light" ? "#FFFFFF" : "#0A0A0B";
    const fg = theme === "light" ? "#0A0A0A" : "#F5F5F5";
    document.documentElement.style.backgroundColor = bg;
    document.body.style.backgroundColor = bg;
    document.body.style.color = fg;
    document.documentElement.style.colorScheme = theme;
  }, [theme]);
}
