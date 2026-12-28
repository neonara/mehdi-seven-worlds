/**
 * World 2's surfaces, drawn once on the graphics card from noise when the harbour loads: nothing is downloaded. The recipes are
 * the ones approved on the night harbour review page (game_media/review/night-harbour). A recipe gives a colour multiplier
 * in rgb and a height in metres in alpha; the normal map is made from the height.
 */
import { HalfFloatType, LinearFilter, LinearMipmapLinearFilter, NoToneMapping, RepeatWrapping, ShaderMaterial, UnsignedByteType, Vector2, WebGLRenderTarget, type Texture, type WebGLRenderer } from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

export const NOISE = /* glsl */ `
float h11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031,.1030,.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
/* Value noise that repeats every "per" cells, so the textures tile. */
float vn(vec2 p, vec2 per){
  vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.);
  float a = h21(mod(i, per)), b = h21(mod(i + vec2(1,0), per)), c = h21(mod(i + vec2(0,1), per)), d = h21(mod(i + vec2(1,1), per));
  return mix(mix(a,b,f.x), mix(c,d,f.x), f.y);
}
float fbm(vec2 p, vec2 per, int oct){
  float s = 0., a = .5, n = 0.;
  for (int i = 0; i < 8; i++) { if (i >= oct) break; s += a * vn(p + float(i) * 7., per); n += a; a *= .5; p *= 2.; per *= 2.; }
  return s / n;
}
float ridge(vec2 p, vec2 per, int oct){ return 1. - abs(2. * fbm(p, per, oct) - 1.); }
/* Distance to the nearest and second nearest cell point. */
vec2 cells(vec2 p, vec2 per){
  vec2 i = floor(p), f = fract(p); vec2 d = vec2(9.);
  for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) {
    vec2 g = vec2(x,y); float l = length(g + h22(mod(i+g, per)) - f);
    if (l < d.x) d = vec2(l, d.x); else if (l < d.y) d.y = l;
  }
  return d;
}
`;

/** Wood: u runs along the plank, so the grain does too. `rows` planks across the tile; 0 rows is a single solid timber. */
const wood = (rows: number, length: number, plank: number) => /* glsl */ `
vec4 gen(vec2 uv){
  const float ROWS = ${Math.max(rows, 1).toFixed(1)};
  float v = uv.y * ROWS, row = floor(v), fv = fract(v);
  float off = h11(row + 3.), along = uv.x * 2. + off, piece = mod(floor(along), 2.), fu = fract(along);
  float id = h21(vec2(row, piece) + 11.);
  /* Long, thin noise: 4 cells along the tile for every 40 across it. */
  float bend = vn(vec2(uv.x * 6., v * 1.5 + id * 20.), vec2(6., 999.)) - .5;
  float across = fv + bend * .22 + id * 9.;
  float broad = fbm(vec2(uv.x * 4., across * 7.), vec2(4., 9999.), 4);
  float fine = fbm(vec2(uv.x * 14., across * 34. + id * 40.), vec2(14., 99999.), 3);
  float rings = .5 + .5 * sin((across * 9. + broad * 3.) * 6.2831);
  /* A few knots, which push the grain aside. */
  vec2 kp = vec2(uv.x * 5. + id * 3., fv + row); vec2 kc = floor(vec2(kp.x, row));
  vec2 kd = vec2(fract(kp.x) - .5, (fv - .3 - .4 * h21(kc + 5.)) * 1.1);
  float knot = .55 * step(.9, h21(vec2(mod(kc.x, 5.), kc.y) + id)) * smoothstep(.13, .02, length(kd * vec2(1., 1.5)));
  float g = mix(broad, fine, .45) * .75 + rings * .25;
  float lum = mix(.5, 1.32, g) * mix(.72, 1.2, id);
  lum *= 1. - .6 * knot;
  float stain = fbm(uv * vec2(5., 4.) + 3., vec2(5., 4.), 4);
  lum *= mix(.72, 1.12, stain);
  float h = -.0022 * (1. - fine) - .003 * (1. - rings) * .4 - .004 * knot;
  ${
    rows
      ? `float seam = min(fv, 1. - fv) * ${plank.toFixed(3)};
  float butt = min(fu, 1. - fu) * ${(length / 2).toFixed(3)};
  float edge = min(seam, butt);
  float inside = smoothstep(.002, .017, edge);
  lum *= mix(.28, 1., smoothstep(.001, .011, edge));
  h += -.018 * (1. - inside) + (id - .5) * .006;
  /* Nail heads, two at each end of a plank. */
  float nx = (min(fu, 1. - fu) * ${(length / 2).toFixed(3)}) - .07, ny = (abs(fv - .5) - .28) * ${plank.toFixed(3)};
  float nail = smoothstep(.013, .008, length(vec2(nx, ny)));
  lum *= 1. - .55 * nail; h += .004 * nail;`
      : ''
  }
  return vec4(vec3(1.05, .99, .9) * lum, h);
}`;

