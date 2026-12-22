// A local-only stand-in for the rescue robot: a flying suit loaded from
// assets/local/rescuer.glb, with music from assets/local/rescue-music.mp3.
// Both are only looked for when the site runs on this machine, so the
// published site keeps the robot.
//
// The model is expected to be static mesh(es) standing in an A-pose, facing
// +z. It is fitted to size here and given a small shoulder rig, so it can fly
// with its arms back and hold the plane up overhead, plus boot jets, palm
// glows and a chest light. It has the robot's interface (root, pose, lean,
// update), so the plane doesn't know which one turned up.
import {
  GLTFLoader, Group, Mesh, SkinnedMesh, Skeleton, Bone, Box3, Vector3, Float32BufferAttribute,
  Uint16BufferAttribute, Euler, ConeGeometry, SphereGeometry, MeshBasicMaterial, AdditiveBlending,
  Sprite, SpriteMaterial, CanvasTexture,
} from '../../vendor/three.min.js';

// Found from this file, not the page, so the page can live at any path.
export const LOCAL_RESCUER = new URL('../../local/rescuer.glb', import.meta.url).href;
export const LOCAL_MUSIC = new URL('../../local/rescue-music.mp3', import.meta.url).href; // played as he flies in
const HEIGHT = 3.6; // hands overhead reach the plane's belly, 3.7 m above his feet

// Only on this machine, and not when the robot is asked for (?robot).
export function localRescuerWanted() {
  if (new URLSearchParams(location.search).has('robot')) return false;
  return true
}

export async function loadSuit(scene) {
  const gltf = await new GLTFLoader().loadAsync(LOCAL_RESCUER);
  const suit = new Suit(gltf, scene);
  suit.music = LOCAL_MUSIC;
  return suit;
}

// A soft round glow, white in the middle fading out through pale blue.
function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.22, 'rgba(190,232,255,0.85)');
  r.addColorStop(1, 'rgba(120,200,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
}

const smooth = (x, a, b) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// How much a vertex belongs to the arm on its side, by its height (as a
// fraction of the whole) and distance out from the middle (also in heights).
// Below the armpit there is a clear gap between arm and body, and the split
// runs down it; over the shoulder the arm fades into the body.
function armWeight(ax, f) {
  if (f < 0.38) return 0;
  const mid = 0.12 + Math.max(0, 0.7 - f) * 0.16 + smooth(f, 0.7, 0.74) * 0.0125;
  const band = 0.008 + smooth(f, 0.66, 0.74) * 0.06;
  return smooth((ax - mid) / band + 0.5, 0, 1) * (1 - smooth(f, 0.74, 0.86));
}

// Arm angles for each pose, for the arm on +x (the other mirrors it).
// z raises the arm out to the side and over; x swings it back.
const POSES = {
  fall: { x: 0.5, z: -0.08, palms: 1 }, // flying: arms back, palms firing
  'holding-both': { x: -0.08, z: 2.78, palms: 0 }, // hands up on the plane
};

