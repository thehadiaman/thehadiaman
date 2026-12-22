// Zombie apocalypse: a secret mode (press H five times), in three levels (see
// levels.js). Night falls under a red moon and the dead come after Hadi and
// everyone else. People run for it; the bitten get back up as zombies. Hadi
// fights back with the level's weapons (arsenal.js), runs, or takes a car,
// which on the harder levels they climb onto, stall, and set on fire.
// Bitten too often and he wakes up back at the last stop.
import { Vector3, Color } from '../../vendor/three.min.js';
import { Actor, PERSON_SCALE } from './actors.js';
import { Civilians } from './civilians.js';
import { place } from './assets.js';

// What the dead mumble. (They were developers once.)
const GROANS = [
  'braaains…', 'need… coffee…', 'merge… conflict…', 'it works… on my… machine…',
  'one more… meeting…', 'npm… install…', 'who… broke… prod…', 'per my… last… email…',
  'is it… remote…', 'undefined… is not… a function…', 'standup… in five…',
  'reply… all…', 'can we… sync… later…', 'it’s… just… a small… change…',
  'brains… and… benefits…', 'works… in… staging…',
];
// …and what they say when they're right behind him
const CLOSE = [
  'Hadi… join… our team…', 'send… us… your… CV…', 'can I… get… a referral…',
  'notice… period…?', 'hire… meee…', 'brains… with… TypeScript…',
];
const HONKS = ['HONK!', 'BEEP BEEP!', 'VROOM!', 'BOING!'];
const CAUGHT = [
  'Bitten one too many times. You wake up at the stop, craving brains and a stand-up.',
  'They got you. Good news: zombies can still write TypeScript.',
  'Bitten. Respawned, like a Lambda cold start.',
  'Down, not out. Back at the stop, with all your brains.',
  'Caught. On the bright side, it was a very collaborative team.',
];
// the zombie at the old freelance desk, still on the clock
const DESK = ['deadline… was… yesterday…', 'client… wants… changes…', 'invoice… overdue…', 'one… last… revision…', 'make… the logo… bigger…'];

const BITE_RANGE = 1.45;
// where zombies hang on to a car: [across, along] in the car's frame
const SLOTS = [[1.3, 0.7], [-1.3, 0.7], [1.3, -0.7], [-1.3, -0.7], [0, 2.4], [0, -2.4], [1.3, -1.9], [-1.3, -1.9]];

// Colour a character (a big one, someone freshly turned), keeping the
// original materials to put back.
function tint(root, color) {
  const c = new Color(color);
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (o.userData.mat0 && o.material !== o.userData.mat0) o.material.dispose();
    o.userData.mat0 ??= o.material;
    o.material = o.userData.mat0.clone();
    o.material.color.multiply(c);
  });
}

function untint(root) {
  root.traverse((o) => {
    if (!o.isMesh || !o.userData.mat0) return;
    if (o.material !== o.userData.mat0) o.material.dispose();
    o.material = o.userData.mat0;
    delete o.userData.mat0;
  });
}

export class Apocalypse {
  constructor({ scene, world, nav, player, ui, dayNight, bubbles, desk, fx, crowd, phone = false }) {
    Object.assign(this, { scene, world, nav, player, ui, dayNight, bubbles, desk, fx, crowd, phone });
    this.freelancer = null;
    this.chatter = 2; // seconds until someone groans
    this.active = false;
    this.level = null;
    this.zombies = [];
    this.model = null;
    this.clips = null;
    this.wreckModel = null;
    this.hearts = 3;
    this.downed = 0;
    this.time = 0;
    this.biteCooldown = 0;
    this.infection = 0; // 0…1: bites slow him down and turn the screen green
    this.onCaught = null; // main: take him back to the last stop
    this.onEject = null; // main: his car blew up with him in it
    this.arsenal = null;
    this.seed = 99;
    this.people = new Civilians({ world, player, bubbles });
    this.people.onTurn = (actor) => this.turn(actor);
    this.wrecks = []; // burning cars dressing the streets
    this.burning = []; // cars set alight by the horde
    this.cars = new Set(); // every car they've touched, to put right afterwards
    this.carBite = 0;
    this.hudIn = 0;
    this.boomIn = Infinity;
    this.warned = false;
  }