/** Cut stone in courses. */
const masonry = (cols: number, rows: number, cell: readonly [number, number], joint: number, rough: number) => /* glsl */ `
vec4 gen(vec2 uv){
  vec2 c = uv * vec2(${cols.toFixed(1)}, ${rows.toFixed(1)});
  float row = floor(c.y); c.x += .5 * mod(row, 2.) + (h11(row + 7.) - .5) * .35;
  vec2 id = vec2(mod(floor(c.x), ${cols.toFixed(1)}), row); vec2 f = fract(c);
  /* Uneven joints: each end of a stone is shifted, so no two are the same length. */
  float cut = .16 * (h21(id + 2.) - .5), next = .16 * (h21(vec2(mod(id.x + 1., ${cols.toFixed(1)}), row) + 2.) - .5);
  f.x = (f.x - cut) / (1. + next - cut);
  if (f.x < 0.) { id.x = mod(id.x - 1., ${cols.toFixed(1)}); f.x = 1. + f.x; } else if (f.x > 1.) { id.x = mod(id.x + 1., ${cols.toFixed(1)}); f.x -= 1.; }
  float t = h21(id + 1.);
  float wob = (fbm(uv * 24., vec2(24.), 3) - .5) * .06;
  vec2 e = min(f, 1. - f) * vec2(${cell[0].toFixed(3)}, ${cell[1].toFixed(3)});
  float corner = .05; vec2 q = max(corner - e, 0.);
  float edge = (e.x < corner && e.y < corner) ? corner - length(q) : min(e.x, e.y);
  edge += wob;
  float face = smoothstep(${joint.toFixed(3)}, ${(joint + 0.045).toFixed(3)}, edge);
  float n = fbm(uv * 12., vec2(12.), 6), sp = fbm(uv * 90., vec2(90.), 3);
  float pits = smoothstep(.62, .8, fbm(uv * 40. + 5., vec2(40.), 3));
  float lum = mix(.62, 1.16, n) * mix(.76, 1.16, t) * mix(.86, 1.12, sp);
  lum *= mix(.34, 1., face); lum *= 1. - .3 * pits;
  vec3 tint = mix(vec3(1.04, 1., .92), vec3(.93, .98, 1.06), h21(id + 9.));
  float h = .03 * face + ${rough.toFixed(3)} * (n - .5) + .003 * sp - .006 * pits + (t - .5) * .012;
  return vec4(tint * lum, h);
}`;

const plaster = /* glsl */ `
vec4 gen(vec2 uv){
  float n = fbm(uv * 5., vec2(5.), 6), fine = fbm(uv * 60., vec2(60.), 3);
  float runs = fbm(vec2(uv.x * 26., uv.y * 2.), vec2(26., 2.), 4);
  float crackle = ridge(uv * 4. + fbm(uv * 8., vec2(8.), 3) * .0, vec2(4.), 5);
  float crack = smoothstep(.985, 1., crackle) * smoothstep(.5, .62, fbm(uv * 3. + 9., vec2(3.), 3));
  /* Where the plaster has come away. */
  float gone = smoothstep(.655, .675, fbm(uv * 4. + 2., vec2(4.), 5));
  float lum = mix(.66, 1.14, n) * mix(.84, 1.07, runs) * mix(.93, 1.06, fine);
  vec3 col = vec3(lum) * mix(vec3(1.), vec3(.86, .94, .86), smoothstep(.55, .8, runs) * .5);
  col = mix(col, vec3(.6, .46, .37) * mix(.6, 1.2, fine), gone);
  col *= 1. - .6 * crack;
  return vec4(col, .012 * n + .005 * fine - .018 * gone - .008 * crack);
}`;

