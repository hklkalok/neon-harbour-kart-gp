// Item boxes, the roulette, and the four items: Turbo Boost, Bubble
// Shield, Oil Slick and the homing Star Rocket. Odds favour whoever is
// trailing, so a bad first lap is never the end of the race.

import { pointAtDistance } from './track.js';

const ITEM_KEYS = ['boost', 'shield', 'slick', 'rocket'];

/** Fresh item boxes: three rows of three across the road, plus boost pads. */
export function createPickups(track) {
  const boxes = [];
  for (const s of track.itemRows) {
    for (const offset of [-56, 0, 56]) {
      const p = pointAtDistance(track.points, track.length, s, offset);
      boxes.push({ x: p.x, y: p.y, s, offset, active: true, respawn: 0, phase: boxes.length * 0.8 });
    }
  }
  const pads = track.boostPads.map((pad) => {
    const p = pointAtDistance(track.points, track.length, pad.s, pad.offset);
    return { x: p.x, y: p.y, angle: p.angle, cooldown: 0 };
  });
  return { boxes, pads };
}

/**
 * Position-weighted item odds. Leaders mostly get defence and mischief;
 * the back of the pack pulls boosts and rockets for the comeback.
 */
export function rollItem(random, position) {
  const t = (position - 1) / 7; // 0 = leading, 1 = last
  const weights = {
    boost: 0.16 + t * 0.34,
    shield: 0.34 - t * 0.16,
    slick: 0.34 - t * 0.20,
    rocket: 0.16 + t * 0.30,
  };
  let roll = random.next();
  for (const key of ITEM_KEYS) {
    roll -= weights[key];
    if (roll <= 0) return key;
  }
  return 'boost';
}

/** Fire the kart's held item into the world. */
export function useItem(state, kart) {
  if (!kart.item || kart.roulette > 0 || kart.spinTime > 0) return false;
  const item = kart.item;
  kart.item = null;
  kart.itemCooldown = 1.2;
  if (item === 'boost') {
    kart.boostTime = Math.max(kart.boostTime, 1.7);
    state.events.push({ type: 'boost', kart });
  } else if (item === 'shield') {
    kart.shieldTime = 9;
    state.events.push({ type: 'shield', kart });
  } else if (item === 'slick') {
    state.slicks.push({
      x: kart.x - Math.cos(kart.angle) * 44,
      y: kart.y - Math.sin(kart.angle) * 44,
      age: 0, owner: kart.index,
    });
    state.events.push({ type: 'slick', kart });
  } else if (item === 'rocket') {
    // Target the kart directly ahead in the standings.
    const ahead = state.karts
      .filter((other) => other !== kart && !other.finished && other.progress > kart.progress)
      .sort((a, b) => a.progress - b.progress)[0];
    state.rockets.push({
      x: kart.x + Math.cos(kart.angle) * 40,
      y: kart.y + Math.sin(kart.angle) * 40,
      angle: kart.angle, speed: 560, target: ahead || null,
      owner: kart.index, age: 0,
    });
    state.events.push({ type: 'rocket', kart });
  }
  return true;
}

function spinOut(state, kart, cause) {
  if (kart.shieldTime > 0) {
    kart.shieldTime = 0;
    state.events.push({ type: 'shieldBlock', kart, cause });
    return;
  }
  if (kart.spinTime > 0) return;
  kart.spinTime = 1.35;
  kart.spinDir = kart.index % 2 === 0 ? 1 : -1;
  state.events.push({ type: 'spin', kart, cause });
}

