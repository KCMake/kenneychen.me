"use client";

import Image from "next/image";
import { AnimatePresence, motion, useReducedMotion, type Transition } from "motion/react";
import { useEffect, useState, type CSSProperties, type Ref } from "react";
import { signature } from "@/lib/signature";

export type Badge = { imageUrl: string; linkUrl: string; altText: string };

const REVEAL_INTERVAL_MS = 30;
const LAYOUT_SPRING: Transition = { type: "spring", stiffness: 440, damping: 32, mass: 0.7 };
const EXIT_STAGGER_S = 0.025;

export function revealTimeSeconds(friendCount: number) {
  return Math.max(0, friendCount - 1) * (REVEAL_INTERVAL_MS / 1000);
}

/** Seconds until the last friend badge has finished fading out after a collapse. */
export function collapseTimeSeconds(friendCount: number) {
  return friendCount * EXIT_STAGGER_S + 0.16;
}

type BadgeToggleProps = {
  expanded: boolean;
  onToggle: () => void;
  variant: "tray" | "footer";
  controls: string;
  className?: string;
  buttonRef?: Ref<HTMLButtonElement>;
};

export function BadgeToggle({ expanded, onToggle, variant, controls, className, buttonRef }: BadgeToggleProps) {
  const label =
    variant === "tray"
      ? expanded ? "Hide friends' badges" : "Show friends' badges"
      : expanded ? "Hide web badges" : "Show web badges";

  return (
    <button
      ref={buttonRef}
      type="button"
      className={className ? `badge-toggle ${className}` : "badge-toggle"}
      aria-label={label}
      title={label}
      aria-expanded={expanded}
      aria-controls={controls}
      onClick={onToggle}
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <path d="M3.5 8h9" />
        <path className="badge-toggle-vertical" d="M8 3.5v9" />
      </svg>
    </button>
  );
}

function BadgeLink({ badge }: { badge: Badge }) {
  const isGif = badge.imageUrl.toLowerCase().endsWith(".gif");
  return (
    <a className="badge-link" href={badge.linkUrl} target="_blank" rel="noopener noreferrer">
      <Image src={badge.imageUrl} width={88} height={31} alt={badge.altText} unoptimized={isGif} />
    </a>
  );
}

// Your own badge: the signature itself, no tile, in the text color, so it sits
// on the page in either theme. (public/badges/kenneychen.gif is the version
// other sites can use.) Same 88 x 31 box and padding as the GIF.
const { width: SIG_W, height: SIG_H, sourceXScale: SIG_K, letters: SIG_LETTERS } = signature;
const SIG_TRUE_W = SIG_W; // handwriting x is stored scaled by sourceXScale; undone below
const OWN_PAD_X = 6;
const OWN_PAD_Y = 4;
const ownScale = Math.min((88 - 2 * OWN_PAD_X) / SIG_TRUE_W, (31 - 2 * OWN_PAD_Y) / SIG_H);
const ownViewBox = (() => {
  const w = 88 / ownScale;
  const h = 31 / ownScale;
  return `${(SIG_TRUE_W - w) / 2} ${(SIG_H - h) / 2} ${w} ${h}`;
})();

function OwnBadge({ badge }: { badge: Badge }) {
  return (
    <a className="badge-link badge-link--own" href={badge.linkUrl} target="_blank" rel="noopener noreferrer" aria-label={badge.altText}>
      <svg width="88" height="31" viewBox={ownViewBox} aria-hidden="true" fill="currentColor">
        <g transform={`scale(${1 / SIG_K} 1)`}>
          {SIG_LETTERS.map((letter, i) => (
            <path key={i} d={letter.from} />
          ))}
        </g>
      </svg>
    </a>
  );
}

type BadgeShelfProps = {
  badges: Badge[];
  expanded: boolean;
  onToggle: () => void;
  trayId: string;
  shelfRef?: Ref<HTMLDivElement>;
  trayRef?: Ref<HTMLUListElement>;
  toggleRef?: Ref<HTMLButtonElement>;
};

export function BadgeShelf({ badges, expanded, onToggle, trayId, shelfRef, trayRef, toggleRef }: BadgeShelfProps) {
  const reduceMotion = useReducedMotion();
  const [own, ...friends] = badges;
  const friendCount = friends.length;
  const [revealed, setRevealed] = useState(0);

  // Expanding reveals the first friend at once, then one more every 30 ms.
  useEffect(() => {
    if (!expanded) {
      setRevealed(0);
      return;
    }
    if (reduceMotion) {
      setRevealed(friendCount);
      return;
    }
    let count = 1;
    setRevealed(count);
    const timer = window.setInterval(() => {
      count += 1;
      setRevealed(count);
      if (count >= friendCount) window.clearInterval(timer);
    }, REVEAL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [expanded, friendCount, reduceMotion]);

  if (!own) return null;

  const layoutTransition: Transition = reduceMotion ? { duration: 0 } : LAYOUT_SPRING;
  const controlTransition: Transition = reduceMotion
    ? { duration: 0 }
    : expanded
      ? { type: "tween", duration: REVEAL_INTERVAL_MS / 1000, ease: "linear" }
      : LAYOUT_SPRING;

  const style = {
    "--badge-reveal-time": `${revealTimeSeconds(friendCount)}s`,
    "--badge-own-exit-delay": `${friendCount * EXIT_STAGGER_S}s`,
  } as CSSProperties;

  return (
    <div className="badge-shelf" data-expanded={expanded} style={style} ref={shelfRef}>
      <motion.ul
        id={trayId}
        className="badge-tray"
        aria-label="Web badges"
        layout="position"
        transition={layoutTransition}
        ref={trayRef}
      >
        <AnimatePresence initial={false} mode="popLayout" anchorY="bottom">
          <motion.li key="own" className="badge-own" layout transition={layoutTransition}>
            <OwnBadge badge={own} />
          </motion.li>
          {friends.slice(0, revealed).map((badge, index) => (
            <motion.li
              key={badge.linkUrl + index}
              layout
              initial={{ opacity: 0 }}
              animate={{
                opacity: 1,
                transition: { duration: reduceMotion ? 0 : 0.2, delay: reduceMotion ? 0 : 0.0195, ease: "easeInOut" },
              }}
              exit={{
                opacity: 0,
                transition: {
                  duration: reduceMotion ? 0 : 0.16,
                  delay: reduceMotion ? 0 : (friendCount - index - 1) * EXIT_STAGGER_S,
                  ease: "easeInOut",
                },
              }}
              transition={layoutTransition}
            >
              <BadgeLink badge={badge} />
            </motion.li>
          ))}
          {friendCount > 0 && (
            <motion.li key="control" className="badge-control" layout transition={controlTransition}>
              <BadgeToggle
                expanded={expanded}
                onToggle={onToggle}
                variant="tray"
                controls={trayId}
                buttonRef={toggleRef}
              />
            </motion.li>
          )}
        </AnimatePresence>
      </motion.ul>
    </div>
  );
}
