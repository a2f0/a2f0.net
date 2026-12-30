import { $, browser, expect } from "@wdio/globals";
import {
  stubGraphicsAcceleration,
  useDesktop,
  waitForResume,
  waitForResumeFit,
} from "../lib/desktop";

const canvas = () => $("dialog.screensaver-overlay canvas");
const START = ".desktop-taskbar button[aria-label='Menu']";

// The viewport center of the first element matching `selector`, or of the
// first whose text is `text` when given.
const centerOf = (selector: string, text: string | null = null) =>
  browser.execute(
    (selector, text) => {
      const element = [...document.querySelectorAll(selector)].find(
        (candidate) => text === null || candidate.textContent?.trim() === text,
      );
      if (!element) throw new Error(`Missing ${selector} ${text ?? ""}`);
      const bounds = element.getBoundingClientRect();
      return {
        x: Math.round(bounds.x + bounds.width / 2),
        y: Math.round(bounds.y + bounds.height / 2),
      };
    },
    selector,
    text,
  );

const openDesktopMenu = () =>
  browser
    .action("pointer")
    .move({ x: 40, y: 760 })
    .down({ button: 2 })
    .up({ button: 2 })
    .perform();

async function startFromDesktop() {
  await openDesktopMenu();
  await $(".menu").$("button=Start Screensaver").click();
  await expect(canvas()).toBeDisplayed();
  await expect($(".menu")).not.toBeExisting();
}

const screensaverPixels = () =>
  browser.execute(() => {
    const element = document.querySelector<HTMLCanvasElement>(
      "dialog.screensaver-overlay canvas",
    );
    if (!element) throw new Error("Missing screensaver canvas");
    const context = element.getContext("2d");
    if (!context) throw new Error("Missing screensaver context");
    const { data } = context.getImageData(0, 0, element.width, element.height);
    let lit = 0;
    let colored = 0;
    let checksum = 0;
    for (let index = 0; index < data.length; index += 4) {
      if (data[index] > 0) lit += 1;
      if (data[index] !== data[index + 1] || data[index] !== data[index + 2]) {
        colored += 1;
      }
      checksum = (checksum + data[index] * (index + 1)) % 2147483647;
    }
    const bounds = element.getBoundingClientRect();
    const overlay = element.closest("dialog.screensaver-overlay");
    const covers = [
      [1, 1],
      [innerWidth - 2, innerHeight - 2],
      [Math.floor(innerWidth / 2), Math.floor(innerHeight / 2)],
    ].every(([x, y]) => document.elementFromPoint(x, y) === overlay);
    return {
      lit,
      colored,
      checksum,
      covers,
      cursor: getComputedStyle(element).cursor,
      width: bounds.width,
      height: bounds.height,
      viewport: { width: innerWidth, height: innerHeight },
    };
  });

const windowFrames = () =>
  browser.execute(() =>
    [
      ...document.querySelectorAll<HTMLElement>(
        ".desktop-surface section.window",
      ),
    ].map((frame) => ({
      id: frame.id,
      title: frame.getAttribute("aria-label"),
      style: frame.getAttribute("style"),
    })),
  );

