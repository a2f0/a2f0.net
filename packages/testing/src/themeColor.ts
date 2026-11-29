import { browser } from "@wdio/globals";

/**
 * Waits until the page has one `meta[name="theme-color"]` tag set to `color`,
 * ensuring the browser cannot pick a stale tag after a theme switch.
 */
export const expectThemeColor = (color: string) =>
  browser.waitUntil(
    async () => {
      const colors = await browser.execute(() =>
        [...document.querySelectorAll('meta[name="theme-color"]')].map((tag) =>
          tag.getAttribute("content"),
        ),
      );
      return JSON.stringify(colors) === JSON.stringify([color]);
    },
    { timeoutMsg: `the theme color did not become ${color}` },
  );
