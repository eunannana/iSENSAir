"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

type Appearance = "day" | "night";
const storageKey = "isens-air-appearance";

const AppearanceContext = createContext({
  appearance: "day" as Appearance,
  setAppearance: (_appearance: Appearance) => {},
});

export function useAppearance() {
  return useContext(AppearanceContext);
}

export default function AppearanceProvider({ children }: { children: ReactNode }) {
  const [appearance, setCurrentAppearance] = useState<Appearance>("day");

  useEffect(() => {
    try {
      if (localStorage.getItem(storageKey) === "night") {
        document.documentElement.dataset.appearance = "night";
        setCurrentAppearance("night");
      }
    } catch {
      // The appearance can still be changed when browser storage is disabled.
    }
  }, []);

  function setAppearance(next: Appearance) {
    document.documentElement.dataset.appearance = next;
    setCurrentAppearance(next);
    try {
      localStorage.setItem(storageKey, next);
    } catch {
      // Keep the selected appearance for this session.
    }
  }

  return <AppearanceContext.Provider value={{ appearance, setAppearance }}>{children}</AppearanceContext.Provider>;
}
