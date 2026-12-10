// Stacks the graffiti SVG and its ASCII rendering, and shows the art in one of
// three modes: the static ASCII, the SVG, or the ASCII written by falling
// code. It opens on the ASCII once it renders, or on the SVG if it cannot. A
// lens that follows the pointer reveals the view underneath, and clicking
// floods the lens to step to the next mode. The rain plays on entering its
// mode, and the play button etches the SVG in or plays the rain again.

import { AsciiDisplay } from "./ascii/display";
import { Etcher } from "./etch/etcher";
import { Lens, type Point } from "./lens";
import {
  MODES,
  type Mode,
  nextMode,
  playLabel,
  type View,
  viewOf,
} from "./mode";
import { Rain } from "./rain/rain";

/**
 * Wires up the artwork and toolbar inside a container holding index.html's
 * markup. The ASCII is sized to the container's width, and the code rain
 * fills the container.
 * Returns a function that removes the listeners, stops the animations and
 * observers, and leaves any work still under way from changing the markup.
 */
export const mountSite = (container: HTMLElement): (() => void) => {
  const unmounted = new AbortController();
  const { signal } = unmounted;
  const mounted = () => !signal.aborted;

  const find = <T extends Element>(selector: string): T => {
    const element = container.querySelector<T>(selector);
    if (!element) throw new Error(`Missing ${selector}`);
    return element;
  };

  const stage = find<HTMLElement>(".stage");
  const graffiti = find<HTMLImageElement>(".graffiti");
  const ascii = find<HTMLPreElement>(".ascii");
  const play = find<HTMLButtonElement>(".play-toggle");
  const buttons = new Map(
    MODES.map((mode) => [mode, find<HTMLButtonElement>(`.${mode}-mode`)]),
  );

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const lens = new Lens(stage, reducedMotion);
  const display = new AsciiDisplay(
    ascii,
    () => container.clientWidth,
    () => settle(),
  );
  const etcher = new Etcher(stage, graffiti);
  const rain = new Rain(container, stage, ascii, display);

  // The mode chosen last, which the toolbar shows pressed. Its view may still
  // be rendering or flooding in.
  let mode: Mode = "ascii";
  let pointer: Point | undefined;
  let flooding = false;

  const animating = () => etcher.playing || rain.playing;
  // The animations stop at once, and so the play button offers to play again
  // before whatever comes next relabels it.
  const stopAnimating = () => {
    etcher.stop();
    rain.stop();
    delete play.dataset.playing;
    labelPlay();
  };

  // The lens stays shut while an animation plays over the artwork, and in the
  // rain mode, which steps on to the same ASCII.
  const settle = () => {
    if (!flooding && mounted()) {
      lens.peek(
        pointer !== undefined &&
          display.ready &&
          !animating() &&
          mode !== "rain",
      );
    }
  };

  const shown = (): View => (stage.dataset.view === "ascii" ? "ascii" : "svg");

  // The play button names the animation of the chosen mode. The static ASCII
  // has none.
  const labelPlay = () => {
    const text = playLabel(mode, play.dataset.playing !== undefined);
    play.setAttribute("aria-label", text);
    play.title = text;
    play.disabled = mode === "ascii";
  };

  // The only place the mode changes.
  const choose = (next: Mode) => {
    mode = next;
    for (const [each, button] of buttons) {
      button.setAttribute("aria-pressed", String(each === next));
    }
    labelPlay();
  };

  // Counts the animations started, so a stopped one settling late leaves the
  // button to the one that replaced it.
  let plays = 0;
  const animate = async (animation: Etcher | Rain) => {
    if (animating()) return;
    const current = ++plays;
    play.dataset.playing = "";
    labelPlay();
    const playing = animation.play();
    settle();
    try {
      await playing;
    } catch (error) {
      console.error(error);
    } finally {
      if (mounted() && current === plays) {
        delete play.dataset.playing;
        labelPlay();
        settle();
      }
    }
  };

  // Counts the modes asked for, so only the latest request finishes showing
  // its mode; a render or flood it overtook leaves the stage to it.
  let shows = 0;
  const show = async (next: Mode, origin?: Point): Promise<void> => {
    const request = ++shows;
    choose(next);
    const view = viewOf(next);
    // The SVG waits hidden only while the page opens on the ASCII; choosing
    // the SVG shows it at once. See index.html.
    if (view === "svg") stage.dataset.ready = "";
    try {
      if (view === "ascii") await display.draw();
    } catch (error) {
      if (!mounted()) return;
      console.error(error);
      // A later request falls back for itself if it needs the ASCII too.
      if (request === shows) return show("svg");
      return;
    }
    // A flood that is already under way shows the mode chosen last once it
    // ends, so it is left to finish rather than interrupted by a second one.
    if (!mounted() || request !== shows || flooding) return;
    if (shown() !== view) {
      if (origin) {
        // The mode shows once the flood ends, even one cut short, so the
        // toolbar never names a mode the stage does not show.
        flooding = true;
        await lens.flood(origin);
        flooding = false;
        if (!mounted()) return;
        // A mode chosen during the flood waited for it, and shows now.
        if (request !== shows) {
          lens.snap(0);
          if (pointer) lens.aim(pointer);
          return show(mode);
        }
      }
      stage.dataset.view = view;
      graffiti.ariaHidden = view === "ascii" ? "true" : null;
      ascii.ariaHidden = view === "ascii" ? null : "true";
      // The view that was on top is underneath now; reopen the lens onto it.
      lens.snap(0);
      if (pointer) lens.aim(pointer);
    }
    // The rain writes the art each time its mode is chosen.
    if (mode === "rain") animate(rain);
    settle();
  };

  stage.addEventListener(
    "pointermove",
    (event) => {
      // Touch has no hover, so a tap flips the view without peeking first.
      if (event.pointerType === "touch") return;
      pointer = lens.locate(event);
      if (flooding) return;
      lens.aim(pointer);
      settle();
    },
    { signal },
  );
  stage.addEventListener(
    "pointerleave",
    () => {
      pointer = undefined;
      settle();
    },
    { signal },
  );
  stage.addEventListener(
    "click",
    (event) => {
      if (flooding) return;
      // The rain starts by itself, so a click ends it to move on, while the
      // etching, which the play button started, is left to finish.
      if (mode === "rain") stopAnimating();
      else if (animating()) return;
      show(nextMode(mode), lens.locate(event));
    },
    { signal },
  );

  // The container follows the viewport on the site, and its window when the
  // site is embedded in one.
  let resizeTimer: ReturnType<typeof setTimeout> | undefined;
  const resized = new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (display.requested) display.draw().catch(console.error);
    }, 200);
  });
  resized.observe(container);
  // Choosing the rain again, while it plays or after, plays it from the top.
  for (const [each, button] of buttons) {
    button.addEventListener(
      "click",
      () => {
        stopAnimating();
        show(each);
      },
      { signal },
    );
    button.hidden = false;
  }

  play.addEventListener(
    "click",
    async () => {
      if (animating()) return stopAnimating();
      if (flooding) return;
      if (mode === "rain") return show("rain");
      if (mode !== "svg") return;
      // The etching draws the SVG, so it waits for the SVG to be on show.
      if (shown() !== "svg") await show("svg");
      if (!mounted() || mode !== "svg" || shown() !== "svg") return;
      animate(etcher);
    },
    { signal },
  );
  play.hidden = false;
  // The SVG stays hidden until the first view is settled.
  show("ascii").finally(() => {
    if (mounted()) stage.dataset.ready = "";
  });

  return () => {
    unmounted.abort();
    resized.disconnect();
    clearTimeout(resizeTimer);
    display.abandon();
    // The animations end without settling; stopping resets their button.
    stopAnimating();
    lens.snap(0);
  };
};
