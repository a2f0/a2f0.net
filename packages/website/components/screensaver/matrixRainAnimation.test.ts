import { afterEach, beforeEach, expect, mock, spyOn, test } from "bun:test";
import { CODE } from "@a2f0/demo/src/rain/code";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";

import { registerHappyDom } from "../../test/lib/happyDom";
import { MatrixRainScreensaver } from "./MatrixRainScreensaver";
import {
  advanceRain,
  createRainField,
  litCells,
  startMatrixRainAnimation,
} from "./matrixRainAnimation";

let canvas: HTMLCanvasElement;
let frames: Map<number, FrameRequestCallback>;
let nextFrame: number;
let stop: (() => void) | undefined;
let reducedMotion: MediaQueryList;
let resolution: MediaQueryList;
let originalWidth: PropertyDescriptor | undefined;
let originalScale: PropertyDescriptor | undefined;
let glyphs: { text: string; x: number; y: number; alpha: number }[];
let fills: string[];
const transform = mock();
// Each frame starts by clearing the canvas.
const clearRect = mock();

registerHappyDom();

// The same numbers every run.
const seeded = (seed = 1) => {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
};

beforeEach(() => {
  canvas = document.createElement("canvas");
  originalWidth = Object.getOwnPropertyDescriptor(window, "innerWidth");
  originalScale = Object.getOwnPropertyDescriptor(window, "devicePixelRatio");
  frames = new Map();
  nextFrame = 0;
  glyphs = [];
  fills = [];
  transform.mockClear();
  clearRect.mockClear();
  const context = {
    fillStyle: "",
    globalAlpha: 1,
    font: "",
    textAlign: "",
    textBaseline: "",
    fillRect(...args: number[]) {
      throw new Error(`The canvas stays transparent, but filled ${args}`);
    },
    clearRect,
    setTransform: transform,
    save: mock(),
    restore: mock(),
    translate: mock(),
    scale: mock(),
    measureText: () => ({ width: 10 }),
    fillText(text: string, x: number, y: number) {
      fills.push(this.fillStyle);
      glyphs.push({ text, x, y, alpha: this.globalAlpha });
    },
  };
  spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    context as unknown as CanvasRenderingContext2D,
  );
  spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
    const id = ++nextFrame;
    frames.set(id, callback);
    return id;
  });
  spyOn(window, "cancelAnimationFrame").mockImplementation((id) => {
    frames.delete(id);
  });
  const matchMedia = window.matchMedia.bind(window);
  reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  Object.defineProperty(reducedMotion, "matches", {
    configurable: true,
    value: false,
  });
  spyOn(window, "matchMedia").mockImplementation((query) => {
    if (query.includes("prefers-reduced-motion")) return reducedMotion;
    resolution = matchMedia(query);
    return resolution;
  });
});

afterEach(() => {
  stop?.();
  stop = undefined;
  mock.restore();
  if (originalWidth) Object.defineProperty(window, "innerWidth", originalWidth);
  else Reflect.deleteProperty(window, "innerWidth");
  if (originalScale)
    Object.defineProperty(window, "devicePixelRatio", originalScale);
  else Reflect.deleteProperty(window, "devicePixelRatio");
});

function tick(time: number) {
  const callback = [...frames.values()][0];
  if (!callback) throw new Error("Missing rain animation frame");
  frames.clear();
  glyphs = [];
  fills = [];
  callback(time);
}

function setReducedMotion(matches: boolean) {
  Object.defineProperty(reducedMotion, "matches", {
    configurable: true,
    value: matches,
  });
  reducedMotion.dispatchEvent(new Event("change"));
}

test("fills every column, already falling, inside the screen", () => {
  const field = createRainField(40, 30, seeded());
  expect(new Set(field.drops.map(({ column }) => column)).size).toBe(40);
  const cells = litCells(field, 0);
  expect(new Set(cells.map(({ column }) => column)).size).toBeGreaterThan(10);
  for (const { column, row, alpha } of cells) {
    expect(column).toBeGreaterThanOrEqual(0);
    expect(column).toBeLessThan(40);
    expect(row).toBeGreaterThanOrEqual(0);
    expect(row).toBeLessThan(30);
    expect(alpha).toBeGreaterThan(0);
    expect(alpha).toBeLessThanOrEqual(1);
  }
});

test("a screen with no rows or columns has no rain", () => {
  for (const [columns, rows] of [
    [10, 0],
    [0, 10],
    [0, 0],
  ]) {
    const field = createRainField(columns, rows, seeded());
    expect(field.drops).toEqual([]);
    advanceRain(field, 1000, seeded());
    expect(litCells(field, 1000)).toEqual([]);
  }
});

test("draws nothing, and nothing undefined, on a screen with no height", () => {
  const originalHeight = Object.getOwnPropertyDescriptor(window, "innerHeight");
  Object.defineProperty(window, "innerHeight", {
    configurable: true,
    value: 0,
  });
  try {
    stop = startMatrixRainAnimation(canvas, seeded());
    tick(0);
    tick(50);
    expect(glyphs).toEqual([]);
    expect(frames.size).toBe(1);
  } finally {
    if (originalHeight) {
      Object.defineProperty(window, "innerHeight", originalHeight);
    } else Reflect.deleteProperty(window, "innerHeight");
  }
});

