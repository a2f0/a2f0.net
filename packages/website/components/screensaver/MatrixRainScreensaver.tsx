import { useEffect, useRef } from "react";

import { startMatrixRainAnimation } from "./matrixRainAnimation";

export function MatrixRainScreensaver() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    return canvas.current
      ? startMatrixRainAnimation(canvas.current)
      : undefined;
  }, []);

  // The canvas draws only the code, so the backdrop behind it is black and
  // the canvas's drop shadow glows around each glyph, as the demo's rain does.
  return (
    <div style={{ width: "100%", height: "100%", background: "black" }}>
      <canvas
        ref={canvas}
        className="matrix-rain-screensaver"
        role="img"
        aria-label="Grayscale code falling down the screen"
        style={{
          display: "block",
          width: "100%",
          height: "100%",
          filter: "drop-shadow(0 0 2px rgb(255 255 255 / 0.6))",
        }}
      />
    </div>
  );
}
