"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { site } from "@/content/site";
import badgeData from "@/data/badges.json";
import { BadgeShelf, BadgeToggle, collapseTimeSeconds, type Badge } from "@/components/badge-shelf";
import { FadeLinks } from "@/components/fade-links";
import { ThemeToggle } from "@/components/theme-toggle";

const badges = badgeData as Badge[];
const friendCount = Math.max(0, badges.length - 1);
const TRAY_ID = "web-badges";
const SHELF_TRANSITION_MS = 320;

const socialLinks = site.social.map((link) => ({
  label: link.label,
  href: link.href,
  newTab: !link.href.startsWith("mailto:"),
}));

function isShown(element: HTMLElement | null): element is HTMLElement {
  return !!element && element.getClientRects().length > 0;
}

export function Footer() {
  const footerRef = useRef<HTMLElement>(null);
  const shelfRef = useRef<HTMLDivElement>(null);
  const trayRef = useRef<HTMLUListElement>(null);
  const trayToggleRef = useRef<HTMLButtonElement>(null);
  const footerToggleRef = useRef<HTMLButtonElement>(null);
  const collapseTimer = useRef<number>(0);
  const [expanded, setExpanded] = useState(false);

  // Publish the footer height (whole px, as the original does) for main's
  // bottom padding and scroll-padding.
  useEffect(() => {
    const footer = footerRef.current;
    if (!footer) return;
    const write = () =>
      document.documentElement.style.setProperty("--site-footer-height", `${footer.offsetHeight}px`);
    write();
    const observer = new ResizeObserver(write);
    observer.observe(footer);
    return () => observer.disconnect();
  }, []);

  useEffect(() => () => window.clearTimeout(collapseTimer.current), []);

  const setOpen = useCallback((open: boolean) => {
    const shelf = shelfRef.current;
    window.clearTimeout(collapseTimer.current);
    if (shelf) {
      if (open) {
        delete shelf.dataset.collapsing;
      } else {
        // While collapsing on mobile, the tray keeps its height so the shelf
        // can close smoothly as the badges fade out of it.
        const height = trayRef.current?.getBoundingClientRect().height ?? 0;
        shelf.style.setProperty("--badge-tray-height", `${height}px`);
        shelf.dataset.collapsing = "true";
        collapseTimer.current = window.setTimeout(
          () => delete shelf.dataset.collapsing,
          Math.max(SHELF_TRANSITION_MS, collapseTimeSeconds(friendCount) * 1000),
        );
      }
    }
    setExpanded(open);
  }, []);

  const toggle = useCallback(() => setOpen(!expanded), [expanded, setOpen]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Escape" || !expanded) return;
    setOpen(false);
    const target = [trayToggleRef.current, footerToggleRef.current].find(isShown);
    target?.focus();
  };

  return (
    <footer className="site-footer" ref={footerRef}>
      <div className="footer-start" onKeyDown={onKeyDown}>
        <BadgeShelf
          badges={badges}
          expanded={expanded}
          onToggle={toggle}
          trayId={TRAY_ID}
          shelfRef={shelfRef}
          trayRef={trayRef}
          toggleRef={trayToggleRef}
        />
        <div className="footer-meta">
          <ThemeToggle />
          {friendCount > 0 && (
            <BadgeToggle
              expanded={expanded}
              onToggle={toggle}
              variant="footer"
              controls={TRAY_ID}
              className="footer-badge-toggle"
              buttonRef={footerToggleRef}
            />
          )}
          <p>{site.footerDomainText}</p>
        </div>
      </div>
      <FadeLinks className="footer-links" ariaLabel="Social links" links={socialLinks} />
    </footer>
  );
}
