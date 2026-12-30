// The names browsers give the renderers that draw in software: Chrome's
// SwiftShader, Mesa's llvmpipe and softpipe, Windows' Basic Render Driver, and
// Apple's Software Renderer.
const SOFTWARE_RENDERER =
  /swiftshader|llvmpipe|softpipe|software|basic render/i;

/**
 * Whether the browser draws with a graphics card. Browsers do not say so
 * directly, so this asks for a WebGL context that refuses to run slowly, then
 * checks that its renderer is not a software one the browser let through. A
 * renderer the browser will not name counts as a graphics card; WebGL that
 * throws, as an extension that blocks it may, does not.
 */
export function hasGraphicsAcceleration(): boolean {
  try {
    const context = document
      .createElement("canvas")
      .getContext("webgl", { failIfMajorPerformanceCaveat: true });
    if (!context) return false;
    const info = context.getExtension("WEBGL_debug_renderer_info");
    const renderer = context.getParameter(
      info ? info.UNMASKED_RENDERER_WEBGL : context.RENDERER,
    );
    // Browsers limit how many contexts are live at once, and Skyline needs one.
    context.getExtension("WEBGL_lose_context")?.loseContext();
    return !SOFTWARE_RENDERER.test(String(renderer));
  } catch {
    return false;
  }
}