  set sfx(v) {
    this.sound = v;
    this.people.sfx = v;
  }

  get sfx() {
    return this.sound;
  }

  rand() {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  get wanted() {
    return this.phone ? this.level.phone : this.level.zombies;
  }

  start(level, { model, clips, wreckModel }) {
    Object.assign(this, { model, clips, wreckModel });
    if (this.active) this.teardown();
    this.level = level;
    this.active = true;
    this.hearts = level.hearts;
    this.downed = 0;
    this.time = 0;
    this.infection = 0;
    this.warned = false;
    this.dayNight.haunt(true);
    for (let i = 0; i < this.wanted; i++) this.spawn(this.zombies[i]);
    // one has taken over the freelance desk, and is still working
    if (!this.freelancer && this.desk) {
      const actor = new Actor(model, clips);
      this.scene.add(actor.root);
      actor.root.position.set(this.desk.x, 0, this.desk.z);
      actor.root.rotation.y = this.desk.rot;
      actor.play('sit');
      this.freelancer = { actor, arms: { l: actor.bone('arm-left'), r: actor.bone('arm-right') }, next: 0 };
    }
    if (this.freelancer) this.freelancer.actor.root.visible = true;
    this.adoptCrowd();
    for (let i = 0; i < level.wrecks; i++) this.addWreck();
    this.boomIn = level.booms ? 4 + this.rand() * 4 : Infinity;
    this.arsenal?.equip(level.weapons);
    this.hud();
  }

  // The crowd's people join the panic (once their models have loaded).
  adoptCrowd() {
    if (!this.active || !this.crowd?.people.length) return;
    this.people.adopt(this.crowd.release(), this.level.people);
  }

  // Comic lines for when they get him.
  caughtLine() {
    return CAUGHT[Math.floor(this.rand() * CAUGHT.length)];
  }

  stop() {
    this.active = false;
    this.teardown();
    this.dayNight.haunt(false);
    if (this.freelancer) this.freelancer.actor.root.visible = false;
    this.ui.zombie(null);
  }

  // Clear the streets: zombies, people, wrecks, fires.
  teardown() {
    for (const z of this.zombies) {
      if (z.turned) untint(z.actor.root);
      z.actor.root.visible = false;
      z.state = 'gone';
      z.cling = null;
    }
    this.zombies = this.zombies.filter((z) => !z.turned);
    this.people.clear();
    this.crowd?.gather();
    for (const w of this.wrecks) {
      this.scene.remove(w.mesh);
      w.fire.stop();
      this.world.dynamic.splice(this.world.dynamic.indexOf(w.body), 1);
    }
    this.wrecks.length = 0;
    for (const car of this.cars) {
      car.fire?.stop();
      car.fire = null;
      if (car.wrecked) untint(car.mesh);
      Object.assign(car, { wrecked: false, stalled: false, drag: 0, heat: 0 });
    }
    this.cars.clear();
    this.burning.length = 0;
    this.arsenal?.clear();
    this.bubbles.clear();
    this.fx.clear();
    this.infection = 0;
    this.player.pace = 1;
    this.ui.infect?.(0);
  }

  // A walkable spot some way from Hadi, out of his way.
  spot(near, far) {
    const p = this.player.position;
    for (let tries = 0; tries < 40; tries++) {
      const a = this.rand() * Math.PI * 2;
      const d = near + this.rand() * (far - near);
      const x = p.x + Math.cos(a) * d;
      const z = p.z + Math.sin(a) * d;
      if (this.nav.open(this.nav.indexOf(x, z)) && !this.world.blocked(x, z, 0.45)) return { x, z };
    }
    return null;
  }

  // Raise a zombie (a new one, or one that went down) out of the ground.
  spawn(existing) {
    const L = this.level;
    const at = this.spot(L.spawn[0], L.spawn[1]);
    if (!at) return existing ?? null;
    let z = existing;
    if (!z) {
      const actor = new Actor(this.model, this.clips);
      this.scene.add(actor.root);
      z = { actor, arms: { l: actor.bone('arm-left'), r: actor.bone('arm-right') }, path: null, side: 1 };
      this.zombies.push(z);
    }
    const r = this.rand();
    const type = r < L.brutes ? 'brute' : r < L.brutes + L.runners ? 'runner' : 'walker';
    this.dress(z, type);
    z.actor.root.position.set(at.x, this.world.heightAt(at.x, at.z) - 1.6 * z.size, at.z);
    z.rising = 1;
    return z;
  }

  // Set a zombie up as a walker, a runner or a brute.
  dress(z, type) {
    const L = this.level;
    const lerp = ([a, b]) => a + this.rand() * (b - a);
    z.type = type;
    z.state = 'walk';
    z.down = 0;
    z.stagger = 0;
    z.cling = null;
    z.target = null;
    z.retarget = 0;
    z.path = null;
    z.replan = this.rand() * 1.2;
    z.phase = this.rand() * 10;
    z.size = type === 'brute' ? 1.45 : 1;
    z.hp = type === 'brute' ? 3 : 1;
    z.speed = type === 'runner' ? lerp(L.run) : type === 'brute' ? lerp(L.walk) * 0.8 : lerp(L.walk);
    const root = z.actor.root;
    root.visible = true;
    root.rotation.order = 'YXZ'; // so a lean tips them the way they face
    root.rotation.set(0, root.rotation.y, 0);
    if (!z.turned) {
      root.scale.setScalar(PERSON_SCALE * z.size);
      if (type === 'brute') tint(root, '#a89a90');
      else untint(root);
    }
    if (type === 'runner') z.actor.play('sprint', { speed: 0.75 });
    else z.actor.play('walk', { speed: type === 'brute' ? 0.42 : 0.55 });
  }

  // A bitten person gets up as one of them.
  turn(actor) {
    const z = { actor, arms: { l: actor.bone('arm-left'), r: actor.bone('arm-right') }, path: null, side: 1, turned: true };
    tint(actor.root, '#a6d38c');
    this.dress(z, this.level.runners > 0 ? 'runner' : 'walker');
    z.rising = 0;
    this.zombies.push(z);
    if (this.bubbles.count < 5) this.bubbles.say(actor.root, 'braaains…', { seconds: 1.6 });
    this.sfx?.groan(actor.root.position.x, actor.root.position.z);
  }

  // A turned one has gone down for good: their actor goes back to the people.
  retire(z) {
    untint(z.actor.root);
    z.actor.root.visible = false;
    this.zombies.splice(this.zombies.indexOf(z), 1);
    this.people.release(z.actor);
  }

  hud() {
    this.ui.zombie({
      level: this.level.name, hearts: this.hearts, max: this.level.hearts, downed: this.downed,
      weapons: this.arsenal?.hud() ?? [],
    });
    this.ui.infect?.(this.infection);
  }

  // Zombies that can be hit right now.
  targets() {
    return this.zombies.filter((z) => z.actor.root.visible && (z.state === 'walk' || z.state === 'cling') && z.rising < 0.5);
  }

  // A weapon hit `z` from direction (dx, dz). Brutes take a few.
  hit(z, dx, dz, damage = 1, words = null, color) {
    if (!z || z.state === 'down' || z.state === 'gone') return;
    z.hp -= damage;
    const head = z.actor.root.position;
    if (z.hp > 0) {
      // a brute: staggers back, and keeps coming
      if (words) this.bubbles.pop(_at.set(head.x, head.y + 2.2, head.z), 'OOF!', '#d8d2c4');
      this.sfx?.bonk(head.x, head.z);
      if (z.state === 'cling') this.letGo(z);
      z.stagger = 0.5;
      const bx = head.x + dx * 0.9;
      const bz = head.z + dz * 0.9;
      if (!this.world.blocked(bx, bz, 0.4)) head.set(bx, head.y, bz);
      return;
    }
    this.knock(z, dx, dz, words, color, damage);
  }

  // Everything within `radius` of (x, z) is thrown away from it.
  blast(x, z, radius, damage, words, color) {
    let first = true;
    for (const t of this.targets()) {
      const r = t.actor.root.position;
      const dx = r.x - x;
      const dz = r.z - z;
      const d = Math.hypot(dx, dz);
      if (d > radius) continue;
      this.hit(t, dx / (d || 1), dz / (d || 1), damage, first ? words : null, color);
      first = false;
    }
  }

  knock(z, dx, dz, words, color, power = 1) {
    const head = z.actor.root.position;
    if (words) this.bubbles.pop(_at.set(head.x, head.y + 1.6, head.z), words[Math.floor(this.rand() * words.length)], color);
    this.sfx?.bonk(head.x, head.z);
    if (z.state === 'cling') this.letGo(z);
    z.state = 'down';
    z.down = 0;
    const throwBy = power >= 3 ? 11 : power >= 2 ? 8 : 6;
    z.fly = { x: dx * throwBy, z: dz * throwBy, y: power >= 3 ? 7 : 0 };
    z.actor.root.rotation.set(0, Math.atan2(-dx, -dz), 0); // falls away from the hit
    z.actor.play('die', { once: true, then: null, fade: 0.08 });
    this.downed += 1;
  }

  /* ------------------------------------------------ every frame */

  update(dt, { mode, vehicle }) {
    if (!this.active) return;
    this.time += dt;
    this.biteCooldown = Math.max(0, this.biteCooldown - dt);
    this.infection = Math.max(0, this.infection - dt * 0.07);
    this.player.pace = 1 - this.infection * 0.5;
    const p = this.player.position;
    const onFoot = mode === 'walk';
    const inCar = Boolean(vehicle);
    this.navBudget = 4; // path plans a frame, at most
    this.mumble(dt, p);
    const live = this.targets();
    this.people.update(dt, live, this.level);
    const running = this.people.running;
    this.carStuff(dt, vehicle);
    for (const z of [...this.zombies]) {
      const root = z.actor.root;
      if (!root.visible || z.state === 'gone' || z.state === 'cling') continue;
      z.actor.update(dt);
      const ground = this.world.heightAt(root.position.x, root.position.z);
      if (z.state === 'down') {
        z.down += dt;
        // thrown back (up, by a blast), sliding to a stop
        const k = Math.exp(-dt * (root.position.y > ground + 0.05 ? 0.8 : 5));
        z.fly.x *= k;
        z.fly.z *= k;
        const nx = root.position.x + z.fly.x * dt;
        const nz = root.position.z + z.fly.z * dt;
        if (!this.world.blocked(nx, nz, 0.3)) {
          root.position.x = nx;
          root.position.z = nz;
        }
        z.fly.y -= 20 * dt;
        root.position.y = Math.max(this.world.heightAt(root.position.x, root.position.z), root.position.y + z.fly.y * dt);
        if (root.position.y > ground + 0.05) root.rotation.x += dt * 6; // tumbling
        // after a while they sink back into the ground, and another one rises
        if (z.down > 3.5) root.position.y = ground - (z.down - 3.5) * 1.2;
        if (z.down > 5) {
          if (z.turned) this.retire(z);
          else if (this.zombies.filter((o) => !o.turned && o.state !== 'gone').length > this.wanted) {
            z.state = 'gone';
            root.visible = false;
          } else {
            this.spawn(z);
          }
        }
        continue;
      }
      if (z.rising > 0) {
        z.rising = Math.max(0, z.rising - dt * 0.7);
        root.position.y = ground - z.rising * 1.6 * z.size;
      } else {
        root.position.y = ground;
      }
      // drift them back in if he has gone far (a chapter jump, a flight)
      const hx = p.x - root.position.x;
      const hz = p.z - root.position.z;
      const dHadi = Math.hypot(hx, hz);
      if (dHadi > 70 && mode !== 'fly') {
        if (z.turned) this.retire(z);
        else this.spawn(z);
        continue;
      }
      // run over by a car, on the easy level (on the others, see carStuff)
      if (vehicle && !this.level.cars && Math.abs(vehicle.v) > 3 && vehicle.hits(root.position.x, root.position.z, 0.45)) {
        this.knock(z, Math.sin(vehicle.h) * Math.sign(vehicle.v), Math.cos(vehicle.h) * Math.sign(vehicle.v), HONKS);
        continue;
      }
      if (z.rising > 0.3 || z.stagger > 0) {
        z.stagger = Math.max(0, z.stagger - dt);
        this.pose(z);
        continue;
      }
      // who to go for: Hadi, or someone running past who's nearer
      z.retarget -= dt;
      if (z.retarget <= 0) {
        z.retarget = 0.6 + this.rand() * 0.5;
        let best = null;
        let bestD = mode === 'fly' ? Infinity : dHadi * 0.8;
        for (const c of running) {
          const d = Math.hypot(c.actor.root.position.x - root.position.x, c.actor.root.position.z - root.position.z);
          if (d < 15 && d < bestD) {
            bestD = d;
            best = c;
          }
        }
        z.target = best;
        if (best) z.path = null;
      }
      if (z.target && z.target.state !== 'flee' && z.target.state !== 'pause') z.target = null;
      if (!z.target && mode === 'fly') {
        this.pose(z);
        continue;
      }
      let tx = z.target ? z.target.actor.root.position.x : p.x;
      let tz = z.target ? z.target.actor.root.position.z : p.z;
      const dx = tx - root.position.x;
      const dz = tz - root.position.z;
      const d = Math.hypot(dx, dz);
      // by the planner when chasing him from further off; straight in otherwise
      z.replan -= dt;
      if (!z.target && d > 5) {
        if ((z.replan <= 0 || !z.path?.length) && this.navBudget > 0) {
          this.navBudget--;
          z.replan = 1.2 + this.rand() * 0.6;
          z.path = this.nav.find(root.position.x, root.position.z, p.x, p.z)?.points ?? null;
        }
        while (z.path?.length && Math.hypot(z.path[0][0] - root.position.x, z.path[0][1] - root.position.z) < 0.8) z.path.shift();
        if (z.path?.length) [tx, tz] = z.path[0];
      }
      const ux = tx - root.position.x;
      const uz = tz - root.position.z;
      const len = Math.hypot(ux, uz) || 1;
      const stopAt = z.target ? 0.9 : onFoot ? BITE_RANGE * 0.85 : inCar ? 0 : 1.8;
      if (d > stopAt) this.step(z, ux / len, uz / len, z.speed * dt);
      // lurch round to face what they're after
      const turn = ((Math.atan2(dx, dz) - root.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      root.rotation.y += turn * Math.min(1, dt * (z.type === 'runner' ? 7 : 4)) + Math.sin(this.time * 2 + z.phase) * 0.004;
      // close enough to bite
      if (z.target && d < 1.25) {
        this.people.bite(z.target);
        z.target = null;
        z.retarget = 0.8;
      } else if (!z.target && onFoot && d < BITE_RANGE && this.biteCooldown === 0 && !this.player.locked) {
        this.bite(dx, dz, d);
      }
      this.pose(z);
    }
    this.ambient(dt);
    this.hudIn -= dt;
    if (this.hudIn <= 0) {
      this.hudIn = 0.12;
      this.hud();
    }
  }

  /* ------------------------------------------------ cars */

  // On Men and Legends a car is no refuge: zombies that reach it at less than
  // `grab` speed hang on, slow it, stall it, bite through the window, and on
  // Legends set it on fire.
  carStuff(dt, vehicle) {
    const cfg = this.level.cars;
    // he got out: they let go
    for (const z of this.zombies) if (z.state === 'cling' && z.cling.car !== vehicle) this.letGo(z);
    for (const car of [...this.burning]) this.burn(car, dt);
    if (!cfg || !vehicle || vehicle.wrecked) return;
    this.cars.add(vehicle);
    const speed = Math.abs(vehicle.v);
    for (const z of this.zombies) {
      if (z.state !== 'walk' || z.rising > 0.2 || !z.actor.root.visible) continue;
      const r = z.actor.root.position;
      if (!vehicle.hits(r.x, r.z, 0.75)) continue;
      if (z.type === 'brute' && speed < 30) {
        // a brute stops a car dead
        if (speed > 2) {
          vehicle.v = 0;
          this.sfx?.thud(speed);
          this.fx.jolt(r.x, r.z, 0.35);
          this.bubbles.pop(_at.set(r.x, r.y + 2.4, r.z), 'CRUNCH!', '#ff9a5a');
        }
      } else if (speed >= cfg.grab) {
        this.knock(z, Math.sin(vehicle.h) * Math.sign(vehicle.v), Math.cos(vehicle.h) * Math.sign(vehicle.v), HONKS);
        continue;
      }
      this.grab(z, vehicle);
    }
    const on = this.zombies.filter((z) => z.state === 'cling');
    vehicle.drag = Math.min(0.85, on.length * 0.2);
    vehicle.stalled = on.length >= cfg.stall;
    // hanging on, hammering on the glass
    const fx = Math.sin(vehicle.h);
    const fz = Math.cos(vehicle.h);
    for (const z of on) {
      const [across, along] = SLOTS[z.cling.slot];
      const x = vehicle.x + fz * across + fx * along;
      const zz = vehicle.z - fx * across + fz * along;
      const root = z.actor.root;
      root.position.set(x, this.world.heightAt(x, zz), zz);
      root.rotation.set(0, Math.atan2(vehicle.x - x, vehicle.z - zz), 0);
      z.actor.update(dt);
      this.pose(z, true);
    }
    if (on.length) {
      if (!this.warned) {
        this.warned = true;
        this.ui.toast(cfg.burn ? 'They’re on the car! Shake them off with nitro (N), or get out before it goes up.' : 'They’re on the car! Shake them off with nitro (N), or get out (E).');
      }
      this.carBite -= dt;
      if (this.carBite <= 0) {
        this.carBite = (this.level.biteGap * 1.8) / Math.sqrt(on.length);
        this.bite(0, 0, 1, true);
      }
    } else {
      this.carBite = 1;
    }
    // nitro throws them off; so does a hard turn at speed, sometimes
    if (vehicle.boosting && !this.wasBoosting) {
      for (const z of on) if (this.rand() < cfg.shake) this.fling(z, vehicle);
    }
    this.wasBoosting = vehicle.boosting;
    if (on.length && speed > 8 && Math.abs(vehicle.steer) > 0.35 && this.rand() < dt * 0.8) this.fling(on[0], vehicle);
    // Legends: a swarmed car catches fire
    if (cfg.burn && !vehicle.fire && !vehicle.wrecked) {
      vehicle.heat = (vehicle.heat ?? 0) + (vehicle.stalled ? dt : -dt * 0.5);
      if (vehicle.heat > 3.5) this.ignite(vehicle);
      vehicle.heat = Math.max(0, vehicle.heat);
    }
  }

  grab(z, car) {
    const taken = new Set(this.zombies.filter((o) => o.state === 'cling' && o.cling.car === car).map((o) => o.cling.slot));
    const slot = SLOTS.findIndex((_, i) => !taken.has(i));
    if (slot < 0) {
      z.stagger = 0.4;
      return;
    }
    z.state = 'cling';
    z.cling = { car, slot };
    z.actor.play('idle', { fade: 0.1 });
    this.sfx?.thud(2);
  }

  letGo(z) {
    const car = z.cling?.car;
    z.state = 'walk';
    z.cling = null;
    z.stagger = 0.6;
    z.retarget = 0;
    if (z.type === 'runner') z.actor.play('sprint', { speed: 0.75 });
    else z.actor.play('walk', { speed: z.type === 'brute' ? 0.42 : 0.55 });
    if (car) {
      // step back off the car
      const r = z.actor.root.position;
      const dx = r.x - car.x;
      const dz = r.z - car.z;
      const d = Math.hypot(dx, dz) || 1;
      for (let k = 2.4; k >= 1.2; k -= 0.4) {
        const x = car.x + (dx / d) * k * 1.4;
        const zz = car.z + (dz / d) * k * 1.4;
        if (!this.world.blocked(x, zz, 0.35)) {
          r.set(x, this.world.heightAt(x, zz), zz);
          break;
        }
      }
    }
  }

  // Thrown clear of the car.
  fling(z, car) {
    const r = z.actor.root.position;
    const dx = r.x - car.x;
    const dz = r.z - car.z;
    const d = Math.hypot(dx, dz) || 1;
    this.knock(z, dx / d, dz / d, HONKS, '#ffd35a', 2);
  }

  ignite(car) {
    car.fire = this.fx.fire(car.x, car.z, { size: 1.1, y: this.world.heightAt(car.x, car.z) + 0.9 });
    car.burnFor = 0;
    this.burning.push(car);
    this.cars.add(car);
    this.ui.toast('The car’s on fire. Get out!');
    this.sfx?.sting(true);
  }

  // A burning car: three seconds, then it goes up.
  burn(car, dt) {
    car.burnFor += dt;
    car.fire.at.set(car.x, this.world.heightAt(car.x, car.z) + 0.9, car.z);
    if (car.burnFor < 3) return;
    this.burning.splice(this.burning.indexOf(car), 1);
    this.fx.boom(car.x, car.z, { radius: 7.5, y: this.world.heightAt(car.x, car.z) + 0.6 });
    this.fx.jolt(car.x, car.z, 0.9, this.player.position);
    this.sfx?.boom(car.x, car.z, 9);
    this.blast(car.x, car.z, 8, 3, ['KA-BOOM!']);
    car.fire.stop();
    car.fire = this.fx.fire(car.x, car.z, { size: 0.75, y: this.world.heightAt(car.x, car.z) + 0.7 });
    car.wrecked = true;
    car.stalled = true;
    car.v = 0;
    car.path = null;
    if (car.mode !== 'manual') car.mode = 'parked';
    tint(car.mesh, '#3a3532');
    this.onEject?.(car);
  }

  // A burnt-out car in the street, still on fire.
  addWreck() {
    if (!this.wreckModel) return;
    const at = this.spot(10, 36);
    if (!at || this.world.blocked(at.x, at.z, 2.2)) return;
    const mesh = place(this.wreckModel, { x: at.x, z: at.z, y: this.world.heightAt(at.x, at.z), rot: this.rand() * 6.28, scale: 1.3 });
    mesh.rotation.z = (this.rand() - 0.5) * 0.25;
    tint(mesh, '#3a3532');
    this.scene.add(mesh);
    const fire = this.fx.fire(at.x, at.z, { size: 1.2 + this.rand() * 0.5, y: this.world.heightAt(at.x, at.z) + 0.8 });
    const body = { hits: (x, z, r) => Math.hypot(x - at.x, z - at.z) < r + 1.5 };
    this.world.dynamic.push(body);
    this.wrecks.push({ mesh, fire, body });
  }

  // Men and Legends: explosions now and then across the city.
  ambient(dt) {
    this.boomIn -= dt;
    if (this.boomIn > 0) return;
    this.boomIn = (60 / this.level.booms) * (0.5 + this.rand());
    const close = this.rand() < 0.3;
    const at = this.spot(close ? 14 : 26, close ? 24 : 60);
    if (!at) return;
    const radius = 5.5 + this.rand() * 3;
    this.fx.boom(at.x, at.z, { radius });
    this.fx.jolt(at.x, at.z, 0.7, this.player.position);
    this.sfx?.boom(at.x, at.z, radius);
    this.blast(at.x, at.z, radius, 3, null);
    if (this.rand() < 0.5) this.fx.fire(at.x, at.z, { size: 1 + this.rand(), seconds: 12 + this.rand() * 14 });
  }

  // Every few seconds one of the nearer zombies says something; up close, it's
  // about his CV. The desk zombie keeps muttering about the client.
  mumble(dt, p) {
    this.chatter -= dt;
    const f = this.freelancer;
    if (f?.actor.root.visible) {
      f.actor.update(dt);
      // typing: hands forward, tapping away
      const tap = Math.sin(this.time * 22) * 0.08;
      f.arms.l?.rotation.set(0, -1.25 + tap, -0.35);
      f.arms.r?.rotation.set(0, 1.25 + tap, 0.35);
      const near = Math.hypot(f.actor.root.position.x - p.x, f.actor.root.position.z - p.z) < 16;
      if (near && this.time > f.next) {
        f.next = this.time + 5 + this.rand() * 3;
        this.bubbles.say(f.actor.root, DESK[Math.floor(this.rand() * DESK.length)], { seconds: 3, above: 2.2 });
      }
    }
    if (this.chatter > 0) return;
    this.chatter = 2.2 + this.rand() * 2.5;
    if (this.bubbles.count >= 3) return;
    const near = this.zombies
      .filter((z) => z.state === 'walk' && z.rising === 0 && z.actor.root.visible && !this.bubbles.talking(z.actor.root))
      .map((z) => ({ z, d: Math.hypot(z.actor.root.position.x - p.x, z.actor.root.position.z - p.z) }))
      .filter((n) => n.d < 22);
    if (!near.length) return;
    const { z, d } = near[Math.floor(this.rand() * near.length)];
    const lines = d < 5 ? CLOSE : GROANS;
    this.bubbles.say(z.actor.root, lines[Math.floor(this.rand() * lines.length)], { above: 2.55 * z.size });
    this.sfx?.groan(z.actor.root.position.x, z.actor.root.position.z);
  }

  // One step, bending round whatever is in the way.
  step(z, dx, dz, distance) {
    const pos = z.actor.root.position;
    for (const a0 of [0, 0.5, -0.5, 1, -1, 1.5, -1.5]) {
      const a = a0 * z.side;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const rx = dx * c - dz * s;
      const rz = dx * s + dz * c;
      const nx = pos.x + rx * distance;
      const nz = pos.z + rz * distance;
      if (this.world.blocked(nx, nz, 0.35 * z.size)) continue;
      // keep a little apart from each other
      if (this.crowded(z, nx, nz)) continue;
      pos.x = nx;
      pos.z = nz;
      if (a0) z.side = Math.sign(a);
      return;
    }
  }

  crowded(z, nx, nz) {
    const pos = z.actor.root.position;
    for (const o of this.zombies) {
      if (o === z || o.state !== 'walk' || !o.actor.root.visible) continue;
      const op = o.actor.root.position;
      const dn = Math.hypot(op.x - nx, op.z - nz);
      if (dn < 1.1 * Math.max(z.size, o.size) && Math.hypot(op.x - pos.x, op.z - pos.z) > dn) return true;
    }
    return false;
  }

  // A bite: a life gone, and (on the harder levels) poison that slows him.
  bite(dx, dz, d, inCar = false) {
    this.biteCooldown = this.level.biteGap;
    this.hearts -= 1;
    this.infection = Math.min(1, this.infection + this.level.infect);
    this.ui.flash();
    this.sfx?.bite();
    // knocked back a step
    if (!inCar) {
      const p = this.player.position;
      const bx = p.x + (dx / (d || 1)) * 1.4;
      const bz = p.z + (dz / (d || 1)) * 1.4;
      if (!this.world.blocked(bx, bz, 0.4)) {
        p.x = bx;
        p.z = bz;
      }
    }
    if (this.hearts <= 0) this.caught();
    this.hud();
  }

  caught() {
    this.hearts = this.level.hearts;
    this.infection = 0;
    this.onCaught?.();
    // give him room when he wakes up
    setTimeout(() => this.active && this.zombies.forEach((z) => z.state === 'walk' && !z.turned && this.spawn(z)), 700);
  }

  // Arms out in front, as zombies do (this rig's arms point sideways at rest:
  // turning them about y swings them forward). Runners flail; ones on a car
  // hammer on it.
  pose(z, hammering = false) {
    const { l, r } = z.arms;
    if (!l || !r) return;
    const root = z.actor.root;
    if (hammering) {
      const bang = Math.abs(Math.sin(this.time * 9 + z.phase)) * 0.7;
      l.rotation.set(0, -1.3, 0.2 + bang);
      r.rotation.set(0, 1.3, -0.2 - bang);
      return;
    }
    if (z.type === 'runner' && z.state === 'walk' && z.stagger === 0) {
      const flail = Math.sin(this.time * 16 + z.phase) * 0.45;
      l.rotation.set(0, -1.1 + flail, 0.45);
      r.rotation.set(0, 1.1 + flail, -0.45);
      root.rotation.x = 0.28;
      return;
    }
    const sway = Math.sin(this.time * 3 + z.phase) * 0.12;
    l.rotation.set(0, -1.4 + sway, 0.15);
    r.rotation.set(0, 1.4 + sway, -0.15);
  }
}

const _at = new Vector3();