const rock = /* glsl */ `
vec4 gen(vec2 uv){
  float n = fbm(uv * 4., vec2(4.), 7), r = ridge(uv * vec2(3., 6.) + 4., vec2(3., 6.), 6), sp = fbm(uv * 70., vec2(70.), 3);
  float lines = fbm(vec2(uv.x * 3., uv.y * 22.), vec2(3., 22.), 4);
  float lum = mix(.55, 1.25, n) * mix(.78, 1.12, lines) * mix(.86, 1.12, sp) * mix(1., .74, smoothstep(.9, 1., r));
  vec3 tint = mix(vec3(1.08, .98, .86), vec3(.9, .97, 1.05), smoothstep(.35, .65, fbm(uv * 3. + 8., vec2(3.), 4)));
  return vec4(tint * lum, .10 * n + .05 * lines - .06 * smoothstep(.88, 1., r) + .008 * sp);
}`;

const moss = /* glsl */ `
vec4 gen(vec2 uv){
  vec2 a = cells(uv * 26., vec2(26.)), b = cells(uv * 60. + .5, vec2(60.));
  float n = fbm(uv * 6., vec2(6.), 5);
  float tuft = (1. - a.x) * .6 + (1. - b.x) * .4;
  vec3 col = mix(vec3(.028, .05, .014), vec3(.125, .175, .04), smoothstep(.3, .95, tuft) * mix(.55, 1.2, n));
  col = mix(col, vec3(.19, .17, .05), smoothstep(.58, .75, n) * .45);
  return vec4(col, .05 * tuft + .05 * n);
}`;

/** What a wave pattern does to the water's normal. */
const ripple = /* glsl */ `
vec4 gen(vec2 uv){
  float s = fbm(uv * vec2(6., 9.), vec2(6., 9.), 5) + .35 * ridge(uv * vec2(9., 14.) + 3., vec2(9., 14.), 4);
  return vec4(vec3(s), s);
}`;

/** Clay tiles in rows, 25 cm wide and 42 cm up the slope: half pipes, each row lying over the one below. */
const tiles = /* glsl */ `
vec4 gen(vec2 uv){
  vec2 c = uv * vec2(8., 6.); vec2 id = floor(c); vec2 f = fract(c);
  float t = h21(mod(id, vec2(8., 6.)) + 3.); float across = (f.x - .5) * 2.;
  float round = sqrt(max(0., 1. - across * across * .94));
  float lip = smoothstep(0., .07, f.y);
  float n = fbm(uv * 14., vec2(14.), 5), sp = fbm(uv * 70., vec2(70.), 3);
  float lum = mix(.62, 1.2, t) * mix(.7, 1.12, n) * mix(.9, 1.08, sp) * mix(.35, 1., smoothstep(.0, .45, round)) * mix(.45, 1., lip);
  vec3 col = mix(vec3(1.), vec3(.62, .8, .5), smoothstep(.56, .74, fbm(uv * 6. + 8., vec2(6.), 4)) * .6);
  return vec4(col * lum, .075 * round + .03 * (1. - f.y) * lip + .004 * n);
}`;

/** Wet ground: ripples left by the tide, small stones and holes. */
const silt = /* glsl */ `
vec4 gen(vec2 uv){
  float n = fbm(uv * 5., vec2(5.), 6), w = fbm(uv * 4. + 7., vec2(4.), 4);
  float r = .5 + .5 * sin((uv.y * 22. + w * 7.) * 6.2831); float peb = smoothstep(.3, .12, cells(uv * 26., vec2(26.)).x) * step(.55, n);
  float lum = mix(.62, 1.18, n) * mix(.84, 1.08, r) * mix(1., 1.25, peb);
  return vec4(vec3(1., .98, .93) * lum, .02 * r + .05 * n + .02 * peb);
}`;

/** Standing water. r: puddle, g: the damp round it. */
const wet = /* glsl */ `
vec4 gen(vec2 uv){
  float n = fbm(uv * 5. + 2., vec2(5.), 6);
  return vec4(smoothstep(.605, .625, n), smoothstep(.5, .61, n), 0., 1.);
}`;

/** What the recipes' colours are divided by, so that they fit in eight bits. Materials multiply it back. */
export const COLOUR_RANGE = 1.6;

