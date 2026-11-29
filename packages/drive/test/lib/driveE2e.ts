import { browser, expect } from "@wdio/globals";

/** Attaches a synthetic file to the Drive file input and dispatches `change`. */
export const uploadTestFile = (
  name: string,
  content: string,
  type = "text/plain",
) =>
  browser.execute(
    (fileName: string, fileContent: string, fileType: string) => {
      const input =
        document.querySelector<HTMLInputElement>("input[type='file']");
      if (!input) throw new Error("Upload input missing");
      const transfer = new DataTransfer();
      transfer.items.add(new File([fileContent], fileName, { type: fileType }));
      input.files = transfer.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    },
    name,
    content,
    type,
  );

/**
 * Intercepts anchor clicks for `fileName` so tests can inspect the downloaded
 * blob text without relying on a machine-specific download directory.
 */
export const captureAnchorDownload = (fileName: string) =>
  browser.execute((expectedName: string) => {
    const original = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.download === expectedName) {
        void fetch(this.href)
          .then((response) => response.text())
          .then((text) =>
            document.body.setAttribute("data-test-download", text),
          );
      } else {
        original.call(this);
      }
    };
  }, fileName);

/** Asserts that no resource requests went to the production Tearleads API. */
export const expectNoProductionApiRequests = async () => {
  const requests = await browser.execute(() =>
    performance
      .getEntriesByType("resource")
      .map((entry) => entry.name)
      .filter((url) => url.startsWith("https://api.tearleads.com")),
  );
  expect(requests).toEqual([]);
};
