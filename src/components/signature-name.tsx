"use client";

import { animate, useReducedMotion, type AnimationPlaybackControls } from "motion/react";
import { useEffect, useRef } from "react";
import { site } from "@/content/site";
import { useTheme } from "@/contexts/theme-context";
import { signature } from "@/lib/signature";
import { prepareGlyph, type PreparedGlyph } from "@/lib/signature-glyphs";
import type { PieceRect } from "@/lib/signature-physics";

const { width: W, height: H, letters, font } = signature;
const [INK_X, INK_Y, INK_W, INK_H] = font.inkBounds;
const NAME_LETTERS = [...site.name].filter((c) => c !== " ");
const DOMAIN_ID = letters.length;
const HOVER_QUERY = "(hover: hover) and (pointer: fine)";
const EASE_UI = [0.22, 1, 0.36, 1] as const;
const EASE_MORPH = [0.65, 0, 0.25, 1] as const;
const SVG_NS = "http://www.w3.org/2000/svg";
const PIECE_PAD = 2; // CSS px around each dropped piece

type FontMetrics = { ascent: number; descent: number };
type State = "idle" | "falling" | "assembling" | "morphing";

function measureFont(fontString: string, text: string, fallback: FontMetrics): FontMetrics {
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return fallback;
  ctx.font = fontString;
  const m = ctx.measureText(text);
  return {
    ascent: m.fontBoundingBoxAscent || fallback.ascent,
    descent: m.fontBoundingBoxDescent || fallback.descent,
  };
}

const introRunning = () => document.documentElement.hasAttribute("data-signature-intro");
const loadPhysics = () => import("@/lib/signature-physics").then((m) => m.getSignaturePhysics());

/**
 * The masthead name: real (invisible) text in per-letter buttons, with an SVG
 * overlay of Garamond outlines laid exactly over it.
 * - Hovering a letter morphs it into Kenney's handwriting; hovering the domain
 *   scales it up to the name's size.
 * - Pressing a letter (or the domain suffix) drops it into a physics world; a scroll or
 *   Escape flies everything home.
 */
