// Deterministic screenshot poses behind ?shot=grid|race|item|finish.
// Each pose arranges a real race state, then runs the actual simulation
// forward a few fixed steps so flames, particles and rivals are alive in
// the frozen frame. Same seed, same picture.

import { STEP, TOTAL_LAPS } from './config.js';
import { pointAtDistance } from './track.js';
import { updatePositions } from './kart.js';
import { rivalControl } from './rivals.js';
import { burst } from './items.js';
import { resetRace, showBanner, stepRace } from './race.js';

/** Put a kart on the circuit at arc distance s, already up to speed. */
function placeKart(state, kart, s, offset, speed, lap) {
  const p = pointAtDistance(state.track.points, state.track.length, s, offset);
  kart.x = p.x; kart.y = p.y; kart.angle = p.angle;
  kart.vx = Math.cos(p.angle) * speed;
  kart.vy = Math.sin(p.angle) * speed;
  kart.speed = speed;
  kart.s = ((s % state.track.length) + state.track.length) % state.track.length;
  kart.lap = lap;
  kart.checkpoint = true;
  kart.sampleIndex = p.index;
  kart.progress = (lap - 1) * state.track.length + kart.s;
  kart.laneOffset = offset;
}

/** Run the real simulation with the player on autopilot for n steps. */
function simulate(state, steps) {
  for (let i = 0; i < steps; i++) {
    stepRace(state, STEP, rivalControl(state, state.karts[0], STEP), false);
  }
}

function stageGrid(state) {
  resetRace(state);
  state.phase = 'countdown';
  state.countdown = 2.85;
  state.time = 4.2;
  // A couple of drivers already hold items from warm-up laps? No — clean
  // grid, engines revving, start lights lit.
  showBanner(state, '', '#ffffff', 0);
  // Frame the whole grid plus the checker line and gantry.
  const player = state.karts[0];
  state.cameraFocus = { x: player.x + 150, y: player.y - 30 };
}

function stageRace(state) {
  resetRace(state);
  state.phase = 'racing';
  state.raceTime = 74.6;
  state.time = 74.6;
  const L = state.track.length;
  const itemRow = state.track.itemRows[1];
  // Player closing on the second row of item boxes, lap 2, mid-pack fight.
  placeKart(state, state.karts[0], itemRow - 210, -18, 395, 2);
  placeKart(state, state.karts[1], itemRow - 60, 44, 385, 2);
  placeKart(state, state.karts[2], itemRow + 150, -40, 390, 2);
  placeKart(state, state.karts[3], itemRow - 330, 38, 375, 2);
  placeKart(state, state.karts[4], itemRow - 470, -44, 368, 2);
  placeKart(state, state.karts[5], itemRow + 330, 30, 380, 2);
  placeKart(state, state.karts[6], itemRow - 640, 12, 360, 2);
  placeKart(state, state.karts[7], itemRow - 820, -30, 352, 2);
  state.karts[0].bestLap = 36.4;
  state.karts[0].item = 'shield';
  state.karts[3].shieldTime = 6;
  state.slicks.push({ x: state.karts[4].x - 90, y: state.karts[4].y + 30, age: 3, owner: 4 });
  updatePositions(state.karts);
  simulate(state, 26);
  showBanner(state, 'LAP 2/3', '#ffffff', 99);
  state.bannerUntil = state.time + 99;
}

function stageItem(state) {
  resetRace(state);
  state.phase = 'racing';
  state.raceTime = 112.3;
  state.time = 112.3;
  const L = state.track.length;
  const s = L * 0.145; // the fast south-quay straight, boost pads behind
  placeKart(state, state.karts[0], s, -10, 585, 2);
  state.karts[0].boostTime = 1.45;
  state.karts[0].item = 'rocket';
  state.karts[0].bestLap = 35.8;
  placeKart(state, state.karts[1], s + 230, 42, 400, 2);
  placeKart(state, state.karts[2], s + 120, -52, 392, 2);
  state.karts[2].shieldTime = 7;
  placeKart(state, state.karts[3], s - 150, 46, 388, 2);
  placeKart(state, state.karts[4], s - 300, -38, 376, 2);
  placeKart(state, state.karts[5], s + 430, -20, 384, 2);
  placeKart(state, state.karts[6], s - 480, 24, 366, 2);
  placeKart(state, state.karts[7], s - 660, -26, 358, 2);
  // A rocket already chasing the leader, oil dropped behind the player.
  const leader = state.karts[1];
  state.rockets.push({
    x: state.karts[0].x + 150, y: state.karts[0].y - 60,
    angle: state.karts[0].angle, speed: 640, target: leader, owner: 0, age: 0.4,
  });
  state.slicks.push({
    x: state.karts[0].x - Math.cos(state.karts[0].angle) * 120,
    y: state.karts[0].y - Math.sin(state.karts[0].angle) * 120 + 26,
    age: 2, owner: 0,
  });
  updatePositions(state.karts);
  simulate(state, 14); // flames and rocket trail fill in
  state.karts[0].boostTime = Math.max(state.karts[0].boostTime, 1.2);
  showBanner(state, '★ Star Rocket!', '#ff4d7e', 99);
  state.bannerUntil = state.time + 99;
}

function stageFinish(state) {
  resetRace(state);
  state.phase = 'results';
  state.raceTime = 108.7;
  state.time = 108.7;
  const order = [0, 1, 4, 2, 5, 3, 6, 7];
  const times = [108.7, 110.4, 111.9, 113.6, 115.2, 117.8, 120.5, 124.1];
  const bests = [35.1, 35.9, 36.2, 36.8, 37.1, 37.9, 38.6, 39.4];
  order.forEach((racerIndex, place) => {
    const kart = state.karts[racerIndex];
    placeKart(state, kart, 60 - place * 95, place % 2 === 0 ? -34 : 36, 330 - place * 14, TOTAL_LAPS);
    kart.finished = true;
    kart.finishTime = times[place];
    kart.bestLap = bests[place];
    kart.position = place + 1;
    kart.progress = TOTAL_LAPS * state.track.length - place * 95;
  });
  state.karts[0].boostTime = 0.8;
  state.results = order.map((i) => state.karts[i]);
  state.cameraFocus = state.karts[0];
  // Confetti over the finish straight.
  const colors = ['#ff4d7e', '#ffd23f', '#39d5ff', '#39d98a', '#b388ff'];
  for (let i = 0; i < 9; i++) {
    burst(state,
      state.karts[0].x + state.random.range(-380, 380),
      state.karts[0].y + state.random.range(-240, 40),
      colors[i % colors.length], 16);
  }
  simulate(state, 8);
  state.phase = 'results'; // simulate() may not change it, but be certain
  showBanner(state, '', '#ffffff', 0);
}

/** Stage the named pose on a fresh race state. */
export function stageShot(name, state) {
  if (name === 'race') stageRace(state);
  else if (name === 'item') stageItem(state);
  else if (name === 'finish') stageFinish(state);
  else stageGrid(state);
}
