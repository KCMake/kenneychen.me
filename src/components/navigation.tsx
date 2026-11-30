"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

const LINKS = [
  { href: "/", label: "Home" },
  { href: "/experiences", label: "Experience" },
  { href: "/projects", label: "Projects" },
  { href: "/photos", label: "Photos" },
] as const;

function isCurrent(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

const mainElement = () => document.getElementById("main-content");

export function Navigation() {
  const pathname = usePathname();
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const reduceRef = useRef(reduceMotion);
  reduceRef.current = reduceMotion;
  const isFirstPath = useRef(true);

  // New page: jump to the top and fade main back in over 200 ms.
  useEffect(() => {
    if (isFirstPath.current) {
      isFirstPath.current = false;
      return;
    }
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    const main = mainElement();
    if (!main) return;
    main.getAnimations().forEach((animation) => animation.cancel());
    if (reduceRef.current) return;
    main.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: "ease-out" });
  }, [pathname]);

  const fadeOutThenGo = (href: string) => (event: { preventDefault: () => void }) => {
    if (reduceRef.current || pathname === href) return;
    const main = mainElement();
    if (!main) return;
    event.preventDefault();
    const from = getComputedStyle(main).opacity;
    main.getAnimations().forEach((animation) => animation.cancel());
    const fade = main.animate([{ opacity: from }, { opacity: 0 }], {
      duration: 160,
      easing: "ease-in",
      fill: "forwards",
    });
    fade.finished.then(() => router.push(href)).catch(() => {
      // A newer navigation cancelled this fade; it handles the push.
    });
  };

  return (
    <nav className="navbar" aria-label="Main">
      <ul>
        {LINKS.map(({ href, label }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={isCurrent(pathname, href) ? "page" : undefined}
              onNavigate={fadeOutThenGo(href)}
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
