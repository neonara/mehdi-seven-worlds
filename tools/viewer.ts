/**
 * Dev-only model comparison, not part of the build.
 *   npm run dev, then /tools/viewer.html?models=/path/a.glb,/path/b.glb&yaw=35
 * Add &night=1 to light the models the way the village does.
 */
import {
  Box3,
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
  Vector3,
  WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const params = new URLSearchParams(location.search);
const urls = (params.get('models') ?? '').split(',').filter(Boolean);
const night = params.has('night');
const yaw = (Number(params.get('yaw') ?? 35) * Math.PI) / 180;
const width = innerWidth / Math.max(1, urls.length);

const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setScissorTest(true);
document.body.append(renderer.domElement);

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
let frame: { centre: Vector3; radius: number; floor: number } | null = null;

for (const [i, url] of urls.entries()) {
  const model = (await loader.loadAsync(url)).scene;
  const scene = new Scene();
  scene.add(model);
  // The first model sets the framing so that the others are compared at the same scale.
  if (!frame) {
    const box = new Box3().setFromObject(model);
    frame = {
      centre: box.getCenter(new Vector3()),
      radius: box.getSize(new Vector3()).length() / 2,
      floor: box.min.y,
    };
  }
  const { centre, radius, floor } = frame;

  if (night) {
    scene.background = new Color('#222c40');
    scene.fog = new FogExp2('#222c40', 0.024);
    scene.add(new HemisphereLight('#9fb4e8', '#2a2623', 2.4));
    const moon = new DirectionalLight('#a9bff2', 1.8);
    moon.position.set(-25, 30, 18);
    const lamp = new PointLight('#ffa550', 40, 18, 2);
    lamp.position.set(centre.x + 3, floor + 3.3, centre.z + 2);
    const ground = new Mesh(
      new PlaneGeometry(60, 60),
      new MeshStandardMaterial({ color: '#1c1f24', roughness: 0.4 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = floor - 0.001;
    scene.add(moon, lamp, ground);
  } else {
    scene.background = new Color('#46464e');
    scene.add(new HemisphereLight('#ffffff', '#555555', 2.2));
    const key = new DirectionalLight('#ffffff', 1.8);
    key.position.set(2, 3, 4);
    scene.add(key);
  }

  const camera = new PerspectiveCamera(30, width / innerHeight, 0.01, 200);
  const distance = (radius / Math.sin((15 * Math.PI) / 180)) * Math.max(1, innerHeight / width);
  camera.position.set(
    centre.x + Math.sin(yaw) * distance,
    centre.y + distance * 0.28,
    centre.z + Math.cos(yaw) * distance,
  );
  camera.lookAt(centre);
  renderer.setViewport(i * width, 0, width, innerHeight);
  renderer.setScissor(i * width, 0, width, innerHeight);
  renderer.render(scene, camera);
}
document.body.dataset.ready = 'true';
