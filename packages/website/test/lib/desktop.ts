import { $, browser, expect } from "@wdio/globals";

// The selectors, probes, and setup more than one desktop spec uses.

export const resumeWindow = () => $("section.window:has(.resume-window)");
export const asciiArtWindow = () => $("section.window:has(.ascii-art-window)");
export const skylineWindow = () => $("section.window:has(.skyline-window)");
export const dnbmWindow = () => $("section.window:has(.dnbm-window)");
export const playerWindow = () => $("section.window:has(.dnbm-player-window)");

// A window's title is its app's, or names what the app shows before it, as the
// dnbm windows name their song: "Undertow — dnbm".
const appTitle = (title: string | null | undefined) =>
  title?.split(" — ").at(-1);
export const titleOf = (app: string) => new RegExp(`^(.+ — )?${app}$`);

// A taskbar button carries its window's title. A CSS selector, unlike a text
// selector, finds no match without searching the artwork's shadow root.
export const taskbar = (app: string) =>
  $(
    `.desktop-taskbar-button[title="${app}"], .desktop-taskbar-button[title$=" — ${app}"]`,
  );

// Waits for the page's root element to carry an attribute's value. With
// shadow roots on the page, WebdriverIO's shadow-piercing `$` searches below
// the root element unless a custom element is mounted, so `$("html")` finds
// nothing on the desktop the page opens with; read the root directly.
export const waitForRootAttribute = (
  name: string,
  value: string,
  timeoutMsg = `the page's root ${name} did not become ${value}`,
) =>
  browser.waitUntil(
    async () =>
      (await browser.execute(
        (attribute) => document.documentElement.getAttribute(attribute),
        name,
      )) === value,
    { timeoutMsg },
  );

// A scrollbar changes the measured body width, replacing the SVG during
// layout. Query the current node each time instead of retaining a detached one.
export const waitForResume = () =>
  browser.waitUntil(
    () =>
      browser.execute(() => {
        const svg = document.querySelector(".resume-window svg");
        if (!(svg instanceof SVGElement)) return false;
        const { width, height } = svg.getBoundingClientRect();
        return (
          width > 0 &&
          height > 0 &&
          svg.querySelector("text") !== null &&
          svg.checkVisibility({
            contentVisibilityAuto: true,
            opacityProperty: true,
            visibilityProperty: true,
          })
        );
      }),
    { timeoutMsg: "the current resume SVG did not render visibly" },
  );

export const backgroundOf = (selector: string) =>
  browser.execute((target) => {
    const frame = document.querySelector(target);
    if (!frame) throw new Error(`Missing ${target}`);
    return getComputedStyle(frame).backgroundColor;
  }, selector);

// The colors the resume draws its text in, which follow its theme.
export const resumeTextFills = () =>
  browser.execute(() => [
    ...new Set(
      Array.from(document.querySelectorAll(".resume-window svg text"), (text) =>
        text.getAttribute("fill"),
      ),
    ),
  ]);

// The resume opens fitted once its page renders: at the 900px desktop the
// window fills the surface's height.
export const waitForResumeFit = () =>
  browser.waitUntil(
    () =>
      browser.execute(() => {
        const frame = document.querySelector<HTMLElement>(
          "section.window:has(.resume-window)",
        );
        return frame?.parentElement?.clientHeight === frame?.offsetHeight;
      }),
    { timeoutMsg: "the resume window did not fit to its page" },
  );

export const siteState = () =>
  browser.execute(() => {
    const root = document.querySelector(".ascii-art-window")?.shadowRoot;
    const chosen = root?.querySelector(".mode[aria-pressed='true']");
    return {
      view: root?.querySelector(".stage")?.getAttribute("data-view"),
      mode: ["ascii", "svg", "rain"].find((mode) =>
        chosen?.classList.contains(`${mode}-mode`),
      ),
      raining: root?.querySelector(".stage")?.hasAttribute("data-raining"),
      ascii: root?.querySelector(".ascii")?.textContent,
    };
  });

// The skyline viewer's region and the viewer the package renders in its shadow
// root, in this page rather than in a frame.
export const skylineApp = () =>
  browser.execute(() => {
    const region = document.querySelector<HTMLElement>(
      ".skyline-window [role=region]",
    );
    const root = region?.shadowRoot;
    return {
      frames: document.querySelectorAll(".skyline-window iframe").length,
      title: region?.getAttribute("aria-label"),
      busy: region?.hasAttribute("aria-busy"),
      viewer: root && {
        canvas: root.querySelector("canvas#building") !== null,
        controlsOpen:
          root.querySelector("#menu-toggle")?.getAttribute("aria-expanded") ===
          "true",
        loading: root.querySelector<HTMLElement>("#loading")?.checkVisibility(),
      },
    };
  });

