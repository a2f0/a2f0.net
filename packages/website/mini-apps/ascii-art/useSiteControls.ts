import { MODES, type Mode } from "@a2f0/demo/src/mode";
import { useCallback, useEffect, useState } from "react";

/** The state of the site's toolbar, as its buttons announce it. */
export interface SiteControlsState {
  mode: Mode;
  play: { label: string; playing: boolean; disabled: boolean };
}

export type SiteControl = ".play-toggle" | `.${Mode}-mode`;

/**
 * Follows the site's own toolbar, which `mountSite` drives, so the window's
 * chrome can mirror it. `press` clicks one of the site's buttons, so every
 * control keeps the site's own behavior. The state is null until the site
 * mounts.
 */
export function useSiteControls(root: ShadowRoot | null) {
  const [state, setState] = useState<SiteControlsState | null>(null);

  useEffect(() => {
    const toolbar = root?.querySelector(".toolbar");
    if (!toolbar) return;
    const button = (control: SiteControl) => toolbar.querySelector(control);
    const read = () => {
      const play = button(".play-toggle");
      setState({
        mode:
          MODES.find(
            (mode) =>
              button(`.${mode}-mode`)?.getAttribute("aria-pressed") === "true",
          ) ?? "ascii",
        play: {
          label: play?.getAttribute("aria-label") ?? "Play animation",
          playing: play?.hasAttribute("data-playing") ?? false,
          disabled: play?.hasAttribute("disabled") ?? false,
        },
      });
    };
    read();
    const observer = new MutationObserver(read);
    observer.observe(toolbar, {
      attributes: true,
      attributeFilter: [
        "aria-label",
        "aria-pressed",
        "data-playing",
        "disabled",
      ],
      subtree: true,
    });
    return () => observer.disconnect();
  }, [root]);

  const press = useCallback(
    (control: SiteControl) =>
      root?.querySelector<HTMLButtonElement>(control)?.click(),
    [root],
  );

  return { press, state };
}
