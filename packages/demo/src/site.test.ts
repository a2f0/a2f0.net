import { readFile } from "node:fs/promises";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  type Mock,
  spyOn,
  test,
} from "bun:test";

import { AsciiDisplay } from "./ascii/display";
import { Etcher } from "./etch/etcher";
import { Lens } from "./lens";
import { MODES, type Mode } from "./mode";
import { Rain } from "./rain/rain";
import { mountSite } from "./site";

const page = await readFile(
  new URL("../public/index.html", import.meta.url),
  "utf8",
);

let fetchSpy: Mock<typeof fetch>;
let errorSpy: Mock<typeof console.error>;

beforeAll(() => GlobalRegistrator.register());
afterAll(() => GlobalRegistrator.unregister());

beforeEach(() => {
  // The artwork never loads, so the site falls back to the SVG.
  fetchSpy = spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
  errorSpy = spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  fetchSpy.mockRestore();
  errorSpy.mockRestore();
});

/** Puts index.html's <main> on the page, ready to mount. */
const render = (): HTMLElement => {
  const source = new DOMParser().parseFromString(page, "text/html");
  const main = document.createElement("main");
  main.innerHTML = source.querySelector("main")?.innerHTML ?? "";
  document.body.replaceChildren(main);
  return main;
};

const settled = () => new Promise((resolve) => setTimeout(resolve, 20));

// The mode whose toolbar button is pressed; only one ever is.
const pressed = (container: HTMLElement) => {
  const modes = MODES.filter(
    (mode) =>
      container.querySelector(`.${mode}-mode`)?.getAttribute("aria-pressed") ===
      "true",
  );
  if (modes.length !== 1) throw new Error(`Pressed: ${modes.join(", ")}`);
  return modes[0];
};

const choose = (container: HTMLElement, mode: Mode) =>
  container.querySelector<HTMLButtonElement>(`.${mode}-mode`)?.click();

test("falls back to the SVG when the artwork cannot load", async () => {
  const container = render();
  const unmount = mountSite(container);
  await settled();
  const stage = container.querySelector<HTMLElement>(".stage");
  expect(stage?.dataset.ready).toBe("");
  expect(stage?.dataset.view).toBe("svg");
  expect(pressed(container)).toBe("svg");
  expect(errorSpy).toHaveBeenCalled();
  unmount();
});

test("ignores its controls once unmounted", async () => {
  const container = render();
  const unmount = mountSite(container);
  choose(container, "svg");
  expect(pressed(container)).toBe("svg");
  unmount();
  choose(container, "rain");
  expect(pressed(container)).toBe("svg");
  await settled();
});

test("handles each control once when mounted again", async () => {
  // Each mode button stops the animations once before showing its mode.
  const stop = spyOn(Rain.prototype, "stop");
  try {
    const container = render();
    mountSite(container)();
    const unmount = mountSite(container);
    stop.mockClear();
    choose(container, "svg");
    expect(pressed(container)).toBe("svg");
    expect(stop).toHaveBeenCalledTimes(1);
    choose(container, "ascii");
    expect(pressed(container)).toBe("ascii");
    expect(stop).toHaveBeenCalledTimes(2);
    unmount();
    await settled();
  } finally {
    stop.mockRestore();
  }
});

test("leaves the markup alone when unmounted during the first render", async () => {
  const container = render();
  const unmount = mountSite(container);
  unmount();
  await settled();
  const stage = container.querySelector<HTMLElement>(".stage");
  // Unmounted, the failed render neither falls back to the SVG nor reveals it.
  expect(stage?.dataset.ready).toBeUndefined();
  expect(pressed(container)).toBe("ascii");
  expect(errorSpy).not.toHaveBeenCalled();
});

test("abandons the render under way when unmounted", () => {
  const abandon = spyOn(AsciiDisplay.prototype, "abandon");
  try {
    const unmount = mountSite(render());
    expect(abandon).not.toHaveBeenCalled();
    unmount();
    expect(abandon).toHaveBeenCalledTimes(1);
  } finally {
    abandon.mockRestore();
  }
});

