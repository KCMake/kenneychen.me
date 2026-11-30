/**
 * Physics for dropped masthead letters (matter-js). Loaded lazily on the first
 * drop. Pieces fall inside the viewport, can be dragged and thrown, settle to
 * sleep, and fly home on recover().
 */
import Matter from "matter-js";
import { animate, cubicBezier } from "motion/react";

const { Bodies, Body, Composite, Constraint, Engine, Sleeping } = Matter;

export type PieceRect = { left: number; top: number; width: number; height: number };

export type DropOptions = {
  id: number;
  label: string;
  artwork: SVGSVGElement;
  rect: PieceRect;
  /** The piece's home, read live (the header may have resized). */
  home: () => PieceRect;
  onHome: () => void;
  /** When the drop came from a pointerdown: grab the piece at once. */
  pointer?: { id: number; x: number; y: number };
};

type Piece = {
  id: number;
  el: HTMLButtonElement;
  body: Matter.Body;
  width: number;
  height: number;
  home: () => PieceRect;
  onHome: () => void;
  drag: Drag | null;
};

type Drag = {
  pointerId: number;
  constraint: Matter.Constraint;
  lastX: number;
  lastY: number;
  lastTime: number;
  vx: number;
  vy: number;
};

type LayerState = "idle" | "falling" | "sleeping" | "returning";

const WALL = { isStatic: true, restitution: 0.4, friction: 0.45 };
const RETURN_EASE = cubicBezier(0.32, 0, 0.16, 1);
const THROW_WINDOW_MS = 110;

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);
const normalizeAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

class SignaturePhysics {
  private engine = Engine.create({ enableSleeping: true });
  private layer: HTMLDivElement;
  private walls: Matter.Body[] = [];
  private pieces = new Map<number, Piece>();
  private frame = 0;
  private lastTime = 0;
  private state: LayerState = "idle";

  constructor() {
    this.layer = document.createElement("div");
    this.layer.className = "signature-physics-layer";
    document.body.appendChild(this.layer);
    this.setState("idle");
    this.buildWalls();
    window.addEventListener("resize", this.onResize);
    document.addEventListener("visibilitychange", this.onVisibility);
  }

  get pieceCount() {
    return this.pieces.size;
  }

  drop(options: DropOptions) {
    const { id, label, artwork, rect, home, onHome, pointer } = options;
    const el = document.createElement("button");
    el.type = "button";
    el.className = "signature-physics-piece";
    el.setAttribute("aria-label", `Dropped ${label}. Drag to throw; press Escape to reassemble.`);
    el.appendChild(artwork);
    this.layer.appendChild(el);

    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const body = Bodies.rectangle(cx, cy, rect.width, rect.height, {
      restitution: 0.48,
      friction: 0.35,
      frictionAir: 0.012,
      sleepThreshold: 50,
      chamfer: { radius: 0.12 * Math.min(rect.width, rect.height) },
    });
    Body.setVelocity(body, { x: ((id % 3) - 1) * 0.7, y: 0 });
    Body.setAngularVelocity(body, id % 2 === 1 ? 0.018 : -0.018);
    Composite.add(this.engine.world, body);

    const piece: Piece = { id, el, body, width: rect.width, height: rect.height, home, onHome, drag: null };
    this.pieces.set(id, piece);
    this.render(piece);
    this.bindPiece(piece);
    if (pointer) this.grab(piece, pointer.id, pointer.x, pointer.y);
    this.setState("falling");
    this.start();
    return el;
  }

  /** Flies every piece home; resolves with the ids, in landing order, once all are back. */
  recover(instant = false): Promise<number[]> {
    const pieces = [...this.pieces.values()].sort((a, b) => a.id - b.id);
    if (!pieces.length) return Promise.resolve([]);
    this.setState("returning");
    this.stop();
    const landed: number[] = [];
    return new Promise((resolve) => {
      pieces.forEach((piece, index) => {
        this.release(piece, false);
        Composite.remove(this.engine.world, piece.body);
        this.pieces.delete(piece.id);
        const start = {
          x: piece.body.position.x,
          y: piece.body.position.y,
          w: piece.width,
          h: piece.height,
          angle: normalizeAngle(piece.body.angle),
        };
        animate(0, 1, {
          duration: instant ? 0 : 0.85,
          delay: instant ? 0 : 0.045 * index,
          ease: "linear",
          onUpdate: (raw) => {
            const t = RETURN_EASE(raw);
            const home = piece.home();
            const hx = home.left + home.width / 2;
            const hy = home.top + home.height / 2;
            const lift = Math.sin(Math.PI * t) * Math.min(90, 0.12 * Math.abs(start.y - hy));
            const x = start.x + (hx - start.x) * t;
            const y = start.y + (hy - start.y) * t - lift;
            const w = start.w + (home.width - start.w) * t;
            const h = start.h + (home.height - start.h) * t;
            this.place(piece.el, x, y, w, h, start.angle * (1 - t));
          },
          onComplete: () => {
            piece.onHome();
            piece.el.remove();
            landed.push(piece.id);
            if (landed.length === pieces.length) {
              this.setState("idle");
              resolve(landed);
            }
          },
        });
      });
    });
  }

  // ---------- Loop ----------

