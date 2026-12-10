import type { Mode } from "@a2f0/demo/src/mode";
import { useWindowViewMenuItem } from "@tearleads/windowing";

import { checked, EM_SPACE } from "../shared/menuLabels";
import type { SiteControl, SiteControlsState } from "./useSiteControls";

/** A View menu item that shows one of the site's modes, checked when shown. */
function useModeItem(
  mode: Mode,
  label: string,
  priority: number,
  state: SiteControlsState | null,
  press: (control: SiteControl) => void,
) {
  useWindowViewMenuItem(
    state && {
      id: `${mode}-mode`,
      label: checked(state.mode === mode, label),
      priority,
      onClick: () => press(`.${mode}-mode`),
    },
  );
}

/** Mirrors the site's controls into the window's View menu. */
export function useAsciiArtMenus(
  state: SiteControlsState | null,
  press: (control: SiteControl) => void,
) {
  useModeItem("ascii", "ASCII View", 50, state, press);
  useModeItem("svg", "SVG View", 40, state, press);
  useModeItem("rain", "Matrix Rain View", 30, state, press);
  useWindowViewMenuItem(
    state && {
      disabled: state.play.disabled,
      id: "play",
      label: `${EM_SPACE} ${state.play.label}`,
      priority: 20,
      onClick: () => press(".play-toggle"),
    },
  );
}