test("resets the play button when unmounted during an animation", async () => {
  // The ASCII fails to load, so the site settles on the SVG, and the etching
  // then waits on its own fetch of the artwork.
  fetchSpy.mockReturnValue(new Promise<Response>(() => undefined));
  fetchSpy.mockRejectedValueOnce(new Error("offline"));
  const container = render();
  const unmount = mountSite(container);
  await settled();
  const play = container.querySelector<HTMLButtonElement>(".play-toggle");
  play?.click();
  expect(play?.dataset.playing).toBe("");
  expect(play?.getAttribute("aria-label")).toBe("Stop etching animation");
  unmount();
  expect(play?.dataset.playing).toBeUndefined();
  expect(play?.getAttribute("aria-label")).toBe("Play etching animation");
});

test("stops both animations when unmounted", () => {
  const stops = [
    spyOn(Etcher.prototype, "stop"),
    spyOn(Rain.prototype, "stop"),
  ];
  try {
    const unmount = mountSite(render());
    unmount();
    for (const stop of stops) expect(stop).toHaveBeenCalledTimes(1);
  } finally {
    for (const stop of stops) stop.mockRestore();
  }
});

test("keeps Stop showing for an animation restarted as the last one stops", async () => {
  // A stand-in etching that runs until stopped.
  let running = false;
  let settle: () => void = () => undefined;
  const playing = Object.getOwnPropertyDescriptor(Etcher.prototype, "playing");
  Object.defineProperty(Etcher.prototype, "playing", {
    configurable: true,
    get: () => running,
  });
  const stubs = [
    spyOn(Etcher.prototype, "play").mockImplementation(() => {
      running = true;
      return new Promise((resolve) => {
        settle = resolve;
      });
    }),
    spyOn(Etcher.prototype, "stop").mockImplementation(() => {
      running = false;
      settle();
    }),
  ];
  try {
    const container = render();
    const unmount = mountSite(container);
    // The artwork fails to load, so the site settles on the SVG.
    await settled();
    const play = container.querySelector<HTMLButtonElement>(".play-toggle");
    // Play, stop, and play again before the first etching settles.
    play?.click();
    play?.click();
    play?.click();
    await settled();
    expect(running).toBe(true);
    expect(play?.dataset.playing).toBe("");
    expect(play?.getAttribute("aria-label")).toBe("Stop etching animation");
    play?.click();
    await settled();
    expect(play?.dataset.playing).toBeUndefined();
    unmount();
  } finally {
    for (const stub of stubs) stub.mockRestore();
    if (playing) Object.defineProperty(Etcher.prototype, "playing", playing);
  }
});

// Renders the ASCII at once, and stands a rain in that runs until stopped,
// counting the times it starts.
const stubAsciiAndRain = () => {
  let running = false;
  let settle: () => void = () => undefined;
  const playing = Object.getOwnPropertyDescriptor(Rain.prototype, "playing");
  Object.defineProperty(Rain.prototype, "playing", {
    configurable: true,
    get: () => running,
  });
  const play = spyOn(Rain.prototype, "play").mockImplementation(() => {
    running = true;
    return new Promise((resolve) => {
      settle = resolve;
    });
  });
  const draw = spyOn(AsciiDisplay.prototype, "draw").mockResolvedValue(
    undefined,
  );
  const stubs = [
    draw,
    play,
    spyOn(Rain.prototype, "stop").mockImplementation(() => {
      running = false;
      settle();
    }),
  ];
  return {
    draw,
    play,
    running: () => running,
    restore: () => {
      for (const stub of stubs) stub.mockRestore();
      if (playing) Object.defineProperty(Rain.prototype, "playing", playing);
    },
  };
};

const site = (container: HTMLElement) => {
  const stage = container.querySelector<HTMLElement>(".stage");
  const play = container.querySelector<HTMLButtonElement>(".play-toggle");
  if (!stage || !play) throw new Error("Missing the stage or play button");
  return {
    view: stage.dataset.view,
    mode: pressed(container),
    play: {
      label: play.getAttribute("aria-label"),
      disabled: play.disabled,
      playing: play.dataset.playing !== undefined,
    },
  };
};

const clickArt = (container: HTMLElement) =>
  container.querySelector<HTMLElement>(".stage")?.click();

