/** The WebGL 2 renderer's name, or null when the browser cannot create a context at all. */
export function probeGpu(): string | null {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return null;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return name;
}

export const NO_WEBGL_MESSAGE =
  'This browser has 3D graphics (WebGL) switched off. Open this address in Chrome, Firefox or Safari, ' +
  'and check that hardware acceleration is turned on.';
