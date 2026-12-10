import { execFileSync } from "node:child_process";

import { $, browser, expect } from "@wdio/globals";

import { drawAt, freezeClock } from "../clock";

// The profiler bundled on its own, to load into the page.
const profiler = execFileSync(
  "bun",
  ["build", "test/profiler.ts", "--target=browser"],
  { encoding: "utf8" },
);

const play = () => $(".play-toggle");
const stage = () => $(".stage");

// The page opens on the ASCII; the etching plays over the SVG.
const openSvg = async () => {
  await browser.url("/");
  await expect(stage()).toHaveAttribute("data-view", "ascii");
  await $(".svg-mode").click();
  await expect(stage()).toHaveAttribute("data-view", "svg");
};

// Reports how far the etching has got: how many strokes the laser has
// started tracing, which units the fat laser has begun to fill, and how
// many etched lines have given way to paint.
const progress = () =>
  browser.execute(() => {
    const strokes = [
      ...document.querySelectorAll<SVGGeometryElement>(".etch-stroke"),
    ];
    const units = [
      ...document.querySelectorAll<SVGGElement>(".etch-fills g[data-fill]"),
    ];
    return {
      traced: strokes.filter(
        (stroke) =>
          Number.parseFloat(stroke.style.strokeDashoffset) <
          stroke.getTotalLength(),
      ).length,
      filling: units
        .filter((unit) => {
          const reveal = document.querySelector(
            `#etch-reveal-${unit.dataset.fill} rect`,
          );
          return Number(reveal?.getAttribute("height")) > 0;
        })
        .map((unit) => unit.hasAttribute("data-letter")),
      faded: document.querySelectorAll(".etch-stroke.filled").length,
    };
  });

const settled = async (label = "Play etching animation") => {
  await expect($(".etch-lines")).not.toBeExisting();
  await expect($(".etch-fills")).not.toBeExisting();
  await expect($(".etch-glow")).not.toBeExisting();
  await expect(stage()).not.toHaveAttribute("data-etching");
  await expect(play()).toHaveAttribute("aria-label", label);
  await expect(play()).not.toHaveAttribute("data-playing");
  expect(
    await browser.execute(
      () => document.querySelector<HTMLElement>(".graffiti")?.style.visibility,
    ),
  ).toBe("");
};

// Starts the etching and waits until every unit's paint is profiled; until
// then a unit burns across its whole width.
const playProfiled = async () => {
  await openSvg();
  await play().click();
  await expect($(".etch-fills[data-profiled]")).toBeExisting();
};

// Draws a moment with the frozen clock and totals the glow canvas.
const glowTotal = async (time: number) => {
  await drawAt(time);
  return browser.execute(() => {
    const canvas = document.querySelector<HTMLCanvasElement>(".etch-glow");
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return 0;
    let total = 0;
    for (const value of ctx.getImageData(0, 0, canvas.width, canvas.height)
      .data) {
      total += value;
    }
    return total;
  });
};

// Counts the separate pieces of the fat laser's white-hot core at a moment:
// the core is far brighter than the fan and halo around it.
const burningSegments = async (time: number) => {
  await drawAt(time);
  return browser.execute(() => {
    const canvas = document.querySelector<HTMLCanvasElement>(".etch-glow");
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return 0;
    const { width, height } = canvas;
    const { data } = ctx.getImageData(0, 0, width, height);
    const core = (i: number) => data[i * 4 + 3] > 240;
    const seen = new Uint8Array(width * height);
    let segments = 0;
    for (let start = 0; start < width * height; start++) {
      if (seen[start] || !core(start)) continue;
      let size = 0;
      const stack = [start];
      seen[start] = 1;
      while (stack.length > 0) {
        const i = stack.pop() ?? 0;
        size++;
        const [x, y] = [i % width, Math.floor(i / width)];
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const [nx, ny] = [x + dx, y + dy];
            const n = ny * width + nx;
            if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
            if (seen[n] || !core(n)) continue;
            seen[n] = 1;
            stack.push(n);
          }
        }
      }
      if (size > 10) segments++;
    }
    return segments;
  });
};