describe("desktop screensavers", () => {
  useDesktop();

  it("starts from the desktop, paints animated grayscale, and preserves windows", async () => {
    await expect(canvas()).not.toBeExisting();
    await waitForResumeFit();
    const before = await windowFrames();
    await startFromDesktop();
    await expect($("canvas.laser-screensaver")).toBeDisplayed();
    const first = await screensaverPixels();
    expect(first.lit).toBeGreaterThan(0);
    expect(first.colored).toBe(0);
    expect(first.covers).toBe(true);
    expect(first.cursor).toBe("none");
    expect(first.width).toBe(first.viewport.width);
    expect(first.height).toBe(first.viewport.height);
    await browser.waitUntil(
      async () => (await screensaverPixels()).checksum !== first.checksum,
      { timeoutMsg: "the laser trails did not animate" },
    );
    // Escape is also the immediate way out during the initial input grace period.
    await browser.keys("Escape");
    await expect(canvas()).not.toBeExisting();
    expect(await windowFrames()).toEqual(before);
  });

  it("is keyboard reachable from Start and leaves the desktop usable", async () => {
    const start = $(".desktop-taskbar button[aria-label='Menu']");
    await start.click();
    await browser.keys(["End", "Enter"]);
    await expect(canvas()).toBeDisplayed();
    await browser.keys("Escape");
    await expect(canvas()).not.toBeExisting();
    await start.click();
    await $(".menu").$("button=Display Properties").click();
    await expect($(".display-properties-window")).toBeDisplayed();
  });

  it("ignores launch motion, resizes, then dismisses without clicking through", async () => {
    // The screensaver ignores motion only for the 2 s grace period after its
    // launch. Launch it and move in one action sequence, so that WebDriver
    // round trips on a slow runner cannot push the motion past that period,
    // then wait the period out, so that the resize and the click always come
    // after it.
    const resized = { width: 1280, height: 800 };
    const before = await centerOf(START);
    const height = await browser.execute(() => innerHeight);
    // The taskbar keeps to the bottom, so the resize moves Start up by the
    // height it takes away. Rest the pointer there during the grace period:
    // a move after it would dismiss the screensaver, and the click that
    // followed would then be valid input for Start.
    const start = { x: before.x, y: before.y - (height - resized.height) };
    await browser
      .action("pointer")
      .move({ x: 40, y: 760 })
      .down({ button: 2 })
      .up({ button: 2 })
      .perform();
    await $(".menu").$("button=Start Screensaver").waitForDisplayed();
    const launch = await centerOf(".menu button", "Start Screensaver");
    await browser
      .action("pointer")
      .move({ origin: "viewport", ...launch })
      .down()
      .up()
      .pause(300)
      .move({ origin: "viewport", x: launch.x + 20, y: launch.y - 10 })
      .pause(100)
      .move({ origin: "viewport", ...start })
      .perform();
    await expect(canvas()).toBeDisplayed();
    await expect($(".menu")).not.toBeExisting();
    await browser.pause(2100);
    await browser.setViewport(resized);
    await browser.waitUntil(async () => {
      const pixels = await screensaverPixels();
      return (
        pixels.width === pixels.viewport.width &&
        pixels.height === pixels.viewport.height
      );
    });
    expect(await centerOf(START)).toEqual(start);
    await browser.action("pointer").down().up().perform();
    await expect(canvas()).not.toBeExisting();
    await expect($(".menu")).not.toBeExisting();
    await expect(
      $(".desktop-taskbar button[aria-label='Menu']"),
    ).toHaveAttribute("aria-expanded", "false");
  });

  it("loops the Matrix Rain choice in grayscale", async () => {
    await $(".desktop-taskbar button[aria-label='Menu']").click();
    await $(".menu").$("button=Display Properties").click();
    const rain = $(".display-properties-window").$("label=Matrix Rain");
    await rain.scrollIntoView();
    await rain.click();
    expect(await rain.$("input").isSelected()).toBe(true);
    expect(
      await browser.execute(() => localStorage.getItem("website.screensaver")),
    ).toBe("matrix-rain");

    await startFromDesktop();
    await expect($("canvas.matrix-rain-screensaver")).toBeDisplayed();
    await expect($("canvas.laser-screensaver")).not.toBeExisting();
    const first = await screensaverPixels();
    expect(first.lit).toBeGreaterThan(0);
    expect(first.colored).toBe(0);
    expect(first.covers).toBe(true);
    // Still falling after the demo's own rain, which lasts eight seconds,
    // would have ended.
    await browser.pause(9000);
    const later = await screensaverPixels();
    expect(later.lit).toBeGreaterThan(0);
    expect(later.colored).toBe(0);
    await browser.waitUntil(
      async () => (await screensaverPixels()).checksum !== later.checksum,
      { timeoutMsg: "the rain stopped falling" },
    );
    await browser.keys("Escape");
    await expect(canvas()).not.toBeExisting();
  });

  it("persists the Galaxy choice and starts it from both desktop and taskbar", async () => {
    const start = () => $(".desktop-taskbar button[aria-label='Menu']");
    await start().click();
    await $(".menu").$("button=Display Properties").click();
    const galaxy = $(".display-properties-window").$("label=Galaxy");
    await galaxy.scrollIntoView();
    await galaxy.click();
    expect(await galaxy.$("input").isSelected()).toBe(true);
    expect(
      await browser.execute(() => localStorage.getItem("website.screensaver")),
    ).toBe("galaxy");

    await browser.refresh();
    await waitForResume();
    await startFromDesktop();
    await expect($("canvas.galaxy-screensaver")).toBeDisplayed();
    await expect($("canvas.laser-screensaver")).not.toBeExisting();
    const first = await screensaverPixels();
    expect(first.lit).toBeGreaterThan(0);
    expect(first.colored).toBe(0);
    expect(first.covers).toBe(true);
    await browser.waitUntil(
      async () => (await screensaverPixels()).checksum !== first.checksum,
      { timeoutMsg: "the galaxy did not animate" },
    );
    await browser.keys("Escape");
    await expect(canvas()).not.toBeExisting();

    await start().click();
    await $(".menu").$("button=Start Screensaver").click();
    await expect($("canvas.galaxy-screensaver")).toBeDisplayed();
    await browser.keys("Escape");
    await expect(canvas()).not.toBeExisting();
    await start().click();
    await $(".menu").$("button=Display Properties").click();
    expect(
      await $(".display-properties-window")
        .$("label=Galaxy")
        .$("input")
        .isSelected(),
    ).toBe(true);
    await $(".display-properties-window").$("label=Lasers").click();
    await start().click();
    await $(".menu").$("button=Start Screensaver").click();
    await expect($("canvas.laser-screensaver")).toBeDisplayed();
    await expect($("canvas.galaxy-screensaver")).not.toBeExisting();
    await browser.keys("Escape");
    await expect(canvas()).not.toBeExisting();
  });
});

