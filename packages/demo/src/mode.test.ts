import { expect, test } from "bun:test";

import {
  animationOf,
  MODE_LABELS,
  MODES,
  nextMode,
  playLabel,
  viewOf,
} from "./mode";

test("clicks step from the ASCII to the SVG to the rain and back", () => {
  expect(MODES.map(nextMode)).toEqual(["svg", "rain", "ascii"]);
});

test("the rain writes the ASCII layer", () => {
  expect(MODES.map(viewOf)).toEqual(["ascii", "svg", "ascii"]);
});

test("names a toolbar button for every mode", () => {
  expect(MODES.map((mode) => MODE_LABELS[mode])).toEqual([
    "ASCII view",
    "SVG view",
    "Matrix rain view",
  ]);
});

test("the static ASCII has no animation to play", () => {
  expect(MODES.map(animationOf)).toEqual([undefined, "etching", "matrix rain"]);
  expect(playLabel("ascii", false)).toBe("Play animation");
  expect(playLabel("svg", false)).toBe("Play etching animation");
  expect(playLabel("svg", true)).toBe("Stop etching animation");
  expect(playLabel("rain", false)).toBe("Play matrix rain animation");
  expect(playLabel("rain", true)).toBe("Stop matrix rain animation");
});
