// Rival drivers: each follows the racing line with its own lane, skill and
// nerves. Mild rubber-banding keeps the pack honest without cheating, and
// they use their items when the moment looks right.

import { pointAtDistance } from './track.js';
import { angleDelta } from './kart.js';

/**
 * Produce a control input for a rival kart: aim at a point up the road,
 * brake for sharp bends, wander lanes slowly, dodge oil when close.
 */
export function rivalControl(state, kart, dt) {
  const { track, time } = state;
  const lookAhead = 130 + kart.speed * 0.42;
  // Lane wanders on a slow sine so rivals do not form a train.
  let lane = kart.laneOffset + Math.sin(time * 0.35 + kart.driverSeed * 3.1) * 34;
  // Swerve away from a fresh oil slick just ahead, sometimes.
  for (const slick of state.slicks) {
    const dx = slick.x - kart.x, dy = slick.y - kart.y;
    const ahead = dx * Math.cos(kart.angle) + dy * Math.sin(kart.angle);
    if (ahead > 30 && ahead < 190 && Math.abs(dx * -Math.sin(kart.angle) + dy * Math.cos(kart.angle)) < 60) {
      if (Math.sin(kart.driverSeed * 12.9) > -0.25) lane += (kart.lateral > 0 ? 66 : -66);
    }
  }
  lane = Math.max(-74, Math.min(74, lane));
  const target = pointAtDistance(track.points, track.length, kart.s + lookAhead, lane);
  const wanted = Math.atan2(target.y - kart.y, target.x - kart.x);
  const turn = angleDelta(wanted, kart.angle);
  const steer = Math.max(-1, Math.min(1, turn * 2.4));

  // Brake when the road bends hard soon: compare headings up the track.
  const soon = pointAtDistance(track.points, track.length, kart.s + 240, 0);
  const bend = Math.abs(angleDelta(soon.angle, kart.angle));
  const cornerSpeed = 430 * (kart.racer.skill + 0.07) * (bend > 0.85 ? 0.52 : bend > 0.5 ? 0.72 : 1.05);
  let throttle = kart.speed > cornerSpeed + 26 ? -0.55 : 1;
  if (kart.spinTime > 0) throttle = 0;

  // Rubber-banding: far behind the player they find a little pace,
  // far ahead they ease off a touch. Capped so skill still matters.
  const player = state.karts[0];
  const gap = player.progress - kart.progress;
  kart.rubberBand = Math.max(-0.045, Math.min(0.075, gap / 26000));
  if (kart.boostTime <= 0 && throttle > 0) {
    kart.vx *= 1 + kart.rubberBand * dt * 0.9;
    kart.vy *= 1 + kart.rubberBand * dt * 0.9;
  }
  return { throttle, steer };
}

/** Decide whether a rival kart fires its item this step. */
export function rivalWantsItem(state, kart) {
  if (!kart.item || kart.roulette > 0 || kart.itemCooldown > 0 || kart.spinTime > 0) return false;
  const roll = Math.sin(state.time * 2.3 + kart.driverSeed * 7.7);
  switch (kart.item) {
    case 'boost': {
      const ahead = pointAtDistance(state.track.points, state.track.length, kart.s + 300, 0);
      return Math.abs(angleDelta(ahead.angle, kart.angle)) < 0.35 && roll > 0.2;
    }
    case 'shield': return kart.shieldTime <= 0 && roll > -0.4;
    case 'slick': {
      const behind = state.karts.some((other) => other !== kart &&
        kart.progress - other.progress > 40 && kart.progress - other.progress < 420);
      return behind && roll > 0;
    }
    case 'rocket': {
      const targetAhead = state.karts.some((other) => other !== kart &&
        other.progress - kart.progress > 120 && other.progress - kart.progress < 1500);
      return targetAhead && roll > -0.2;
    }
    default: return false;
  }
}