export function SignatureName() {
  const { isLoaded } = useTheme();
  const reduceMotion = useReducedMotion();
  const reduceRef = useRef(reduceMotion);
  reduceRef.current = reduceMotion;
  const nameRef = useRef<HTMLSpanElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const domainRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const name = nameRef.current;
    const svg = svgRef.current;
    const h1 = name?.closest("h1");
    if (!name || !svg || !h1) return;
    const glyphs = [...svg.querySelectorAll<SVGPathElement>("[data-hover-letter]")];
    const buttons = [...name.querySelectorAll<HTMLButtonElement>(".masthead-letter > .masthead-piece-trigger")];
    const domain = domainRef.current;
    const domainButton = domain?.querySelector<HTMLButtonElement>("button") ?? null;
    const probe = name.querySelector<HTMLElement>(".masthead-baseline");
    const prepared: PreparedGlyph[] = letters.map(prepareGlyph);
    const progress = letters.map(() => 0);
    const tweens: (AnimationPlaybackControls | null)[] = letters.map(() => null);
    const hoverMedia = window.matchMedia(HOVER_QUERY);
    const fallen = new Set<number>(); // letter indices, DOMAIN_ID for the domain suffix
    let strokeUnit = 0; // T = .008 x F
    let hovered = -1;
    let disposed = false;
    let domainScale = 1;
    let domainTween: AnimationPlaybackControls | null = null;
    let domainHot = false;
    let refocus: number | null = null;

    const tweenDuration = (seconds: number) => (reduceRef.current ? 0 : seconds);
    const state = () => (name.dataset.signatureState ?? "idle") as State;
    const setState = (next: State) => {
      name.dataset.signatureState = next;
    };
    const reassembling = () => state() === "assembling" || state() === "morphing";

    // ---------- Overlay placement ----------

    const fontString = (el: Element) => {
      const cs = getComputedStyle(el);
      return `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    };

    const place = () => {
      const F = parseFloat(getComputedStyle(h1).fontSize);
      const r = F / font.unitsPerEm;
      const { ascent, descent } = measureFont(fontString(h1), site.name, {
        ascent: font.ascent * r,
        descent: font.descent * r,
      });
      // The spec's estimate, then the real baseline from a zero-size inline-block
      // probe (browsers snap the baseline to whole pixels, so the estimate can
      // be up to 1px off at fractional font sizes).
      const boxHeight = name.getBoundingClientRect().height;
      let baseline = (boxHeight - ascent - descent) / 2 + ascent;
      if (probe) baseline = probe.offsetTop;
      Object.assign(svg.style, {
        left: `${INK_X * r}px`,
        top: `${baseline + INK_Y * r}px`,
        width: `${INK_W * r}px`,
        height: `${INK_H * r}px`,
      });
      strokeUnit = 0.008 * F;
      glyphs.forEach((glyph, i) => glyph.setAttribute("stroke-width", String(progress[i] * strokeUnit)));
      if (domain) {
        const df = parseFloat(getComputedStyle(domain).fontSize);
        const dr = df / font.unitsPerEm;
        const dm = measureFont(fontString(domain), site.domainSuffix, { ascent: font.ascent * dr, descent: font.descent * dr });
        const domainBaseline = probe
          ? probe.offsetTop - domain.offsetTop
          : (domain.offsetHeight - dm.ascent - dm.descent) / 2 + dm.ascent;
        domain.style.transformOrigin = `left ${domainBaseline}px`;
        if (domainScale !== 1) applyDomainScale(domainScale);
      }
      name.setAttribute("data-outline-ready", "");
    };

    // ---------- Hover morph ----------

    const setProgress = (i: number, p: number) => {
      progress[i] = p;
      const glyph = glyphs[i];
      glyph.setAttribute("d", prepared[i].at(p));
      glyph.setAttribute("stroke-width", String(p * strokeUnit));
    };

    const tweenLetter = (i: number, target: number) => {
      if (fallen.has(i)) return;
      if (progress[i] === target && !tweens[i]) return;
      tweens[i]?.stop();
      tweens[i] = animate(progress[i], target, {
        duration: tweenDuration(0.26),
        ease: EASE_UI,
        onUpdate: (p) => setProgress(i, p),
        onComplete: () => {
          tweens[i] = null;
          setProgress(i, target);
        },
      });
    };

    const setHovered = (index: number) => {
      if (introRunning() || reassembling() || fallen.has(index)) index = -1;
      if (index === hovered) return;
      hovered = index;
      glyphs.forEach((glyph, i) => {
        glyph.toggleAttribute("data-hovered", i === index);
        tweenLetter(i, i === index ? 1 : 0);
      });
    };

    const hitTest = (x: number, y: number) => {
      for (let i = letters.length - 1; i >= 0; i--) {
        if (fallen.has(i)) continue;
        const b = buttons[i].getBoundingClientRect();
        if (x < b.left || x > b.right) continue;
        const g = glyphs[i].getBoundingClientRect();
        if (y >= g.top && y <= g.bottom) return i;
      }
      return -1;
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === "touch" || !hoverMedia.matches) return;
      if (domain && domain.contains(event.target as Node)) {
        setHovered(-1);
        return;
      }
      setHovered(hitTest(event.clientX, event.clientY));
    };
    const onPointerLeave = () => setHovered(-1);

    const onFocusIn = (event: FocusEvent) => {
      const i = buttons.indexOf(event.target as HTMLButtonElement);
      if (i >= 0) setHovered(i);
    };
    const onFocusOut = (event: FocusEvent) => {
      if (buttons.includes(event.target as HTMLButtonElement)) setHovered(-1);
    };
    const onHoverMediaChange = () => {
      if (!hoverMedia.matches) setHovered(-1);
    };

    // ---------- Domain suffix (".me") hover and focus ----------

    const domainShift = (scale: number) => {
      if (!domain) return 0;
      const left = name.getBoundingClientRect().left + domain.offsetLeft;
      return Math.min(0, document.documentElement.clientWidth - 8 - left - domain.offsetWidth * scale);
    };

    const applyDomainScale = (scale: number) => {
      if (!domain) return;
      domain.style.transform = scale === 1 ? "" : `translateX(${domainShift(scale)}px) scale(${scale})`;
    };

    const setDomainScaleNow = (scale: number) => {
      domainTween?.stop();
      domainTween = null;
      domainScale = scale;
      applyDomainScale(scale);
    };

    const tweenDomain = (target: number) => {
      domainTween?.stop();
      domainTween = animate(domainScale, target, {
        duration: tweenDuration(0.3),
        ease: EASE_UI,
        onUpdate: (s) => {
          domainScale = s;
          applyDomainScale(s);
        },
        onComplete: () => {
          domainTween = null;
          domainScale = target;
          applyDomainScale(target);
        },
      });
    };

    const domainTarget = () =>
      domain ? parseFloat(getComputedStyle(h1).fontSize) / parseFloat(getComputedStyle(domain).fontSize) : 1;

    const domainEnter = () => {
      if (!domain || introRunning() || fallen.has(DOMAIN_ID) || reassembling()) return;
      domainHot = true;
      tweenDomain(domainTarget());
    };
    const domainLeave = () => {
      if (!domainHot) return;
      domainHot = false;
      tweenDomain(1);
    };
    const onDomainPointerEnter = (event: PointerEvent) => {
      if (event.pointerType !== "touch" && hoverMedia.matches) domainEnter();
    };

    // ---------- Dropping ----------

    const padded = (r: PieceRect): PieceRect => {
      return {
        left: r.left - PIECE_PAD,
        top: r.top - PIECE_PAD,
        width: r.width + 2 * PIECE_PAD,
        height: r.height + 2 * PIECE_PAD,
      };
    };

    const glyphRect = (i: number) => padded(glyphs[i].getBoundingClientRect());

    const letterArtwork = (i: number) => {
      const glyph = glyphs[i];
      const box = glyph.getBBox();
      const svgRect = svg.getBoundingClientRect();
      const px = (PIECE_PAD * W) / svgRect.width;
      const py = (PIECE_PAD * H) / svgRect.height;
      const art = document.createElementNS(SVG_NS, "svg");
      art.setAttribute("viewBox", `${box.x - px} ${box.y - py} ${box.width + 2 * px} ${box.height + 2 * py}`);
      art.setAttribute("preserveAspectRatio", "none");
      art.setAttribute("aria-hidden", "true");
      const clone = glyph.cloneNode() as SVGPathElement;
      for (const attr of ["transform", "class", "data-hover-letter", "data-hovered", "data-fallen"]) clone.removeAttribute(attr);
      art.appendChild(clone);
      return art;
    };

    /** The domain suffix's ink box (client px) at a given hover scale, and how to draw it. */
    const domainMetrics = (scale: number) => {
      const cs = getComputedStyle(domain!);
      const size = parseFloat(cs.fontSize) * scale;
      const fontSpec = `${cs.fontStyle} ${cs.fontWeight} ${size}px ${cs.fontFamily}`;
      const ctx = document.createElement("canvas").getContext("2d")!;
      ctx.font = fontSpec;
      const spacing = -0.035 * size;
      if ("letterSpacing" in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${spacing}px`;
      const m = ctx.measureText(site.domainSuffix);
      const nameRect = name.getBoundingClientRect();
      const baselineY = nameRect.top + (probe ? probe.offsetTop : domain!.offsetTop + domain!.offsetHeight * 0.8);
      const x0 = nameRect.left + domain!.offsetLeft + (scale === 1 ? 0 : domainShift(scale));
      const rect = padded({
        left: x0 - m.actualBoundingBoxLeft,
        top: baselineY - m.actualBoundingBoxAscent,
        width: m.actualBoundingBoxLeft + m.actualBoundingBoxRight,
        height: m.actualBoundingBoxAscent + m.actualBoundingBoxDescent,
      });
      return { rect, size, spacing, cs, left: m.actualBoundingBoxLeft, ascent: m.actualBoundingBoxAscent };
    };

    const domainArtwork = (m: ReturnType<typeof domainMetrics>) => {
      const art = document.createElementNS(SVG_NS, "svg");
      art.setAttribute("viewBox", `0 0 ${m.rect.width} ${m.rect.height}`);
      art.setAttribute("preserveAspectRatio", "none");
      art.setAttribute("aria-hidden", "true");
      const text = document.createElementNS(SVG_NS, "text");
      text.setAttribute("x", String(PIECE_PAD + m.left));
      text.setAttribute("y", String(PIECE_PAD + m.ascent));
      text.setAttribute("fill", "currentColor");
      text.setAttribute("font-family", m.cs.fontFamily);
      text.setAttribute("font-size", `${m.size}px`);
      text.setAttribute("font-weight", m.cs.fontWeight);
      text.setAttribute("font-style", m.cs.fontStyle);
      text.setAttribute("letter-spacing", `${m.spacing}px`);
      text.textContent = site.domainSuffix;
      art.appendChild(text);
      return art;
    };

    const drop = async (id: number, pointer?: { id: number; x: number; y: number }) => {
      if (introRunning() || !name.hasAttribute("data-outline-ready") || reassembling() || fallen.has(id)) return;
      if (id === DOMAIN_ID && !domain) return;
      fallen.add(id);
      setState("falling");
      let artwork: SVGSVGElement;
      let rect: PieceRect;
      let home: () => PieceRect;
      let onHome: () => void;
      let label: string;
      if (id === DOMAIN_ID) {
        const m = domainMetrics(domainScale);
        artwork = domainArtwork(m);
        rect = m.rect;
        domainHot = false;
        setDomainScaleNow(1);
        domain!.setAttribute("data-fallen", "");
        if (domainButton) domainButton.disabled = true;
        home = () => domainMetrics(1).rect;
        onHome = () => domain!.removeAttribute("data-fallen");
        label = site.domainSuffix;
      } else {
        tweens[id]?.stop();
        tweens[id] = null;
        setProgress(id, 1);
        if (hovered === id) hovered = -1;
        glyphs[id].removeAttribute("data-hovered");
        rect = glyphRect(id);
        artwork = letterArtwork(id);
        glyphs[id].setAttribute("data-fallen", "");
        buttons[id].disabled = true;
        home = () => glyphRect(id);
        onHome = () => glyphs[id].removeAttribute("data-fallen");
        label = `letter ${NAME_LETTERS[id]}`;
      }
      // The physics module loads on the first drop; if the pointer is released
      // meanwhile (a quick click), drop without grabbing.
      let released = false;
      const onRelease = (event: PointerEvent) => {
        if (pointer && event.pointerId === pointer.id) released = true;
      };
      if (pointer) {
        window.addEventListener("pointerup", onRelease, true);
        window.addEventListener("pointercancel", onRelease, true);
      }
      const physics = await loadPhysics();
      window.removeEventListener("pointerup", onRelease, true);
      window.removeEventListener("pointercancel", onRelease, true);
      if (disposed) return;
      const piece = physics.drop({ id, label, artwork, rect, home, onHome, pointer: released ? undefined : pointer });
      if (!pointer) {
        refocus = id;
        piece.focus();
      }
    };

    // ---------- Reassembly (any scroll change, or Escape) ----------

    const reassemble = async () => {
      if (!fallen.size || reassembling()) return;
      setState("assembling");
      setHovered(-1);
      domainHot = false;
      setDomainScaleNow(1);
      const physics = await loadPhysics();
      await physics.recover(!!reduceRef.current);
      if (disposed) return;
      const returned = [...fallen].filter((id) => id !== DOMAIN_ID).sort((a, b) => a - b);
      setState("morphing");
      const n = returned.length;
      const duration = n === 1 ? 0.32 : 0.24;
      const stagger = n > 1 ? (0.8 - 0.24) / (n - 1) : 0;
      await Promise.all(
        returned.map(
          (id, k) =>
            new Promise<void>((resolve) => {
              tweens[id]?.stop();
              tweens[id] = animate(1, 0, {
                duration: tweenDuration(duration),
                delay: reduceRef.current ? 0 : k * stagger,
                ease: EASE_MORPH,
                onUpdate: (p) => setProgress(id, p),
                onComplete: () => {
                  tweens[id] = null;
                  setProgress(id, 0);
                  resolve();
                },
              });
            }),
        ),
      );
      if (disposed) return;
      fallen.forEach((id) => {
        if (id === DOMAIN_ID) {
          if (domainButton) domainButton.disabled = false;
        } else {
          buttons[id].disabled = false;
        }
      });
      fallen.clear();
      setState("idle");
      if (refocus !== null && (document.activeElement === document.body || !document.activeElement)) {
        (refocus === DOMAIN_ID ? domainButton : buttons[refocus])?.focus();
      }
      refocus = null;
    };

    const onTriggerPointerDown = (id: number) => (event: PointerEvent) => {
      if (event.button !== 0) return;
      event.preventDefault();
      drop(id, { id: event.pointerId, x: event.clientX, y: event.clientY });
    };
    const onTriggerClick = (id: number) => (event: MouseEvent) => {
      if (event.detail === 0) drop(id); // keyboard activation
    };
    const triggers: [HTMLButtonElement, number][] = buttons.map((b, i) => [b, i] as [HTMLButtonElement, number]);
    if (domainButton) triggers.push([domainButton, DOMAIN_ID]);
    const triggerHandlers = triggers.map(([button, id]) => {
      const down = onTriggerPointerDown(id);
      const click = onTriggerClick(id);
      button.addEventListener("pointerdown", down);
      button.addEventListener("click", click);
      return () => {
        button.removeEventListener("pointerdown", down);
        button.removeEventListener("click", click);
      };
    });

    let lastScroll = window.scrollY;
    const onScroll = () => {
      if (window.scrollY === lastScroll) return;
      lastScroll = window.scrollY;
      if (fallen.size) reassemble();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && fallen.size) reassemble();
    };

    // ---------- Wiring ----------

    const resizeObserver = new ResizeObserver(() => {
      if (!disposed) place();
    });
    document.fonts
      .load(fontString(h1), site.name)
      .catch(() => undefined)
      .then(() => {
        if (disposed) return;
        place();
        resizeObserver.observe(name);
      });

    name.addEventListener("pointermove", onPointerMove);
    name.addEventListener("pointerleave", onPointerLeave);
    name.addEventListener("focusin", onFocusIn);
    name.addEventListener("focusout", onFocusOut);
    hoverMedia.addEventListener("change", onHoverMediaChange);
    domain?.addEventListener("pointerenter", onDomainPointerEnter);
    domain?.addEventListener("pointerleave", domainLeave);
    domain?.addEventListener("focusin", domainEnter);
    domain?.addEventListener("focusout", domainLeave);
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("keydown", onKeyDown);

    return () => {
      disposed = true;
      resizeObserver.disconnect();
      tweens.forEach((t) => t?.stop());
      domainTween?.stop();
      triggerHandlers.forEach((off) => off());
      name.removeEventListener("pointermove", onPointerMove);
      name.removeEventListener("pointerleave", onPointerLeave);
      name.removeEventListener("focusin", onFocusIn);
      name.removeEventListener("focusout", onFocusOut);
      hoverMedia.removeEventListener("change", onHoverMediaChange);
      domain?.removeEventListener("pointerenter", onDomainPointerEnter);
      domain?.removeEventListener("pointerleave", domainLeave);
      domain?.removeEventListener("focusin", domainEnter);
      domain?.removeEventListener("focusout", domainLeave);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isLoaded]);

  return (
    <span
      className="masthead-name"
      role="group"
      aria-label={`Interactive ${site.name} signature`}
      ref={nameRef}
      data-signature-state="idle"
    >
      {NAME_LETTERS.map((letter, i) => (
        <span className="masthead-letter" key={i}>
          {i === site.spaceBeforeLetter ? " " : null}
          <button type="button" className="masthead-piece-trigger" aria-label={`Drop letter ${letter} (${i + 1})`}>
            <span data-name-letter={i}>{letter}</span>
          </button>
        </span>
      ))}
      {site.domainSuffix ? (
        <>
          {" "}
          <span className="masthead-domain" ref={domainRef}>
            <button type="button" className="masthead-piece-trigger masthead-domain-text" aria-label={`Drop ${site.domainSuffix}`}>
              {site.domainSuffix}
            </button>
          </span>
        </>
      ) : null}
      <span className="masthead-baseline" aria-hidden="true" />
      {isLoaded ? (
        <svg
          ref={svgRef}
          className="masthead-hover-svg"
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {letters.map((letter, i) => (
            <path
              key={i}
              className="masthead-hover-glyph"
              data-hover-letter={i}
              d={letter.to}
              transform={`translate(${letter.shift} 0)`}
              fill="currentColor"
              stroke="currentColor"
              strokeWidth={0}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
      ) : null}
    </span>
  );
}