/** Pickups, pads, slicks and rockets, one fixed step. */
export function stepItems(state, dt) {
  const { boxes, pads } = state.pickups;
  for (const box of boxes) {
    if (!box.active) {
      box.respawn -= dt;
      if (box.respawn <= 0) box.active = true;
    }
  }
  for (const kart of state.karts) {
    if (kart.roulette > 0) {
      kart.roulette -= dt;
      kart.rouletteShown = ITEM_KEYS[Math.floor(state.time * 11 + kart.index) % 4];
      if (kart.roulette <= 0) {
        kart.item = rollItem(state.random, kart.position);
        kart.rouletteShown = null;
        state.events.push({ type: 'itemReady', kart, item: kart.item });
      }
    }
    if (kart.finished) continue;
    for (const box of boxes) {
      if (!box.active || kart.item || kart.roulette > 0) continue;
      if (Math.hypot(kart.x - box.x, kart.y - box.y) < 42) {
        box.active = false;
        box.respawn = 6;
        kart.roulette = 0.9;
        state.events.push({ type: 'pickup', kart });
      }
    }
    for (const pad of pads) {
      if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 52 && kart.boostTime < 0.9) {
        kart.boostTime = Math.max(kart.boostTime, 1.05);
        state.events.push({ type: 'pad', kart });
      }
    }
    for (const slick of state.slicks) {
      if (slick.age > 0.7 && slick.owner !== kart.index &&
          Math.hypot(kart.x - slick.x, kart.y - slick.y) < 34 && kart.speed > 90) {
        spinOut(state, kart, 'oil');
        slick.age = 99; // consumed
      }
    }
  }
  state.slicks = state.slicks.filter((slick) => {
    slick.age += dt;
    return slick.age < 26;
  });

  // Rockets home gently toward their target and burst on contact.
  state.rockets = state.rockets.filter((rocket) => {
    rocket.age += dt;
    if (rocket.age > 7) return false;
    if (rocket.target && !rocket.target.finished) {
      const wanted = Math.atan2(rocket.target.y - rocket.y, rocket.target.x - rocket.x);
      let turn = wanted - rocket.angle;
      while (turn > Math.PI) turn -= Math.PI * 2;
      while (turn < -Math.PI) turn += Math.PI * 2;
      rocket.angle += Math.max(-2.6 * dt, Math.min(2.6 * dt, turn));
    }
    rocket.speed = Math.min(760, rocket.speed + 420 * dt);
    rocket.x += Math.cos(rocket.angle) * rocket.speed * dt;
    rocket.y += Math.sin(rocket.angle) * rocket.speed * dt;
    state.particles.push({
      x: rocket.x, y: rocket.y, vx: -Math.cos(rocket.angle) * 60, vy: -Math.sin(rocket.angle) * 60,
      life: 0.4, maxLife: 0.4, size: 7, color: '#ffb3c8', kind: 'spark',
    });
    for (const kart of state.karts) {
      if (kart.index === rocket.owner || kart.finished) continue;
      if (Math.hypot(kart.x - rocket.x, kart.y - rocket.y) < 40) {
        spinOut(state, kart, 'rocket');
        burst(state, rocket.x, rocket.y, '#ff4d7e', 22);
        return false;
      }
    }
    return true;
  });
}

/** A little starburst of particles at (x, y). */
export function burst(state, x, y, color, count = 16) {
  for (let i = 0; i < count; i++) {
    const a = state.random.next() * Math.PI * 2;
    const sp = 60 + state.random.next() * 240;
    state.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: 0.55, maxLife: 0.55, size: 4 + state.random.next() * 5, color, kind: 'spark',
    });
  }
}

/** Exhaust flames and drift smoke, emitted per kart each step. */
export function emitKartParticles(state, kart, dt) {
  if (kart.boostTime > 0 && kart.speed > 120) {
    for (const side of [-1, 1]) {
      const bx = kart.x - Math.cos(kart.angle) * 30 - Math.sin(kart.angle) * side * 11;
      const by = kart.y - Math.sin(kart.angle) * 30 + Math.cos(kart.angle) * side * 11;
      state.particles.push({
        x: bx, y: by,
        vx: -Math.cos(kart.angle) * 260 + (state.random.next() - 0.5) * 60,
        vy: -Math.sin(kart.angle) * 260 + (state.random.next() - 0.5) * 60,
        life: 0.26, maxLife: 0.26, size: 9 + state.random.next() * 6,
        color: state.random.next() < 0.5 ? '#ff9f2e' : '#39d5ff', kind: 'flame',
      });
    }
  }
  const drift = Math.abs(kart.vx * -Math.sin(kart.angle) + kart.vy * Math.cos(kart.angle));
  if (drift > 130 && kart.onRoad) {
    state.particles.push({
      x: kart.x - Math.cos(kart.angle) * 18, y: kart.y - Math.sin(kart.angle) * 18,
      vx: 0, vy: -14, life: 0.6, maxLife: 0.6, size: 10, color: 'rgba(230,235,245,0.8)', kind: 'smoke',
    });
  }
  if (!kart.onRoad && !kart.onShortcut && kart.speed > 90 && state.random.next() < 0.5) {
    state.particles.push({
      x: kart.x, y: kart.y + 10, vx: -kart.vx * 0.3, vy: -kart.vy * 0.3 - 30,
      life: 0.5, maxLife: 0.5, size: 8, color: '#7ac74f', kind: 'smoke',
    });
  }
  void dt;
}

export function stepParticles(state, dt) {
  state.particles = state.particles.filter((p) => {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.pow(0.25, dt);
    p.vy *= Math.pow(0.25, dt);
    return p.life > 0;
  });
  if (state.particles.length > 900) state.particles.splice(0, state.particles.length - 900);
}
