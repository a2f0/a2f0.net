import {
  DisplayProperties,
  useStartMenuPreferences,
  useSystemTray,
  useTheme,
  useWallpaper,
  useWindowContentSize,
} from "@tearleads/windowing";
import { useEffect, useId } from "react";

import {
  SCREENSAVERS,
  type ScreensaverChoice,
  useScreensaverPreference,
} from "../../components/screensaver/WebsiteScreensaverProvider";
import {
  DEFAULT_WEBSITE_THEME,
  THEME_STORAGE_KEY,
} from "../../components/themes";
import {
  DEFAULT_WEBSITE_WALLPAPER,
  WALLPAPER_STORAGE_KEY,
} from "../../components/wallpapers";
import type { MiniAppProps } from "../types";

// Room for the gallery, the tray switches, the Start menu's switches stacked
// in one column as in the Tearleads app, the screensaver, and reset. A desktop
// shorter than that, such as 1440x900's, clamps the window and scrolls the
// rest.
const DISPLAY_PROPERTIES_SIZE = { width: 420, height: 790 };

// Forgets the visitor's choices, so a later change to the defaults reaches
// them as it does a new visitor. Storage that is unavailable or throws holds
// no choice to forget.
function forgetDisplayChoices() {
  try {
    localStorage.removeItem(WALLPAPER_STORAGE_KEY);
    localStorage.removeItem(THEME_STORAGE_KEY);
  } catch {
    // Nothing was stored.
  }
}

/**
 * Puts wallpaper, theme, and screensaver back to Honeycomb, Graphite, and
 * Lasers, restores the Start menu defaults, and turns every tray app back on.
 */
function ResetDefaultsButton() {
  const { setTheme } = useTheme();
  const { setWallpaper } = useWallpaper();
  const { resetChoice } = useScreensaverPreference();
  const startMenu = useStartMenuPreferences();
  const tray = useSystemTray();
  return (
    <div className="display-properties-actions">
      <button
        className="display-properties-reset"
        onClick={() => {
          setWallpaper(DEFAULT_WEBSITE_WALLPAPER);
          setTheme(DEFAULT_WEBSITE_THEME);
          resetChoice();
          startMenu.reset();
          for (const id of tray.definition.order) {
            tray.setEnabled(id, true);
          }
          forgetDisplayChoices();
        }}
        type="button"
      >
        Reset Defaults
      </button>
    </div>
  );
}

/**
 * Shared wallpaper/theme settings plus the site's screensaver choices.
 * Both desktop and taskbar Start Screensaver actions use this selection.
 */
export function DisplayPropertiesApp({ onLoad }: MiniAppProps) {
  useWindowContentSize(DISPLAY_PROPERTIES_SIZE);
  useEffect(() => onLoad(), [onLoad]);
  const { choice, setChoice } = useScreensaverPreference();
  const screensaverName = useId();
  return (
    <div className="display-properties-window" data-ct-app="display-properties">
      <DisplayProperties />
      <fieldset className="display-properties-screensaver">
        <legend>Screensaver</legend>
        {(Object.keys(SCREENSAVERS) as ScreensaverChoice[]).map((id) => (
          <label key={id}>
            <input
              type="radio"
              name={screensaverName}
              value={id}
              checked={choice === id}
              onChange={() => setChoice(id)}
            />
            {SCREENSAVERS[id].label}
          </label>
        ))}
      </fieldset>
      <ResetDefaultsButton />
    </div>
  );
}
