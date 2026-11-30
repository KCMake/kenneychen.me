"use client";

import { animate, cubicBezier, type AnimationPlaybackControls, type Easing } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import { site } from "@/content/site";
import { useTheme } from "@/contexts/theme-context";
import { penStrokes } from "@/data/signature-strokes";
import { mixPath } from "@/lib/mix-path";
import { PEN_EASE, penTimeScale, signature } from "@/lib/signature";

const { width: W, height: H, sourceXScale: K, letters } = signature;
const FLY_IN = [0.87, 0, 0.13, 1] as const;
const morphCurve = cubicBezier(0.65, 0, 0.25, 1);
const penCurve = cubicBezier(...PEN_EASE);
const FONT_TIMEOUT_MS = 1200;
const SAFETY_TIMEOUT_MS = 6500;

type TweenOptions = {
  duration: number;
  delay?: number;
  ease: Easing | readonly [number, number, number, number];
  onUpdate: (value: number) => void;
};
type Phase = "pending" | "writing" | "moving" | "morphing" | "done";
type Box = { left: number; top: number; width: number; height: number };

const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1);
const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/**
 * On every full page load: the signature is written stroke by stroke in the
 * middle of a blank screen, flies up into the masthead, and each letter morphs
 * into Garamond (about 2.7 s). Any click, key, wheel or resize skips it.
 * Runs under reduced motion too, as on the original.
 */
