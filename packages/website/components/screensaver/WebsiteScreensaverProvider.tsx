import {
  LaserScreensaver,
  type ScreensaverControls,
  ScreensaverProvider,
  useScreensaver,
} from "@tearleads/windowing";
import {
  createContext,
  type PropsWithChildren,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";

import { GalaxyScreensaver } from "./GalaxyScreensaver";
import { hasGraphicsAcceleration } from "./graphicsAcceleration";
import { MatrixRainScreensaver } from "./MatrixRainScreensaver";
import { useReducedMotion } from "./useReducedMotion";

export const SCREENSAVER_STORAGE_KEY = "website.screensaver";

/** The screensavers to choose from, Lasers first as the default. */
export const SCREENSAVERS = {
  lasers: { label: "Lasers", screensaver: LaserScreensaver },
  galaxy: { label: "Galaxy", screensaver: GalaxyScreensaver },
  "matrix-rain": { label: "Matrix Rain", screensaver: MatrixRainScreensaver },
} as const;
export type ScreensaverChoice = keyof typeof SCREENSAVERS;

const isChoice = (value: string | null): value is ScreensaverChoice =>
  value !== null && Object.hasOwn(SCREENSAVERS, value);

export interface ScreensaverPreference {
  choice: ScreensaverChoice;
  setChoice: (choice: ScreensaverChoice) => void;
  resetChoice: () => void;
}

const PreferenceContext = createContext<ScreensaverPreference | null>(null);
const AvailableContext = createContext(false);

function loadChoice(): ScreensaverChoice {
  try {
    const saved = localStorage.getItem(SCREENSAVER_STORAGE_KEY);
    return isChoice(saved) ? saved : "lasers";
  } catch {
    return "lasers";
  }
}

/**
 * Only an explicit choice persists, just like the site's theme and wallpaper.
 * The screensaver is available where it can animate: with graphics
 * acceleration, checked once, and without reduced motion, which can change
 * while the page is open. Availability is a value rather than a missing
 * provider, since adding or removing one would remount the whole desktop.
 */
export function WebsiteScreensaverProvider({ children }: PropsWithChildren) {
  const [choice, setState] = useState(loadChoice);
  const [accelerated] = useState(hasGraphicsAcceleration);
  const available = !useReducedMotion() && accelerated;
  const setChoice = useCallback((next: ScreensaverChoice) => {
    setState(next);
    try {
      localStorage.setItem(SCREENSAVER_STORAGE_KEY, next);
    } catch {
      // The choice still works for this visit when storage is unavailable.
    }
  }, []);
  const resetChoice = useCallback(() => {
    setState("lasers");
    try {
      localStorage.removeItem(SCREENSAVER_STORAGE_KEY);
    } catch {
      // There is no saved preference to forget.
    }
  }, []);
  const value = useMemo(
    () => ({ choice, setChoice, resetChoice }),
    [choice, setChoice, resetChoice],
  );
  return (
    <PreferenceContext.Provider value={value}>
      <AvailableContext.Provider value={available}>
        <ScreensaverProvider screensaver={SCREENSAVERS[choice].screensaver}>
          {children}
        </ScreensaverProvider>
      </AvailableContext.Provider>
    </PreferenceContext.Provider>
  );
}

export function useScreensaverPreference() {
  const value = useContext(PreferenceContext);
  if (!value) {
    throw new Error("Screensaver preferences need WebsiteScreensaverProvider");
  }
  return value;
}

/**
 * The screensaver's controls, or `null` where it cannot animate, for controls
 * that hide there.
 */
export function useAvailableScreensaver(): ScreensaverControls | null {
  const controls = useScreensaver();
  return useContext(AvailableContext) ? controls : null;
}
