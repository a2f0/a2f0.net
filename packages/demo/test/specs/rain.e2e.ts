import { $, browser, expect } from "@wdio/globals";

import { drawAt, freezeClock } from "../clock";

const play = () => $(".play-toggle");
const rainMode = () => $(".rain-mode");
const stage = () => $(".stage");

const art = () =>
  browser.execute(
    () => document.querySelector(".ascii")?.textContent ?? "",
  ) as Promise<string>;
const ink = (text: string) => text.replace(/\s/g, "").length;
// The art's rows; the text ends with a newline.
const lines = (text: string) => text.split("\n").filter(Boolean);

const lensRadius = () =>
  browser.execute(() =>
    window
      .getComputedStyle(document.querySelector(".stage") as Element)
      .getPropertyValue("--lens"),
  );

// Loads the page, which opens on the ASCII, giving the finished art.
const openAscii = async () => {
  await browser.url("/");
  await expect(stage()).toHaveAttribute("data-view", "ascii");
  return art();
};

const settled = async (finished: string) => {
  await expect($(".rain")).not.toBeExisting();
  await expect(stage()).not.toHaveAttribute("data-raining");
  await expect(play()).not.toHaveAttribute("data-playing");
  expect(await art()).toBe(finished);
};

// Reads the rain canvas: how many pixels are lit in its top and bottom
// halves, how many of those are not gray, and the sum of every channel.
const rainCanvas = () =>
  browser.execute(() => {
    const canvas = document.querySelector<HTMLCanvasElement>(".rain");
    const ctx = canvas?.getContext("2d");
    if (!canvas?.width || !ctx) throw new Error("No rain canvas");
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const half = data.length / 2;
    let [top, bottom, colored, total] = [0, 0, 0, 0];
    for (let i = 0; i < data.length; i += 4) {
      total += data[i] + data[i + 1] + data[i + 2] + data[i + 3];
      if (data[i + 3] === 0) continue;
      if (i < half) top++;
      else bottom++;
      const channels = [data[i], data[i + 1], data[i + 2]];
      if (Math.max(...channels) - Math.min(...channels) > 2) colored++;
    }
    return { top, bottom, colored, total };
  });