describe("Laser etching", () => {
  beforeEach(async () => {
    await browser.url("about:blank");
  });

  it("loads the finished artwork without etching", async () => {
    await browser.url("/");
    await expect(play()).toBeDisplayed();
    // The static ASCII has nothing to play.
    await settled("Play animation");
    await expect(play()).toBeDisabled();
  });

  it("traces the strokes, then fills each unit with its paint", async () => {
    await openSvg();
    await play().click();
    await expect(stage()).toHaveAttribute("data-etching");
    await expect(play()).toHaveAttribute(
      "aria-label",
      "Stop etching animation",
    );

    // The vector pass traces strokes before anything is painted.
    await browser.waitUntil(async () => {
      const { traced, filling } = await progress();
      return traced > 0 && filling.length === 0;
    });
    // The fat laser then fills units, and their etched lines give way.
    await browser.waitUntil(
      async () => {
        const { filling, faded } = await progress();
        return filling.length > 0 && faded > 0;
      },
      { timeout: 12000 },
    );
    await browser.waitUntil(
      async () => !(await $(".etch-fills").isExisting()),
      { timeout: 15000, timeoutMsg: "the etching never finished" },
    );
    await settled();
    await expect(stage()).toHaveAttribute("data-view", "svg");
  });

  it("draws a visible beam and everything in grayscale", async () => {
    await openSvg();
    await play().click();
    // Reads the glow canvas during the vector pass: every lit pixel must be
    // gray, and the beam must reach up into the top of the canvas.
    const glow = () =>
      browser.execute(() => {
        const canvas = document.querySelector<HTMLCanvasElement>(".etch-glow");
        const ctx = canvas?.getContext("2d");
        const path = document.querySelector(".etch-stroke");
        if (!canvas?.width || !ctx || !path) return null;
        const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const band = canvas.width * Math.floor(canvas.height * 0.05);
        let lit = 0;
        let colored = 0;
        let top = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] === 0) continue;
          lit++;
          const channels = [data[i], data[i + 1], data[i + 2]];
          if (Math.max(...channels) - Math.min(...channels) > 2) colored++;
          if (i / 4 < band) top++;
        }
        return { lit, colored, top, stroke: getComputedStyle(path).stroke };
      });
    await browser.waitUntil(async () => ((await glow())?.lit ?? 0) > 0);
    const { colored, top, stroke } = (await glow()) ?? {};
    expect(colored).toBe(0);
    expect(top).toBeGreaterThan(0);
    const [r, g, b] = (stroke ?? "").match(/\d+/g)?.map(Number) ?? [];
    expect(r).toBe(g);
    expect(g).toBe(b);

    // The fat laser's fan and burning line are gray too.
    await browser.waitUntil(async () => (await progress()).filling.length > 0, {
      timeout: 12000,
    });
    expect((await glow())?.colored).toBe(0);
  });

  it("traces every stroke in the artwork", async () => {
    await openSvg();
    await play().click();
    await expect($(".etch-lines")).toBeExisting();
    const layer = await browser.execute(() => {
      const strokes = [
        ...document.querySelectorAll<SVGGeometryElement>(".etch-stroke"),
      ];
      const shapes = document.querySelectorAll(
        ".etch-lines :is(path, line, polyline, polygon, rect, circle, ellipse)",
      );
      return {
        strokes: strokes.length,
        clipped: strokes.filter((stroke) => stroke.closest("[clip-path]"))
          .length,
        unstroked: [...shapes].filter(
          (shape) =>
            !shape.closest("defs") && !shape.classList.contains("etch-stroke"),
        ).length,
        copies: document.querySelectorAll(
          ".etch-lines [data-copy='#etch-lines-word']",
        ).length,
      };
    });
    // Every contour of the brushwork, extrusion edges, faces, and details;
    // only the extrusion's hidden middle copies are left out.
    expect(layer.strokes).toBeGreaterThan(200);
    expect(layer.clipped).toBeGreaterThan(0);
    expect(layer.unstroked).toBe(0);
    expect(layer.copies).toBe(6);

    // Finished strokes cool from white to gray as later ones are traced.
    await browser.waitUntil(
      async () =>
        (await browser.execute(
          () => document.querySelectorAll(".etch-stroke.cooled").length,
        )) > 50,
    );
  });

  it("keeps the fat laser steady from frame to frame", async () => {
    // Chrome may switch raster backends after getImageData, changing pixels
    // even without a redraw. Select a stable readback context on first use.
    const readback = await browser.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        contextId: string,
        options?: unknown,
      ) {
        return original.call(
          this,
          contextId,
          contextId === "2d" && this.classList.contains("etch-glow")
            ? {
                ...(options as CanvasRenderingContext2DSettings | undefined),
                willReadFrequently: true,
              }
            : options,
        );
      } as typeof original;
    });
    let clock: Awaited<ReturnType<typeof freezeClock>> | undefined;
    try {
      clock = await freezeClock();
      await playProfiled();
      const first = await glowTotal(8200);
      expect(first).toBeGreaterThan(0);
      expect(await glowTotal(8200)).toBe(first);
    } finally {
      try {
        await clock?.remove();
      } finally {
        await readback.remove();
      }
    }
  });

  it("burns only where the unit under the laser has paint", async () => {
    const clock = await freezeClock();
    try {
      await playProfiled();
      // Early in the fill pass the laser crosses the extrusion, whose rows
      // break between the letters. Burning a unit's whole width would draw
      // one unbroken line instead.
      const segments = [];
      for (const time of [6150, 6400, 6700, 7000]) {
        segments.push(await burningSegments(time));
      }
      expect(Math.max(...segments)).toBeGreaterThan(1);
    } finally {
      await clock.remove();
    }
  });

  it("profiles a stroke-only curve by its stroke, not its inside", async () => {
    await browser.url("/");
    await browser.execute(profiler);
    // A C-shaped stroke with no fill of its own, in a layer whose root sets
    // fill="none", as the artwork's does. At its middle row the curve bulges
    // out to about x = 225; filling it would paint that row from x = 0.
    const middle = await browser.execute(async () => {
      const ns = "http://www.w3.org/2000/svg";
      const layer = document.createElementNS(ns, "svg");
      layer.setAttribute("viewBox", "0 0 400 400");
      layer.setAttribute("fill", "none");
      const group = document.createElementNS(ns, "g");
      const path = document.createElementNS(ns, "path");
      path.setAttribute("d", "M0 0 C300 0 300 400 0 400");
      path.setAttribute("stroke", "#fff");
      path.setAttribute("stroke-width", "4");
      group.append(path);
      layer.append(group);
      document.body.append(layer);
      const { unitProfile } = window as unknown as {
        unitProfile: (
          layer: SVGSVGElement,
          unit: { group: SVGGElement; box: DOMRect },
        ) => Promise<(readonly [number, number])[][]>;
      };
      const rows = await unitProfile(layer, {
        group,
        box: new DOMRect(-10, -10, 420, 420),
      });
      layer.remove();
      return rows[Math.floor(rows.length / 2)];
    });
    expect(middle.length).toBeGreaterThan(0);
    expect(middle.every(([start]) => start > 150)).toBe(true);
  });

  it("etches and fills the lettering first", async () => {
    await openSvg();
    await play().click();
    // The first strokes to finish are all on the letters.
    const cooled = () =>
      browser.execute(() =>
        [...document.querySelectorAll(".etch-stroke.cooled")].map((stroke) =>
          stroke.hasAttribute("data-letter"),
        ),
      );
    await browser.waitUntil(async () => (await cooled()).length > 20);
    expect((await cooled()).every(Boolean)).toBe(true);
    // So are the first units the fat laser fills.
    await browser.waitUntil(async () => (await progress()).filling.length > 0, {
      timeout: 12000,
    });
    expect((await progress()).filling.every(Boolean)).toBe(true);
    // Brushwork and ornaments follow the lettering in both passes.
    expect(
      await browser.execute(
        () =>
          document.querySelectorAll(".etch-stroke:not([data-letter])").length,
      ),
    ).toBeGreaterThan(0);
  });

  it("stops at once when stop is pressed", async () => {
    await openSvg();
    await play().click();
    await expect($(".etch-lines")).toBeExisting();
    await play().click();
    await settled();
  });

  it("restores the artwork before stop returns", async () => {
    await openSvg();
    await play().click();
    await expect($(".etch-lines")).toBeExisting();
    // Stop and look in the same turn, so nothing can tidy up in between.
    const stopped = await browser.execute(() => {
      document.querySelector<HTMLButtonElement>(".play-toggle")?.click();
      const stage = document.querySelector<HTMLElement>(".stage");
      return {
        layers: document.querySelectorAll(
          ".etch-lines, .etch-fills, .etch-glow",
        ).length,
        etching: stage?.dataset.etching !== undefined,
        visibility:
          document.querySelector<HTMLElement>(".graffiti")?.style.visibility,
      };
    });
    expect(stopped).toEqual({ layers: 0, etching: false, visibility: "" });
  });

  it("stops at once while the artwork is still loading", async () => {
    const slow = await browser.addInitScript(() => {
      const load = window.fetch.bind(window);
      window.fetch = ((...request: Parameters<typeof fetch>) =>
        new Promise((resolve) => setTimeout(resolve, 3000)).then(() =>
          load(...request),
        )) as typeof fetch;
    });
    try {
      // The slow fetch holds up the ASCII too, so choosing the SVG before
      // it renders keeps the page from ever leaving the SVG.
      await browser.url("/");
      await $(".svg-mode").click();
      await expect(stage()).toHaveAttribute("data-view", "svg");
      await play().click();
      await expect(play()).toHaveAttribute(
        "aria-label",
        "Stop etching animation",
      );
      await play().click();
      await browser.waitUntil(
        async () =>
          (await play().getAttribute("aria-label")) ===
          "Play etching animation",
        { timeout: 1000, timeoutMsg: "stop waited for the artwork to load" },
      );
      await settled();
    } finally {
      await slow.remove();
    }
  });

  it("keeps the lens shut and ignores clicks on the art while etching", async () => {
    await openSvg();
    await play().click();
    await stage().moveTo({ xOffset: -300, yOffset: -40 });
    await stage().click({ x: -300, y: -40 });
    await expect(stage()).toHaveAttribute("data-etching");
    await expect(stage()).toHaveAttribute("data-view", "svg");
    expect(
      await browser.execute(() =>
        window
          .getComputedStyle(document.querySelector(".stage") as Element)
          .getPropertyValue("--lens"),
      ),
    ).toBe("0px");
  });

  it("stops etching when the ASCII view is chosen", async () => {
    await openSvg();
    await play().click();
    await expect(stage()).toHaveAttribute("data-etching");
    await $(".ascii-mode").click();
    await settled("Play animation");
    await expect(stage()).toHaveAttribute("data-view", "ascii");
  });
});
