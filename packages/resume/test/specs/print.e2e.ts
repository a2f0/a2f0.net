import {
  expectLightResumePrinted,
  stubFramePrint,
} from "@a2f0/testing/printResumeProbe";

import waitForHydration from "../lib/hydration";
import SvgPage from "../pageobjects/svg.page";

describe("Print", () => {
  it("prints the resume PDF on white in the dark theme", async () => {
    await SvgPage.open();
    await waitForHydration("#svgContainer");
    await expect(SvgPage.darkThemeMenuOption).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await stubFramePrint();

    await SvgPage.fileMenuButton.click();
    await expect(SvgPage.printMenuOption).toBeDisplayed();
    await SvgPage.printMenuOption.click();
    await expect(SvgPage.fileMenuItems).not.toBeDisplayed();

    await expectLightResumePrinted();
  });
});
