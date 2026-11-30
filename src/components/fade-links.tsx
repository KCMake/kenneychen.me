"use client";

import { motion, useReducedMotion } from "motion/react";
import { useState, type ReactNode } from "react";
import { useTheme } from "@/contexts/theme-context";

export type FadeLink = {
  label: ReactNode;
  href: string;
  ariaLabel?: string;
  title?: string;
  className?: string;
  newTab?: boolean;
};

type FadeLinksProps = {
  links: FadeLink[];
  className?: string;
  ariaLabel?: string;
};

/**
 * A row of links that dims its siblings: the hovered or focused link goes to 1,
 * the others to .25. Idle opacity is .7 in the dark theme and .65 in light.
 */
export function FadeLinks({ links, className, ariaLabel }: FadeLinksProps) {
  const { theme } = useTheme();
  const reduceMotion = useReducedMotion();
  const [active, setActive] = useState<number | null>(null);
  const idle = theme === "dark" ? 0.7 : 0.65;

  return (
    <nav
      className={className}
      aria-label={ariaLabel}
      onPointerLeave={() => setActive(null)}
      onBlur={(event) => {
        const next = event.relatedTarget as Node | null;
        if (!next || !event.currentTarget.contains(next)) setActive(null);
      }}
    >
      {links.map((link, index) => (
        <motion.a
          key={link.href}
          href={link.href}
          className={link.className}
          aria-label={link.ariaLabel}
          title={link.title}
          target={link.newTab ? "_blank" : undefined}
          rel={link.newTab ? "noopener noreferrer" : undefined}
          style={{ transition: "none" }}
          initial={false}
          animate={{ opacity: active === null ? idle : active === index ? 1 : 0.25 }}
          transition={{ duration: reduceMotion ? 0 : 0.16, ease: "easeInOut" }}
          onPointerEnter={(event) => {
            if (event.pointerType !== "touch") setActive(index);
          }}
          onFocus={() => setActive(index)}
        >
          {link.label}
        </motion.a>
      ))}
    </nav>
  );
}
