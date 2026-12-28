/**
 * Builds the Drowned Choir from their distance fields (figures.glsl): public/assets/characters/choir.glb and the two
 * textures of each figure. Run from the project root: node scripts/assets/choir/build.mjs
 *
 * The field is sampled on the GPU, turned into a mesh (surface nets), reduced, and the small detail that the reduced mesh
 * cannot hold is baked from the field, seen from the front and from the back.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { Document, NodeIO } from '@gltf-transform/core';
import sharp from 'sharp';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';

const OUT = 'public/assets/characters/';
const NAMES = ['coat', 'dress', 'cap'];
const POSES = ['stand', 'left', 'right'];
/** Standing figures are seen close, in light. Strides are only ever seen in the dark, from 7 m or more. */
const TRIANGLES = { stand: 4900, left: 2200, right: 2200 };
const BOX = { x: [-0.48, 0.48], y: [-0.012, 1.808], z: [-0.42, 0.5] };
const H = 0.0065;
const TEX = 1024;
const dims = ['x', 'y', 'z'].map((k) => Math.ceil((BOX[k][1] - BOX[k][0]) / H) + 1);

const browser = await chromium.launch({ args: ['--use-angle=gl', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.error('page:', e.message));
await page.setContent('<canvas></canvas>');
await page.evaluate(
  ({ field, BOX, H, dims, TEX }) => {
    const gl = document.querySelector('canvas').getContext('webgl2');
    if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('no float targets');
    const make = (main) => {
      const p = gl.createProgram();
      const head = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;out vec4 O;uniform int id;\n';
      for (const [t, src] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 a=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(a,0,1);}'], [gl.FRAGMENT_SHADER, head + field + main]]) {
        const s = gl.createShader(t);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      return p;
    };
    const GRAD = `vec3 nor(vec3 p,float e){vec2 k=vec2(1,-1);return normalize(k.xyy*fig(p+k.xyy*e,id).x+k.yyx*fig(p+k.yyx*e,id).x+k.yxy*fig(p+k.yxy*e,id).x+k.xxx*fig(p+k.xxx*e,id).x);}
      float ao(vec3 p,vec3 N){float a=0.,s=1.;for(int i=1;i<6;i++){float h=.012*float(i*i)*.6;a+=(h-fig(p+N*h,id).x)*s;s*=.72;}return clamp(1.-3.2*a,0.,1.);}
      vec3 paint(vec3 p,vec3 N,float m){return pow(clamp(albedo(p,m)*mix(.35,1.,ao(p,N)),0.,1.),vec3(1./2.2));}`;
    const slice = make(`uniform float z;void main(){vec3 p=vec3(${BOX.x[0]},${BOX.y[0]},z)+vec3(floor(gl_FragCoord.xy)*${H},0.);O=vec4(fig(p,id),0.,1.);}`);
    const points = make(`${GRAD}uniform sampler2D P;uniform int what;void main(){vec3 p=texelFetch(P,ivec2(gl_FragCoord.xy),0).xyz;
      if(what==0){for(int i=0;i<4;i++)p-=nor(p,.002)*fig(p,id).x*.8;O=vec4(p,1.);return;}
      vec3 N=nor(p,.004);if(what==1){O=vec4(N,1.);return;}O=vec4(paint(p,N,fig(p,id).y),fig(p,id).y);}`);
    const bake = make(`${GRAD}uniform float side;uniform int what;void main(){vec2 u=gl_FragCoord.xy/vec2(${TEX / 2}.,${TEX}.);
      vec3 p=vec3(mix(${BOX.x[0]},${BOX.x[1]},u.x),mix(${BOX.y[0]},${BOX.y[1]},u.y),side*.55);float t=0.;bool hit=false;
      for(int i=0;i<500;i++){float d=fig(p,id).x;if(d<.0003){hit=true;break;}p.z-=side*d*.45;t+=d*.45;if(t>1.1)break;}
      if(!hit){O=vec4(0);return;}vec3 N=nor(p,.0009);O=what==0?vec4(paint(p,N,fig(p,id).y),1.):vec4(N.xy*.5+.5,(p.z-(${BOX.z[0]}))/${BOX.z[1] - BOX.z[0]},1.);}`);
    const target = (w, h, float) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.NEAREST);
      gl.texStorage2D(gl.TEXTURE_2D, 1, float ? gl.RGBA32F : gl.RGBA8, w, h);
      const f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      return { f, t };
    };
    const use = (p, set) => {
      gl.useProgram(p);
      for (const [k, v] of Object.entries(set)) (['z', 'side'].includes(k) ? gl.uniform1f : gl.uniform1i).call(gl, gl.getUniformLocation(p, k), v);
    };
    const [NX, NY, NZ] = dims;
    const grid = target(NX, NY, true);
    window.mesh = (id, pose) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, grid.f);
      gl.viewport(0, 0, NX, NY);
      const D = new Float32Array(NX * NY * NZ);
      const row = new Float32Array(NX * NY * 4);
      for (let k = 0; k < NZ; k++) {
        use(slice, { id, pose, drops: 0, z: BOX.z[0] + k * H });
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.readPixels(0, 0, NX, NY, gl.RGBA, gl.FLOAT, row);
        for (let i = 0; i < NX * NY; i++) D[k * NX * NY + i] = row[i * 4];
      }
      const at = (i, j, k) => D[(k * NY + j) * NX + i];
      const index = new Int32Array(D.length).fill(-1);
      const pos = [];
      for (let k = 0; k < NZ - 1; k++) for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) {
        const v = [];
        for (let c = 0; c < 8; c++) v.push(at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2)));
        const inside = v.filter((d) => d < 0).length;
        if (!inside || inside === 8) continue;
        let n = 0; const s = [0, 0, 0];
        for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) {
          const b = a | bit;
          if (b === a || v[a] < 0 === v[b] < 0) continue;
          const t = v[a] / (v[a] - v[b]);
          s[0] += (a & 1) + (bit === 1 ? t : 0); s[1] += ((a >> 1) & 1) + (bit === 2 ? t : 0); s[2] += (a >> 2) + (bit === 4 ? t : 0);
          n++;
        }
        index[(k * NY + j) * NX + i] = pos.length / 3;
        pos.push(BOX.x[0] + (i + s[0] / n) * H, BOX.y[0] + (j + s[1] / n) * H, BOX.z[0] + (k + s[2] / n) * H);
      }
      const tri = [];
      const step = [1, NX, NX * NY];
      for (let k = 1; k < NZ - 1; k++) for (let j = 1; j < NY - 1; j++) for (let i = 1; i < NX - 1; i++) {
        const o = (k * NY + j) * NX + i;
        for (let a = 0; a < 3; a++) {
          const d0 = D[o], d1 = D[o + step[a]];
          if (d0 < 0 === d1 < 0) continue;
          const u = step[(a + 1) % 3], w = step[(a + 2) % 3];
          const q = [index[o - u - w], index[o - w], index[o], index[o - u]];
          if (q.some((n) => n < 0)) continue;
          if (d0 < 0) tri.push(q[0], q[1], q[2], q[0], q[2], q[3]); else tri.push(q[0], q[2], q[1], q[0], q[3], q[2]);
        }
      }
      return { pos: run(id, pose, pos, 0), tri };
    };
    const run = (id, pose, pos, what) => {
      const n = pos.length / 3, w = 1024, h = Math.ceil(n / w);
      const data = new Float32Array(w * h * 4);
      for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) data[i * 4 + c] = pos[i * 3 + c];
      const src = target(w, h, true), dst = target(w, h, true);
      gl.bindTexture(gl.TEXTURE_2D, src.t);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.FLOAT, data);
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.f);
      gl.viewport(0, 0, w, h);
      use(points, { id, pose, drops: 0, what, P: 0 });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, data);
      const out = [];
      for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) out.push(data[i * 4 + c]);
      return out;
    };
    window.run = run;
    window.bake = (id, what) => {
      const half = TEX / 2;
      const t = target(TEX, TEX, false);
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.f);
      const px = new Uint8Array(TEX * TEX * 4);
      const one = new Uint8Array(half * TEX * 4);
      for (const s of [0, 1]) {
        gl.viewport(0, 0, half, TEX);
        use(bake, { id, pose: 0, drops: 0, what, side: s ? -1 : 1 });
        gl.enable(gl.SCISSOR_TEST);
        for (let y = 0; y < TEX; y += 128) { gl.scissor(0, y, half, 128); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish(); }
        gl.disable(gl.SCISSOR_TEST);
        gl.readPixels(0, 0, half, TEX, gl.RGBA, gl.UNSIGNED_BYTE, one);
        // Spread the edge outward, so the reduced outline never samples nothing.
        for (let pass = 0; pass < 24; pass++) {
          const was = one.slice();
          for (let y = 0; y < TEX; y++) for (let x = 0; x < half; x++) {
            const o = (y * half + x) * 4;
            if (was[o + 3]) continue;
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const nx = x + dx, ny = y + dy, m = (ny * half + nx) * 4;
              if (nx < 0 || ny < 0 || nx >= half || ny >= TEX || !was[m + 3]) continue;
              one.set(was.subarray(m, m + 4), o);
              break;
            }
          }
        }
        // Rows top down, as an image is stored.
        for (let y = 0; y < TEX; y++) px.set(one.subarray(y * half * 4, (y + 1) * half * 4), ((TEX - 1 - y) * TEX + s * half) * 4);
      }
      let text = '';
      for (let i = 0; i < px.length; i += 32768) text += String.fromCharCode(...px.subarray(i, i + 32768));
      return btoa(text);
    };
  },
  { field: readFileSync(new URL('./figures.glsl', import.meta.url), 'utf8'), BOX, H, dims, TEX },
);

