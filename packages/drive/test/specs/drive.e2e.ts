import { expectThemeColor } from "@a2f0/testing/themeColor";
import { $, browser, expect } from "@wdio/globals";
import {
  captureAnchorDownload,
  expectNoProductionApiRequests,
  uploadTestFile,
} from "../lib/driveE2e";

describe("Drive with the published Tearleads SDK", () => {
  it("keeps an invalid recovery phrase available for correction", async () => {
    await browser.url("/");
    await expect($("button=Use an existing identity")).toBeEnabled();
    await $("button=Use an existing identity").click();
    await $("#drive-recovery").setValue("an invalid recovery phrase");
    await $("button=Open my drive").click();
    await expect($(".drive-error")).toBeDisplayed();
    await expect($("#drive-recovery")).toHaveValue(
      "an invalid recovery phrase",
    );
    await expect($("#drive-recovery")).toBeEnabled();
    await $("button=Back").click();
  });
  it("starts normally when an earlier SDK's drive is in this browser", async () => {
    await browser.reloadSession();
    await browser.url("/");
    await browser.execute(async () => {
      // Where those builds kept the drive for https://api.tearleads.com.
      const name = "a2f0-drive-e77e3bd16af8073b2c1783d6";
      const root = await navigator.storage.getDirectory();
      const write = async (path: string[], file: string) => {
        let directory = root;
        for (const part of path)
          directory = await directory.getDirectoryHandle(part, {
            create: true,
          });
        const handle = await directory.getFileHandle(file, { create: true });
        const stream = await handle.createWritable();
        await stream.write("not readable by this version");
        await stream.close();
      };
      await write(["tearleads-sqlite", `${name}.db`, ".opaque"], "database");
      await write(["tearleads", `${name}-identity`], "profile.blob");
    });
    await browser.refresh();
    await expect($("button=Create a drive")).toBeEnabled();
    // Creating the new drive must not reach for the old one's files either.
    await $("button=Create a drive").click();
    await expect($("button=New folder")).toBeEnabled({ wait: 30000 });
    await expect($(".drive-error")).not.toBeExisting();
    await browser.reloadSession();
  });
  it("creates a local identity, folders, documents and files, then restores them after reload", async () => {
    await browser.url("/");
    await expect($("button=Create a drive")).toBeDisplayed();
    await $("button=Create a drive").click();
    await expect($("button=New folder")).toBeEnabled({ wait: 30000 });
    await $("button=New folder").click();
    await $("#drive-item-name").setValue("Field notes");
    await $("button=Create").click();
    await expect($("button=Field notes")).toBeDisplayed();
    await $("button=Field notes").click();
    await expect($(".drive-main-heading h1")).toHaveText("Field notes");
    await $("button=New note").click();
    await $("#drive-item-name").setValue("A first idea");
    await $("button=Create").click();
    await expect($("#drive-note-text")).toBeDisplayed();
    await $("#drive-note-text").setValue(
      "A first idea\nA real SDK document, saved locally.",
    );
    await $("button=Save note").click();
    await expect($(".drive-dialog-actions [role='status']")).toHaveText(
      "Saved on this device",
    );
    await $("button[aria-label='Close dialog']").click();
    await uploadTestFile("hello.txt", "hello from the first external SDK host");
    await expect($("button=hello.txt")).toBeDisplayed();
    await $("button=hello.txt").click();
    await expect($("button[aria-label='Download hello.txt']")).toBeDisplayed();
    await $("button[aria-label='Close dialog']").click();
    await $("button=Your identity").click();
    const fingerprint = await $(".drive-identity code").getText();
    await $("button[aria-label='Close dialog']").click();
    await browser.refresh();
    await expect($("button=Field notes")).toBeDisplayed({ wait: 30000 });
    await $("button=Field notes").click();
    await $("button=A first idea").click();
    await expect($("#drive-note-text")).toHaveValue(
      "A first idea\nA real SDK document, saved locally.",
    );
    await $("button[aria-label='Close dialog']").click();
    await $("button=hello.txt").click();
    await expect($("button[aria-label='Download hello.txt']")).toBeDisplayed();
    await captureAnchorDownload("hello.txt");
    await $("button[aria-label='Download hello.txt']").click();
    await expect($("body")).toHaveAttribute(
      "data-test-download",
      "hello from the first external SDK host",
    );
    await $("button[aria-label='Close dialog']").click();
    await $("button=Your identity").click();
    await expect($(".drive-identity code")).toHaveText(fingerprint);
    await $("button[aria-label='Close dialog']").click();
    await expectNoProductionApiRequests();
    expect(
      (await $(".drive-error[role='alert']").isExisting())
        ? await $(".drive-error[role='alert']").getText()
        : "",
    ).toBe("");
  });

  it("keeps a second tab from opening a competing identity host", async () => {
    if (!browser.isBidi)
      throw new Error("The tab-lock test requires a WebDriver BiDi session");
    const tab = await browser.newWindow(await browser.getUrl(), {
      type: "tab",
    });
    if (!("$" in tab))
      throw new Error("The BiDi session did not return a browsing context");
    try {
      await expect(tab.$(".drive-error[role='alert']")).toHaveText(
        expect.stringContaining("already open in another tab"),
      );
    } finally {
      await tab.closeWindow();
    }
    await expect($("button=New note")).toBeEnabled();
  });

  it("searches the current folder and fits a phone viewport", async () => {
    await $("input[type='search']").setValue("HELLO");
    await expect($("button=hello.txt")).toBeDisplayed();
    await expect($("button=A first idea")).not.toBeExisting();
    await $("input[type='search']").setValue("no such file");
    await expect($(".drive-empty h2")).toHaveText("Nothing by that name.");
    await $("input[type='search']").clearValue();
    await browser.setWindowSize(390, 844);
    await expect($("button=Upload files")).toBeDisplayed();
    expect(
      await browser.execute(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    // The narrowest phones still fit the brand beside the header's controls.
    await browser.setViewport({ width: 320, height: 640 });
    await expect(
      $("button[aria-label='Switch to Paper theme']"),
    ).toBeDisplayed();
    expect(
      await browser.execute(() => {
        const brand = document.querySelector(".drive-brand-by");
        const controls = document.querySelector(".drive-sidebar-bottom");
        return (
          !!brand &&
          !!controls &&
          brand.getBoundingClientRect().right <=
            controls.getBoundingClientRect().left
        );
      }),
    ).toBe(true);
    await browser.setViewport({ width: 1440, height: 900 });
    await browser.setWindowSize(1440, 900);
  });

  it("renames a drive from All drives", async () => {
    await $("button[aria-label='All drives']").click();
    await $("button[aria-label='Rename My drive']").click();
    await $("#drive-item-name").setValue("Personal files");
    await $("button=Rename").click();
    await expect($(".drive-table .drive-file-name")).toHaveText(
      "Personal files",
    );
  });

  it("shows connection errors inside the active dialog", async () => {
    await browser.execute(() => {
      const original = window.fetch.bind(window);
      window.fetch = Object.assign(
        async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = input instanceof Request ? input.url : String(input);
          if (url.startsWith("https://api.tearleads.com"))
            throw new Error("Simulated connection failure");
          return original(input, init);
        },
        window.fetch,
      );
    });
    await $("button=Your identity").click();
    // A new account needs an agreement to the terms before it can connect.
    await expect($("button=Connect to Tearleads")).toBeDisabled();
    await $(".drive-agreement input").click();
    await $("button=Connect to Tearleads").click();
    await expect($(".drive-dialog .drive-error")).toBeDisplayed();
    await $(".drive-dialog button[aria-label='Dismiss message']").click();
    await expect($(".drive-dialog .drive-error")).not.toBeExisting();
    await $("button[aria-label='Close dialog']").click();
    await browser.refresh();
  });

  it("switches between the website's Graphite and Paper themes and keeps the choice", async () => {
    const background = () =>
      browser.execute(() => {
        const app = document.querySelector(".drive-app");
        return app && getComputedStyle(app).backgroundColor;
      });
    await expect($(".drive-app")).toBeDisplayed();
    await expect($("html")).toHaveAttribute("data-theme", "graphite");
    expect(await background()).toBe("rgb(22, 22, 22)");
    // The browser's chrome follows the theme through one theme-color tag.
    await expectThemeColor("#161616");
    await $("button[aria-label='Switch to Paper theme']").click();
    await expect($("html")).toHaveAttribute("data-theme", "paper");
    expect(await background()).toBe("rgb(250, 250, 250)");
    await expectThemeColor("#fafafa");
    await browser.refresh();
    await expect($("html")).toHaveAttribute("data-theme", "paper");
    await expectThemeColor("#fafafa");
    await $("button[aria-label='Switch to Graphite theme']").click();
    await expect($("html")).toHaveAttribute("data-theme", "graphite");
    await expectThemeColor("#161616");
  });
});
