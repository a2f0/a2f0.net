import { LaserScreensaver, ScreensaverProvider } from "@tearleads/windowing";
import {
  createContext,
  type PropsWithChildren,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";

import { GalaxyScreensaver } from "./GalaxyScreensaver";
import { MatrixRainScreensaver } from "./MatrixRainScreensaver";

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

function loadChoice(): ScreensaverChoice {
  try {
    const saved = localStorage.getItem(SCREENSAVER_STORAGE_KEY);
    return isChoice(saved) ? saved : "lasers";
  } catch {
    return "lasers";
  }
}

/** Only an explicit choice persists, just like the site's theme and wallpaper. */
export function WebsiteScreensaverProvider({ children }: PropsWithChildren) {
  const [choice, setState] = useState(loadChoice);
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
      <ScreensaverProvider screensaver={SCREENSAVERS[choice].screensaver}>
        {children}
      </ScreensaverProvider>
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
