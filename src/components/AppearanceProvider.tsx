"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

type Appearance = "system" | "day" | "night";
const storageKey = "isens-air-appearance";
const darkModeQuery = "(prefers-color-scheme: dark)";

// Set the palette before the page contents are painted.
const initializeAppearance = `(() => {
  let preference;
  try {
    preference = localStorage.getItem(${JSON.stringify(storageKey)});
  } catch {}
  const prefersDark = window.matchMedia(${JSON.stringify(darkModeQuery)}).matches;
  document.documentElement.dataset.appearance =
    preference === "day" || preference === "night" ? preference : prefersDark ? "night" : "day";
})();`;

const AppearanceContext = createContext<{
  appearance: Appearance;
  setAppearance: (appearance: Appearance) => void;
}>({
  appearance: "system",
  setAppearance: () => {},
});

export function useAppearance() {
  return useContext(AppearanceContext);
}

export default function AppearanceProvider({ children }: { children: ReactNode }) {
  const [preference, setPreference] = useState<Appearance | null>(null);

  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(storageKey);
    } catch {
      // The appearance can still be changed when browser storage is disabled.
    }
    setPreference(saved === "day" || saved === "night" ? saved : "system");
  }, []);

  useEffect(() => {
    if (preference === null) return;

    if (preference !== "system") {
      document.documentElement.dataset.appearance = preference;
      return;
    }

    const darkMode = window.matchMedia(darkModeQuery);
    function applySystemAppearance() {
      document.documentElement.dataset.appearance = darkMode.matches ? "night" : "day";
    }

    applySystemAppearance();
    darkMode.addEventListener("change", applySystemAppearance);
    return () => darkMode.removeEventListener("change", applySystemAppearance);
  }, [preference]);

  function setAppearance(next: Appearance) {
    setPreference(next);
    try {
      localStorage.setItem(storageKey, next);
    } catch {
      // Keep the selected appearance for this session.
    }
  }

  return (
    <AppearanceContext.Provider value={{ appearance: preference ?? "system", setAppearance }}>
      <script dangerouslySetInnerHTML={{ __html: initializeAppearance }} />
      {children}
    </AppearanceContext.Provider>
  );
}
