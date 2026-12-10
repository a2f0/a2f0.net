// The three ways the page shows the artwork. Clicking the art steps through
// them in order, and the toolbar has a button for each.

/** Static ASCII art, the graffiti SVG, or the ASCII written by code rain. */
export type Mode = "ascii" | "svg" | "rain";

/** The modes in the order a click on the art steps through them. */
export const MODES: readonly Mode[] = ["ascii", "svg", "rain"];

/** The stage's two layers; the rain writes the ASCII. */
export type View = "ascii" | "svg";

/** The layer a mode puts on show. */
export const viewOf = (mode: Mode): View => (mode === "svg" ? "svg" : "ascii");

/** The mode a click on the art moves to. */
export const nextMode = (mode: Mode): Mode =>
  MODES[(MODES.indexOf(mode) + 1) % MODES.length];

/** What each mode's toolbar button is called. */
export const MODE_LABELS: Record<Mode, string> = {
  ascii: "ASCII view",
  svg: "SVG view",
  rain: "Matrix rain view",
};

/**
 * The animation the play button runs in a mode: the laser etches the SVG, and
 * the code rain writes the ASCII. The static ASCII has none.
 */
export const animationOf = (mode: Mode): string | undefined =>
  ({ ascii: undefined, svg: "etching", rain: "matrix rain" })[mode];

/** The play button's label in a mode, playing or not. */
export const playLabel = (mode: Mode, playing: boolean) => {
  const animation = animationOf(mode);
  return `${playing ? "Stop" : "Play"} ${animation ? `${animation} ` : ""}animation`;
};