// The viewer is ready once its 3D skyline draws its first frame: the region
// drops aria-busy. The scene's code, models, and WebGL take a while in CI.
export const waitForSkyline = () =>
  browser.waitUntil(
    async () => {
      const { busy, viewer } = await skylineApp();
      return busy === false && viewer?.canvas === true;
    },
    {
      timeout: 30000,
      timeoutMsg: "the skyline viewer did not draw its 3D skyline",
    },
  );

// The dnbm sequencer's region and the app the package renders in its shadow
// root, in this page rather than in a frame.
export const dnbmApp = () =>
  browser.execute(() => {
    const region = document.querySelector<HTMLElement>(
      ".dnbm-window [role=region]",
    );
    const root = region?.shadowRoot;
    const wordmark = root?.querySelector(".brand");
    return {
      frames: document.querySelectorAll(".dnbm-window iframe").length,
      title: region?.getAttribute("aria-label"),
      width: region?.clientWidth ?? 0,
      app: root && {
        embedded: root.querySelector(".frame")?.hasAttribute("data-embed"),
        wordmark: wordmark && getComputedStyle(wordmark).display,
        // The window's menus and toolbar take the place of these buttons.
        ownActions: root.querySelector(".topbar .play, .files button") !== null,
        steps: root.querySelectorAll(".cell").length > 0,
      },
    };
  });

// The dnbm player's region and the player in its shadow root.
export const playerApp = () =>
  browser.execute(() => {
    const region = document.querySelector<HTMLElement>(
      ".dnbm-player-window [role=region]",
    );
    const root = region?.shadowRoot;
    const wordmark = root?.querySelector(".bar");
    return {
      frames: document.querySelectorAll(".dnbm-player-window iframe").length,
      title: region?.getAttribute("aria-label"),
      width: region?.clientWidth ?? 0,
      app: root && {
        embedded: root.querySelector(".frame")?.hasAttribute("data-embed"),
        wordmark: wordmark && getComputedStyle(wordmark).display,
        // The window's toolbar and View menu take the place of these buttons.
        ownActions: root.querySelector(".controls button") !== null,
        tracks: root.querySelectorAll(".track").length,
      },
    };
  });

export const dnbmRegion = () => $(".dnbm-window [role=region]");
export const playerRegion = () => $(".dnbm-player-window [role=region]");

// Opens an app from the taskbar's start menu, by its menu label, or raises its
// open window. The desktop opens only the skyline and the resume on load.
export const openFromStartMenu = async (label: string) => {
  const start = $(".desktop-taskbar button[aria-label='Menu']");
  await start.click();
  await $(".menu").$(`button=${label}`).click();
  await expect($(".menu")).not.toBeExisting();
  await expect(start).toHaveAttribute("aria-expanded", "false");
};

// dnbm and the dnbm player start hidden from the start menu. Turns the given
// apps on as a change in another tab does: a saved choice and the storage
// event that announces it, so the open desktop keeps its windows.
export const showInStartMenu = (...ids: string[]) =>
  browser.execute((ids) => {
    for (const id of ids) {
      const key = `website.startMenu.${id}`;
      localStorage.setItem(key, "true");
      window.dispatchEvent(
        new StorageEvent("storage", {
          key,
          newValue: "true",
          storageArea: localStorage,
        }),
      );
    }
  }, ids);

// Opens the artwork and waits for its demo to mount inside its shadow root.
export const openAsciiArt = async () => {
  await openFromStartMenu("Demo");
  await browser.waitUntil(async () => (await siteState()).view === "ascii", {
    timeoutMsg: "the demo did not mount inside its shadow root",
  });
};

// Opens the sequencer and then the player, which starts in front, and waits
// for both to load.
export const openDnbmApps = async () => {
  await showInStartMenu("dnbm", "dnbm-player");
  await openFromStartMenu("dnbm");
  await openFromStartMenu("dnbm player");
  await browser.waitUntil(
    async () =>
      (await dnbmApp()).app?.steps === true &&
      ((await playerApp()).app?.tracks ?? 0) > 0,
    { timeoutMsg: "the dnbm sequencer and player did not load" },
  );
};

