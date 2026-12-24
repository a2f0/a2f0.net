import { createCanvas } from "@napi-rs/canvas";

// Text measurement goes through a 2D canvas, which jsdom provides only when
// @napi-rs/canvas is installed.
const canvas = createCanvas(800, 600);

global.HTMLCanvasElement = class extends HTMLCanvasElement {};

Object.setPrototypeOf(canvas, global.HTMLCanvasElement.prototype);