await MeshoptSimplifier.ready;
const doc = new Document();
doc.getRoot().getAsset().generator = 'scripts/assets/choir/build.mjs';
const buffer = doc.createBuffer();
const scene = doc.createScene('choir');
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

for (const [id, name] of NAMES.entries()) {
  for (const [pose, stance] of POSES.entries()) {
    const { pos, tri } = await page.evaluate(([id, pose]) => window.mesh(id, pose), [id, pose]);
    // The face and hands are swollen for the reduction only, so they keep their share of the triangles.
    const n = pos.length / 3;
    const swollen = new Float32Array(pos);
    const top = id === 2 ? 1.36 : 1.45;
    for (let i = 0; i < n; i++) {
      const [x, y, z] = pos.slice(i * 3, i * 3 + 3);
      const head = smooth(top, top + 0.08, y) * (Math.abs(x) < 0.15 ? 1 : 0);
      const hand = id === 1 ? smooth(0.14, 0.2, z) * smooth(0.78, 0.82, y) * smooth(1, 0.96, y) : smooth(0.2, 0.225, Math.abs(x)) * smooth(0.83, 0.8, y) * smooth(0.55, 0.57, y);
      const c = head ? [0, top + 0.15, 0.08] : [id === 1 ? 0 : Math.sign(x) * 0.25, 0.75, id === 1 ? 0.2 : 0.05];
      const k = head * 1.5 + hand * 0.6;
      [x, y, z].forEach((v, a) => (swollen[i * 3 + a] = v + (v - c[a]) * k));
    }
    const [kept] = MeshoptSimplifier.simplify(new Uint32Array(tri), swollen, 3, TRIANGLES[stance] * 3, 1, []);
    const used = [...new Set(kept)];
    const p = used.flatMap((i) => pos.slice(i * 3, i * 3 + 3));
    const [normals, colours] = await page.evaluate(([id, pose, p]) => [window.run(id, pose, p, 1), window.run(id, pose, p, 2)], [id, pose, p]);
    const slot = new Map(used.map((v, i) => [v, i]));
    // Each triangle takes its detail from the front view or the back one.
    const verts = new Map(); const P = [], N = [], C = [], T = [], I = [];
    for (let f = 0; f < kept.length; f += 3) {
      const three = [0, 1, 2].map((k) => slot.get(kept[f + k]));
      const back = three.reduce((s, v) => s + normals[v * 3 + 2], 0) < 0 ? 1 : 0;
      for (const v of three) {
        const key = v * 2 + back;
        if (!verts.has(key)) {
          verts.set(key, P.length / 3);
          const [x, y, z] = p.slice(v * 3, v * 3 + 3);
          P.push(x, y, z);
          N.push(...normals.slice(v * 3, v * 3 + 3).map((c) => Math.round(c * 127)), 0);
          C.push(...colours.slice(v * 3, v * 3 + 3).map((c) => Math.round(Math.pow(c, 2.2) * 255)), 255);
          T.push(Math.round((((x - BOX.x[0]) / (BOX.x[1] - BOX.x[0])) * 0.5 + back * 0.5) * 65535), Math.round((1 - (y - BOX.y[0]) / (BOX.y[1] - BOX.y[0])) * 65535));
        }
        I.push(verts.get(key));
      }
    }
    if ([...P, ...N].some((v) => !Number.isFinite(v))) throw new Error(`${name}-${stance}: a broken vertex`);
    const acc = (type, array, norm = false) => doc.createAccessor().setType(type).setArray(array).setNormalized(norm).setBuffer(buffer);
    const prim = doc.createPrimitive()
      .setAttribute('POSITION', acc('VEC3', new Float32Array(P)))
      .setAttribute('NORMAL', acc('VEC3', new Int8Array(N.filter((_, i) => i % 4 !== 3)), true))
      .setAttribute('COLOR_0', acc('VEC4', new Uint8Array(C), true))
      .setAttribute('TEXCOORD_0', acc('VEC2', new Uint16Array(T), true))
      .setIndices(acc('SCALAR', new Uint16Array(I)));
    scene.addChild(doc.createNode(`${name}-${stance}`).setMesh(doc.createMesh(`${name}-${stance}`).addPrimitive(prim)));
    console.log(`${name}-${stance}: ${tri.length / 3} -> ${I.length / 3} triangles, ${P.length / 3} vertices`);
  }
  for (const [what, file] of [[0, 'colour'], [1, 'detail']]) {
    const raw = Buffer.from(await page.evaluate(([id, what]) => window.bake(id, what), [id, what]), 'base64');
    const img = sharp(raw, { raw: { width: TEX, height: TEX, channels: 4 } }).removeAlpha();
    await img.webp(what ? { nearLossless: true, quality: 60 } : { quality: 88, smartSubsample: true }).toFile(`${OUT}choir-${name}-${file}.webp`);
  }
}
await browser.close();
writeFileSync(`${OUT}choir.glb`, await new NodeIO().writeBinary(doc));
