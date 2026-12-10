import { axeViolations } from "@a2f0/testing/axe";
import { $, browser, expect } from "@wdio/globals";

const focused = () =>
  browser.execute(() => {
    const element = document.activeElement;
    return {
      label: element?.getAttribute("aria-label"),
      visible: element?.matches(":focus-visible") ?? false,
    };
  });

// Loads the page and waits for it to open on the ASCII.
const opened = async () => {
  await browser.url("/");
  await expect($(".stage")).toHaveAttribute("data-view", "ascii");
};

// Switches from the ASCII the page opens on to the SVG.
const openSvg = async () => {
  await opened();
  await $(".svg-mode").click();
  await expect($(".stage")).toHaveAttribute("data-view", "svg");
};

describe("Accessibility", () => {
  it("has no axe violations in the ASCII view", async () => {
    await opened();
    // The ASCII art is the logo drawn in characters.
    expect(await axeViolations({ logos: [".ascii"] })).toEqual([]);
  });

  it("has no axe violations in the SVG view", async () => {
    await openSvg();
    expect(await axeViolations()).toEqual([]);
  });

  it("reaches and operates the toolbar from the keyboard", async () => {
    await opened();
    // The static ASCII has nothing to play, so the keyboard skips play.
    await expect($(".play-toggle")).toBeDisabled();
    await browser.keys("Tab");
    expect(await focused()).toEqual({ label: "ASCII view", visible: true });
    await browser.keys("Tab");
    expect(await focused()).toEqual({ label: "SVG view", visible: true });

    await browser.keys("Enter");
    await expect($(".stage")).toHaveAttribute("data-view", "svg");
    await expect($(".svg-mode")).toHaveAttribute("aria-pressed", "true");
    await expect($(".ascii-mode")).toHaveAttribute("aria-pressed", "false");
    // The play button names the animation of the mode chosen.
    await expect($(".play-toggle")).toHaveAttribute(
      "aria-label",
      "Play etching animation",
    );
    await browser.keys("Tab");
    expect(await focused()).toEqual({
      label: "Matrix rain view",
      visible: true,
    });
    await browser.keys(" ");
    await expect($(".stage")).toHaveAttribute("data-view", "ascii");
    await expect($(".rain-mode")).toHaveAttribute("aria-pressed", "true");
    await expect($(".svg-mode")).toHaveAttribute("aria-pressed", "false");
    await expect($(".play-toggle")).toHaveAttribute(
      "aria-label",
      "Stop matrix rain animation",
    );
  });

  it("has no axe violations while etching", async () => {
    await openSvg();
    await $(".play-toggle").click();
    await expect($(".stage")).toHaveAttribute("data-etching");
    expect(await axeViolations()).toEqual([]);
  });

  it("has no axe violations while the code rain plays", async () => {
    await opened();
    await $(".rain-mode").click();
    await expect($(".stage")).toHaveAttribute("data-raining");
    expect(await axeViolations({ logos: [".ascii"] })).toEqual([]);
  });

  it("plays and stops the code rain from the keyboard", async () => {
    await opened();
    // ASCII, SVG, then the rain, which starts as its mode opens.
    await browser.keys(["Tab", "Tab", "Tab"]);
    await browser.keys("Enter");
    await expect($(".stage")).toHaveAttribute("data-raining");
    // Back past SVG and ASCII to play, which stops the rain.
    await browser.keys(["Shift", "Tab", "Tab", "Tab", "Shift"]);
    expect(await focused()).toEqual({
      label: "Stop matrix rain animation",
      visible: true,
    });
    await browser.keys("Enter");
    await expect($(".stage")).not.toHaveAttribute("data-raining");
    expect(await focused()).toEqual({
      label: "Play matrix rain animation",
      visible: true,
    });
    await browser.keys("Enter");
    await expect($(".stage")).toHaveAttribute("data-raining");
  });
});