describe("Matrix rain", () => {
  beforeEach(async () => {
    await browser.url("about:blank");
  });

  it("writes the ASCII art with falling code when its mode is chosen", async () => {
    const finished = await openAscii();
    // The static ASCII has nothing to play.
    await expect(play()).toHaveAttribute("aria-label", "Play animation");
    await expect(play()).toBeDisabled();
    await rainMode().click();
    await expect(stage()).toHaveAttribute("data-raining");
    await expect(rainMode()).toHaveAttribute("aria-pressed", "true");
    await expect(play()).toHaveAttribute(
      "aria-label",
      "Stop matrix rain animation",
    );
    await expect(play()).toBeEnabled();
    await expect(stage()).toHaveAttribute("data-view", "ascii");
    await expect($(".etch-lines")).not.toBeExisting();

    // The art starts blank, and the writers fill it in.
    expect(ink(await art())).toBe(0);
    await browser.waitUntil(async () => {
      const written = ink(await art());
      return written > 0 && written < ink(finished);
    });
    await browser.waitUntil(async () => !(await $(".rain").isExisting()), {
      timeout: 12000,
      timeoutMsg: "the rain never finished",
    });
    // The art stays once written, in the rain mode.
    await settled(finished);
    await expect(rainMode()).toHaveAttribute("aria-pressed", "true");
    await expect(play()).toHaveAttribute(
      "aria-label",
      "Play matrix rain animation",
    );
  });

  it("rains again when its mode is chosen again", async () => {
    const finished = await openAscii();
    await rainMode().click();
    await browser.waitUntil(async () => ink(await art()) > 0, {
      timeoutMsg: "the rain never wrote any art",
    });
    // Chosen again while it rains, the rain starts over on a blank art.
    await rainMode().click();
    await expect(stage()).toHaveAttribute("data-raining");
    await browser.waitUntil(async () => ink(await art()) === 0, {
      timeoutMsg: "the rain did not start over",
    });
    await play().click();
    await settled(finished);
    // And chosen again once it has stopped.
    await rainMode().click();
    await expect(stage()).toHaveAttribute("data-raining");
    await expect(play()).toHaveAttribute(
      "aria-label",
      "Stop matrix rain animation",
    );
  });

  it("falls from the top before writing any art", async () => {
    const clock = await freezeClock();
    try {
      await openAscii();
      await rainMode().click();
      await drawAt(300);
      const { top, bottom } = await rainCanvas();
      expect(top).toBeGreaterThan(0);
      expect(bottom).toBe(0);
      expect(ink(await art())).toBe(0);
    } finally {
      await clock.remove();
    }
  });

  it("rains over the whole page, around the art as well as on it", async () => {
    const clock = await freezeClock();
    try {
      await openAscii();
      await rainMode().click();
      await drawAt(3000);
      const { page, rain, above, below } = await browser.execute(() => {
        const canvas = document.querySelector<HTMLCanvasElement>(".rain");
        const ctx = canvas?.getContext("2d");
        const main = document.querySelector("main");
        const ascii = document.querySelector(".ascii");
        if (!canvas || !ctx || !main || !ascii) throw new Error("No rain");
        const box = canvas.getBoundingClientRect();
        const art = ascii.getBoundingClientRect();
        const scale = canvas.height / box.height;
        // How many pixels are lit in a band of rows, given in page pixels.
        const lit = (from: number, to: number) => {
          const [top, bottom] = [from, to].map((y) =>
            Math.round((y - box.top) * scale),
          );
          if (bottom <= top) return 0;
          const { data } = ctx.getImageData(0, top, canvas.width, bottom - top);
          let count = 0;
          for (let i = 3; i < data.length; i += 4) if (data[i]) count++;
          return count;
        };
        const { width, height } = main.getBoundingClientRect();
        return {
          page: [width, height],
          rain: [box.width, box.height],
          above: lit(box.top, art.top),
          below: lit(art.bottom, box.bottom),
        };
      });
      expect(rain).toEqual(page);
      expect(above).toBeGreaterThan(0);
      expect(below).toBeGreaterThan(0);
    } finally {
      await clock.remove();
    }
  });

  it("writes each column of the art from the top down", async () => {
    const clock = await freezeClock();
    try {
      const finished = lines(await openAscii());
      await rainMode().click();
      for (const time of [3000, 4500, 6000]) {
        await drawAt(time);
        const shown = lines(await art());
        expect(shown).toHaveLength(finished.length);
        let written = 0;
        for (let column = 0; column < finished[0].length; column++) {
          let gap = false;
          for (let row = 0; row < finished.length; row++) {
            const char = shown[row][column];
            // Each cell is blank or its finished character, and once a
            // column has a gap, nothing below it is written yet.
            expect([" ", finished[row][column]]).toContain(char);
            if (finished[row][column] === " ") continue;
            if (char === " ") gap = true;
            else expect(gap).toBe(false);
            if (char !== " ") written++;
          }
        }
        expect(written).toBeGreaterThan(0);
      }
    } finally {
      await clock.remove();
    }
  });

  it("draws the rain in grayscale and holds it steady", async () => {
    const clock = await freezeClock();
    try {
      await openAscii();
      await rainMode().click();
      for (const time of [1000, 3000, 5000]) {
        await drawAt(time);
        const first = await rainCanvas();
        expect(first.top + first.bottom).toBeGreaterThan(0);
        expect(first.colored).toBe(0);
        // Drawing the same moment again gives the same frame.
        await drawAt(time);
        expect((await rainCanvas()).total).toBe(first.total);
      }
    } finally {
      await clock.remove();
    }
  });

  it("stops at once when stop is pressed", async () => {
    const finished = await openAscii();
    await rainMode().click();
    await expect($(".rain")).toBeExisting();
    await play().click();
    await settled(finished);
    await expect(play()).toHaveAttribute(
      "aria-label",
      "Play matrix rain animation",
    );
    // A click steps on to the same ASCII, so the lens has nothing to show.
    await stage().moveTo({ xOffset: -300, yOffset: -40 });
    await browser.pause(300);
    expect(await lensRadius()).toBe("0px");
  });

  it("leaves the art whole before stop returns", async () => {
    const finished = await openAscii();
    await rainMode().click();
    await expect($(".rain")).toBeExisting();
    // Stop and look in the same turn, so nothing can tidy up in between.
    const stopped = await browser.execute(() => {
      document.querySelector<HTMLButtonElement>(".play-toggle")?.click();
      return {
        canvases: document.querySelectorAll(".rain").length,
        raining:
          document.querySelector<HTMLElement>(".stage")?.dataset.raining !==
          undefined,
        art: document.querySelector(".ascii")?.textContent,
      };
    });
    expect(stopped).toEqual({ canvases: 0, raining: false, art: finished });
  });

  it("stops the rain when the SVG view is chosen", async () => {
    const finished = await openAscii();
    await rainMode().click();
    await expect(stage()).toHaveAttribute("data-raining");
    await $(".svg-mode").click();
    await settled(finished);
    await expect(stage()).toHaveAttribute("data-view", "svg");
    await expect(play()).toHaveAttribute(
      "aria-label",
      "Play etching animation",
    );
  });

  it("ends the rain and moves on to the static ASCII when the art is clicked", async () => {
    const finished = await openAscii();
    await rainMode().click();
    await stage().moveTo({ xOffset: -300, yOffset: -40 });
    await expect(stage()).toHaveAttribute("data-raining");
    // The lens stays shut while it rains.
    expect(await lensRadius()).toBe("0px");
    await stage().click({ x: -300, y: -40 });
    await settled(finished);
    await expect(stage()).toHaveAttribute("data-view", "ascii");
    await expect($(".ascii-mode")).toHaveAttribute("aria-pressed", "true");
    await expect(play()).toBeDisabled();
  });

  it("ends the rain when a new width renders the art afresh", async () => {
    const columns = () =>
      browser.execute(() =>
        document
          .querySelector<HTMLElement>(".ascii")
          ?.style.getPropertyValue("--columns"),
      );
    const { width, height } = await browser.getWindowSize();
    try {
      await openAscii();
      expect(await columns()).toBe("200");
      await rainMode().click();
      await expect(stage()).toHaveAttribute("data-raining");
      await browser.setWindowSize(900, height);
      await expect($(".rain")).not.toBeExisting();
      await expect(stage()).not.toHaveAttribute("data-raining");
      // The page resizing ends the rain before the art renders afresh.
      await browser.waitUntil(async () => (await columns()) !== "200", {
        timeoutMsg: "the art never rendered for the new width",
      });
      expect(ink(await art())).toBeGreaterThan(1000);
    } finally {
      await browser.setWindowSize(width, height);
    }
  });

  it("ends the rain when the page is resized to a new height", async () => {
    const { width, height } = await browser.getWindowSize();
    try {
      const finished = await openAscii();
      await rainMode().click();
      await expect(stage()).toHaveAttribute("data-raining");
      // The same width keeps the art as it is, so only the page changes.
      await browser.setWindowSize(width, height - 200);
      await settled(finished);
    } finally {
      await browser.setWindowSize(width, height);
    }
  });
});
