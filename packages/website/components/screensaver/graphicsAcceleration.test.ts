import { afterEach, expect, mock, spyOn, test } from "bun:test";

import { registerHappyDom } from "../../test/lib/happyDom";
import { hasGraphicsAcceleration } from "./graphicsAcceleration";

const RENDERER = 0x1f01;
const UNMASKED_RENDERER_WEBGL = 0x9246;

registerHappyDom();

afterEach(() => mock.restore());

// A browser that names its renderer through the debug extension, or only
// through RENDERER when it has no such extension.
function stubRenderer(renderer: string | null, { unmasked = true } = {}) {
  const loseContext = mock(() => undefined);
  const extensions: Record<string, unknown> = {
    WEBGL_debug_renderer_info: unmasked ? { UNMASKED_RENDERER_WEBGL } : null,
    WEBGL_lose_context: { loseContext },
  };
  const named = unmasked ? UNMASKED_RENDERER_WEBGL : RENDERER;
  const getContext = spyOn(
    HTMLCanvasElement.prototype,
    "getContext",
  ).mockReturnValue({
    RENDERER,
    getExtension: (name: string) => extensions[name] ?? null,
    getParameter: (name: number) =>
      name === named ? renderer : "WebKit WebGL",
  } as unknown as WebGLRenderingContext);
  return { getContext, loseContext };
}

test("a browser that refuses a fast WebGL context has no acceleration", () => {
  const getContext = spyOn(
    HTMLCanvasElement.prototype,
    "getContext",
  ).mockReturnValue(null);
  expect(hasGraphicsAcceleration()).toBe(false);
  expect(getContext).toHaveBeenCalledWith("webgl", {
    failIfMajorPerformanceCaveat: true,
  });
});

test.each([
  "ANGLE (Apple, ANGLE Metal Renderer: Apple M2 Pro, Unspecified Version)",
  "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)",
  "Apple GPU",
])("%s is a graphics card, and its context is released", (renderer) => {
  const { loseContext } = stubRenderer(renderer);
  expect(hasGraphicsAcceleration()).toBe(true);
  expect(loseContext).toHaveBeenCalledTimes(1);
});

test.each([
  "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (LLVM 10.0.0) (0x0000C0DE)), SwiftShader driver)",
  "ANGLE (Mesa, llvmpipe (LLVM 15.0.7, 256 bits), OpenGL 4.5)",
  "ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)",
  "Apple Software Renderer",
])("%s draws in software, and its context is released", (renderer) => {
  const { loseContext } = stubRenderer(renderer);
  expect(hasGraphicsAcceleration()).toBe(false);
  expect(loseContext).toHaveBeenCalledTimes(1);
});

test("the plain renderer name is read where there is no debug extension", () => {
  stubRenderer("llvmpipe (LLVM 15.0.7, 256 bits)", { unmasked: false });
  expect(hasGraphicsAcceleration()).toBe(false);
  mock.restore();
  stubRenderer("Mozilla", { unmasked: false });
  expect(hasGraphicsAcceleration()).toBe(true);
});

test("a renderer the browser will not name counts as a graphics card", () => {
  stubRenderer(null);
  expect(hasGraphicsAcceleration()).toBe(true);
});

test("WebGL that throws has no acceleration and does not break the page", () => {
  const blocked = () => {
    throw new Error("WebGL blocked");
  };
  const getContext = spyOn(HTMLCanvasElement.prototype, "getContext");
  getContext.mockImplementation(blocked);
  expect(hasGraphicsAcceleration()).toBe(false);
  getContext.mockReturnValue({
    getExtension: blocked,
  } as unknown as WebGLRenderingContext);
  expect(hasGraphicsAcceleration()).toBe(false);
});