test("steps from the ASCII to the SVG to the rain and back on each click", async () => {
  const stub = stubAsciiAndRain();
  try {
    const container = render();
    const unmount = mountSite(container);
    await settled();
    // The static ASCII has nothing to play.
    expect(site(container)).toEqual({
      view: "ascii",
      mode: "ascii",
      play: { label: "Play animation", disabled: true, playing: false },
    });

    clickArt(container);
    await settled();
    expect(site(container)).toEqual({
      view: "svg",
      mode: "svg",
      play: {
        label: "Play etching animation",
        disabled: false,
        playing: false,
      },
    });
    expect(stub.play).not.toHaveBeenCalled();

    // The rain writes the ASCII as its mode opens.
    clickArt(container);
    await settled();
    expect(site(container)).toEqual({
      view: "ascii",
      mode: "rain",
      play: {
        label: "Stop matrix rain animation",
        disabled: false,
        playing: true,
      },
    });
    expect(stub.play).toHaveBeenCalledTimes(1);

    // A click while it rains ends the rain and moves on.
    clickArt(container);
    await settled();
    expect(stub.running()).toBe(false);
    expect(site(container)).toEqual({
      view: "ascii",
      mode: "ascii",
      play: { label: "Play animation", disabled: true, playing: false },
    });
    expect(stub.play).toHaveBeenCalledTimes(1);
    unmount();
  } finally {
    stub.restore();
  }
});

test("rains again when the rain mode is chosen again", async () => {
  const stub = stubAsciiAndRain();
  try {
    const container = render();
    const unmount = mountSite(container);
    await settled();
    choose(container, "rain");
    await settled();
    expect(stub.play).toHaveBeenCalledTimes(1);

    // Again while it rains, and again once it has stopped.
    choose(container, "rain");
    await settled();
    expect(stub.play).toHaveBeenCalledTimes(2);
    expect(site(container).play.playing).toBe(true);
    container.querySelector<HTMLButtonElement>(".play-toggle")?.click();
    await settled();
    expect(stub.running()).toBe(false);
    expect(site(container).play).toEqual({
      label: "Play matrix rain animation",
      disabled: false,
      playing: false,
    });
    choose(container, "rain");
    await settled();
    expect(stub.play).toHaveBeenCalledTimes(3);
    expect(site(container).mode).toBe("rain");
    expect(site(container).play.playing).toBe(true);

    // Choosing another mode ends the rain.
    choose(container, "svg");
    await settled();
    expect(stub.running()).toBe(false);
    expect(site(container)).toMatchObject({ view: "svg", mode: "svg" });
    unmount();
  } finally {
    stub.restore();
  }
});

test("plays the rain again from the play button in the rain mode", async () => {
  const stub = stubAsciiAndRain();
  try {
    const container = render();
    const unmount = mountSite(container);
    await settled();
    choose(container, "rain");
    await settled();
    const play = container.querySelector<HTMLButtonElement>(".play-toggle");
    play?.click();
    await settled();
    expect(stub.running()).toBe(false);
    play?.click();
    await settled();
    expect(stub.play).toHaveBeenCalledTimes(2);
    expect(site(container).play.label).toBe("Stop matrix rain animation");
    unmount();
  } finally {
    stub.restore();
  }
});

test("starts the rain when chosen while the etching loads", async () => {
  const stub = stubAsciiAndRain();
  // The etching waits on the artwork, which never arrives.
  fetchSpy.mockReturnValue(new Promise<Response>(() => undefined));
  try {
    const container = render();
    const unmount = mountSite(container);
    await settled();
    choose(container, "svg");
    await settled();
    container.querySelector<HTMLButtonElement>(".play-toggle")?.click();
    expect(site(container).play).toMatchObject({
      label: "Stop etching animation",
      playing: true,
    });
    choose(container, "rain");
    await settled();
    expect(stub.play).toHaveBeenCalledTimes(1);
    expect(site(container)).toMatchObject({
      view: "ascii",
      mode: "rain",
      play: { label: "Stop matrix rain animation", playing: true },
    });
    unmount();
  } finally {
    stub.restore();
  }
});

