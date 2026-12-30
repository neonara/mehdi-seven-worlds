/**
 * The handgun and the assault rifle as they are carried: parented to the left hand's bone (where the pipe sits),
 * shown while a firearm is the weapon in hand, and moved by code for the shot, the slide or bolt and the reload.
 * The models have no animation of their own (scripts/assets/weapons); everything here is a transform on a named part.
 * Pure of the game's rules: it is told what is happening and draws it.
 */
import {
  AdditiveBlending,
  CanvasTexture,
  Group,
  type Mesh,
  Sprite,
  SpriteMaterial,
  type Object3D,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Firearm } from '../../core/combat/arsenal';

const SHIPPED = `${import.meta.env.BASE_URL}assets/weapons/`;
export const GUN_URL: Record<Firearm, string> = { handgun: `${SHIPPED}handgun.glb`, rifle: `${SHIPPED}rifle.glb`, bazooka: `${SHIPPED}bazooka.glb` };

/**
 * Where each gun sits in the hand bone's space. `scale` turns the model's metres into the rig's units. Found by eye
 * against the pipe's grip (see window.__held under ?debug), so they are numbers to tune, not to derive.
 */
export interface Hold {
  pos: [number, number, number];
  /** Euler XYZ, radians. */
  rot: [number, number, number];
  scale: number;
}

export const HOLD: Record<Firearm, Hold> = {
  handgun: { pos: [0.033, 0.12, -0.034], rot: [1.134, -0.372, -1.647], scale: 1 },
  rifle: { pos: [0.002, 0.098, -0.021], rot: [1.134, -0.372, -1.647], scale: 1 },
  bazooka: { pos: [0.002, 0.098, -0.021], rot: [1.134, -0.372, -1.647], scale: 1 },
};

/** What the gun does, in model metres and radians, at full effect. */
const MOTION = {
  handgun: { kick: 0.035, lift: 0.22, slide: 0.032, bolt: 0, flash: 0.1 },
  rifle: { kick: 0.03, lift: 0.1, slide: 0, bolt: 0.05, flash: 0.14 },
  bazooka: { kick: 0.07, lift: 0.16, slide: 0, bolt: 0, flash: 0.2 },
} as const;
/** How fast a shot's kick settles (per second), and how long the flash lasts. */
const SETTLE = 16;
const FLASH_SECONDS = 0.05;

export interface HeldState {
  /** Which gun is in hand, or null for none (the pipe, or empty hands). */
  gun: Firearm | null;
  /** 0..1 how far a reload has got, 0 when not reloading. */
  reload: number;
  /** Rounds left in the magazine: an empty gun keeps its slide or bolt back. */
  mag: number;
}

interface Piece {
  root: Group;
  /** Moves for the kick and the reload. */
  sway: Group;
  slide?: Object3D;
  bolt?: Object3D;
  magazine?: Object3D;
  /** The bazooka's: gone from the tube once fired, pushed back in by the reload. */
  rocket?: Object3D;
  muzzle?: Object3D;
  flash: Sprite;
  slidePos: number;
  boltPos: number;
  magPos: number;
  kick: number;
  flashLeft: number;
}

function flashSprite() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const c = canvas.getContext('2d')!;
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,250,220,1)');
  g.addColorStop(0.3, 'rgba(255,200,110,0.85)');
  g.addColorStop(1, 'rgba(255,140,40,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  const sprite = new Sprite(
    new SpriteMaterial({ map: new CanvasTexture(canvas), blending: AdditiveBlending, depthWrite: false, fog: false, transparent: true }),
  );
  sprite.visible = false;
  return sprite;
}

/**
 * Loads both guns and hangs them on `hand`. `prepare` is called for every mesh (depth slice, no flashlight beam).
 * Until a model has loaded its gun simply does not show; the caller keeps the hands empty only then.
 */