// Presses the first element matching `target` inside a dnbm app where it
// shows in front of the other windows: a grid cell, say, or a knob.
export const pressInApp = async (selector: string, target: string) => {
  const { x, y } = await browser.execute(
    (regionSelector, targetSelector) => {
      const region = document.querySelector(regionSelector);
      const root = region?.shadowRoot;
      if (!region || !root) throw new Error(`Missing ${regionSelector}`);
      for (const element of root.querySelectorAll(targetSelector)) {
        const { left, top, width, height } = element.getBoundingClientRect();
        const x = Math.round(left + width / 2);
        const y = Math.round(top + height / 2);
        if (
          document.elementFromPoint(x, y) === region &&
          root.elementFromPoint(x, y)?.closest(targetSelector) === element
        )
          return { x, y };
      }
      throw new Error(`No ${targetSelector} shows in ${regionSelector}`);
    },
    selector,
    target,
  );
  await browser
    .action("pointer")
    .move({ origin: "viewport", x, y })
    .down()
    .up()
    .perform();
};

// The sequencer's and the player's actions in their windows' toolbars, by label.
export const dnbmAction = (label: string) =>
  dnbmWindow().$(`.window-toolbar button[aria-label='${label}']`);
export const playerAction = (label: string) =>
  playerWindow().$(`.window-toolbar button[aria-label='${label}']`);

// Stubs the File System Access pickers so tests can assert they open inside a
// user-activated press and then abort cleanly.
export const stubDnbmFilePickers = async () => {
  await browser.execute(() => {
    const opened: [string, boolean][] = [];
    const picker = (name: string) => async () => {
      opened.push([name, navigator.userActivation.isActive]);
      throw new DOMException("The user aborted a request.", "AbortError");
    };
    Object.assign(window, {
      dnbmPickers: opened,
      showOpenFilePicker: picker("open"),
      showSaveFilePicker: picker("save"),
    });
  });
  return () =>
    browser.execute(
      () =>
        (window as unknown as { dnbmPickers: [string, boolean][] }).dnbmPickers,
    );
};

// The app of the window foremost on the desktop.
export const frontWindowApp = async () =>
  appTitle(
    await browser.execute(() => {
      const windows = [
        ...document.querySelectorAll<HTMLElement>(
          ".desktop-surface section.window",
        ),
      ];
      const front = windows.reduce((top, candidate) =>
        Number(candidate.style.zIndex) > Number(top.style.zIndex)
          ? candidate
          : top,
      );
      return front.querySelector(".window-titlebar-title")?.textContent;
    }),
  );

/**
 * Answers the page's check for graphics acceleration from the next load on, so
 * the screensaver is offered, or not, whatever machine runs the browser. Only
 * that check asks WebGL to refuse slow rendering; Skyline's scene still draws.
 */
export const stubGraphicsAcceleration = (accelerated: boolean) =>
  browser.addInitScript((accelerated: boolean) => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      options?: WebGLContextAttributes,
    ) {
      if (!options?.failIfMajorPerformanceCaveat) {
        return getContext.call(this, type, options);
      }
      return accelerated
        ? { getExtension: () => null, getParameter: () => "Test GPU" }
        : null;
    } as typeof getContext;
  }, accelerated);

// Every desktop spec starts each test from a loaded windowed desktop, with
// the windows it opens on load, the skyline and the resume, and the resume
// drawn, on a computer that can run the screensaver.
export const useDesktop = () => {
  before(() => stubGraphicsAcceleration(true));

  beforeEach(async () => {
    await browser.setViewport({ width: 1440, height: 900 });
    await browser.url("/");
    await waitForResume();
  });

  // The sequencer autosaves its song in this origin's storage, the layout and
  // theme switches, Display Properties, and the system tray their choices, and
  // the desktop its icon layout (in the private file system). Start each test
  // from the example song on the windowed desktop in the default theme and
  // wallpaper with every tray app on and the icons in their grid, even after a
  // test that changed them failed.
  afterEach(() =>
    browser.execute(async () => {
      localStorage.removeItem("dnbm:song");
      localStorage.removeItem("dnbm:saved");
      localStorage.removeItem("website.navigationMode");
      localStorage.removeItem("website.launcherPlacement");
      localStorage.removeItem("website.theme");
      localStorage.removeItem("website.wallpaper");
      localStorage.removeItem("website.screensaver");
      localStorage.removeItem("website.systemTray");
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith("website.startMenu.")) localStorage.removeItem(key);
      }
      const root = await navigator.storage.getDirectory();
      // A test that never moved an icon leaves no directory to remove.
      await root
        .removeEntry("website", { recursive: true })
        .catch(() => undefined);
    }),
  );
};
