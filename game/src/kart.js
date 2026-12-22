// Kart state and physics: arcade driving with grip, drift, off-road
// slowdown, boost flames, spin-outs and soft kart-to-kart bumps.

import { KART, RACERS, TOTAL_LAPS } from './config.js';
import { pointAtDistance, querySurface } from './track.js';

/** Place all eight karts on the starting grid (player in slot 5). */
export function createKarts(track) {
  const slotOrder = [1, 2, 3, 4, 0, 5, 6, 7]; // racer index per grid slot
  const karts = RACERS.map((racer, i) => ({
    index: i, racer, isPlayer: i === 0,
    x: 0, y: 0, angle: 0, vx: 0, vy: 0, speed: 0,
    steerVisual: 0, wheelSpin: 0,
    s: 0, lateral: 0, sampleIndex: -1, onRoad: true, onShortcut: false,
    lap: 1, checkpoint: false, progress: 0, position: i + 1,
    item: null, roulette: 0, rouletteShown: null,
    boostTime: 0, shieldTime: 0, spinTime: 0, spinDir: 1,
    finished: false, finishTime: 0, bestLap: 0, lapStart: 0,
    laneOffset: 0, driverSeed: i * 1.7, itemCooldown: 0,
    wrongWay: false, offRoadTime: 0,
  }));
  slotOrder.forEach((racerIndex, slot) => {
    const row = Math.floor(slot / 2), side = slot % 2 === 0 ? -1 : 1;
    const p = pointAtDistance(track.points, track.length, -70 - row * 86, side * 48);
    const kart = karts[racerIndex];
    kart.x = p.x; kart.y = p.y; kart.angle = p.angle;
    kart.s = -70 - row * 86;
    kart.progress = kart.s - (slot % 2) * 2; // pole side wins ties
    kart.position = slot + 1;
    kart.laneOffset = side * 40;
  });
  return karts;
}

