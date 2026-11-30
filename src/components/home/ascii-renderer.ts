/**
 * Draws the hero photo as colored ASCII art on a canvas, and lets the pointer
 * brush characters around (they spring back). Pure helpers are exported for
 * the node tests; keep this file free of path aliases and TS-only syntax.
 */

export type AsciiTheme = "light" | "dark";

export const LIGHT_RAMP = " .:oxOX%#@";
export const DARK_RAMP = " .,:;irsXA253hMHGS#9B&@";

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

// ---------- Pure helpers (tested) ----------

export type Grid = {
  columns: number;
  rows: number;
  cellW: number;
  cellH: number;
  fontSize: number;
};

export function gridFor(width: number, height: number, theme: AsciiTheme): Grid {
  const columns = clamp(Math.floor(width / 4.75), 1, 240);
  const cellW = width / columns;
  const fontSize = cellW / 0.6;
  const k = theme === "dark" ? 1.15 : 1;
  const rows = Math.max(1, Math.floor(height / (fontSize * k)));
  return { columns, rows, cellW, cellH: height / rows, fontSize };
}

/** Cover-fit crop around (50%, focalY), in image pixels. */
export function coverCrop(naturalWidth: number, naturalHeight: number, width: number, height: number, focalY = 0.55) {
  const s = Math.max(width / naturalWidth, height / naturalHeight);
  const sw = width / s;
  const sh = height / s;
  return { sx: (naturalWidth - sw) * 0.5, sy: (naturalHeight - sh) * focalY, sw, sh };
}

