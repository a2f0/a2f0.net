import { MODE_LABELS, type Mode } from "@a2f0/demo/src/mode";
import { BezierCurveIcon } from "@phosphor-icons/react/dist/csr/BezierCurve";
import { CloudRainIcon } from "@phosphor-icons/react/dist/csr/CloudRain";
import { HashIcon } from "@phosphor-icons/react/dist/csr/Hash";
import { PlayIcon } from "@phosphor-icons/react/dist/csr/Play";
import { StopIcon } from "@phosphor-icons/react/dist/csr/Stop";
import { useWindowTitleBarAction } from "@tearleads/windowing";
import { type ReactNode, useMemo } from "react";

import type { SiteControl, SiteControlsState } from "./useSiteControls";

// Stable icon elements, so an unchanged action matches its registration
// across renders (the window compares the fields with Object.is). Play and
// stop are filled, as on the site.
const PLAY_ICON = <PlayIcon aria-hidden size={18} weight="fill" />;
const STOP_ICON = <StopIcon aria-hidden size={18} weight="fill" />;
const MODE_ICONS: Record<Mode, ReactNode> = {
  ascii: <HashIcon aria-hidden size={18} />,
  svg: <BezierCurveIcon aria-hidden size={18} />,
  rain: <CloudRainIcon aria-hidden size={18} />,
};

/** A toolbar button that shows one of the site's modes. */
function useModeAction(
  mode: Mode,
  priority: number,
  state: SiteControlsState | null,
  press: (control: SiteControl) => void,
) {
  useWindowTitleBarAction(
    useMemo(
      () =>
        state && {
          icon: MODE_ICONS[mode],
          id: `${mode}-mode`,
          label: MODE_LABELS[mode],
          onClick: () => press(`.${mode}-mode`),
          pressed: state.mode === mode,
          priority,
        },
      [mode, priority, press, state],
    ),
  );
}

/**
 * The animation and the three modes, in the site's order. The window lays the
 * actions out from the highest priority.
 */
export function useAsciiArtToolbar(
  state: SiteControlsState | null,
  press: (control: SiteControl) => void,
) {
  useWindowTitleBarAction(
    useMemo(
      () =>
        state && {
          disabled: state.play.disabled,
          icon: state.play.playing ? STOP_ICON : PLAY_ICON,
          id: "play",
          label: state.play.label,
          onClick: () => press(".play-toggle"),
          priority: 40,
        },
      [press, state],
    ),
  );
  useModeAction("ascii", 30, state, press);
  useModeAction("svg", 20, state, press);
  useModeAction("rain", 10, state, press);
}
