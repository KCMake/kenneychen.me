"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/contexts/theme-context";

const EASE_UI = [0.22, 1, 0.36, 1] as const;

export function ThemeToggle() {
  const { theme, toggleTheme, isLoaded } = useTheme();
  const reduceMotion = useReducedMotion();
  const other = theme === "dark" ? "light" : "dark";

  return (
    <button
      type="button"
      className="theme-toggle-btn"
      aria-label={`Switch to ${other} mode`}
      aria-pressed={theme === "dark"}
      disabled={!isLoaded}
      onClick={toggleTheme}
    >
      <span className="theme-toggle-hover" aria-hidden="true">
        {isLoaded ? (
          <AnimatePresence initial={false}>
            <motion.span
              key={theme}
              className="theme-toggle-icon"
              initial={{ opacity: 0, rotate: -180, scale: 0.65 }}
              animate={{ opacity: 1, rotate: 0, scale: 1 }}
              exit={{ opacity: 0, rotate: 180, scale: 0.65 }}
              transition={{ duration: reduceMotion ? 0 : 0.45, ease: EASE_UI }}
            >
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </motion.span>
          </AnimatePresence>
        ) : (
          // Before hydration the theme is only known to CSS, so render both
          // glyphs and let html[data-theme] pick one. Avoids a moon-to-sun spin on load.
          <>
            <span className="theme-toggle-icon" data-theme-icon="light">
              <Moon size={16} />
            </span>
            <span className="theme-toggle-icon" data-theme-icon="dark">
              <Sun size={16} />
            </span>
          </>
        )}
      </span>
    </button>
  );
}