describe("desktop without graphics acceleration", () => {
  useDesktop();
  // Added after the desktop's own answer, so this one wins.
  before(() => stubGraphicsAcceleration(false));

  it("offers no screensaver in either menu or Display Properties", async () => {
    await openDesktopMenu();
    await expect($(".menu").$("button=Display Properties")).toBeDisplayed();
    await expect($(".menu").$("button=Start Screensaver")).not.toBeExisting();
    await browser.keys("Escape");
    await expect($(".menu")).not.toBeExisting();

    await $(START).click();
    await expect($(".menu").$("button=Start Screensaver")).not.toBeExisting();
    await $(".menu").$("button=Display Properties").click();
    const reset = $(".display-properties-window .display-properties-reset");
    await expect(reset).toBeDisplayed();
    await expect($(".display-properties-screensaver")).not.toBeExisting();
  });

  it("fits Display Properties to the settings that are left", async () => {
    await browser.setViewport({ width: 1440, height: 960 });
    await $(START).click();
    await $(".menu").$("button=Display Properties").click();
    const layout = () =>
      browser.execute(() => {
        const app = document.querySelector(".display-properties-window");
        const pane = app?.closest<HTMLElement>(".window-body-content-scroll");
        const frame = app?.closest<HTMLElement>("section.window");
        if (!app || !pane || !frame?.style.height) return null;
        return {
          overflow: pane.scrollHeight - pane.clientHeight,
          spare: pane.clientHeight - app.getBoundingClientRect().height,
        };
      });
    await browser.waitUntil(async () => (await layout()) !== null, {
      timeoutMsg: "Display Properties did not fit its content",
    });
    const fit = await layout();
    console.log(`without a screensaver: ${JSON.stringify(fit)}`);
    expect(fit?.overflow).toBe(0);
    expect(fit?.spare).toBeLessThan(40);
  });
});

describe("desktop with reduced motion", () => {
  useDesktop();

  // Changes the system's setting under the open page, as a visitor would.
  const setReducedMotion = (reduced: boolean) =>
    browser.sendCommand("Emulation.setEmulatedMedia", {
      features: [
        {
          name: "prefers-reduced-motion",
          value: reduced ? "reduce" : "no-preference",
        },
      ],
    });
  afterEach(() => setReducedMotion(false));

  it("withdraws the screensaver and offers it again without a reload", async () => {
    const choices = () => $(".display-properties-screensaver");
    const startItem = () => $(".menu").$("button=Start Screensaver");
    await $(START).click();
    await $(".menu").$("button=Display Properties").click();
    await expect(choices()).toBeExisting();
    const windows = (await windowFrames()).map(({ id }) => id);

    await setReducedMotion(true);
    await expect(choices()).not.toBeExisting();
    await openDesktopMenu();
    await expect($(".menu").$("button=Display Properties")).toBeDisplayed();
    await expect(startItem()).not.toBeExisting();
    await browser.keys("Escape");
    await $(START).click();
    await expect($(".menu").$("button=Display Properties")).toBeDisplayed();
    await expect(startItem()).not.toBeExisting();
    await browser.keys("Escape");

    await setReducedMotion(false);
    await expect(choices()).toBeExisting();
    expect((await windowFrames()).map(({ id }) => id)).toEqual(windows);
    await startFromDesktop();
    await browser.keys("Escape");
    await expect(canvas()).not.toBeExisting();
  });
});
