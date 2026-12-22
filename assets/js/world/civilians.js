// People in the zombie apocalypse: they run for it, hands in the air, the way
// people do in films. They run away from the nearest zombies, scream, stop
// to look back, and keep near Hadi so there's always someone to save. A
// bitten one goes down, and after a while gets back up as one of them.
//
// The people are the welcome crowd from Dubai arrivals, borrowed for the
// duration and put back behind their barriers afterwards.
import { SCREAMS, BITTEN } from './levels.js';

const NEAR = 48; // they keep within about this of Hadi
const FAR = 85; // further than this, they're brought back near him
const FEAR = 16; // zombies closer than this are run from

export class Civilians {
  constructor({ world, player, bubbles }) {
    this.world = world;
    this.player = player;
    this.bubbles = bubbles;
    this.sfx = null;
    this.list = [];
    this.want = 0; // how many to keep running about
    this.time = 0;
    this.seed = 7;
    this.next = 0; // seconds until another one is sent in
    this.onTurn = null; // a bitten person gets up as a zombie
  }

  rand() {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  // Take these actors (the crowd's) into the panic. Ones already close to
  // Hadi start running from where they are.
  adopt(actors, want) {
    this.want = want;
    const p = this.player.position;
    for (const actor of actors) {
      if (this.list.some((c) => c.actor === actor)) continue;
      const c = {
        actor,
        arms: { l: actor.bone('arm-left'), r: actor.bone('arm-right') },
        state: 'idle',
        pitch: 0.8 + this.rand() * 0.6, // voice
        phase: this.rand() * 10,
      };
      this.list.push(c);
      const r = actor.root.position;
      if (Math.hypot(r.x - p.x, r.z - p.z) < NEAR) this.run(c, false);
      else actor.root.visible = false;
    }
  }

  get running() {
    return this.list.filter((c) => c.state === 'flee' || c.state === 'pause');
  }

  // Send someone running: from where they are, or in from somewhere nearby.
  run(c, place = true) {
    if (place) {
      const at = this.spot();
      if (!at) return false;
      c.actor.root.position.set(at.x, this.world.heightAt(at.x, at.z), at.z);
    }
    c.state = 'flee';
    c.speed = 4.4 + this.rand() * 2; // slower than him, and than the fastest of them
    const a = this.rand() * Math.PI * 2;
    c.dir = { x: Math.cos(a), z: Math.sin(a) };
    c.turnIn = 1 + this.rand() * 2;
    c.scream = this.rand() * 3;
    c.side = 1;
    c.actor.root.visible = true;
    c.actor.root.rotation.order = 'YXZ'; // so the lean is forwards
    c.actor.root.rotation.set(0, Math.atan2(c.dir.x, c.dir.z), 0);
    c.actor.play('sprint', { speed: 0.85 + this.rand() * 0.25 });
    return true;
  }

  // Somewhere open, 14–32 m from Hadi.
  spot() {
    const p = this.player.position;
    for (let i = 0; i < 30; i++) {
      const a = this.rand() * Math.PI * 2;
      const d = 14 + this.rand() * 18;
      const x = p.x + Math.cos(a) * d;
      const z = p.z + Math.sin(a) * d;
      if (!this.world.blocked(x, z, 0.5)) return { x, z };
    }
    return null;
  }

  // Bitten: down they go.
  bite(c) {
    if (c.state !== 'flee' && c.state !== 'pause') return;
    c.state = 'bitten';
    c.t = 0;
    c.actor.play('die', { once: true, then: null, fade: 0.1 });
    c.actor.root.rotation.x = 0;
    if (this.bubbles.count < 5) this.bubbles.say(c.actor.root, BITTEN[Math.floor(this.rand() * BITTEN.length)], { seconds: 2 });
    this.sfx?.scream(c.actor.root.position.x, c.actor.root.position.z, c.pitch * 1.2);
  }

  // Their actor is back from being a zombie: hide it until it's needed.
  release(actor) {
    const c = this.list.find((k) => k.actor === actor);
    if (!c) return;
    c.state = 'idle';
    actor.root.visible = false;
    actor.root.rotation.set(0, 0, 0);
  }

  update(dt, zombies, { turn }) {
    this.time += dt;
    const p = this.player.position;
    // keep enough of them about
    this.next -= dt;
    if (this.next <= 0) {
      // quickly up to half the crowd, then a steady trickle
      const n = this.running.length;
      this.next = n < this.want / 2 ? 0.25 : 1.2 + this.rand() * 2;
      if (n < this.want) {
        const idle = this.list.filter((c) => c.state === 'idle');
        const c = idle[Math.floor(this.rand() * idle.length)];
        if (c) this.run(c);
      }
    }
    for (const c of this.list) {
      const root = c.actor.root;
      if (c.state === 'idle' || c.state === 'gone') continue;
      c.actor.update(dt);
      if (c.state === 'bitten') {
        c.t += dt;
        // twitching on the ground, then up they get, one of them now
        if (c.t > turn) {
          c.state = 'gone';
          this.onTurn?.(c.actor);
        }
        continue;
      }
      const dx = root.position.x - p.x;
      const dz = root.position.z - p.z;
      const fromHadi = Math.hypot(dx, dz);
      if (fromHadi > FAR) {
        if (!this.run(c)) root.visible = false;
        continue;
      }
      // the nearest zombies push them away, the nearer the harder
      let ax = 0;
      let az = 0;
      let threat = 0;
      for (const z of zombies) {
        const zr = z.actor.root.position;
        const ex = root.position.x - zr.x;
        const ez = root.position.z - zr.z;
        const d = Math.hypot(ex, ez);
        if (d > FEAR || d < 0.01) continue;
        const w = 1 / (d * d);
        ax += (ex / d) * w;
        az += (ez / d) * w;
        threat = Math.max(threat, 1 - d / FEAR);
      }
      if (c.state === 'pause') {
        c.t -= dt;
        if (c.t <= 0 || threat > 0.35) {
          c.state = 'flee';
          c.actor.play('sprint', { speed: 0.9 });
        }
        this.pose(c, 0.6);
        continue;
      }
      // where to run: away from them; if none are close, a panicked zig-zag
      // that keeps them roughly near Hadi
      c.turnIn -= dt;
      if (threat > 0) {
        const l = Math.hypot(ax, az) || 1;
        c.dir.x += ((ax / l) - c.dir.x) * Math.min(1, dt * 5);
        c.dir.z += ((az / l) - c.dir.z) * Math.min(1, dt * 5);
      } else if (c.turnIn <= 0) {
        c.turnIn = 1.2 + this.rand() * 2.2;
        let a = Math.atan2(c.dir.x, c.dir.z) + (this.rand() - 0.5) * 2.4;
        if (fromHadi > NEAR) a = Math.atan2(-dx, -dz) + (this.rand() - 0.5) * 1.2;
        c.dir.x = Math.sin(a);
        c.dir.z = Math.cos(a);
        // now and then they stop and look back, like they always do
        if (this.rand() < 0.22) {
          c.state = 'pause';
          c.t = 0.7 + this.rand() * 0.9;
          c.actor.play('idle', { fade: 0.15 });
          continue;
        }
      }
      const l = Math.hypot(c.dir.x, c.dir.z) || 1;
      this.step(c, c.dir.x / l, c.dir.z / l, c.speed * (0.85 + threat * 0.3) * dt);
      root.position.y = this.world.heightAt(root.position.x, root.position.z);
      const face = Math.atan2(c.dir.x, c.dir.z);
      const turnBy = ((face - root.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      root.rotation.y += turnBy * Math.min(1, dt * 8);
      root.rotation.x = 0.12; // leaning into the run
      // a scream, now and then (more when they're close)
      c.scream -= dt * (0.5 + threat * 2);
      if (c.scream <= 0) {
        c.scream = 3 + this.rand() * 5;
        if (fromHadi < 30 && this.bubbles.count < 5) {
          this.bubbles.say(root, SCREAMS[Math.floor(this.rand() * SCREAMS.length)], { seconds: 1.8 });
          this.sfx?.scream(root.position.x, root.position.z, c.pitch);
        }
      }
      this.pose(c, 1);
    }
  }

  // A step, bending round whatever is in the way.
  step(c, dx, dz, distance) {
    const pos = c.actor.root.position;
    for (const a0 of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4]) {
      const a = a0 * c.side;
      const cs = Math.cos(a);
      const sn = Math.sin(a);
      const rx = dx * cs - dz * sn;
      const rz = dx * sn + dz * cs;
      const nx = pos.x + rx * distance;
      const nz = pos.z + rz * distance;
      if (this.world.blocked(nx, nz, 0.35)) continue;
      pos.x = nx;
      pos.z = nz;
      if (a0) {
        c.side = Math.sign(a);
        // a wall: carry on along it next time
        c.dir.x = rx;
        c.dir.z = rz;
      }
      return;
    }
    // boxed in: turn round
    c.dir.x = -c.dir.x;
    c.dir.z = -c.dir.z;
  }

  // Hands in the air, flapping (in this rig +z raises the left arm, −z the right).
  pose(c, k) {
    const { l, r } = c.arms;
    if (!l || !r) return;
    const t = this.time * 14 + c.phase;
    l.rotation.set(0, 0.2, 1.35 * k + Math.sin(t) * 0.35);
    r.rotation.set(0, -0.2, -1.35 * k - Math.sin(t + 1.7) * 0.35);
  }

  // The mode is over: everyone back to where they were.
  clear() {
    for (const c of this.list) {
      c.actor.root.rotation.x = 0;
      c.actor.root.rotation.z = 0;
    }
    this.list.length = 0;
  }
}
