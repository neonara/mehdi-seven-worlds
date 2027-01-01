/** Reads a shipped .glb into three's objects, without its textures or skin: nodes, box sizes and clips. For Node. */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { AnimationClip, Object3D, PropertyBinding, QuaternionKeyframeTrack, VectorKeyframeTrack, type KeyframeTrack } from 'three';

export async function readModel(path: string) {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const document = await io.read(path);
  const root = document.getRoot();
  const made = new Map<unknown, Object3D>();
  const scene = new Object3D();
  type Node = ReturnType<typeof root.listNodes>[number];
  const build = (node: Node): Object3D => {
    const o = new Object3D();
    o.name = PropertyBinding.sanitizeNodeName(node.getName());
    o.position.fromArray(node.getTranslation());
    o.quaternion.fromArray(node.getRotation());
    o.scale.fromArray(node.getScale());
    const points: number[] = [];
    for (const p of node.getMesh()?.listPrimitives() ?? []) points.push(...Array.from(p.getAttribute('POSITION')!.getArray()!));
    o.userData.points = points;
    made.set(node, o);
    for (const child of node.listChildren()) o.add(build(child));
    return o;
  };
  for (const node of root.listScenes()[0].listChildren()) scene.add(build(node));
  const clips = root.listAnimations().map((a) => {
    const tracks: KeyframeTrack[] = [];
    let length = 0;
    for (const channel of a.listChannels()) {
      const target = made.get(channel.getTargetNode());
      const sampler = channel.getSampler()!;
      const times = Array.from(sampler.getInput()!.getArray()!);
      const values = Array.from(sampler.getOutput()!.getArray()!);
      length = Math.max(length, times[times.length - 1]);
      if (!target) continue;
      const path = channel.getTargetPath();
      if (path === 'rotation') tracks.push(new QuaternionKeyframeTrack(`${target.name}.quaternion`, times, values));
      else tracks.push(new VectorKeyframeTrack(`${target.name}.${path === 'translation' ? 'position' : 'scale'}`, times, values));
    }
    return new AnimationClip(a.getName(), length, tracks);
  });
  return { scene, clips };
}
