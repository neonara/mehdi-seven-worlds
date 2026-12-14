import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';

/** With ?debug, exposes renderer counters for performance checks. */
export function DebugStats() {
  const gl = useThree((s) => s.gl);
  const get = useThree((s) => s.get);
  useEffect(() => {
    if (!new URLSearchParams(location.search).has('debug')) return;
    window.__renderStats = () => {
      const context = gl.getContext();
      const info = context.getExtension('WEBGL_debug_renderer_info');
      return {
        calls: gl.info.render.calls,
        triangles: gl.info.render.triangles,
        geometries: gl.info.memory.geometries,
        textures: gl.info.memory.textures,
        renderer: String(context.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : context.RENDERER)),
      };
    };
    window.__three = get;
    return () => {
      delete window.__three;
      delete window.__renderStats;
    };
  }, [gl, get]);
  return null;
}
