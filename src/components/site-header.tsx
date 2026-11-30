"use client";

import { animate, useReducedMotion, type AnimationPlaybackControls } from "motion/react";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, type ReactNode } from "react";

const SHRINK_DISTANCE = 180;
const EASE_UI = [0.22, 1, 0.36, 1] as const;
const CANCEL_KEYS = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "]);

const scrollProgress = () => Math.min(Math.max(window.scrollY / SHRINK_DISTANCE, 0), 1);

/**
 * Fixed header that shrinks over the first 180 px of scroll. Progress p is
 * written to --header-progress; everything else is CSS.
 */
export function SiteHeader({ children }: { children: ReactNode }) {
  const headerRef = useRef<HTMLElement>(null);
  const progress = useRef(0);
  const tween = useRef<AnimationPlaybackControls | null>(null);
  // True from a route change until its tween ends, so scroll events don't fight it.
  const routeTweening = useRef(false);
  const reduceMotion = useReducedMotion();
  const reduceRef = useRef(reduceMotion);
  reduceRef.current = reduceMotion;
  const pathname = usePathname();
  const isFirstPath = useRef(true);

  const write = useCallback((p: number) => {
    progress.current = p;
    const header = headerRef.current;
    if (!header) return;
    header.style.setProperty("--header-progress", String(p));
    header.toggleAttribute("data-utility-hidden", p >= 0.25);
  }, []);

  // Scroll-driven progress (rAF-throttled) and tween cancellation on user input.
  useEffect(() => {
    let frame = 0;
    const sync = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (!routeTweening.current) write(scrollProgress());
      });
    };
    const cancelTween = () => {
      if (!routeTweening.current) return;
      tween.current?.stop();
      tween.current = null;
      routeTweening.current = false;
      sync();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (CANCEL_KEYS.has(event.key)) cancelTween();
    };

    write(scrollProgress());
    window.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("wheel", cancelTween, { passive: true });
    window.addEventListener("touchstart", cancelTween, { passive: true });
    window.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", sync);
      window.removeEventListener("wheel", cancelTween);
      window.removeEventListener("touchstart", cancelTween);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [write]);

  // On route change, ease from the old progress to the new page's over .65 s.
  // Navigation (a child, so its effect runs first) has already reset the scroll.
  useEffect(() => {
    if (isFirstPath.current) {
      isFirstPath.current = false;
      return;
    }
    tween.current?.stop();
    routeTweening.current = true;
    const from = progress.current;
    const frame = requestAnimationFrame(() => {
      const to = scrollProgress();
      const finish = () => {
        tween.current = null;
        routeTweening.current = false;
        write(scrollProgress());
      };
      if (reduceRef.current || Math.abs(to - from) < 1e-4) {
        finish();
        return;
      }
      tween.current = animate(from, to, {
        duration: 0.65,
        ease: EASE_UI,
        onUpdate: write,
        onComplete: finish,
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname, write]);

  // Publish the header height for scroll-padding.
  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const writeHeight = () =>
      document.documentElement.style.setProperty(
        "--site-header-height",
        `${header.getBoundingClientRect().height}px`,
      );
    writeHeight();
    const observer = new ResizeObserver(writeHeight);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <div className="site-header-spacer" aria-hidden="true" />
      <header className="site-header" ref={headerRef}>
        {children}
      </header>
    </>
  );
}