export interface Surface {
  map: Texture;
  normalMap: Texture | null;
}

/** Bakes every surface at `size` pixels. `normals` off leaves the normal maps out, for the lowest tier. */
export function bakeSurfaces(gl: WebGLRenderer, size: number, normals: boolean) {
  const quad = new FullScreenQuad();
  const targets: WebGLRenderTarget[] = [];
  const before = { target: gl.getRenderTarget(), tone: gl.toneMapping };
  gl.toneMapping = NoToneMapping;

  const bake = (w: number, h: number, gen: string, keep: boolean, uniforms: Record<string, { value: unknown }> = {}, finish = 'c') => {
    const rt = new WebGLRenderTarget(w, h, {
      type: keep ? UnsignedByteType : HalfFloatType,
      generateMipmaps: keep,
      minFilter: keep ? LinearMipmapLinearFilter : LinearFilter,
      magFilter: LinearFilter,
      wrapS: RepeatWrapping,
      wrapT: RepeatWrapping,
      anisotropy: Math.min(8, gl.capabilities.getMaxAnisotropy()),
      depthBuffer: false,
    });
    const material = new ShaderMaterial({
      uniforms,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `varying vec2 vUv;\n${NOISE}\n${gen}\nvoid main(){ vec4 c = gen(vUv); gl_FragColor = ${finish}; }`,
      depthTest: false,
      depthWrite: false,
    });
    quad.material = material;
    gl.setRenderTarget(rt);
    quad.render(gl);
    material.dispose();
    if (keep) targets.push(rt);
    return rt;
  };

  /** `metres` is what one tile covers; UVs are in metres. */
  const surface = (metres: readonly [number, number], gen: string, bump: number, slopes = normals): Surface => {
    const [w, h] = [metres[0] > metres[1] * 1.9 ? size * 2 : size, size];
    // Drawn twice: the height needs more than eight bits for its slopes to be smooth.
    const raw = bake(w, h, gen, false);
    const src = { src: { value: raw.texture } };
    const map = bake(w, h, 'uniform sampler2D src; vec4 gen(vec2 uv){ return texture2D(src, uv); }', true, src, `vec4(c.rgb / ${COLOUR_RANGE.toFixed(1)}, 1.)`).texture;
    let normalMap: Texture | null = null;
    if (slopes) {
      normalMap = bake(
        w,
        h,
        `uniform sampler2D src; uniform vec2 k;
        float at(vec2 uv){ return texture2D(src, uv).a; }
        vec4 gen(vec2 uv){ vec2 p = vec2(${(1 / w).toFixed(8)}, ${(1 / h).toFixed(8)});
          return vec4(normalize(vec3((at(uv - vec2(p.x, 0.)) - at(uv + vec2(p.x, 0.))) * k.x, (at(uv - vec2(0., p.y)) - at(uv + vec2(0., p.y))) * k.y, 1.)) * .5 + .5, 1.); }`,
        true,
        { ...src, k: { value: new Vector2((bump * w) / (2 * metres[0]), (bump * h) / (2 * metres[1])) } },
      ).texture;
    }
    raw.dispose();
    for (const t of [map, normalMap]) t?.repeat.set(1 / metres[0], 1 / metres[1]);
    return { map, normalMap };
  };

  const out = {
    planks: surface([4, 2], wood(8, 4, 0.25), 1.4),
    timber: surface([3, 1], wood(0, 3, 1), 2),
    ashlar: surface([4, 3], masonry(4, 6, [1, 0.5], 0.012, 0.035), 1.3),
    flags: surface([4, 4], masonry(4, 5, [1, 0.8], 0.01, 0.014), 1.1),
    plaster: surface([5, 5], plaster, 1.3),
    rock: surface([6, 6], rock, 1),
    roof: surface([2, 2.52], tiles, 0.8),
    silt: surface([5, 5], silt, 0.9),
    moss: bake(size / 2, size / 2, moss, true).texture,
    wet: bake(512, 512, wet, true).texture,
    ripple: surface([1, 1], ripple, 0.06, true),
    dispose: () => targets.forEach((t) => t.dispose()),
  };
  gl.setRenderTarget(before.target);
  gl.toneMapping = before.tone;
  quad.dispose();
  return out;
}

export type Surfaces = ReturnType<typeof bakeSurfaces>;