  private start() {
    if (this.frame || document.visibilityState === "hidden") return;
    this.lastTime = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  private stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private tick = (now: number) => {
    this.frame = 0;
    // rAF's timestamp is the frame's start, which can be a hair before the
    // performance.now() taken in start(); a zero or negative step would make
    // matter-js put every body straight to sleep.
    const elapsed = now - this.lastTime;
    const dt = elapsed > 0 ? Math.min(elapsed, 1000 / 60) : 1000 / 60;
    this.lastTime = now;
    Engine.update(this.engine, dt);
    let awake = false;
    for (const piece of this.pieces.values()) {
      this.render(piece);
      if (!piece.body.isSleeping || piece.drag) awake = true;
    }
    if (awake) {
      this.setState("falling");
      this.frame = requestAnimationFrame(this.tick);
    } else if (this.pieces.size) {
      this.setState("sleeping");
    }
  };

  private render(piece: Piece) {
    const { position, angle } = piece.body;
    this.place(piece.el, position.x, position.y, piece.width, piece.height, angle);
  }

  private place(el: HTMLElement, x: number, y: number, w: number, h: number, angle: number) {
    el.style.width = `${w}px`;
    el.style.height = `${h}px`;
    el.style.transform = `translate3d(${x - w / 2}px, ${y - h / 2}px, 0) rotate(${angle}rad)`;
  }

  private setState(state: LayerState) {
    if (this.state === state && this.layer.dataset.state === state) return;
    this.state = state;
    this.layer.dataset.state = state;
  }

  private wake(piece: Piece) {
    Sleeping.set(piece.body, false);
    this.start();
  }

  // ---------- Walls ----------

  private buildWalls() {
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    if (this.walls.length) Composite.remove(this.engine.world, this.walls);
    this.walls = [
      Bodies.rectangle(vw / 2, vh + 50, vw + 200, 100, WALL), // floor
      Bodies.rectangle(-50, vh / 2, 100, vh + 200, WALL), // left
      Bodies.rectangle(vw + 50, vh / 2, 100, vh + 200, WALL), // right
      Bodies.rectangle(vw / 2, -50, vw + 200, 100, WALL), // ceiling
    ];
    Composite.add(this.engine.world, this.walls);
  }

  private onResize = () => {
    this.buildWalls();
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    for (const piece of this.pieces.values()) {
      const { x, y } = piece.body.position;
      const hw = piece.width / 2;
      const hh = piece.height / 2;
      Body.setPosition(piece.body, { x: clamp(x, hw, Math.max(hw, vw - hw)), y: clamp(y, hh, Math.max(hh, vh - hh)) });
      this.wake(piece);
    }
  };

  private onVisibility = () => {
    if (document.visibilityState === "hidden") this.stop();
    else if (this.pieces.size && this.state !== "returning") this.start();
  };

  // ---------- Input ----------

  private bindPiece(piece: Piece) {
    const { el } = piece;
    el.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || this.state === "returning") return;
      event.preventDefault();
      this.grab(piece, event.pointerId, event.clientX, event.clientY);
    });
    el.addEventListener("pointermove", (event) => {
      const drag = piece.drag;
      if (!drag || drag.pointerId !== event.pointerId) return;
      const now = performance.now();
      const elapsed = Math.max(8, now - drag.lastTime);
      const k = 16.67 / elapsed;
      drag.vx += ((event.clientX - drag.lastX) * k - drag.vx) * 0.65;
      drag.vy += ((event.clientY - drag.lastY) * k - drag.vy) * 0.65;
      drag.lastX = event.clientX;
      drag.lastY = event.clientY;
      drag.lastTime = now;
      drag.constraint.pointA = { x: event.clientX, y: event.clientY };
      this.wake(piece);
    });
    el.addEventListener("pointerup", (event) => {
      if (piece.drag?.pointerId === event.pointerId) this.release(piece, true);
    });
    el.addEventListener("pointercancel", () => this.release(piece, false));
    el.addEventListener("lostpointercapture", () => this.release(piece, false));
    el.addEventListener("keydown", (event) => {
      const nudge: Record<string, [number, number]> = {
        ArrowLeft: [-10, -4],
        ArrowRight: [10, -4],
        ArrowUp: [0, -14],
        ArrowDown: [0, 8],
      };
      const v = nudge[event.key];
      if (!v || this.state === "returning") return;
      event.preventDefault();
      Body.setVelocity(piece.body, { x: v[0], y: v[1] });
      this.wake(piece);
    });
  }

  private grab(piece: Piece, pointerId: number, x: number, y: number) {
    this.release(piece, false);
    const { body } = piece;
    const constraint = Constraint.create({
      pointA: { x, y },
      bodyB: body,
      pointB: { x: x - body.position.x, y: y - body.position.y },
      stiffness: 0.3,
      damping: 0.16,
      length: 0,
    });
    Composite.add(this.engine.world, constraint);
    piece.drag = { pointerId, constraint, lastX: x, lastY: y, lastTime: performance.now(), vx: 0, vy: 0 };
    piece.el.setAttribute("data-dragging", "");
    try {
      piece.el.setPointerCapture(pointerId);
    } catch {
      // The pointer is already gone: nothing to follow, so let the piece fall.
      this.release(piece, false);
      return;
    }
    this.wake(piece);
  }

  private release(piece: Piece, allowThrow: boolean) {
    const drag = piece.drag;
    if (!drag) return;
    piece.drag = null;
    Composite.remove(this.engine.world, drag.constraint);
    piece.el.removeAttribute("data-dragging");
    if (piece.el.hasPointerCapture?.(drag.pointerId)) piece.el.releasePointerCapture(drag.pointerId);
    if (allowThrow && performance.now() - drag.lastTime < THROW_WINDOW_MS) {
      const vx = clamp(drag.vx, -28, 28);
      const vy = clamp(drag.vy, -28, 28);
      Body.setVelocity(piece.body, { x: vx, y: vy });
      Body.setAngularVelocity(piece.body, clamp(piece.body.angularVelocity + 0.004 * vx, -0.2, 0.2));
    }
    this.wake(piece);
  }
}

let instance: SignaturePhysics | null = null;

export function getSignaturePhysics() {
  instance ??= new SignaturePhysics();
  return instance;
}

export type { SignaturePhysics };