export function createHeldGuns(hand: Object3D, prepare: (mesh: Mesh) => void) {
  const pieces: Partial<Record<Firearm, Piece>> = {};
  const loader = new GLTFLoader();
  let alive = false;

  function load(id: Firearm) {
    void loader.loadAsync(GUN_URL[id]).then((gltf) => {
      if (!alive || pieces[id]) return;
      const sway = new Group();
      const model = gltf.scene;
      model.traverse((o) => {
        o.frustumCulled = false;
        if ((o as Mesh).isMesh) prepare(o as Mesh);
      });
      sway.add(model);
      const root = new Group();
      root.add(sway);
      root.visible = false;
      const flash = flashSprite();
      const muzzle = model.getObjectByName('Muzzle') ?? undefined;
      (muzzle ?? model).add(flash);
      flash.scale.setScalar(MOTION[id].flash);
      flash.onBeforeRender = (renderer) => renderer.getContext().depthRange(0, 0.05);
      flash.onAfterRender = (renderer) => renderer.getContext().depthRange(0, 1);
      hand.add(root);
      const piece: Piece = {
        root,
        sway,
        slide: model.getObjectByName('slide') ?? undefined,
        bolt: model.getObjectByName('bolt') ?? undefined,
        magazine: model.getObjectByName('magazine') ?? undefined,
        rocket: model.getObjectByName('rocket') ?? undefined,
        muzzle,
        flash,
        slidePos: 0,
        boltPos: 0,
        magPos: 0,
        kick: 0,
        flashLeft: 0,
      };
      // Rest positions are what the model was built with; animation is added to them.
      for (const part of [piece.slide, piece.bolt, piece.magazine, piece.rocket]) if (part) part.userData.rest = part.position.clone();
      pieces[id] = piece;
      place(id);
    });
  }

  function place(id: Firearm) {
    const piece = pieces[id];
    if (!piece) return;
    const hold = HOLD[id];
    piece.root.position.set(...hold.pos);
    piece.root.rotation.set(...hold.rot);
    piece.root.scale.setScalar(hold.scale);
  }

  return {
    /** Starts loading the models, and hangs them on the hand as they arrive. Safe to call again after `dispose`. */
    start() {
      alive = true;
      for (const id of Object.keys(GUN_URL) as Firearm[]) if (!pieces[id]) load(id);
    },
    /** A shot: kick, the slide or bolt cycling, a flash at the muzzle. */
    fired(id: Firearm) {
      const piece = pieces[id];
      if (!piece) return;
      piece.kick = 1;
      piece.slidePos = 1;
      piece.boltPos = 1;
      piece.flashLeft = FLASH_SECONDS;
    },
    /** Whether the model for this gun has loaded. */
    ready: (id: Firearm) => !!pieces[id],
    place,
    pieces,
    update(dt: number, state: HeldState) {
      const settle = Math.exp(-SETTLE * dt);
      for (const id of Object.keys(pieces) as Firearm[]) {
        const piece = pieces[id]!;
        const shown = state.gun === id;
        piece.root.visible = shown;
        if (!shown) {
          piece.kick = piece.slidePos = piece.boltPos = piece.flashLeft = 0;
          piece.flash.visible = false;
          continue;
        }
        const motion = MOTION[id];
        piece.kick *= settle;
        piece.slidePos *= Math.exp(-SETTLE * 0.7 * dt);
        piece.boltPos *= Math.exp(-SETTLE * 0.7 * dt);
        piece.flashLeft = Math.max(0, piece.flashLeft - dt);
        piece.flash.visible = piece.flashLeft > 0;
        if (piece.flash.visible) piece.flash.material.rotation = Math.random() * Math.PI * 2;

        // The reload: tip the gun, the magazine drops out and a new one comes up, then it levels.
        const p = state.reload;
        const tip = p <= 0 ? 0 : Math.sin(Math.min(1, p / 0.25) * Math.PI * 0.5) * (p > 0.85 ? Math.max(0, (1 - p) / 0.15) : 1);
        let mag = 0;
        let magHidden = false;
        if (p > 0) {
          if (p < 0.4) mag = -((p - 0.2) / 0.2) * 0.14;
          else if (p < 0.55) magHidden = true;
          else if (p < 0.8) mag = -(1 - (p - 0.55) / 0.25) * 0.14;
          if (p < 0.2) mag = 0;
        }
        piece.sway.position.set(0, -tip * 0.05, piece.kick * motion.kick);
        piece.sway.rotation.set(piece.kick * motion.lift + tip * 0.35, 0, tip * -0.25);
        if (piece.slide) {
          piece.slide.position.copy(piece.slide.userData.rest);
          // An empty pistol's slide stays back, as it does.
          piece.slide.position.z += state.mag <= 0 && p <= 0 ? motion.slide : piece.slidePos * motion.slide;
        }
        if (piece.bolt) piece.bolt.position.copy(piece.bolt.userData.rest).z += piece.boltPos * motion.bolt;
        if (piece.rocket) {
          const out = p > 0 ? Math.max(0, 1 - Math.max(0, p - 0.35) / 0.4) : 0;
          piece.rocket.visible = p > 0 ? p > 0.35 : state.mag > 0;
          piece.rocket.position.copy(piece.rocket.userData.rest).z -= out * 0.3;
        }
        if (piece.magazine) {
          piece.magazine.visible = !magHidden;
          piece.magazine.position.copy(piece.magazine.userData.rest).y += mag;
        }
      }
    },
    dispose() {
      alive = false;
      for (const id of Object.keys(pieces) as Firearm[]) {
        pieces[id]?.root.removeFromParent();
        delete pieces[id];
      }
    },
  };
}
