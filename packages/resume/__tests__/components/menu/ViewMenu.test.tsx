import { resumeConfiguration } from "@a2f0/shared/configuration";
import resume from "@a2f0/shared/resume.json";
import { configureStore } from "@reduxjs/toolkit";
import { fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DropdownMenuProvider } from "../../../components/menu/DropdownMenuContext";
import ViewMenu from "../../../components/menu/ViewMenu";
import resumeReducer from "../../../lib/resumeConfigSlice";

let currentPath = "/";

vi.mock("next/router", () => ({
  useRouter: () => ({ asPath: currentPath }),
}));

const renderViewMenu = () => {
  const store = configureStore({ reducer: { resume: resumeReducer } });
  const close = vi.fn();
  const utils = render(
    <Provider store={store}>
      <DropdownMenuProvider close={close}>
        <ViewMenu />
      </DropdownMenuProvider>
    </Provider>,
  );
  return { ...utils, store, close };
};

const checkMarkVisibility = (option: HTMLElement) => {
  const mark = option.querySelector('span[aria-hidden="true"]');
  if (!mark) {
    throw new Error("expected a checkmark span inside menu option");
  }
  return window.getComputedStyle(mark).visibility;
};

describe("ViewMenu", () => {
  beforeEach(() => {
    currentPath = "/";
  });

  it("switches between dark and light themes, updating press state, checkmark visibility, and closing", () => {
    const { store, close } = renderViewMenu();
    const darkOption = screen.getByRole("button", { name: "Dark Theme" });
    const lightOption = screen.getByRole("button", { name: "Light Theme" });

    expect(darkOption.id).toBe("darkThemeMenuOption");
    expect(lightOption.id).toBe("lightThemeMenuOption");
    expect(darkOption.getAttribute("aria-pressed")).toBe("true");
    expect(lightOption.getAttribute("aria-pressed")).toBe("false");
    expect(checkMarkVisibility(darkOption)).toBe("visible");
    expect(checkMarkVisibility(lightOption)).toBe("hidden");

    fireEvent.click(lightOption);
    expect(store.getState().resume).toMatchObject({
      foregroundColor: resumeConfiguration.lightForegroundColor,
      backgroundColor: resumeConfiguration.lightBackgroundColor,
      highlightColor: resumeConfiguration.lightHighlightColor,
    });
    expect(darkOption.getAttribute("aria-pressed")).toBe("false");
    expect(lightOption.getAttribute("aria-pressed")).toBe("true");
    expect(checkMarkVisibility(darkOption)).toBe("hidden");
    expect(checkMarkVisibility(lightOption)).toBe("visible");
    expect(close).toHaveBeenCalledTimes(1);

    fireEvent.click(darkOption);
    expect(store.getState().resume).toMatchObject({
      foregroundColor: resumeConfiguration.darkForegroundColor,
      backgroundColor: resumeConfiguration.darkBackgroundColor,
      highlightColor: resumeConfiguration.darkHighlightColor,
    });
    expect(darkOption.getAttribute("aria-pressed")).toBe("true");
    expect(lightOption.getAttribute("aria-pressed")).toBe("false");
    expect(checkMarkVisibility(darkOption)).toBe("visible");
    expect(checkMarkVisibility(lightOption)).toBe("hidden");
    expect(close).toHaveBeenCalledTimes(2);
  });

  it("updates scale and marks the active format route", () => {
    currentPath = "/pdf";
    const { store, close } = renderViewMenu();

    const realSize = screen.getByRole("button", { name: "Real Size" });
    expect(realSize.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(realSize);
    expect(store.getState().resume.scale).toBe(1);
    expect(realSize.getAttribute("aria-pressed")).toBe("true");
    expect(checkMarkVisibility(realSize)).toBe("visible");
    expect(close).toHaveBeenCalledTimes(1);

    const svgLink = screen.getByRole("link", { name: "SVG" });
    const pdfLink = screen.getByRole("link", { name: "PDF Preview" });
    const sourceLink = screen.getByRole("link", { name: "Source Code" });
    expect(svgLink.getAttribute("aria-current")).toBeNull();
    expect(pdfLink.getAttribute("aria-current")).toBe("page");
    expect(checkMarkVisibility(pdfLink)).toBe("visible");
    expect(checkMarkVisibility(svgLink)).toBe("hidden");
    expect(sourceLink.getAttribute("href")).toBe(resume.url);
    expect(sourceLink.getAttribute("target")).toBe("_blank");
    expect(sourceLink.getAttribute("rel")).toBe("noopener noreferrer");
    expect(checkMarkVisibility(sourceLink)).toBe("hidden");
  });
});
