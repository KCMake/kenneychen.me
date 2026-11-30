"use client";

import { animate } from "motion/react";
import { useId, useRef, useState } from "react";
import { penStrokes } from "@/data/signature-strokes";
import { PEN_EASE, penTimeScale, signature } from "@/lib/signature";

const { width: W, height: H, sourceXScale: K, letters } = signature;
const aspect = `${W} / ${H * K}`; // handwriting at its true aspect

export function SignatureCheck() {
  const uid = useId().replace(/:/g, "");
  const replayRef = useRef<SVGSVGElement>(null);
  const [running, setRunning] = useState(false);

  const replay = async () => {
    const svg = replayRef.current;
    if (!svg || running) return;
    setRunning(true);
    const strokeEls = [...svg.querySelectorAll<SVGPathElement>("[data-stroke]")];
    const letterEls = [...svg.querySelectorAll<SVGPathElement>("[data-letter]")];
    strokeEls.forEach((el) => {
      el.style.visibility = "hidden";
      el.style.strokeDasharray = "0 1";
      el.style.strokeDashoffset = "1";
    });
    letterEls.forEach((el) => (el.style.visibility = "hidden"));
    const u = penTimeScale(penStrokes.map((s) => s.duration));
    for (const [i, stroke] of penStrokes.entries()) {
      const el = strokeEls[i];
      const L = el.getTotalLength();
      el.style.strokeDasharray = `${L} ${L + stroke.width + 2}`;
      el.style.strokeDashoffset = `${L}`;
      await animate(0, 1, {
        duration: 0.8 * stroke.duration * u,
        ease: PEN_EASE,
        onUpdate: (t) => {
          if (t > 0) {
            el.style.visibility = "visible";
            letterEls[stroke.letter].style.visibility = "visible";
          }
          el.style.strokeDashoffset = `${L * (1 - t)}`;
        },
      });
    }
    setRunning(false);
  };

  return (
    <section className="page-content" style={{ maxWidth: "none", fontFamily: "var(--font-ui)", display: "grid", gap: "1.5rem" }}>
      <p style={{ margin: 0 }}>
        {letters.length} letters, {penStrokes.length} strokes, writing time{" "}
        {(penStrokes.reduce((s, p) => s + 0.8 * p.duration, 0) - 0.9).toFixed(2)} s. Pass when no gray is left
        after each letter&apos;s last stroke.
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ width: "100%", aspectRatio: aspect, overflow: "visible" }}>
        {letters.map((letter, i) => (
          <path key={i} d={letter.from} fill="#9a9a9a" />
        ))}
        <g transform={`scale(${K} 1)`}>
          {penStrokes.map((stroke, i) => (
            <path key={i} d={stroke.d} fill="none" stroke="rgb(220 30 30 / 45%)" strokeWidth={stroke.width} strokeLinecap="round" strokeLinejoin="round" />
          ))}
        </g>
      </svg>
      <div>
        <button type="button" onClick={replay} disabled={running} style={{ padding: "0.25rem 0.75rem", border: "1px solid currentColor", borderRadius: 4 }}>
          Replay
        </button>
      </div>
      <svg ref={replayRef} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ width: "100%", aspectRatio: aspect, overflow: "visible" }}>
        <defs>
          {letters.map((_, i) => (
            <mask key={i} id={`${uid}-letter-${i}`} maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x={-32} y={-32} width={W + 64} height={H + 64}>
              {penStrokes.map((stroke, j) =>
                stroke.letter === i ? (
                  <path key={j} data-stroke={j} d={stroke.d} fill="none" stroke="#fff" strokeWidth={stroke.width} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="0 1" strokeDashoffset={1} transform={`scale(${K} 1)`} style={{ visibility: "hidden" }} />
                ) : null,
              )}
            </mask>
          ))}
        </defs>
        {letters.map((letter, i) => (
          <path key={i} data-letter={i} d={letter.from} fill="currentColor" mask={`url(#${uid}-letter-${i})`} style={{ visibility: "hidden" }} />
        ))}
      </svg>
    </section>
  );
}
