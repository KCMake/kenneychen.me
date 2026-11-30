"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { THEME_MAX_AGE_MS, THEME_STORAGE_KEY } from "@/lib/appearance-bootstrap";

export type Theme = "light" | "dark";

type ThemeContextValue = {
  theme: Theme;
  toggleTheme: () => void;
  isLoaded: boolean;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

const SCHEME_QUERY = "(prefers-color-scheme: dark)";

function readTheme(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function applyTheme(theme: Theme) {
  const html = document.documentElement;
  html.setAttribute("data-theme", theme);
  html.classList.toggle("dark", theme === "dark");
}

/** The saved choice, if it parses and is under 7 days old. */
function readFreshSavedTheme(): Theme | null {
  try {
    const saved = JSON.parse(localStorage.getItem(THEME_STORAGE_KEY) ?? "null");
    if (
      saved &&
      (saved.theme === "dark" || saved.theme === "light") &&
      typeof saved.timestamp === "number" &&
      Date.now() - saved.timestamp < THEME_MAX_AGE_MS
    ) {
      return saved.theme;
    }
  } catch {
    // unreadable storage counts as no choice
  }
  return null;
}

function subscribeTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  const media = window.matchMedia(SCHEME_QUERY);
  media.addEventListener("change", onChange);
  return () => {
    observer.disconnect();
    media.removeEventListener("change", onChange);
  };
}

const noopSubscribe = () => () => {};

export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme = useSyncExternalStore<Theme>(subscribeTheme, readTheme, () => "light");
  const isLoaded = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

  // Follow the system scheme unless a fresh saved choice exists.
  useEffect(() => {
    const media = window.matchMedia(SCHEME_QUERY);
    const onSchemeChange = () => {
      if (readFreshSavedTheme()) return;
      try {
        localStorage.removeItem(THEME_STORAGE_KEY);
      } catch {
        // ignore
      }
      applyTheme(media.matches ? "dark" : "light");
    };
    media.addEventListener("change", onSchemeChange);
    return () => media.removeEventListener("change", onSchemeChange);
  }, []);

  const toggleTheme = useCallback(() => {
    const next: Theme = readTheme() === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(
        THEME_STORAGE_KEY,
        JSON.stringify({ theme: next, timestamp: Date.now() }),
      );
    } catch {
      // storage may be unavailable; the switch still applies
    }
    applyTheme(next);
  }, []);

  const value = useMemo(
    () => ({ theme, toggleTheme, isLoaded }),
    [theme, toggleTheme, isLoaded],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used inside ThemeProvider");
  return context;
}