export class Suit {
  constructor(gltf, scene) {
    this.root = new Group();
    this.body = new Group();
    this.root.add(this.body);

    // bake every mesh into the model's space, then fit it: feet on y = 0,
    // centred, HEIGHT tall
    gltf.scene.updateMatrixWorld(true);
    const parts = [];
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      const geo = o.geometry.clone();
      geo.applyMatrix4(o.matrixWorld);
      parts.push({ geo, material: o.material });
    });
    const box = new Box3();
    parts.forEach((p) => {
      p.geo.computeBoundingBox();
      box.union(p.geo.boundingBox);
    });
    const size = box.getSize(new Vector3());
    const s = HEIGHT / size.y;
    const cx = (box.min.x + box.max.x) / 2;
    const cz = (box.min.z + box.max.z) / 2;
    parts.forEach((p) => {
      p.geo.translate(-cx, -box.min.y, -cz);
      p.geo.scale(s, s, s);
    });

    // the rig: a root and one bone per shoulder
    const H = HEIGHT;
    const sole = { l: [], r: [] };
    const hand = { l: null, r: null };
    const shoulderZ = [];
    for (const { geo } of parts) {
      const pos = geo.attributes.position;
      const index = new Uint16Array(pos.count * 4);
      const weight = new Float32Array(pos.count * 4);
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const f = y / H;
        const w = armWeight(Math.abs(x) / H, f);
        index[i * 4 + 1] = x > 0 ? 1 : 2;
        weight[i * 4] = 1 - w;
        weight[i * 4 + 1] = w;
        const side = x > 0 ? 'l' : 'r';
        if (f < 0.015) sole[side].push(x, z);
        if (w > 0.95 && (!hand[side] || y < hand[side].y)) hand[side] = { x, y, z };
        if (w > 0.95 && f > 0.66 && f < 0.72) shoulderZ.push(z);
      }
      geo.setAttribute('skinIndex', new Uint16BufferAttribute(index, 4));
      geo.setAttribute('skinWeight', new Float32BufferAttribute(weight, 4));
    }
    const pz = shoulderZ.length ? shoulderZ.reduce((a, b) => a + b, 0) / shoulderZ.length : 0;
    const pivot = new Vector3(0.155 * H, 0.725 * H, pz);
    const rootBone = new Bone();
    const armL = new Bone();
    const armR = new Bone();
    armL.position.copy(pivot);
    armR.position.set(-pivot.x, pivot.y, pivot.z);
    rootBone.add(armL, armR);
    const skeleton = new Skeleton([rootBone, armL, armR]);
    parts.forEach(({ geo, material }, i) => {
      const mesh = new SkinnedMesh(geo, material);
      for (const m of [].concat(material)) if ('roughness' in m) m.roughness = Math.min(m.roughness, 0.5);
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      if (i === 0) mesh.add(rootBone);
      this.body.add(mesh);
      mesh.updateMatrixWorld(true);
      mesh.bind(skeleton);
    });
    this.arms = { l: armL, r: armR };
    // how high his fingertips reach with his arms up, less a little because
    // the plane's belly curves up where his hands go
    const tip = hand.l ? new Vector3(hand.l.x, hand.l.y, hand.l.z).sub(pivot) : new Vector3(0, -0.29 * H, 0);
    tip.applyEuler(new Euler(POSES['holding-both'].x, 0, POSES['holding-both'].z));
    this.reach = pivot.y + tip.y - 0.15;
    this.angle = { x: POSES.fall.x, z: POSES.fall.z, palms: 1 };
    this.target = POSES.fall;

    // boot jets and palm glows run cool blue-white; the flames flicker in update
    this.flames = [];
    this.palmFlames = [];
    this.palmGlows = []; // the palms go dark while they hold the plane
    const flameMat = new MeshBasicMaterial({ color: '#8fd3ff', transparent: true, opacity: 0.75, blending: AdditiveBlending, depthWrite: false });
    const coreMat = new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, blending: AdditiveBlending, depthWrite: false });
    const glowMat = new MeshBasicMaterial({ color: '#9fdcff', transparent: true, opacity: 0.45, blending: AdditiveBlending, depthWrite: false });
    const cone = (radius, length, material) => {
      const geo = new ConeGeometry(radius, length, 12, 1, true);
      geo.rotateX(Math.PI); // point down…
      geo.translate(0, -length / 2, 0); // …from the nozzle
      return new Mesh(geo, material);
    };
    const jet = (r, len) => {
      const g = new Group();
      const flame = cone(r, len, flameMat);
      const core = cone(r * 0.45, len * 0.55, coreMat);
      const glow = new Mesh(new SphereGeometry(r * 1.4, 12, 8), glowMat);
      g.add(flame, core, glow);
      return { g, flame, core, glow };
    };
    for (const side of ['l', 'r']) {
      const pts = sole[side];
      if (pts.length) {
        let x = 0;
        let z = 0;
        for (let i = 0; i < pts.length; i += 2) {
          x += pts[i];
          z += pts[i + 1];
        }
        const boot = jet(0.16, 1.5);
        boot.g.position.set(x / (pts.length / 2), 0.02, z / (pts.length / 2));
        this.body.add(boot.g);
        this.flames.push(boot.flame, boot.core);
      }
      const h = hand[side];
      if (h) {
        // in the arm bone's space, firing on down the arm from the palm
        const bone = this.arms[side];
        const palm = jet(0.08, 0.6);
        palm.g.position.set(h.x - bone.position.x, h.y - bone.position.y + 0.04, h.z - bone.position.z);
        bone.add(palm.g);
        this.palmFlames.push(palm.flame, palm.core);
        this.palmGlows.push(palm.glow);
      }
    }
    // the light in his chest: a soft glow just proud of the front
    const chest = new Sprite(new SpriteMaterial({
      map: glowTexture(), transparent: true, blending: AdditiveBlending, depthWrite: false,
    }));
    chest.scale.setScalar(0.5);
    let front = -Infinity;
    for (const { geo } of parts) {
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const f = pos.getY(i) / H;
        if (Math.abs(pos.getX(i)) < 0.03 * H && f > 0.76 && f < 0.82) front = Math.max(front, pos.getZ(i));
      }
    }
    chest.position.set(0, 0.79 * H, Number.isFinite(front) ? front + 0.04 : 0.3);
    this.body.add(chest);
    this.chest = chest;

    this.root.visible = false;
    scene.add(this.root);
  }

  pose(name) {
    this.target = POSES[name] ?? this.target;
  }

  // lean: 0 upright (carrying), ~1.2 flying flat out
  lean(angle) {
    this.body.rotation.x = angle;
  }

  update(dt, t) {
    if (!this.root.visible) return;
    const k = Math.min(1, dt * 8);
    const a = this.angle;
    a.x += (this.target.x - a.x) * k;
    a.z += (this.target.z - a.z) * k;
    a.palms += (this.target.palms - a.palms) * Math.min(1, dt * 4);
    this.arms.l.rotation.set(a.x, 0, a.z);
    this.arms.r.rotation.set(a.x, 0, -a.z);
    const f = 0.8 + Math.sin(t * 47) * 0.15 + Math.sin(t * 31) * 0.1;
    this.flames.forEach((m, i) => m.scale.set(1, f * (1 + (i % 2) * 0.2), 1));
    const p = Math.max(0.05, a.palms);
    this.palmFlames.forEach((m, i) => m.scale.set(p, p * f * (1 + (i % 2) * 0.3), p));
    this.palmGlows.forEach((m) => m.scale.setScalar(p));
    this.chest.material.opacity = 0.75 + Math.sin(t * 3) * 0.15;
  }
}