test("each drop falls with its head brightest and its trail fading above", () => {
  const field = createRainField(1, 100, seeded());
  const [{ drop }] = field.drops;
  field.drops = [{ column: 0, drop: { ...drop, start: 0 } }];
  const fall = (time: number) =>
    litCells(field, time).sort((a, b) => a.row - b.row);
  const early = fall(400);
  const later = fall(800);
  const head = (cells: typeof early) => cells[cells.length - 1];
  expect(head(early).alpha).toBe(1);
  expect(head(later).row).toBeGreaterThan(head(early).row);
  const trail = later.slice(0, -1).map(({ alpha }) => alpha);
  expect(trail.length).toBeGreaterThan(0);
  expect(trail).toEqual([...trail].sort((a, b) => a - b));
  expect(Math.max(...trail)).toBeLessThan(1);
});

test("keeps raining by following every drop that leaves with a new one", () => {
  const random = seeded(7);
  const field = createRainField(20, 30, random);
  let replaced = 0;
  for (let time = 0; time <= 120_000; time += 50) {
    const before = field.drops.map(({ drop }) => drop);
    advanceRain(field, time, random);
    for (const [index, { drop }] of field.drops.entries()) {
      if (drop === before[index]) continue;
      replaced++;
      // A new drop sets off from above the screen, after this moment.
      expect(drop.start).toBeGreaterThanOrEqual(time);
    }
    if (time % 10_000 === 0) {
      expect(litCells(field, time).length).toBeGreaterThan(0);
    }
  }
  expect(replaced).toBeGreaterThan(field.drops.length);
});

test("mounts the rain canvas and cancels the frame on unmount", async () => {
  const container = document.createElement("div");
  const root = createRoot(container);
  try {
    await act(async () => root.render(createElement(MatrixRainScreensaver)));
    expect(
      container.querySelector("canvas.matrix-rain-screensaver"),
    ).not.toBeNull();
    expect(frames.size).toBe(1);
  } finally {
    await act(async () => root.unmount());
  }
  expect(frames.size).toBe(0);
});

test("paints grayscale mirrored code at once and keeps it falling", () => {
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    value: 400,
  });
  stop = startMatrixRainAnimation(canvas, seeded());
  expect(glyphs.length).toBeGreaterThan(0);
  // White code on a transparent canvas, over the black backdrop.
  expect(new Set(fills)).toEqual(new Set(["#ffffff"]));
  expect(clearRect).toHaveBeenCalled();
  for (const { text, x } of glyphs) {
    expect(CODE).toContain(text);
    // Mirrored: drawn from the right edge, so every column lands on screen.
    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThan(400);
  }
  tick(0);
  const first = glyphs;
  for (let time = 50; time <= 60_000; time += 50) tick(time);
  expect(glyphs.length).toBeGreaterThan(0);
  expect(glyphs).not.toEqual(first);
  expect(frames.size).toBe(1);
});

test("reduced motion paints still rain and changes do not accumulate frames", () => {
  setReducedMotion(true);
  stop = startMatrixRainAnimation(canvas, seeded());
  expect(glyphs.length).toBeGreaterThan(0);
  expect(frames.size).toBe(0);
  setReducedMotion(false);
  expect(frames.size).toBe(1);
  setReducedMotion(false);
  expect(frames.size).toBe(1);
  setReducedMotion(true);
  expect(frames.size).toBe(0);
  const draws = clearRect.mock.calls.length;
  stop();
  setReducedMotion(false);
  expect(frames.size).toBe(0);
  expect(clearRect.mock.calls.length).toBe(draws);
});

test("refills the screen on resize and DPR changes, then removes listeners", () => {
  setReducedMotion(true);
  stop = startMatrixRainAnimation(canvas, seeded());
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    value: 720,
  });
  Object.defineProperty(window, "devicePixelRatio", {
    configurable: true,
    value: 1.5,
  });
  glyphs = [];
  window.dispatchEvent(new Event("resize"));
  expect(canvas.width).toBe(1080);
  expect(transform).toHaveBeenLastCalledWith(1.5, 0, 0, 1.5, 0, 0);
  expect(Math.max(...glyphs.map(({ x }) => x))).toBeGreaterThan(400);
  Object.defineProperty(window, "devicePixelRatio", {
    configurable: true,
    value: 3,
  });
  const previousResolution = resolution;
  resolution.dispatchEvent(new Event("change"));
  expect(canvas.width).toBe(1440);
  expect(resolution).not.toBe(previousResolution);
  expect(frames.size).toBe(0);
  const draws = clearRect.mock.calls.length;
  previousResolution.dispatchEvent(new Event("change"));
  expect(clearRect.mock.calls.length).toBe(draws);
  stop();
  window.dispatchEvent(new Event("resize"));
  resolution.dispatchEvent(new Event("change"));
  expect(clearRect.mock.calls.length).toBe(draws);
});

test("an already queued callback cannot restart a disposed animation", () => {
  stop = startMatrixRainAnimation(canvas, seeded());
  const callback = [...frames.values()][0];
  const draws = clearRect.mock.calls.length;
  stop();
  callback?.(100);
  expect(frames.size).toBe(0);
  expect(clearRect.mock.calls.length).toBe(draws);
});

test("missing canvas support creates neither frames nor listeners", () => {
  spyOn(canvas, "getContext").mockReturnValue(null);
  const addListener = spyOn(window, "addEventListener");
  stop = startMatrixRainAnimation(canvas, seeded());
  expect(frames.size).toBe(0);
  expect(addListener).not.toHaveBeenCalled();
  expect(clearRect).not.toHaveBeenCalled();
});
