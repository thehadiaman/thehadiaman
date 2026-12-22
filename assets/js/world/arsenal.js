// Hadi's weapons in zombie mode. Each level hands him three; F uses the one in
// his hand (hold it to keep going), 1–3 or Q switch. Ranged weapons aim at the
// nearest zombie ahead of him and turn him to face it.
//
// Props are built in metres and hung off the right arm bone at the hand. That
// bone's space is the model's own (1/2.4 of a metre), and the arm runs along
// its −x, so a barrel along −x points wherever the arm points.
import {
  Group, Mesh, BoxGeometry, CylinderGeometry, SphereGeometry, TorusGeometry, ConeGeometry,
  MeshStandardMaterial, MeshBasicMaterial, AdditiveBlending, Vector3,
} from '../../vendor/three.min.js';
import { WEAPONS } from './levels.js';
import { PERSON_SCALE } from './actors.js';

const HAND = new Vector3(-0.24, -0.01, 0.03);

const mat = (color, roughness = 0.6, metalness = 0.1) => new MeshStandardMaterial({ color, roughness, metalness });
const glowMat = (color) => new MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: AdditiveBlending, depthWrite: false });

// A part along the barrel axis (−x): a cylinder of radius r and length len,
// starting `from` metres out from the grip.
function rod(r, len, material, from = 0, r2 = r) {
  const m = new Mesh(new CylinderGeometry(r2, r, len, 10), material);
  m.rotation.z = Math.PI / 2;
  m.position.x = -(from + len / 2);
  return m;
}

