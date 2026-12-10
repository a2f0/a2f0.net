import { useEffect, useRef } from "react";

import { startMatrixRainAnimation } from "./matrixRainAnimation";

export function MatrixRainScreensaver() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    return canvas.current
      ? startMatrixRainAnimation(canvas.current)
      : undefined;
  }, []);

  return (
    <canvas
      ref={canvas}
      className="matrix-rain-screensaver"
      role="img"
      aria-label="Grayscale code falling down the screen"
      style={{
        display: "block",
        width: "100%",
        height: "100%",
        background: "black",
        // The demo's rain glows the same way.
        filter: "drop-shadow(0 0 2px rgb(255 255 255 / 0.6))",
      }}
    />
  );
}