function angleDelta(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Advance one kart. `control` is { throttle -1..1, steer -1..1 }.
 * Events (lap crossed, finished) are reported through `events` callbacks.
 */
export function stepKart(state, kart, control, dt) {
  const { track } = state;
  if (kart.spinTime > 0) {
    kart.spinTime -= dt;
    kart.angle += kart.spinDir * 11 * dt;
    kart.vx *= Math.pow(0.12, dt);
    kart.vy *= Math.pow(0.12, dt);
  } else if (!kart.finished || state.phase === 'results') {
    const surface = querySurface(track, kart.x, kart.y, kart.sampleIndex);
    kart.onRoad = surface.onRoad;
    kart.onShortcut = surface.onShortcut;
    const boosting = kart.boostTime > 0;
    if (boosting) kart.boostTime -= dt;
    let topSpeed = KART.maxSpeed * (kart.isPlayer ? 1 : kart.racer.skill + 0.07);
    if (boosting) topSpeed = KART.boostSpeed;
    else if (!surface.onRoad && surface.onShortcut) topSpeed = 300; // cobbles
    else if (!surface.onRoad) topSpeed = KART.offRoadSpeed;
    if (!surface.onRoad && !surface.onShortcut) kart.offRoadTime += dt;
    else kart.offRoadTime = 0;

    const forward = Math.cos(kart.angle), side = Math.sin(kart.angle);
    let speedAlong = kart.vx * forward + kart.vy * side;
    if (control.throttle > 0) {
      const accel = boosting ? KART.accel * 1.9 : KART.accel;
      speedAlong += accel * control.throttle * dt * (speedAlong < topSpeed ? 1 : 0.15);
    } else if (control.throttle < 0) {
      speedAlong += (speedAlong > 12 ? -KART.brake : -KART.accel * 0.55) * dt;
      speedAlong = Math.max(speedAlong, -KART.reverseSpeed);
    }
    // Drag toward the surface top speed; coasting slows gently.
    const drag = control.throttle === 0 ? 0.55 : 0.16;
    if (speedAlong > topSpeed) speedAlong += (topSpeed - speedAlong) * Math.min(1, 2.4 * dt);
    else speedAlong -= speedAlong * drag * dt * (control.throttle > 0 ? 0.25 : 1);

    const steerAuthority = Math.min(1, Math.abs(speedAlong) / 150);
    kart.angle += control.steer * KART.turnRate * steerAuthority * dt * (speedAlong < 0 ? -1 : 1);
    kart.steerVisual += (control.steer - kart.steerVisual) * Math.min(1, 12 * dt);

    // Velocity chases the heading: grip is what makes it feel like a kart.
    const grip = surface.onRoad || surface.onShortcut ? KART.grip : KART.grip * 0.55;
    const wantVx = Math.cos(kart.angle) * speedAlong;
    const wantVy = Math.sin(kart.angle) * speedAlong;
    const blend = Math.min(1, grip * dt);
    kart.vx += (wantVx - kart.vx) * blend;
    kart.vy += (wantVy - kart.vy) * blend;
  }
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.speed = Math.hypot(kart.vx, kart.vy);
  kart.wheelSpin += kart.speed * dt * 0.09;
  if (kart.shieldTime > 0) kart.shieldTime -= dt;
  if (kart.itemCooldown > 0) kart.itemCooldown -= dt;

  // Track progress, laps and the half-way checkpoint that stops shortcuts
  // across the infield from counting as laps.
  const q = querySurface(track, kart.x, kart.y, kart.sampleIndex);
  kart.sampleIndex = q.index;
  kart.lateral = q.lateral;
  const prevS = kart.s;
  kart.s = q.s;
  const frac = ((q.s % track.length) + track.length) % track.length / track.length;
  if (frac > 0.38 && frac < 0.62) kart.checkpoint = true;
  const crossedLine = prevS > track.length * 0.82 && q.s < track.length * 0.18;
  kart.wrongWay = state.phase === 'racing' && kart.speed > 60 &&
    Math.cos(kart.angle - track.points[q.index].angle) < -0.55 && q.onRoad;
  if (crossedLine && kart.checkpoint && state.phase === 'racing' && !kart.finished) {
    kart.checkpoint = false;
    const lapTime = state.raceTime - kart.lapStart;
    if (kart.lap >= 1 && lapTime > 8 && (kart.bestLap === 0 || lapTime < kart.bestLap)) {
      kart.bestLap = lapTime;
    }
    kart.lapStart = state.raceTime;
    if (kart.lap >= TOTAL_LAPS) {
      kart.finished = true;
      kart.finishTime = state.raceTime;
      state.events.push({ type: 'finish', kart });
    } else {
      kart.lap += 1;
      state.events.push({ type: 'lap', kart, lap: kart.lap });
    }
  }
  const lapBase = (Math.min(kart.lap, TOTAL_LAPS) - 1) * track.length;
  kart.progress = kart.finished
    ? TOTAL_LAPS * track.length + (1000 - kart.finishTime)
    : lapBase + ((q.s % track.length) + track.length) % track.length;
  if (kart.lap === 1 && kart.progress > track.length * 0.9 && state.raceTime < 4) {
    kart.progress -= track.length; // still behind the line on the grid
  }
}

/** Soft circle collisions: karts shove each other instead of overlapping. */
export function collideKarts(karts) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = KART.radius * 1.72;
      if (dist > 0.01 && dist < min) {
        const push = (min - dist) / 2;
        const nx = dx / dist, ny = dy / dist;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          a.vx += nx * rel * 0.42; a.vy += ny * rel * 0.42;
          b.vx -= nx * rel * 0.42; b.vy -= ny * rel * 0.42;
        }
      }
    }
  }
}

/** Recompute race positions (1st..8th) from progress along the circuit. */
export function updatePositions(karts) {
  const order = [...karts].sort((a, b) => b.progress - a.progress);
  order.forEach((kart, i) => { kart.position = i + 1; });
  return order;
}

export { angleDelta };
