import { codeAt } from "@a2f0/demo/src/rain/code";
import { type Drop, glowOf, headOf } from "@a2f0/demo/src/rain/timeline";

// The demo's code rain, falling for as long as the screensaver runs: the same
// mirrored glyphs, white at each drop's head and fading behind it, with no art
// to write. Each drop that leaves the bottom is followed by a new one.

// How bright code is just behind a drop's head, as in the demo.
const TRAIL = 0.7;
// How tall each row of code is, in CSS pixels.
const FONT_SIZE = 18;
const FONT = `${FONT_SIZE}px ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace`;
// How many drops share each column, falling independently.
const LANES = 2;
// How long a drop takes to fall the height of the screen, in ms.
const FALL_MIN = 2500;
const FALL_MAX = 6000;
// How long a drop's trail is, as a share of the screen's height.
const TRAIL_MIN = 0.2;
const TRAIL_MAX = 0.6;
// The longest a lane waits before its next drop, in ms.
const PAUSE_MAX = 3000;
// The longest frame the animation advances by, so a page left in the
// background does not jump on its return, in ms.
const FRAME_MAX = 50;

/** The drops falling down the screen's columns of code. */
export interface RainField {
  columns: number;
  rows: number;
  drops: { column: number; drop: Drop }[];
}

/** A cell the rain lights, and how brightly. */
export interface LitCell {
  column: number;
  row: number;
  alpha: number;
}

// Plans a drop that sets off within a pause after a moment, in ms.
const plan = (rows: number, random: () => number, after: number): Drop => {
  const between = (low: number, high: number) => low + random() * (high - low);
  return {
    start: after + between(0, PAUSE_MAX),
    speed: rows / between(FALL_MIN, FALL_MAX),
    trail: Math.max(Math.round(rows * between(TRAIL_MIN, TRAIL_MAX)), 3),
  };
};

/**
 * Fills every column with drops. The rain is already falling: each first drop
 * may be partway down the screen, so even a still frame shows it. A screen
 * with no rows or columns has no drops.
 */
export function createRainField(
  columns: number,
  rows: number,
  random: () => number,
  time = 0,
): RainField {
  const drops: RainField["drops"] = [];
  if (rows <= 0) return { columns, rows, drops };
  for (let column = 0; column < columns; column++) {
    for (let lane = 0; lane < LANES; lane++) {
      const drop = plan(rows, random, time);
      drop.start -= (random() * (rows + drop.trail)) / drop.speed;
      drops.push({ column, drop });
    }
  }
  return { columns, rows, drops };
}

/** Follows each drop whose trail has left the bottom with a new drop. */
export function advanceRain(
  field: RainField,
  time: number,
  random: () => number,
) {
  for (const entry of field.drops) {
    if (headOf(entry.drop, time) - entry.drop.trail >= field.rows) {
      entry.drop = plan(field.rows, random, time);
    }
  }
}

/** The cells the drops light at a moment: each head at full brightness. */
export function litCells(field: RainField, time: number): LitCell[] {
  const cells: LitCell[] = [];
  for (const { column, drop } of field.drops) {
    const at = headOf(drop, time);
    const head = Math.floor(at);
    const first = Math.max(Math.ceil(at - drop.trail), 0);
    for (let row = first; row <= Math.min(head, field.rows - 1); row++) {
      const glow = glowOf(drop, row, time);
      if (glow > 0) {
        cells.push({ column, row, alpha: row === head ? 1 : TRAIL * glow });
      }
    }
  }
  return cells;
}

/** Endless grayscale code rain over the whole screen. */
export function startMatrixRainAnimation(
  canvas: HTMLCanvasElement,
  random: () => number = Math.random,
): () => void {
  const context = canvas.getContext("2d");
  if (!context) return () => undefined;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let resolution: MediaQueryList;
  let width = 0;
  let height = 0;
  let cell = FONT_SIZE;
  let field: RainField;
  let frame: number | null = null;
  let previous: number | null = null;
  let elapsed = 0;
  let disposed = false;

  // The canvas stays transparent around the code, over a black backdrop, so
  // its drop shadow glows around each glyph as on the demo.
  const draw = () => {
    context.globalAlpha = 1;
    context.clearRect(0, 0, width, height);
    // The code is mirrored, as in the demo, each glyph flipped in its own
    // cell.
    context.save();
    context.translate(width, 0);
    context.scale(-1, 1);
    context.fillStyle = "#ffffff";
    for (const { column, row, alpha } of litCells(field, elapsed)) {
      context.globalAlpha = alpha;
      context.fillText(
        codeAt(column, row, elapsed),
        width - (column + 0.5) * cell,
        row * FONT_SIZE,
      );
    }
    context.restore();
    context.globalAlpha = 1;
  };

  const resize = () => {
    width = window.innerWidth;
    height = window.innerHeight;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    // Resizing the canvas resets its drawing state.
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.font = FONT;
    context.textAlign = "center";
    context.textBaseline = "top";
    cell = context.measureText("M").width || FONT_SIZE * 0.6;
    field = createRainField(
      Math.ceil(width / cell),
      Math.ceil(height / FONT_SIZE),
      random,
      elapsed,
    );
    draw();
  };
  const animate = (timestamp: number) => {
    if (disposed) return;
    if (previous !== null) {
      elapsed += Math.max(0, Math.min(timestamp - previous, FRAME_MAX));
    }
    previous = timestamp;
    advanceRain(field, elapsed, random);
    draw();
    frame = window.requestAnimationFrame(animate);
  };
  const restart = () => {
    if (frame !== null) window.cancelAnimationFrame(frame);
    frame = null;
    previous = null;
    if (!reducedMotion.matches) frame = window.requestAnimationFrame(animate);
  };
  const watchResolution = () => {
    resolution?.removeEventListener("change", onResolutionChange);
    resolution = window.matchMedia(
      `(resolution: ${window.devicePixelRatio || 1}dppx)`,
    );
    resolution.addEventListener("change", onResolutionChange);
  };
  const onResolutionChange = () => {
    resize();
    watchResolution();
  };

  resize();
  restart();
  watchResolution();
  window.addEventListener("resize", resize);
  reducedMotion.addEventListener("change", restart);
  return () => {
    disposed = true;
    if (frame !== null) window.cancelAnimationFrame(frame);
    window.removeEventListener("resize", resize);
    reducedMotion.removeEventListener("change", restart);
    resolution.removeEventListener("change", onResolutionChange);
  };
}
