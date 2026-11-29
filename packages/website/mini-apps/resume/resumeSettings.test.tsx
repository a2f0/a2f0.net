import { expect, test } from "bun:test";
import { ThemeProvider, ThemeSwitch } from "@tearleads/windowing";
import { act } from "react";
import { createRoot } from "react-dom/client";

import { WEBSITE_THEMES } from "../../components/themes";
import { clearThemeStorage, registerHappyDom } from "../../test/lib/happyDom";
import { useResumeSettings } from "./resumeSettings";
import { DARK, LIGHT } from "./useResumeMenus";

registerHappyDom();

function Page({
  capture,
}: {
  capture: (settings: ReturnType<typeof useResumeSettings>) => void;
}) {
  capture(useResumeSettings());
  return null;
}

test("the resume follows the desktop and retains each scheme's page choice and scale", async () => {
  let settings: ReturnType<typeof useResumeSettings> | undefined;
  const current = () => {
    if (!settings) throw new Error("The page did not mount");
    return settings;
  };
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const render = (pageKey: string) =>
    act(() =>
      root.render(
        <ThemeProvider
          themes={WEBSITE_THEMES}
          defaultTheme="graphite"
          storageKey="resume-test.theme"
        >
          <Page
            key={pageKey}
            capture={(value) => {
              settings = value;
            }}
          />
          <ThemeSwitch />
        </ThemeProvider>,
      ),
    );
  const switchTheme = () =>
    act(() => container.querySelector("button")?.click());
  try {
    await render("windowed");
    expect(current().colors).toEqual(DARK);
    expect(current().scale).toBe(1);
    await switchTheme();
    expect(current().colors).toEqual(LIGHT);
    await act(() => {
      current().setColors(DARK);
      current().setScale(1.5);
    });
    await switchTheme();
    expect(current().colors).toEqual(DARK);
    expect(current().scale).toBe(1.5);
    await act(() => current().setColors(LIGHT));
    await switchTheme();
    expect(current().colors).toEqual(DARK);
    await switchTheme();
    expect(current().colors).toEqual(LIGHT);
    await render("routed");
    expect(current().colors).toEqual(LIGHT);
    expect(current().scale).toBe(1.5);
  } finally {
    await act(() => root.unmount());
    container.remove();
    clearThemeStorage("resume-test.theme");
  }
});
