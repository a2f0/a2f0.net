import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { resumeConfiguration } from "@a2f0/shared/configuration";
import { resume } from "@a2f0/shared/resume";
import { SVG_FONT_FAMILY } from "@a2f0/shared/svgFont";
import SvgResumeFactory from "@a2f0/shared/svgResumeFactory";
import { GlobalFonts } from "@napi-rs/canvas";
import Color from "color";
import { JSDOM } from "jsdom";

const packageRoot = resolve(import.meta.dirname, "../..");
// A missing font isn't an error here, and text would be measured in another one.
if (
  !GlobalFonts.registerFromPath(
    resolve(packageRoot, "lib/assets/Arimo.ttf"),
    SVG_FONT_FAMILY,
  )
)
  throw new Error("Could not register Arimo.ttf.");
const dom = new JSDOM("<!DOCTYPE html><html><body></body></html>");
globalThis.document = dom.window.document;

const {
  darkForegroundColor,
  darkBackgroundColor,
  darkHighlightColor,
  documentWidth,
  documentHeight,
  pixelsPerPoint,
  units,
} = resumeConfiguration;

const factory = new SvgResumeFactory(
  {
    foregroundColor: Color(darkForegroundColor),
    backgroundColor: Color(darkBackgroundColor),
    highlightColor: Color(darkHighlightColor),
  },
  resume,
  false,
  0,
  true,
);

const svg = factory.getResume();
const title = dom.window.document.createElementNS(
  "http://www.w3.org/2000/svg",
  "title",
);
title.textContent = "Dan Sullivan résumé";
svg.prepend(title);
svg.setAttribute("class", "svg desktop-svg");
svg.setAttribute("width", `${documentWidth * 1.5}${units}`);
svg.setAttribute("height", `${documentHeight * 1.5}${units}`);
svg.setAttribute(
  "viewBox",
  `0 0 ${documentWidth / pixelsPerPoint} ${documentHeight / pixelsPerPoint}`,
);
svg.setAttribute("preserveAspectRatio", "none");

const outputDirectory = resolve(packageRoot, ".generated");
await mkdir(outputDirectory, { recursive: true });
await writeFile(resolve(outputDirectory, "desktop.svg"), svg.outerHTML);
dom.window.close();
