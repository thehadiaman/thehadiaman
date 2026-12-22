// Things that go bang: explosions, fire and smoke, splashes, muzzle flashes,
// tracers and lightning. Every effect is a handful of plain meshes that grow,
// fade and are thrown away; the geometry is shared. `shake` is read by the
// camera each frame.
import {
  Group, Mesh, Sprite, SpriteMaterial, MeshBasicMaterial, MeshLambertMaterial, IcosahedronGeometry,
  BoxGeometry, RingGeometry, CircleGeometry, ConeGeometry, CanvasTexture, AdditiveBlending, DoubleSide,
  Vector3,
} from '../../vendor/three.min.js';

const BALL = new IcosahedronGeometry(1, 1);
const PUFF = new IcosahedronGeometry(1, 0); // chunky, like the rest of the world
const CHUNK = new BoxGeometry(1, 1, 1);
const RING = new RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2);
const DISC = new CircleGeometry(1, 28).rotateX(-Math.PI / 2);
const FLAME = new ConeGeometry(1, 1, 7, 1, true).translate(0, 0.5, 0);
const BEAM = new BoxGeometry(1, 1, 1).translate(0, 0, 0.5); // runs from its origin along +z
const MAX_PUFFS = 260;

let glowTex = null;
function glow() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.3, 'rgba(255,255,255,0.55)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  glowTex = new CanvasTexture(c);
  return glowTex;
}

const add = (color, opacity = 1) => new MeshBasicMaterial({
  color, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false,
});
const smokeMat = (color, opacity) => new MeshLambertMaterial({ color, transparent: true, opacity, depthWrite: false });
const ease = (k) => 1 - (1 - k) * (1 - k);

