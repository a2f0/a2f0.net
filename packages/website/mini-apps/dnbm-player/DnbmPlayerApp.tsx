import { mountDnbmPlayer } from "@a2f0/dnbm";
import { useWindowContentSize } from "@tearleads/windowing";

import { MINI_APP_TITLES } from "../catalog";
import { useDnbmInstance } from "../shared/useDnbmInstance";
import { useWindowTitle } from "../shared/useWindowTitle";
import type { MiniAppProps } from "../types";
import { useDnbmPlayerMenus } from "./useDnbmPlayerMenus";
import { useDnbmPlayerToolbar } from "./useDnbmPlayerToolbar";

// A size that shows the player's display, controls, and the whole playlist of
// example songs: the window opens fitted to it, within the desktop.
const DNBM_PLAYER_SIZE = { width: 440, height: 410 };

/**
 * The dnbm player from `@a2f0/dnbm`: the example drum and bass songs as a
 * playlist, played by the same synthesizer as the sequencer. The package
 * renders it in this page inside a shadow root, like the sequencer, and hides
 * its wordmark, as the window already names it. Its own transport buttons
 * give way to the window's toolbar and View menu, and the window's title names
 * the current song. Audio starts on the first press inside the player, or on
 * Play.
 */
export function DnbmPlayerApp({ onLoad }: MiniAppProps) {
  const { hostRef, state, run } = useDnbmInstance(mountDnbmPlayer, onLoad);

  useWindowContentSize(DNBM_PLAYER_SIZE);
  useDnbmPlayerMenus(state, run);
  useDnbmPlayerToolbar(state, run);
  useWindowTitle(MINI_APP_TITLES["dnbm-player"], state?.title || null);

  return (
    <div
      ref={hostRef}
      className="dnbm-player-window"
      data-ct-app="dnbm-player"
    />
  );
}
