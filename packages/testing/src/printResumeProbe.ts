import { browser, expect } from "@wdio/globals";

// The print frame's print would open the browser's print dialog. Record the
// PDF it was asked to print instead.

/**
 * Intercepts `HTMLIFrameElement.prototype.contentWindow` for `#resumePrintFrame`
 * so printing records the frame's blob URL on `documentElement.dataset.printed`.
 */
export const stubFramePrint = () =>
  browser.execute(() => {
    const contentWindow = Object.getOwnPropertyDescriptor(
      HTMLIFrameElement.prototype,
      "contentWindow",
    );
    Object.defineProperty(HTMLIFrameElement.prototype, "contentWindow", {
      configurable: true,
      get(this: HTMLIFrameElement) {
        if (this.id !== "resumePrintFrame") {
          return contentWindow?.get?.call(this);
        }
        return {
          print: () => {
            document.documentElement.dataset.printed = this.src;
          },
        };
      },
    });
  });

const printedPdf = () =>
  browser.execute(async () => {
    const src = document.documentElement.dataset.printed;
    if (!src) return null;
    const pdf = await (await fetch(src)).text();
    return {
      header: pdf.slice(0, 5),
      pages: pdf.match(/\/Type \/Page\b/g)?.length ?? 0,
      firstFill: pdf.split("\n").find((line) => / g$/.test(line)),
    };
  });

/**
 * Waits for the stubbed print frame to print and verifies it produced the
 * single-page light-theme resume PDF.
 */
export const expectLightResumePrinted = async () => {
  await browser.waitUntil(async () => (await printedPdf()) !== null, {
    timeoutMsg: "the print frame did not print",
  });
  expect(await printedPdf()).toEqual({
    header: "%PDF-",
    pages: 1,
    // The panels paint first, in the light theme's white.
    firstFill: "1. g",
  });
};