function box(w, h, d, material, x = 0, y = 0, z = 0) {
  const m = new Mesh(new BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  return m;
}

// The things he holds, in metres, grip at the origin, pointing along −x.
const PROPS = {
  fists: () => null,
  pan() {
    const g = new Group();
    const iron = mat('#2b2d31', 0.45, 0.5);
    g.add(rod(0.03, 0.3, mat('#3b2a1e')));
    const pan = new Mesh(new CylinderGeometry(0.2, 0.17, 0.05, 18), iron);
    pan.rotation.x = Math.PI / 2; // face out sideways, so the swing whacks with the flat
    pan.position.x = -0.48;
    g.add(pan);
    return g;
  },
  balloon() {
    const g = new Group();
    const b = new Mesh(new SphereGeometry(0.11, 12, 10), mat('#3fa6ff', 0.25));
    b.scale.set(1, 1.15, 1);
    b.position.x = -0.06;
    g.add(b);
    return g;
  },
  bat() {
    const g = new Group();
    g.add(rod(0.035, 0.85, mat('#c8935a', 0.55), -0.1, 0.06));
    g.add(rod(0.04, 0.05, mat('#2b2b2b'), -0.12));
    return g;
  },
  shotgun() {
    const g = new Group();
    const metal = mat('#2c2e33', 0.4, 0.6);
    const wood = mat('#6b4428', 0.6);
    g.add(rod(0.03, 0.62, metal, 0.12));
    g.add(rod(0.026, 0.5, metal, 0.12).translateY(-0.055));
    g.add(box(0.26, 0.09, 0.07, wood, -0.2, -0.05, 0)); // pump
    g.add(box(0.3, 0.1, 0.07, wood, 0.16, -0.04, 0)); // stock
    return g;
  },
  grenade() {
    const g = new Group();
    const body = new Mesh(new SphereGeometry(0.075, 10, 8), mat('#4f5b2e', 0.7));
    body.scale.set(1, 1.2, 1);
    body.position.x = -0.06;
    const pin = new Mesh(new TorusGeometry(0.025, 0.007, 6, 12), mat('#c9c9c9', 0.3, 0.8));
    pin.position.set(-0.06, 0.1, 0);
    g.add(body, pin);
    return g;
  },
  tesla() {
    const g = new Group();
    const shell = mat('#2f3a48', 0.35, 0.6);
    const copper = mat('#c4743a', 0.35, 0.8);
    g.add(box(0.36, 0.13, 0.12, shell, -0.14, 0, 0));
    for (let i = 0; i < 3; i++) {
      const coil = new Mesh(new TorusGeometry(0.075, 0.018, 6, 14), copper);
      coil.rotation.y = Math.PI / 2;
      coil.position.x = -0.36 - i * 0.07;
      g.add(coil);
    }
    g.add(rod(0.02, 0.24, copper, 0.32));
    const orb = new Mesh(new SphereGeometry(0.06, 12, 10), glowMat('#8fe6ff'));
    orb.position.x = -0.6;
    orb.name = 'muzzle-glow';
    g.add(orb);
    return g;
  },
  rocket() {
    const g = new Group();
    const olive = mat('#4d5a33', 0.6);
    g.add(rod(0.085, 1.1, olive, -0.25));
    g.add(rod(0.1, 0.12, mat('#2b2b2b'), 0.72));
    g.add(box(0.1, 0.16, 0.05, mat('#2b2b2b'), 0, -0.1, 0));
    const tip = new Mesh(new ConeGeometry(0.07, 0.18, 10), mat('#b8bcc2', 0.4, 0.7));
    tip.rotation.z = Math.PI / 2;
    tip.position.x = -0.95;
    g.add(tip);
    return g;
  },
  airstrike() {
    const g = new Group();
    const body = box(0.09, 0.2, 0.06, mat('#24272b', 0.5), -0.02, 0.04, 0);
    const antenna = new Mesh(new CylinderGeometry(0.008, 0.008, 0.22, 6), mat('#24272b'));
    antenna.position.set(-0.04, 0.24, 0);
    const led = new Mesh(new SphereGeometry(0.018, 8, 6), glowMat('#ff3b2a'));
    led.position.set(-0.02, 0.15, 0.035);
    g.add(body, antenna, led);
    return g;
  },
};

// A little jet for the airstrike, nose along +z.
function jet() {
  const g = new Group();
  const grey = mat('#5b6068', 0.5, 0.4);
  g.add(box(0.9, 0.7, 6, grey));
  g.add(box(7, 0.15, 1.8, grey, 0, 0, -0.6));
  g.add(box(2.6, 0.12, 0.9, grey, 0, 0.2, -2.6));
  g.add(box(0.12, 1.4, 1, grey, 0, 0.8, -2.6));
  const flame = new Mesh(new SphereGeometry(0.5, 10, 8), glowMat('#ffb36a'));
  flame.position.z = -3.2;
  flame.scale.set(1, 1, 2.2);
  g.add(flame);
  return g;
}

const STRIKE_CALLS = ['Airstrike inbound!', 'Danger close!', 'Fire for effect!', 'Bring the rain!'];
const _v = new Vector3();
const _w = new Vector3();

export class Arsenal {
  constructor({ scene, world, player, fx, bubbles }) {
    Object.assign(this, { scene, world, player, fx, bubbles });
    this.sfx = null;
    this.zombies = null; // the Apocalypse: targets and hits
    this.list = [];
    this.index = 0;
    this.ready = [];
    this.props = [];
    this.flying = []; // things in the air: balloons, grenades, rockets
    this.time = 0;
    this.arm = player.actor.bone('arm-right');
  }

  get weapon() {
    return WEAPONS[this.list[this.index]];
  }

  // The level's three weapons; he starts with the first.
  equip(ids) {
    this.clear();
    this.list = ids;
    this.ready = ids.map(() => 0);
    this.props = ids.map((id) => {
      const p = PROPS[id]?.();
      if (!p) return null;
      p.scale.setScalar(1.3 / PERSON_SCALE); // a bit oversized, so they read from the camera
      p.position.copy(HAND);
      p.traverse((o) => (o.castShadow = o.isMesh && !o.material.blending));
      p.visible = false;
      this.arm?.add(p);
      return p;
    });
    this.select(0);
  }

  select(i) {
    if (!this.list.length) return;
    this.index = (i + this.list.length) % this.list.length;
    this.props.forEach((p, k) => p && (p.visible = k === this.index));
    this.player.holding = Boolean(this.props[this.index]);
  }

  next() {
    this.select(this.index + 1);
  }

  // How ready each weapon is, 0…1, for the panel.
  hud() {
    return this.list.map((id, i) => ({
      id, name: WEAPONS[id].name, on: i === this.index,
      ready: Math.min(1, 1 - (this.ready[i] - this.time) / WEAPONS[id].gap),
    }));
  }

  // Where his hand is in the world (where shots come from).
  hand(out = new Vector3()) {
    if (!this.arm) return out.copy(this.player.position).add(_w.set(0, 1.1, 0));
    this.arm.updateWorldMatrix(true, false);
    return out.copy(HAND).add(_w.set(-0.25, 0, 0)).applyMatrix4(this.arm.matrixWorld);
  }

  // Turn him to face a point.
  face(x, z) {
    const p = this.player.position;
    this.player.heading = Math.atan2(x - p.x, z - p.z);
    this.player.root.rotation.y = this.player.heading;
  }

  // The nearest zombie in reach, preferring ones in front of him.
  pick(range, minDot = -0.2) {
    const p = this.player.position;
    const fx = Math.sin(this.player.heading);
    const fz = Math.cos(this.player.heading);
    let best = null;
    let bestScore = Infinity;
    for (const z of this.zombies.targets()) {
      const r = z.actor.root.position;
      const dx = r.x - p.x;
      const dz = r.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d > range || d < 0.01) continue;
      const dot = (dx * fx + dz * fz) / d;
      if (dot < minDot) continue;
      const score = d * (1.6 - dot * 0.6);
      if (score < bestScore) {
        bestScore = score;
        best = z;
      }
    }
    return best;
  }

  // F: use the weapon in his hand.
  attack() {
    const w = this.weapon;
    if (!w || !this.zombies?.active) return false;
    if (this.player.locked || this.player.sitting || this.player.airborne) return false;
    if (this.time < this.ready[this.index]) return false;
    this.ready[this.index] = this.time + w.gap;
    const p = this.player.position;
    if (w.kind === 'melee') {
      const near = this.pick(w.range + 1.2, -1);
      if (near) this.face(near.actor.root.position.x, near.actor.root.position.z);
      if (!this.player.swing()) return false;
      if (w.sound === 'swing') this.sfx?.swing();
      else this.sfx?.punch();
      setTimeout(() => this.melee(w), 170);
      return true;
    }
    const target = this.pick(w.range, w.kind === 'strike' ? -1 : -0.35);
    const fx = Math.sin(this.player.heading);
    const fz = Math.cos(this.player.heading);
    let tx = p.x + fx * Math.min(w.range, 10);
    let tz = p.z + fz * Math.min(w.range, 10);
    if (target) {
      tx = target.actor.root.position.x;
      tz = target.actor.root.position.z;
      this.face(tx, tz);
    }
    if (w.kind === 'throw') {
      this.player.swing(1.9);
      this.sfx?.whoosh();
      setTimeout(() => this.lob(w, tx, tz), 150);
    } else if (w.kind === 'cone') {
      this.player.aim(true);
      this.cone(w, tx, tz);
    } else if (w.kind === 'chain') {
      this.player.aim(false);
      this.chain(w, target);
    } else if (w.kind === 'rocket') {
      this.player.aim(true);
      this.launch(w, tx, tz);
    } else if (w.kind === 'strike') {
      this.player.call();
      this.strike(w, tx, tz);
    }
    return true;
  }

  // Swing: everything close in front of him goes down.
  melee(w) {
    const p = this.player.position;
    const fx = Math.sin(this.player.heading);
    const fz = Math.cos(this.player.heading);
    let first = true;
    for (const z of this.zombies.targets()) {
      const r = z.actor.root.position;
      const dx = r.x - p.x;
      const dz = r.z - p.z;
      const d = Math.hypot(dx, dz) || 1;
      if (d < w.range && (dx * fx + dz * fz) / d > w.arc) {
        if (first && w.sound === 'clang') this.sfx?.clang(r.x, r.z);
        this.zombies.hit(z, dx / d, dz / d, w.damage, first ? w.words : null);
        first = false;
      }
    }
  }

  // Lob a balloon or a grenade at a spot.
  lob(w, tx, tz) {
    const from = this.hand();
    const mesh = w.effect === 'boom' ? PROPS.grenade() : PROPS.balloon();
    mesh.scale.setScalar(1.3);
    this.scene.add(mesh);
    const d = Math.hypot(tx - from.x, tz - from.z);
    this.flying.push({
      kind: 'lob', w, mesh, from, to: new Vector3(tx, this.world.heightAt(tx, tz) + 0.15, tz),
      t: 0, T: Math.min(1.3, Math.max(0.35, d / w.flight)), arc: Math.min(5, 0.8 + d * 0.22), fuse: w.fuse ?? 0,
    });
  }

  // A spread of shot: everything in the cone (up to w.max) goes down.
  cone(w, tx, tz) {
    const from = this.hand();
    const p = this.player.position;
    const ax = tx - p.x;
    const az = tz - p.z;
    const al = Math.hypot(ax, az) || 1;
    this.sfx?.shotgun();
    this.fx.flash(from, '#ffd890', 1.6, 0.08);
    this.fx.jolt(p.x, p.z, 0.08);
    const hits = this.zombies.targets()
      .map((z) => {
        const r = z.actor.root.position;
        const dx = r.x - p.x;
        const dz = r.z - p.z;
        const d = Math.hypot(dx, dz) || 1;
        return { z, d, dx, dz, dot: (dx * ax + dz * az) / (d * al) };
      })
      .filter((h) => h.d < w.range && h.dot > w.arc)
      .sort((a, b) => a.d - b.d)
      .slice(0, w.max);
    hits.forEach((h, i) => this.zombies.hit(h.z, h.dx / h.d, h.dz / h.d, w.damage, i === 0 ? w.words : null));
    // pellets
    for (let i = 0; i < 8; i++) {
      const spread = (Math.random() - 0.5) * 0.5;
      const c = Math.cos(spread);
      const s = Math.sin(spread);
      const dx = (ax * c - az * s) / al;
      const dz = (ax * s + az * c) / al;
      const len = w.range * (0.6 + Math.random() * 0.4);
      _v.set(from.x + dx * len, from.y + (Math.random() - 0.5) * 0.6, from.z + dz * len);
      this.fx.tracer(from, _v, '#ffe0a0', 0.07, 0.035);
    }
  }

  // Lightning that jumps from zombie to zombie.
  chain(w, first) {
    const from = this.hand();
    this.sfx?.zap();
    const points = [from.clone()];
    if (!first) {
      const fx = Math.sin(this.player.heading);
      const fz = Math.cos(this.player.heading);
      points.push(new Vector3(from.x + fx * 7, from.y + (Math.random() - 0.3), from.z + fz * 7));
      this.fx.bolt(points, 0.16);
      return;
    }
    const hit = [first];
    let last = first;
    while (hit.length < w.chain) {
      const lp = last.actor.root.position;
      let next = null;
      let nd = w.hop;
      for (const z of this.zombies.targets()) {
        if (hit.includes(z)) continue;
        const d = Math.hypot(z.actor.root.position.x - lp.x, z.actor.root.position.z - lp.z);
        if (d < nd) {
          nd = d;
          next = z;
        }
      }
      if (!next) break;
      hit.push(next);
      last = next;
    }
    for (const z of hit) points.push(z.actor.root.position.clone().add(_w.set(0, 1.1 * (z.size ?? 1), 0)));
    this.fx.bolt(points, 0.26);
    const p = this.player.position;
    hit.forEach((z, i) => {
      const r = z.actor.root.position;
      const d = Math.hypot(r.x - p.x, r.z - p.z) || 1;
      this.zombies.hit(z, (r.x - p.x) / d, (r.z - p.z) / d, w.damage, i === 0 ? w.words : null);
    });
  }

  // A rocket: straight and fast, with a smoke trail; explodes on what it hits.
  launch(w, tx, tz) {
    const from = this.hand();
    const mesh = new Group();
    const body = new Mesh(new CylinderGeometry(0.07, 0.07, 0.6, 8), mat('#b8bcc2', 0.4, 0.6));
    body.rotation.x = Math.PI / 2;
    const flame = new Mesh(new SphereGeometry(0.16, 8, 6), glowMat('#ffc070'));
    flame.position.z = -0.4;
    flame.scale.set(1, 1, 2);
    mesh.add(body, flame);
    mesh.position.copy(from);
    const to = new Vector3(tx, this.world.heightAt(tx, tz) + 0.9, tz);
    const dir = to.clone().sub(from).normalize();
    mesh.lookAt(from.clone().add(dir));
    this.scene.add(mesh);
    this.sfx?.rocket();
    this.fx.flash(from, '#ffcf8a', 1.8, 0.1);
    this.fx.jolt(from.x, from.z, 0.12);
    this.flying.push({ kind: 'rocket', w, mesh, dir, travelled: 0, max: Math.max(6, from.distanceTo(to) + 2), smoke: 0 });
  }

  // Call in an airstrike: a flare, a jet, and a line of explosions.
  strike(w, tx, tz) {
    const p = this.player.position;
    this.bubbles.say(this.player.root, STRIKE_CALLS[Math.floor(Math.random() * STRIKE_CALLS.length)], { seconds: 1.8 });
    this.sfx?.radio();
    this.fx.marker(tx, tz, 1.9);
    // the run goes across his line of sight, so he sees the whole thing
    const ax = tx - p.x;
    const az = tz - p.z;
    const al = Math.hypot(ax, az) || 1;
    const lx = -az / al;
    const lz = ax / al;
    setTimeout(() => {
      if (!this.zombies.active) return;
      const plane = jet();
      plane.position.set(tx - lx * 90, 38, tz - lz * 90);
      plane.lookAt(tx + lx * 90, 38, tz + lz * 90);
      this.sfx?.flyover();
      this.fx.keep(plane, 1.5, (k) => {
        plane.position.set(tx + lx * (k * 180 - 90), 38 - Math.sin(k * Math.PI) * 6, tz + lz * (k * 180 - 90));
      });
      for (let i = 0; i < w.blasts; i++) {
        const along = (i - (w.blasts - 1) / 2) * 2.8;
        setTimeout(() => {
          if (!this.zombies.active) return;
          this.explode(tx + lx * along + (Math.random() - 0.5) * 1.5, tz + lz * along + (Math.random() - 0.5) * 1.5, w, i === 0);
        }, 550 + i * 120);
      }
    }, 1500);
  }

  explode(x, z, w, words = true) {
    this.fx.boom(x, z, { radius: w.radius * 0.8 });
    this.fx.jolt(x, z, 0.55, this.player.position);
    this.sfx?.boom(x, z, w.radius);
    this.zombies.blast(x, z, w.radius, w.damage, words ? w.words : null);
  }

  update(dt, { attacking, onFoot }) {
    this.time += dt;
    if (attacking && onFoot) this.attack();
    // the tesla gun hums
    const orb = this.props[this.index]?.getObjectByName('muzzle-glow');
    if (orb) orb.scale.setScalar(0.8 + Math.sin(this.time * 30) * 0.2);
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i];
      if (f.kind === 'lob') {
        f.t += dt;
        const k = Math.min(1, f.t / f.T);
        f.mesh.position.lerpVectors(f.from, f.to, k);
        f.mesh.position.y += Math.sin(Math.PI * k) * f.arc;
        f.mesh.rotation.x += dt * 9;
        f.mesh.rotation.z += dt * 6;
        if (k < 1) continue;
        // landed: a balloon bursts at once; a grenade sits there for its fuse
        f.fuse -= dt;
        if (f.fuse > 0) continue;
        const { x, z } = f.to;
        if (f.w.effect === 'splash') {
          this.fx.splash(x, z, f.w.radius);
          this.sfx?.splash(x, z);
          this.zombies.blast(x, z, f.w.radius, f.w.damage, f.w.words, '#5ab8ff');
        } else {
          this.explode(x, z, f.w);
        }
        this.scene.remove(f.mesh);
        this.flying.splice(i, 1);
      } else if (f.kind === 'rocket') {
        const step = f.w.speed * dt;
        f.mesh.position.addScaledVector(f.dir, step);
        f.travelled += step;
        f.smoke -= dt;
        if (f.smoke <= 0) {
          f.smoke = 0.025;
          const q = f.mesh.position;
          this.fx.puff(q.x, q.y, q.z, { size: 0.22, grow: 2.5, rise: 0.6, life: 1.4, color: '#bdb8b0', opacity: 0.55 });
        }
        const q = f.mesh.position;
        const hitZombie = this.zombies.targets().some((z) => Math.hypot(z.actor.root.position.x - q.x, z.actor.root.position.z - q.z) < 1.3);
        const hitGround = q.y < this.world.heightAt(q.x, q.z) + 0.2 || this.world.solidAt(q.x, q.y, q.z);
        if (hitZombie || hitGround || f.travelled > f.max) {
          this.explode(q.x, q.z, f.w);
          this.scene.remove(f.mesh);
          this.flying.splice(i, 1);
        }
      }
    }
  }

  // Put everything away (the mode ended, or a new level).
  clear() {
    for (const f of this.flying) this.scene.remove(f.mesh);
    this.flying.length = 0;
    for (const p of this.props) p?.parent?.remove(p);
    this.props = [];
    this.list = [];
    this.player.holding = false;
  }
}
