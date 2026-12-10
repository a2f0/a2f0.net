import { browser, expect } from "@wdio/globals";
import {
  asciiArtWindow,
  openAsciiArt,
  resumeWindow,
  siteState,
  useDesktop,
} from "../lib/desktop";

describe("Website artwork window", () => {
  useDesktop();

  it("puts the artwork controls in the window toolbar", async () => {
    await openAsciiArt();
    const toolbar = asciiArtWindow().$(
      "[role='toolbar'][aria-label='Toolbar']",
    );
    const button = (label: string) =>
      toolbar.$(`button[aria-label='${label}']`);
    const labels = await toolbar
      .$$("button")
      .map((button) => button.getAttribute("aria-label"));
    expect(labels).toEqual([
      "Play animation",
      "ASCII view",
      "SVG view",
      "Matrix rain view",
    ]);
    // The resume has no toolbar actions, so its window has no toolbar row.
    await expect(resumeWindow().$(".window-toolbar")).not.toBeExisting();

    // The static ASCII has nothing to play.
    await expect(button("Play animation")).toBeDisabled();
    await expect(button("ASCII view")).toHaveAttribute("aria-pressed", "true");
    await button("SVG view").click();
    await browser.waitUntil(async () => (await siteState()).view === "svg", {
      timeoutMsg: "the toolbar did not switch the artwork to the SVG",
    });
    await expect(button("SVG view")).toHaveAttribute("aria-pressed", "true");
    await expect(button("ASCII view")).toHaveAttribute("aria-pressed", "false");
    await expect(button("Play etching animation")).toBeEnabled();

    // The rain writes the ASCII as its mode opens, and the play button then
    // stops it.
    await button("Matrix rain view").click();
    await browser.waitUntil(async () => (await siteState()).raining, {
      timeoutMsg: "the toolbar did not start the rain",
    });
    expect(await siteState()).toMatchObject({ view: "ascii", mode: "rain" });
    await expect(button("Matrix rain view")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await button("Stop matrix rain animation").click();
    await browser.waitUntil(async () => !(await siteState()).raining, {
      timeoutMsg: "the toolbar did not stop the rain",
    });
    await expect(button("Play matrix rain animation")).toBeExisting();
  });

  it("offers each mode in the View menu, checked when chosen", async () => {
    await openAsciiArt();
    const view = asciiArtWindow().$("button=View");
    const item = (label: string) => asciiArtWindow().$(`button*=${label}`);
    await view.click();
    await expect(item("✓ ASCII View")).toBeExisting();
    for (const label of ["SVG View", "Matrix Rain View"]) {
      await expect(item(label)).toBeExisting();
      await expect(item(`✓ ${label}`)).not.toBeExisting();
    }
    await expect(item("Play animation")).toBeDisabled();
    await item("Matrix Rain View").click();
    await browser.waitUntil(async () => (await siteState()).mode === "rain", {
      timeoutMsg: "the View menu did not choose the rain",
    });
    await view.click();
    await expect(item("✓ Matrix Rain View")).toBeExisting();
    await expect(item("✓ ASCII View")).not.toBeExisting();
  });
});