export function luminance(r: number, g: number, b: number) {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/**
 * For artwork on a solid black backdrop: 0 where a pixel is the backdrop
 * (brightest channel at or under BACKDROP_CUTOFF), rising to 1 over
 * BACKDROP_RAMP levels. Lets the subject float on the page in both themes.
 */
export const BACKDROP_CUTOFF = 16;
export const BACKDROP_RAMP = 48;
export function presence(r: number, g: number, b: number) {
  return clamp((Math.max(r, g, b) - BACKDROP_CUTOFF) / BACKDROP_RAMP, 0, 1);
}

export function lightGlyph(r: number, g: number, b: number) {
  const c = clamp((luminance(r, g, b) - 0.16) / 0.68, 0, 1);
  return LIGHT_RAMP[Math.round((1 - c) * 9)];
}

/**
 * Light theme, black-backdrop art ("ink" mode): the subject is what's bright,
 * so brighter means denser, the reverse of lightGlyph.
 */
/** `fade` (0..1, from presence) thins the glyph toward a space at the edges. */
export function inkGlyph(r: number, g: number, b: number, fade = 1) {
  const c = clamp(luminance(r, g, b) * 1.25, 0, 1);
  return LIGHT_RAMP[Math.round(c * 9 * fade)];
}

/** Ink mode color: same hue, luminance squeezed into 0.1..0.5 so white still reads on a light page. */
export function inkColor(r: number, g: number, b: number): [number, number, number] {
  const l = luminance(r, g, b);
  if (l === 0) return [0, 0, 0];
  const k = Math.min(1, (0.1 + 0.4 * l) / l);
  return [Math.round(r * k), Math.round(g * k), Math.round(b * k)];
}

export function darkGlyph(r: number, g: number, b: number) {
  return DARK_RAMP[Math.round(luminance(r, g, b) * 22)];
}

/** Dark theme: stretch saturation a little and lift brightness so colors read on #1e1e1e. */
export function boostColor(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const boost = max === min ? 1 : Math.min(1.18, max / (max - min));
  const target = Math.min(255, (0.16 + 0.84 * Math.pow(max / 255, 0.78)) * 285.6);
  const n = max === 0 ? 0 : target / max;
  const channel = (ch: number) => Math.round(clamp((max - (max - ch) * boost) * n, 0, 255));
  return [channel(r), channel(g), channel(b)];
}

/** Distance with the stroke stretched: |along the flow| + 1.6 x |across it|. */
export function brushDistance(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  ux: number,
  uy: number,
) {
  const sx = bx - ax;
  const sy = by - ay;
  const lengthSq = sx * sx + sy * sy;
  const t = lengthSq > 0 ? clamp(((px - ax) * sx + (py - ay) * sy) / lengthSq, 0, 1) : 0;
  const dx = px - (ax + sx * t);
  const dy = py - (ay + sy * t);
  if (ux === 0 && uy === 0) return Math.hypot(dx, dy);
  const along = dx * ux + dy * uy;
  const across = -dx * uy + dy * ux;
  return Math.abs(along) + 1.6 * Math.abs(across);
}

// ---------- Renderer ----------

type Char = {
  glyph: string;
  col: number;
  row: number;
  ox: number; // origin (cell center), CSS px
  oy: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
};

type Still = {
  canvas: HTMLCanvasElement;
  grid: Grid;
  chars: (Char | null)[]; // row-major, null for spaces
};

type Options = { focalY?: number; blackIsEmpty?: boolean };

export type AsciiRenderer = {
  update(state: { active: boolean; theme: AsciiTheme }): void;
  destroy(): void;
};

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

export function createAsciiRenderer(
  container: HTMLElement,
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  onFirstRender: () => void,
  options: Options = {},
): AsciiRenderer {
  const focalY = options.focalY ?? 0.55;
  const blackIsEmpty = options.blackIsEmpty ?? false;
  const ctx = canvas.getContext("2d")!;
  let active = false;
  let theme: AsciiTheme = "light";
  let intersecting = false;
  let destroyed = false;
  let renderFrame = 0;
  let resizeTimer = 0;
  let firstRenderDone = false;
  let cacheKey = "";
  const stills = new Map<AsciiTheme, Still>();
  let current: Still | null = null;
  let width = 0;
  let height = 0;
  let dpr = 1;

  const reducedMotion = window.matchMedia(REDUCED_MOTION);

  const imageReady = () => img.complete && img.naturalWidth > 0;
  const canRender = () => active && intersecting && document.visibilityState === "visible" && imageReady();

  // ---- Still frames ----

  function buildStill(forTheme: AsciiTheme): Still {
    const grid = gridFor(width, height, forTheme);
    const sample = document.createElement("canvas");
    sample.width = grid.columns;
    sample.height = grid.rows;
    const sctx = sample.getContext("2d", { willReadFrequently: true })!;
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = "high";
    const crop = coverCrop(img.naturalWidth, img.naturalHeight, width, height, focalY);
    sctx.drawImage(img, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, grid.columns, grid.rows);
    const pixels = sctx.getImageData(0, 0, grid.columns, grid.rows).data;

    const still = document.createElement("canvas");
    still.width = Math.round(width * dpr);
    still.height = Math.round(height * dpr);
    const g = still.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `${forTheme === "dark" ? 400 : 700} ${grid.fontSize}px Menlo, Consolas, monospace`;
    g.lineWidth = 0.25;

    const chars: (Char | null)[] = new Array(grid.columns * grid.rows).fill(null);
    for (let row = 0; row < grid.rows; row++) {
      for (let col = 0; col < grid.columns; col++) {
        const i = (row * grid.columns + col) * 4;
        const r = pixels[i];
        const gr = pixels[i + 1];
        const b = pixels[i + 2];
        const fade = blackIsEmpty ? presence(r, gr, b) : 1;
        if (fade === 0) continue;
        const glyph =
          forTheme === "dark"
            ? darkGlyph(r, gr, b)
            : blackIsEmpty
              ? inkGlyph(r, gr, b, fade)
              : lightGlyph(r, gr, b);
        if (glyph === " ") continue;
        const x = (col + 0.5) * grid.cellW;
        const y = (row + 0.5) * grid.cellH;
        if (forTheme === "dark") {
          const [br, bg, bb] = boostColor(r, gr, b);
          g.fillStyle = `rgb(${br}, ${bg}, ${bb})`;
          g.fillText(glyph, x, y);
        } else {
          const [lr, lg, lb] = blackIsEmpty ? inkColor(r, gr, b) : [r, gr, b];
          const color = `rgb(${lr}, ${lg}, ${lb})`;
          g.fillStyle = color;
          g.strokeStyle = color;
          g.fillText(glyph, x, y);
          g.strokeText(glyph, x, y);
        }
        chars[row * grid.columns + col] = { glyph, col, row, ox: x, oy: y, x, y, vx: 0, vy: 0 };
      }
    }
    return { canvas: still, grid, chars };
  }

  function drawStill() {
    if (!current) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(current.canvas, 0, 0);
  }

  function render() {
    renderFrame = 0;
    if (destroyed || !canRender()) return;
    width = container.clientWidth;
    height = container.clientHeight;
    if (!width || !height) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const key = `${width}:${height}:${dpr}:${img.currentSrc || img.src}`;
    if (key !== cacheKey) {
      stills.clear();
      cacheKey = key;
    }
    const pixelW = Math.round(width * dpr);
    const pixelH = Math.round(height * dpr);
    if (canvas.width !== pixelW || canvas.height !== pixelH) {
      canvas.width = pixelW;
      canvas.height = pixelH;
    }
    let still = stills.get(theme);
    if (!still) {
      still = buildStill(theme);
      stills.set(theme, still);
    }
    if (current !== still) resetBrush(still);
    current = still;
    drawStill();
    if (!firstRenderDone) {
      firstRenderDone = true;
      onFirstRender();
    }
  }

  function schedule() {
    if (destroyed || renderFrame || !canRender()) return;
    renderFrame = requestAnimationFrame(render);
  }

  // ---- Pointer brush ----

  const moving = new Set<Char>();
  let brushFrame = 0;
  let lastFrameTime = 0;
  let pointerActive = false;
  let pointer: { x: number; y: number } | null = null; // latest pointer position
  let framePointer: { x: number; y: number } | null = null; // position at the last frame
  let flowX = 0;
  let flowY = 0;
  let restingFrames = 0;

  function resetBrush(still: Still | null = current) {
    cancelAnimationFrame(brushFrame);
    brushFrame = 0;
    for (const char of moving) {
      char.x = char.ox;
      char.y = char.oy;
      char.vx = 0;
      char.vy = 0;
    }
    moving.clear();
    pointerActive = false;
    pointer = null;
    framePointer = null;
    flowX = 0;
    flowY = 0;
    if (still && still !== current) {
      for (const char of still.chars) {
        if (!char) continue;
        char.x = char.ox;
        char.y = char.oy;
        char.vx = 0;
        char.vy = 0;
      }
    }
  }

  function endBrush() {
    pointerActive = false;
    pointer = null;
    framePointer = null;
  }

  function startLoop() {
    if (brushFrame) return;
    lastFrameTime = performance.now();
    brushFrame = requestAnimationFrame(step);
  }

  function step(now: number) {
    brushFrame = 0;
    const still = current;
    if (!still || destroyed) return;
    const dt = Math.min((now - lastFrameTime) / 16.67, 2);
    lastFrameTime = now;
    const { grid, chars } = still;
    const R = clamp(0.028 * width, 20, 36);
    const D = clamp(0.033 * width, 24, 40);

    // Flow: this frame's pointer movement, capped; decays when the pointer is still.
    let segment: [number, number, number, number] | null = null;
    if (pointerActive && pointer) {
      const from = framePointer ?? pointer;
      let mx = pointer.x - from.x;
      let my = pointer.y - from.y;
      const distance = Math.hypot(mx, my);
      if (distance < 0.025) {
        restingFrames += 1;
        flowX *= Math.pow(0.55, dt);
        flowY *= Math.pow(0.55, dt);
        if (restingFrames >= 12) endBrush();
      } else {
        restingFrames = 0;
        if (distance > 28) {
          mx = (mx / distance) * 28;
          my = (my / distance) * 28;
        }
        flowX = mx;
        flowY = my;
        segment = [from.x, from.y, pointer.x, pointer.y];
      }
      framePointer = pointer ? { ...pointer } : null;
    } else {
      flowX *= Math.pow(0.55, dt);
      flowY *= Math.pow(0.55, dt);
    }

    const flowLength = Math.hypot(flowX, flowY);
    const ux = flowLength > 0 ? flowX / flowLength : 0;
    const uy = flowLength > 0 ? flowY / flowLength : 0;

    // Select characters along the stroke.
    if (segment) {
      const [ax, ay, bx, by] = segment;
      const pad = R * 1.6;
      const c0 = clamp(Math.floor((Math.min(ax, bx) - pad) / grid.cellW), 0, grid.columns - 1);
      const c1 = clamp(Math.floor((Math.max(ax, bx) + pad) / grid.cellW), 0, grid.columns - 1);
      const r0 = clamp(Math.floor((Math.min(ay, by) - pad) / grid.cellH), 0, grid.rows - 1);
      const r1 = clamp(Math.floor((Math.max(ay, by) + pad) / grid.cellH), 0, grid.rows - 1);
      for (let row = r0; row <= r1; row++) {
        for (let col = c0; col <= c1; col++) {
          const char = chars[row * grid.columns + col];
          if (char && brushDistance(char.ox, char.oy, ax, ay, bx, by, ux, uy) <= R) moving.add(char);
        }
      }
    }

    // Integrate, remembering old positions for the redraw.
    const cellW = grid.cellW;
    const cellH = grid.cellH;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    const include = (x: number, y: number) => {
      x0 = Math.min(x0, x - cellW / 2);
      y0 = Math.min(y0, y - cellH / 2);
      x1 = Math.max(x1, x + cellW / 2);
      y1 = Math.max(y1, y + cellH / 2);
    };
    const drawn: Char[] = [];
    for (const char of moving) {
      include(char.x, char.y);
      if (segment) {
        const d = brushDistance(char.x, char.y, segment[0], segment[1], segment[2], segment[3], ux, uy);
        if (d <= R) {
          const falloff = Math.pow(1 - d / R, 2) * 0.6 * dt;
          char.vx += flowX * falloff;
          char.vy += flowY * falloff;
        }
      }
      char.vx += (char.ox - char.x) * 0.085 * dt;
      char.vy += (char.oy - char.y) * 0.085 * dt;
      const damping = Math.pow(0.76, dt);
      char.vx *= damping;
      char.vy *= damping;
      char.x += char.vx * dt;
      char.y += char.vy * dt;
      const dx = char.x - char.ox;
      const dy = char.y - char.oy;
      const displacement = Math.hypot(dx, dy);
      if (displacement > D) {
        char.x = char.ox + (dx / displacement) * D;
        char.y = char.oy + (dy / displacement) * D;
        char.vx *= 0.35;
        char.vy *= 0.35;
      }
      if (Math.abs(char.x - char.ox) + Math.abs(char.y - char.oy) + Math.abs(char.vx) + Math.abs(char.vy) <= 0.1) {
        char.x = char.ox;
        char.y = char.oy;
        char.vx = 0;
        char.vy = 0;
        moving.delete(char);
      } else {
        drawn.push(char);
      }
      include(char.x, char.y);
    }

    // Redraw only the dirty box.
    if (x0 < x1) {
      const pad = 2;
      const bx = Math.max(0, Math.floor((x0 - pad) * dpr));
      const by = Math.max(0, Math.floor((y0 - pad) * dpr));
      const bw = Math.min(canvas.width, Math.ceil((x1 + pad) * dpr)) - bx;
      const bh = Math.min(canvas.height, Math.ceil((y1 + pad) * dpr)) - by;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (bw > 0 && bh > 0) {
        ctx.clearRect(bx, by, bw, bh);
        ctx.drawImage(still.canvas, bx, by, bw, bh, bx, by, bw, bh);
      }
      const sw = cellW * dpr;
      const sh = cellH * dpr;
      for (const char of drawn) {
        ctx.clearRect((char.ox - cellW / 2) * dpr, (char.oy - cellH / 2) * dpr, sw, sh);
      }
      for (const char of drawn) {
        ctx.drawImage(
          still.canvas,
          (char.ox - cellW / 2) * dpr,
          (char.oy - cellH / 2) * dpr,
          sw,
          sh,
          (char.x - cellW / 2) * dpr,
          (char.y - cellH / 2) * dpr,
          sw,
          sh,
        );
      }
    }

    if (moving.size > 0 || pointerActive) brushFrame = requestAnimationFrame(step);
  }

  const brushEnabled = () => active && !reducedMotion.matches && !!current;

  const localPoint = (event: PointerEvent) => {
    const rect = container.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!brushEnabled()) return;
    const point = localPoint(event);
    if (!pointerActive) {
      framePointer = point;
      pointerActive = true;
    }
    pointer = point;
    restingFrames = 0;
    startLoop();
  };
  const onPointerEnd = () => {
    endBrush();
    if (moving.size) startLoop();
  };
  const onPointerUp = (event: PointerEvent) => {
    if (event.pointerType === "touch") onPointerEnd();
  };

  container.addEventListener("pointermove", onPointerMove);
  container.addEventListener("pointerleave", onPointerEnd);
  container.addEventListener("pointercancel", onPointerEnd);
  container.addEventListener("pointerup", onPointerUp);

  // ---- Lifecycle ----

  const intersection = new IntersectionObserver((entries) => {
    intersecting = entries.some((entry) => entry.isIntersecting);
    schedule();
  });
  intersection.observe(container);

  const onResize = () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      resetBrush();
      schedule();
    }, 120);
  };
  const resizeObserver = new ResizeObserver(onResize);
  resizeObserver.observe(container);
  window.addEventListener("resize", onResize);

  const onVisibility = () => {
    if (document.visibilityState === "hidden") {
      resetBrush();
      drawStill();
    } else {
      schedule();
    }
  };
  document.addEventListener("visibilitychange", onVisibility);

  const onImageLoad = () => schedule();
  img.addEventListener("load", onImageLoad);

  return {
    update(state) {
      const themeChanged = state.theme !== theme;
      active = state.active;
      theme = state.theme;
      if (!active || themeChanged) resetBrush();
      schedule();
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(renderFrame);
      cancelAnimationFrame(brushFrame);
      window.clearTimeout(resizeTimer);
      intersection.disconnect();
      resizeObserver.disconnect();
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      img.removeEventListener("load", onImageLoad);
      container.removeEventListener("pointermove", onPointerMove);
      container.removeEventListener("pointerleave", onPointerEnd);
      container.removeEventListener("pointercancel", onPointerEnd);
      container.removeEventListener("pointerup", onPointerUp);
    },
  };
}
