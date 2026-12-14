/**
 * Dev-only preview of the Watcher and its animations, not part of the build.
 *   npm run dev, then /tools/watcher.html
 */
import {
  Color,
  DirectionalLight,
  FogExp2,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Scene,
  Timer,
  WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { CLIPS, createAnimator, type ClipName } from '../src/levels/level01/watcher/animator';

const renderer = new WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
document.body.append(renderer.domElement);

const scene = new Scene();
const camera = new PerspectiveCamera(35, innerWidth / innerHeight, 0.05, 100);
scene.background = new Color('#222c40');
scene.fog = new FogExp2('#222c40', 0.028);
const sky = new HemisphereLight('#9fb4e8', '#2a2623', 2.3);
scene.add(sky);
const moon = new DirectionalLight('#a9bff2', 1.7);
moon.position.set(-25, 30, 18);
const lamp = new PointLight('#ffa550', 30, 18, 2);
lamp.position.set(2.2, 3.3, 1.8);
const ground = new Mesh(new PlaneGeometry(60, 60), new MeshStandardMaterial({ color: '#1c1f24', roughness: 0.4 }));
ground.rotation.x = -Math.PI / 2;
scene.add(moon, lamp, ground);

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const gltf = await loader.loadAsync('/game_media/trials/watcher/watcher.glb');
gltf.scene.traverse((o) => (o.frustumCulled = false));
scene.add(gltf.scene);
const animator = createAnimator(gltf.scene, gltf.animations);

const nav = document.querySelector('nav')!;
let chosen: ClipName = 'idle';
const choose = (name: ClipName) => {
  chosen = name;
  // Replay one-shot clips when pressed again.
  if (animator.clip === name) animator.play('idle');
  animator.play(name);
  for (const b of nav.querySelectorAll('button[data-clip]')) b.setAttribute('aria-pressed', String(b.textContent === name));
};
for (const name of Object.keys(CLIPS) as ClipName[]) {
  const button = document.createElement('button');
  button.textContent = name;
  button.dataset.clip = name;
  button.onclick = () => choose(name);
  nav.append(button);
}
choose(chosen);

const bright = document.createElement('button');
bright.textContent = 'bright light';
bright.onclick = () => {
  const on = sky.intensity < 5;
  sky.intensity = on ? 9 : 2.3;
  sky.color.set(on ? '#ffffff' : '#9fb4e8');
  bright.setAttribute('aria-pressed', String(on));
};
nav.append(bright);

let yaw = 0.5;
let zoom = 6;
const pointers = new Map<number, { x: number; y: number }>();
const spread = () => {
  const [a, b] = [...pointers.values()];
  return Math.hypot(a.x - b.x, a.y - b.y);
};
renderer.domElement.onpointerdown = (e) => pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
renderer.domElement.onpointerup = renderer.domElement.onpointercancel = (e) => pointers.delete(e.pointerId);
renderer.domElement.onpointermove = (e) => {
  const last = pointers.get(e.pointerId);
  if (!last) return;
  const before = pointers.size === 2 ? spread() : 0;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (before) zoom = Math.max(1.2, Math.min(12, (zoom * before) / spread()));
  else yaw -= (e.clientX - last.x) * 0.01;
};
renderer.domElement.onwheel = (e) => (zoom = Math.max(1.2, Math.min(12, zoom + e.deltaY * 0.004)));
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

const timer = new Timer();
renderer.setAnimationLoop((time) => {
  timer.update(time);
  animator.update(Math.min(timer.getDelta(), 0.1));
  const height = zoom < 3 ? 1.85 : 1.25;
  camera.position.set(Math.sin(yaw) * zoom, height + zoom * 0.06, Math.cos(yaw) * zoom);
  camera.lookAt(0, height, 0);
  renderer.render(scene, camera);
});
document.body.dataset.ready = 'true';