test("finishes only the latest request when an earlier one resumes first", async () => {
  const stub = stubAsciiAndRain();
  try {
    const container = render();
    const unmount = mountSite(container);
    await settled();
    choose(container, "svg");
    await settled();
    // The ASCII renders afresh for the requests below, all at once.
    const rendering = Promise.withResolvers<void>();
    stub.draw.mockReturnValue(rendering.promise);
    // A click asks for the rain with a flood, then the toolbar asks for the
    // SVG and the rain again before the ASCII is ready.
    clickArt(container);
    choose(container, "svg");
    choose(container, "rain");
    rendering.resolve();
    await settled();
    expect(site(container)).toMatchObject({ view: "ascii", mode: "rain" });
    expect(stub.play).toHaveBeenCalledTimes(1);
    // The toolbar's rain shows at once: the click's flood never aims.
    const stage = container.querySelector<HTMLElement>(".stage");
    expect(stage?.style.getPropertyValue("--x")).toBe("");
    unmount();
  } finally {
    stub.restore();
  }
});

test("leaves a later choice alone when an earlier render fails", async () => {
  const stub = stubAsciiAndRain();
  try {
    const container = render();
    const unmount = mountSite(container);
    await settled();
    const rendering = Promise.withResolvers<void>();
    stub.draw.mockReturnValue(rendering.promise);
    // The rain waits on a render that fails after the SVG is chosen; the SVG
    // stays, chosen once, rather than chosen again by the failed request.
    choose(container, "rain");
    const show = spyOn(
      container.querySelector(".svg-mode") as HTMLElement,
      "setAttribute",
    );
    choose(container, "svg");
    const chosen = show.mock.calls.length;
    rendering.reject(new Error("offline"));
    await settled();
    expect(site(container)).toMatchObject({ view: "svg", mode: "svg" });
    expect(show.mock.calls.length).toBe(chosen);
    expect(stub.play).not.toHaveBeenCalled();
    unmount();
  } finally {
    stub.restore();
  }
});

test("offers to play again the moment another mode stops the rain", async () => {
  const stub = stubAsciiAndRain();
  try {
    const container = render();
    const unmount = mountSite(container);
    await settled();
    choose(container, "rain");
    await settled();
    expect(site(container).play.playing).toBe(true);
    // Before the stopped rain settles, the button already reads as the
    // static ASCII's.
    choose(container, "ascii");
    expect(site(container).play).toEqual({
      label: "Play animation",
      disabled: true,
      playing: false,
    });
    await settled();
    expect(site(container).play).toEqual({
      label: "Play animation",
      disabled: true,
      playing: false,
    });
    unmount();
  } finally {
    stub.restore();
  }
});

test.each([
  [true, "finished"],
  [false, "cut short"],
])(
  "shows a mode chosen while a flood plays once the flood ends (flooded: %p, %s)",
  async (flooded) => {
    const stub = stubAsciiAndRain();
    const flooding = Promise.withResolvers<boolean>();
    const flood = spyOn(Lens.prototype, "flood").mockReturnValue(
      flooding.promise,
    );
    try {
      const container = render();
      const unmount = mountSite(container);
      await settled();
      // A click floods toward the SVG, and the rain is chosen meanwhile.
      clickArt(container);
      await settled();
      expect(flood).toHaveBeenCalledTimes(1);
      choose(container, "rain");
      await settled();
      expect(stub.play).not.toHaveBeenCalled();
      flooding.resolve(flooded);
      await settled();
      // The rain writes the ASCII, which never left the stage.
      expect(site(container)).toMatchObject({
        view: "ascii",
        mode: "rain",
        play: { playing: true },
      });
      expect(stub.play).toHaveBeenCalledTimes(1);
      expect(flood).toHaveBeenCalledTimes(1);
      unmount();
    } finally {
      flood.mockRestore();
      stub.restore();
    }
  },
);

test("shows each mode chosen by a click even when its flood is cut short", async () => {
  const stub = stubAsciiAndRain();
  const flood = spyOn(Lens.prototype, "flood").mockResolvedValue(false);
  try {
    const container = render();
    const unmount = mountSite(container);
    await settled();
    clickArt(container);
    await settled();
    expect(site(container)).toMatchObject({
      view: "svg",
      mode: "svg",
      play: { label: "Play etching animation", playing: false },
    });
    clickArt(container);
    await settled();
    expect(site(container)).toMatchObject({
      view: "ascii",
      mode: "rain",
      play: { label: "Stop matrix rain animation", playing: true },
    });
    expect(stub.play).toHaveBeenCalledTimes(1);
    expect(flood).toHaveBeenCalledTimes(2);
    unmount();
  } finally {
    flood.mockRestore();
    stub.restore();
  }
});