export function SignatureIntro() {
  const { isLoaded } = useTheme();
  const uid = useId().replace(/:/g, "");
  const rootRef = useRef<HTMLDivElement>(null);
  const markRef = useRef<HTMLDivElement>(null);
  const curtainRef = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<Phase>("pending");

  useEffect(() => {
    const html = document.documentElement;
    const root = rootRef.current;
    const mark = markRef.current;
    const curtain = curtainRef.current;
    if (!isLoaded || !root || !mark || !curtain) return;
    if (html.dataset.signatureIntro !== "pending") {
      setPhase("done");
      return;
    }

    const running = new Set<AnimationPlaybackControls>();
    let finished = false;

    const setPhaseNow = (next: Phase) => {
      root.dataset.phase = next; // immediately, so CSS and tests see it this frame
      setPhase(next);
    };

    const finish = () => {
      if (finished) return;
      finished = true;
      running.forEach((control) => control.stop());
      running.clear();
      html.removeAttribute("data-signature-intro");
      setPhaseNow("done");
      removeListeners();
    };

    const tween = (from: number, to: number, options: TweenOptions) =>
      new Promise<void>((resolve) => {
        if (finished) return resolve();
        const control = animate(from, to, {
          ...options,
          ease: options.ease as Easing,
          onComplete: () => {
            running.delete(control);
            resolve();
          },
        });
        running.add(control);
        // Stopped controls never complete; let the sequence end instead of hanging.
        control.then(() => resolve(), () => resolve());
      });

    // ---------- Skip paths ----------
    const skip = () => finish();
    const listeners: [EventTarget, string, AddEventListenerOptions | boolean][] = [
      [window, "pointerdown", true],
      [window, "keydown", true],
      [window, "wheel", { passive: true }],
      [window, "resize", false],
    ];
    listeners.forEach(([target, type, options]) => target.addEventListener(type, skip, options));
    function removeListeners() {
      listeners.forEach(([target, type, options]) => target.removeEventListener(type, skip, options));
    }
    const safety = window.setTimeout(finish, SAFETY_TIMEOUT_MS);
    if (window.scrollY > 10) finish();

    const h1 = document.querySelector<HTMLElement>(".masthead");
    const cs = h1 ? getComputedStyle(h1) : null;
    // Primary family only: next/font's "… Fallback" face never loads once the
    // real font is there, so checking the whole list would always fail.
    const family = cs?.fontFamily.split(",")[0].trim() ?? "";
    const fontString = cs ? `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${family}` : "";

    const strokeEls = [...root.querySelectorAll<SVGPathElement>("[data-pen-stroke]")];
    const letterEls = [...root.querySelectorAll<SVGPathElement>("[data-signature-letter]")];

    const setBox = (box: Box) => {
      mark.style.left = `${box.left}px`;
      mark.style.top = `${box.top}px`;
      mark.style.width = `${box.width}px`;
      mark.style.height = `${box.height}px`;
    };

    const run = async () => {
      // 1. Fonts within 1.2 s, then the overlay one frame later.
      if (!h1 || !fontString) return finish();
      await Promise.race([
        document.fonts.load(fontString, site.name).catch(() => undefined),
        new Promise((resolve) => window.setTimeout(resolve, FONT_TIMEOUT_MS)),
      ]);
      if (finished) return;
      if (!document.fonts.check(fontString, site.name)) return finish();
      await nextFrame();
      const overlay = document.querySelector<SVGSVGElement>(".masthead-name[data-outline-ready] .masthead-hover-svg");
      if (finished) return;
      if (!overlay) return finish();

      // 2. Start box: the handwriting at its true aspect, x px wide, centred.
      const x = Math.min(0.86 * window.innerWidth, 1.8 * window.innerHeight, 1600);
      const k = x / W;
      const start: Box = {
        left: (window.innerWidth - x) / 2,
        top: (window.innerHeight - H * k) / 2,
        width: x / K,
        height: H * k,
      };
      setBox(start);
      html.setAttribute("data-signature-intro", "playing");
      setPhaseNow("writing");

      // 3. Writing: one pen stroke at a time, each over 0.8 x duration x u with
      // the pen curve. One timeline drives them all so no frames are lost
      // between strokes.
      const u = penTimeScale(penStrokes.map((s) => s.duration));
      const lengths = strokeEls.map((el) => el.getTotalLength());
      const spans: [number, number][] = [];
      let total = 0;
      for (const stroke of penStrokes) {
        const duration = 0.8 * stroke.duration * u;
        spans.push([total, duration]);
        total += duration;
      }
      penStrokes.forEach((stroke, i) => {
        strokeEls[i].style.strokeDasharray = `${lengths[i]} ${lengths[i] + stroke.width + 2}`;
        strokeEls[i].style.strokeDashoffset = `${lengths[i]}`;
      });
      const shown = penStrokes.map(() => false);
      const drawn = penStrokes.map(() => -1);
      await tween(0, total, {
        duration: total,
        ease: "linear",
        onUpdate: (time) => {
          penStrokes.forEach((stroke, i) => {
            const [begin, duration] = spans[i];
            const t = penCurve(clamp01((time - begin) / duration));
            if (t === drawn[i]) return;
            drawn[i] = t;
            if (!shown[i] && t > 0) {
              shown[i] = true;
              strokeEls[i].style.visibility = "visible";
              letterEls[stroke.letter].style.visibility = "visible";
            }
            strokeEls[i].style.strokeDashoffset = `${lengths[i] * (1 - t)}`;
          });
        },
      });
      if (finished) return;

      // 4. Moving: letters whole, the mark flies into the masthead slot.
      setPhaseNow("moving");
      letterEls.forEach((el) => {
        el.removeAttribute("mask");
        el.style.visibility = "visible";
      });
      const endRect = overlay.getBoundingClientRect();
      const end: Box = { left: endRect.left, top: endRect.top, width: endRect.width, height: endRect.height };
      const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
      // The curtain fades alongside (.4 s in, .75 s long) and finishes during the morph.
      void tween(1, 0, {
        duration: 0.75,
        delay: 0.4,
        ease: "easeInOut",
        onUpdate: (o) => (curtain.style.opacity = String(o)),
      });
      await tween(0, 1, {
        duration: 0.85,
        ease: FLY_IN,
        onUpdate: (t) =>
          setBox({
            left: lerp(start.left, end.left, t),
            top: lerp(start.top, end.top, t),
            width: lerp(start.width, end.width, t),
            height: lerp(start.height, end.height, t),
          }),
      });
      if (finished) return;

      // 5-6. Morphing, staggered, each letter sliding right as the one before it finishes.
      setPhaseNow("morphing");
      const n = letters.length;
      const T = n > 1 ? 0.64 / (n - 1) : 0;
      const mixes = letters.map((letter) => mixPath(letter.from, letter.to));
      await tween(0, 0.8, {
        duration: 0.8,
        ease: "linear",
        onUpdate: (p) => {
          let x = 0;
          let previousE = 0;
          for (let i = 0; i < n; i++) {
            const e = morphCurve(clamp01((p - i * T) / 0.16));
            x = i === 0 ? letters[0].shift * e : x + (letters[i].shift - letters[i - 1].shift) * previousE;
            letterEls[i].setAttribute("d", mixes[i](e));
            letterEls[i].setAttribute("transform", `translate(${x} 0)`);
            previousE = e;
          }
        },
      });

      // 7. Done: the real masthead is now exactly where the mark is.
      finish();
    };

    run();
    return () => {
      window.clearTimeout(safety);
      removeListeners();
      running.forEach((control) => control.stop());
    };
  }, [isLoaded]);

  return (
    <div className="signature-intro" aria-hidden="true" data-phase={phase} ref={rootRef}>
      <div className="signature-curtain" ref={curtainRef} />
      <div className="signature-mark" ref={markRef}>
        {isLoaded && phase !== "done" ? (
          <svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" shapeRendering="geometricPrecision">
            <defs>
              {letters.map((letter, i) => (
                <mask
                  key={i}
                  id={`${uid}-letter-${i}`}
                  maskUnits="userSpaceOnUse"
                  maskContentUnits="userSpaceOnUse"
                  x={-32}
                  y={-32}
                  width={W + 64}
                  height={H + 64}
                >
                  {penStrokes.map((stroke, j) =>
                    stroke.letter === i ? (
                      <path
                        key={j}
                        data-pen-stroke={j}
                        d={stroke.d}
                        fill="none"
                        stroke="#fff"
                        strokeWidth={stroke.width}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeDasharray="0 1"
                        strokeDashoffset={1}
                        transform={`scale(${K} 1)`}
                        style={{ visibility: "hidden" }}
                      />
                    ) : null,
                  )}
                </mask>
              ))}
            </defs>
            {letters.map((letter, i) => (
              <path
                key={i}
                data-signature-letter={i}
                d={letter.from}
                fill="currentColor"
                mask={`url(#${uid}-letter-${i})`}
                style={{ visibility: "hidden" }}
              />
            ))}
          </svg>
        ) : null}
      </div>
    </div>
  );
}