export class Effects {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.live = [];
    this.puffs = 0;
    this.shake = 0; // camera shake, in metres; decays by itself
  }

  // Keep an object for `life` seconds, calling tick(k 0…1, dt, t) each frame.
  keep(obj, life, tick, parent = this.scene) {
    parent.add(obj);
    const item = { obj, life, t: 0, tick, parent };
    this.live.push(item);
    return item;
  }

  sprite(color, size, opacity = 1) {
    const s = new Sprite(new SpriteMaterial({ map: glow(), color, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false }));
    s.scale.setScalar(size);
    return s;
  }

  // Shake the camera, less the further away it happened.
  jolt(x, z, amount, from) {
    const d = from ? Math.hypot(x - from.x, z - from.z) : 0;
    this.shake = Math.max(this.shake, amount / (1 + d * 0.06));
  }

  /* ------------------------------------------------ explosions */

  boom(x, z, { radius = 5, y = null, scorch = true } = {}) {
    const ground = this.world.heightAt(x, z);
    const at = new Vector3(x, y ?? ground, z);
    const R = radius;
    // the fireball, a white-hot core, and a flash that lights everything up
    const fire = new Mesh(BALL, add('#ff6a1a', 0.95));
    const core = new Mesh(BALL, add('#fff0b8', 1));
    const flash = this.sprite('#ffb066', R * 2.4, 0.75);
    const g = new Group();
    g.position.copy(at);
    g.add(fire, core, flash);
    this.keep(g, 0.9, (k) => {
      const grow = ease(Math.min(1, k / 0.35));
      fire.scale.setScalar(0.3 + R * 0.5 * grow);
      fire.position.y = R * 0.18 + k * R * 0.35;
      fire.material.opacity = 0.95 * (1 - k);
      core.scale.setScalar(0.2 + R * 0.3 * grow * (1 - k * 0.6));
      core.position.y = fire.position.y;
      core.material.opacity = Math.max(0, 1 - k * 1.8);
      flash.material.opacity = Math.max(0, 0.75 - k * 4);
      flash.position.y = R * 0.3;
    });
    // a shockwave along the ground
    const ring = new Mesh(RING, add('#ffc27a', 0.8));
    ring.material.side = DoubleSide;
    ring.position.set(x, ground + 0.15, z);
    this.keep(ring, 0.45, (k) => {
      ring.scale.setScalar(0.5 + R * 1.5 * ease(k));
      ring.material.opacity = 0.8 * (1 - k);
    });
    // smoke that rolls up and hangs about
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.random();
      const r = Math.random() * R * 0.35;
      this.puff(x + Math.cos(a) * r, at.y + R * 0.2 + Math.random() * R * 0.3, z + Math.sin(a) * r, {
        size: R * (0.28 + Math.random() * 0.2), grow: 2.2, rise: 1.6 + Math.random() * 1.8, life: 2.4 + Math.random() * 1.6,
        color: i % 3 ? '#3a3633' : '#5a524a', drift: [Math.cos(a) * 1.4, Math.sin(a) * 1.4], delay: 0.08 + Math.random() * 0.2,
      });
    }
    // bits flying out
    for (let i = 0; i < 10; i++) {
      const bit = new Mesh(CHUNK, smokeMat(i % 2 ? '#2a2522' : '#5b4636', 1));
      const s = 0.12 + Math.random() * 0.22;
      bit.scale.set(s, s * 0.7, s * 1.2);
      const a = Math.random() * Math.PI * 2;
      const out = 5 + Math.random() * 8;
      const v = { x: Math.cos(a) * out, y: 6 + Math.random() * 9, z: Math.sin(a) * out };
      bit.position.copy(at).y += 0.5;
      const spin = { x: Math.random() * 12, z: Math.random() * 12 };
      this.keep(bit, 1.8, (k, dt) => {
        if (bit.position.y > this.world.heightAt(bit.position.x, bit.position.z) + 0.05) {
          v.y -= 22 * dt;
          bit.position.x += v.x * dt;
          bit.position.y += v.y * dt;
          bit.position.z += v.z * dt;
          bit.rotation.x += spin.x * dt;
          bit.rotation.z += spin.z * dt;
        }
        bit.material.opacity = k < 0.7 ? 1 : (1 - k) / 0.3;
      });
    }
    if (scorch) this.scorch(x, z, R * 0.55);
    // embers: a few lingering flames
    this.fire(x, z, { size: R * 0.14, seconds: 2.5 + Math.random() * 2 });
  }

  // A burnt patch on the ground that fades slowly.
  scorch(x, z, r) {
    const d = new Mesh(DISC, new MeshBasicMaterial({ color: '#16120f', transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    d.position.set(x, this.world.heightAt(x, z) + 0.04, z);
    d.scale.setScalar(r);
    d.rotation.y = Math.random() * 6;
    this.keep(d, 30, (k) => (d.material.opacity = 0.6 * (1 - k * k)));
  }

  // One puff of smoke.
  puff(x, y, z, { size = 1, grow = 2, rise = 1.5, life = 2.5, color = '#3a3633', opacity = 0.75, drift = [0, 0], delay = 0 } = {}) {
    if (this.puffs > MAX_PUFFS) return;
    this.puffs++;
    const m = new Mesh(PUFF, smokeMat(color, 0));
    m.position.set(x, y, z);
    m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    const item = this.keep(m, life + delay, (k, dt, t) => {
      if (t < delay) return;
      const q = (t - delay) / life;
      m.scale.setScalar(size * (0.5 + grow * ease(q)));
      m.position.x += drift[0] * dt * (1 - q);
      m.position.z += drift[1] * dt * (1 - q);
      m.position.y += rise * dt * (1 - q * 0.6);
      m.material.opacity = opacity * Math.min(1, q * 6) * (1 - q);
    });
    item.puff = true;
  }

  // Flames with smoke coming off them. Returns a handle: move `at`, call stop().
  fire(x, z, { size = 1, seconds = Infinity, y = null } = {}) {
    const g = new Group();
    const at = new Vector3(x, y ?? this.world.heightAt(x, z), z);
    const flames = [
      [add('#ff5a14', 0.8), 1, 0, 0],
      [add('#ff9a2a', 0.8), 0.7, 0.35, 0.2],
      [add('#ffd45a', 0.85), 0.45, -0.3, -0.15],
    ].map(([mat, s, ox, oz]) => {
      const f = new Mesh(FLAME, mat);
      f.userData = { s, ox, oz, seed: Math.random() * 10 };
      g.add(f);
      return f;
    });
    const light = this.sprite('#ff8a3a', size * 4, 0.55);
    light.position.y = size * 0.8;
    g.add(light);
    let next = 0;
    const handle = { at, stopped: false, stop: () => (handle.stopped = true) };
    const item = this.keep(g, Infinity, (k, dt, t) => {
      if (t > seconds) handle.stopped = true;
      if (handle.stopped && handle.stopAt === undefined) handle.stopAt = t;
      const fade = handle.stopped ? Math.max(0, 1 - (t - handle.stopAt) / 1.2) : Math.min(1, t * 3);
      if (handle.stopped && fade <= 0) item.life = 0;
      g.position.copy(at);
      for (const f of flames) {
        const { s, ox, oz, seed } = f.userData;
        const flick = 0.75 + Math.sin(t * 17 + seed) * 0.15 + Math.sin(t * 29 + seed * 2) * 0.1;
        f.scale.set(size * s * 0.45 * fade, size * s * 1.5 * flick * fade, size * s * 0.45 * fade);
        f.position.set(ox * size, 0, oz * size);
        f.rotation.y = t * 2 + seed;
      }
      light.material.opacity = 0.5 * fade * (0.8 + Math.sin(t * 23) * 0.2);
      next -= dt;
      if (next <= 0 && fade > 0.3) {
        next = 0.22 / Math.max(0.5, size);
        this.puff(at.x + (Math.random() - 0.5) * size * 0.6, at.y + size * 1.2, at.z + (Math.random() - 0.5) * size * 0.6, {
          size: size * 0.35, grow: 2.4, rise: 2.2, life: 2.6, color: '#2f2c2a', opacity: 0.6,
        });
      }
    });
    return handle;
  }

  /* ------------------------------------------------ smaller things */

  // A water balloon bursting.
  splash(x, z, radius = 2.5) {
    const ground = this.world.heightAt(x, z);
    for (let i = 0; i < 14; i++) {
      const drop = new Mesh(BALL, new MeshBasicMaterial({ color: i % 2 ? '#7fd0ff' : '#cfefff', transparent: true, opacity: 0.9, depthWrite: false }));
      const a = Math.random() * Math.PI * 2;
      const out = 3 + Math.random() * 4;
      const v = { x: Math.cos(a) * out, y: 3 + Math.random() * 4, z: Math.sin(a) * out };
      drop.scale.setScalar(0.08 + Math.random() * 0.08);
      drop.position.set(x, ground + 0.6, z);
      this.keep(drop, 0.7, (k, dt) => {
        v.y -= 18 * dt;
        drop.position.x += v.x * dt;
        drop.position.y = Math.max(ground + 0.05, drop.position.y + v.y * dt);
        drop.position.z += v.z * dt;
        drop.material.opacity = 0.9 * (1 - k);
      });
    }
    const ring = new Mesh(RING, add('#9fdcff', 0.7));
    ring.material.side = DoubleSide;
    ring.position.set(x, ground + 0.1, z);
    this.keep(ring, 0.4, (k) => {
      ring.scale.setScalar(0.4 + radius * ease(k));
      ring.material.opacity = 0.7 * (1 - k);
    });
    const puddle = new Mesh(DISC, new MeshBasicMaterial({ color: '#4a8fc4', transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    puddle.position.set(x, ground + 0.04, z);
    puddle.scale.setScalar(radius * 0.6);
    this.keep(puddle, 4, (k) => (puddle.material.opacity = 0.45 * (1 - k)));
  }

  // A brief glow: muzzle flashes and hits.
  flash(at, color = '#ffe2a0', size = 1.2, life = 0.07) {
    const s = this.sprite(color, size, 1);
    s.position.copy(at);
    this.keep(s, life, (k) => (s.material.opacity = 1 - k));
  }

  // A streak from one point to another (a shotgun pellet).
  tracer(from, to, color = '#ffd27a', life = 0.09, width = 0.05) {
    const m = new Mesh(BEAM, add(color, 0.9));
    beam(m, from, to, width);
    this.keep(m, life, (k) => (m.material.opacity = 0.9 * (1 - k)));
  }

  // Jagged lightning through a list of points; it flickers as it fades.
  bolt(points, life = 0.24) {
    const g = new Group();
    const parts = [];
    const shape = () => {
      let n = 0;
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const b = points[i];
        const steps = Math.max(2, Math.round(a.distanceTo(b) / 1.2));
        let prev = a;
        for (let s = 1; s <= steps; s++) {
          const q = s / steps;
          const p = new Vector3().lerpVectors(a, b, q);
          if (s < steps) p.add(new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.7));
          let m = parts[n];
          if (!m) {
            m = new Mesh(BEAM, add(n % 2 ? '#bfefff' : '#7fd8ff', 1));
            parts.push(m);
            g.add(m);
          }
          beam(m, prev, p, 0.07);
          m.visible = true;
          prev = p;
          n++;
        }
      }
      for (let i = n; i < parts.length; i++) parts[i].visible = false;
    };
    shape();
    let next = 0.05;
    this.keep(g, life, (k, dt) => {
      next -= dt;
      if (next <= 0) {
        next = 0.05;
        shape();
      }
      for (const m of parts) m.material.opacity = Math.random() < 0.15 ? 0.2 : 1 - k;
    });
    for (const p of points.slice(1)) this.flash(p, '#9fe4ff', 1.6, 0.25);
  }

  // A pulsing red flare: where the airstrike will land.
  marker(x, z, seconds) {
    const ground = this.world.heightAt(x, z);
    const g = new Group();
    g.position.set(x, ground, z);
    const ring = new Mesh(RING, add('#ff3b2a', 0.8));
    ring.material.side = DoubleSide;
    ring.position.y = 0.12;
    const glowS = this.sprite('#ff4a30', 2.2, 0.9);
    glowS.position.y = 0.4;
    g.add(ring, glowS);
    let next = 0;
    this.keep(g, seconds, (k, dt, t) => {
      const beat = 0.5 + 0.5 * Math.sin(t * 14);
      ring.scale.setScalar(2.5 + beat * 1.2);
      glowS.material.opacity = 0.5 + beat * 0.5;
      next -= dt;
      if (next <= 0) {
        next = 0.12;
        this.puff(x, ground + 0.4, z, { size: 0.35, grow: 1.6, rise: 3.5, life: 1.8, color: '#c8392a', opacity: 0.7 });
      }
    });
  }

  update(dt) {
    this.shake *= Math.exp(-dt * 7);
    if (this.shake < 0.002) this.shake = 0;
    for (let i = this.live.length - 1; i >= 0; i--) {
      const item = this.live[i];
      item.t += dt;
      const k = Number.isFinite(item.life) ? Math.min(1, item.t / item.life) : 0;
      item.tick?.(k, dt, item.t);
      if (item.t >= item.life) this.drop(i);
    }
  }

  drop(i) {
    const item = this.live[i];
    item.parent.remove(item.obj);
    item.obj.traverse((o) => o.material?.dispose()); // geometry and the glow texture are shared
    if (item.puff) this.puffs--;
    this.live.splice(i, 1);
  }

  clear() {
    for (let i = this.live.length - 1; i >= 0; i--) this.drop(i);
    this.shake = 0;
  }
}

// Stretch a BEAM mesh from a to b.
export function beam(m, a, b, width) {
  m.position.copy(a);
  m.lookAt(b);
  m.scale.set(width, width, Math.max(0.01, a.distanceTo(b)));
}
