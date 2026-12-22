// Race orchestration: build the world, run one fixed step (player input,
// rival drivers, items, collisions, positions) and turn events into banners.

import { ITEMS, TOTAL_LAPS } from './config.js';
import { buildTrack, renderStaticScenery } from './track.js';
import { createKarts, stepKart, collideKarts, updatePositions } from './kart.js';
import { rivalControl, rivalWantsItem } from './rivals.js';
import { createPickups, stepItems, useItem, emitKartParticles, stepParticles, burst } from './items.js';
import { createRandom } from './random.js';
import { audio } from './audio.js';

export function createRace(seed) {
  const track = buildTrack();
  const state = {
    track,
    scenery: renderStaticScenery(track),
    random: createRandom(seed),
    karts: createKarts(track),
    pickups: createPickups(track),
    slicks: [], rockets: [], particles: [], events: [],
    phase: 'title', // title | countdown | racing | paused | results
    time: 0, raceTime: 0, countdown: 0, lastCountBeep: 9,
    banner: '', bannerColor: '#ffd23f', bannerUntil: 0,
    results: null, shake: 0, muted: false, bestLapEver: 0,
    cameraFocus: null, confettiTimer: 0,
  };
  updatePositions(state.karts);
  return state;
}

/** Back to the grid for a fresh race. */
export function resetRace(state) {
  state.karts = createKarts(state.track);
  state.pickups = createPickups(state.track);
  state.slicks = [];
  state.rockets = [];
  state.particles = [];
  state.events = [];
  state.raceTime = 0;
  state.results = null;
  state.banner = '';
  state.shake = 0;
  state.cameraFocus = null;
  updatePositions(state.karts);
}

export function showBanner(state, text, color = '#ffd23f', seconds = 2.2) {
  state.banner = text;
  state.bannerColor = color;
  state.bannerUntil = state.time + seconds;
}

function handleEvents(state) {
  const player = state.karts[0];
  for (const event of state.events) {
    const mine = event.kart === player;
    switch (event.type) {
      case 'pickup': if (mine) audio.pickup(); break;
      case 'itemReady':
        if (mine) {
          audio.itemReady();
          showBanner(state, `${ITEMS[event.item].glyph} ${ITEMS[event.item].name}!`, ITEMS[event.item].color, 1.6);
        }
        break;
      case 'boost': case 'pad':
        if (mine) audio.boost();
        burst(state, event.kart.x, event.kart.y, '#ff9f2e', 8);
        break;
      case 'shield': if (mine) audio.shield(); break;
      case 'slick': if (mine) audio.slick(); break;
      case 'rocket': if (mine) audio.rocket(); break;
      case 'shieldBlock':
        burst(state, event.kart.x, event.kart.y, '#39d5ff', 18);
        if (mine) { audio.shield(); showBanner(state, 'SHIELD BLOCKED IT!', '#39d5ff', 1.8); }
        break;
      case 'spin':
        burst(state, event.kart.x, event.kart.y, '#ffd23f', 16);
        if (mine) { audio.spin(); state.shake = 9; showBanner(state, 'SPUN OUT!', '#ff4d7e', 1.8); }
        else if (event.cause === 'rocket') showBanner(state, `${event.kart.racer.name} got rocketed!`, '#ff9db3', 1.6);
        break;
      case 'lap':
        if (mine) {
          audio.lap(event.lap === TOTAL_LAPS);
          showBanner(state,
            event.lap === TOTAL_LAPS ? '🏁 FINAL LAP!' : `LAP ${event.lap}/${TOTAL_LAPS}`,
            event.lap === TOTAL_LAPS ? '#ffd23f' : '#ffffff', 2.4);
        }
        break;
      case 'finish':
        if (mine) finishRace(state);
        break;
      default: break;
    }
  }
  state.events = [];
}

/**
 * The player crossed the line: freeze the order, project the remaining
 * rivals' times from their pace, and show the results.
 */
export function finishRace(state) {
  const order = [...state.karts].sort((a, b) => b.progress - a.progress);
  const player = state.karts[0];
  for (const kart of order) {
    if (!kart.finished) {
      const remaining = TOTAL_LAPS * state.track.length - kart.progress;
      const pace = Math.max(240, kart.speed);
      kart.finishTime = state.raceTime + remaining / pace + state.random.range(0.4, 2.4);
      kart.finished = true;
    }
  }
  order.sort((a, b) => a.finishTime - b.finishTime);
  order.forEach((kart, i) => { kart.position = i + 1; });
  state.results = order;
  state.phase = 'results';
  state.confettiTimer = 0;
  if (order[0] === player) {
    audio.fanfare();
    showBanner(state, '🏆 CHAMPION!', '#ffd23f', 3);
  } else {
    audio.lap(false);
  }
}

/** One fixed simulation step while racing (or coasting on results). */
export function stepRace(state, dt, playerControl, playerUsesItem) {
  state.time += dt;
  if (state.phase === 'countdown') {
    state.countdown -= dt;
    const beep = Math.ceil(state.countdown - 0.2);
    if (beep !== state.lastCountBeep && beep >= 0 && beep <= 3) {
      state.lastCountBeep = beep;
      audio.countBeep(beep === 0);
    }
    // Karts rev on the grid: tiny idle shake, no movement yet.
    for (const kart of state.karts) {
      kart.steerVisual = Math.sin(state.time * 9 + kart.index) * 0.12;
    }
    if (state.countdown <= 0.2) {
      state.phase = 'racing';
      state.raceTime = 0;
      for (const kart of state.karts) kart.lapStart = 0;
      showBanner(state, 'GO! GO! GO!', '#39d98a', 1.4);
    }
    stepParticles(state, dt);
    return;
  }
  if (state.phase !== 'racing' && state.phase !== 'results') {
    stepParticles(state, dt);
    return;
  }
  if (state.phase === 'racing') state.raceTime += dt;

  const player = state.karts[0];
  if (playerUsesItem && state.phase === 'racing') useItem(state, player);
  for (const kart of state.karts) {
    let control;
    if (kart.isPlayer && state.phase === 'racing') {
      control = playerControl;
    } else {
      control = rivalControl(state, kart, dt);
      if (state.phase === 'racing' && rivalWantsItem(state, kart)) useItem(state, kart);
    }
    stepKart(state, kart, control, dt);
    emitKartParticles(state, kart, dt);
  }
  collideKarts(state.karts);
  stepItems(state, dt);
  stepParticles(state, dt);
  if (state.phase === 'racing') updatePositions(state.karts);
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 26);
  handleEvents(state);

  // Confetti rain over the results screen when the player wins.
  if (state.phase === 'results' && state.results && state.results[0] === player) {
    state.confettiTimer -= dt;
    if (state.confettiTimer <= 0) {
      state.confettiTimer = 0.2;
      const colors = ['#ff4d7e', '#ffd23f', '#39d5ff', '#39d98a', '#b388ff'];
      burst(state, player.x + state.random.range(-320, 320),
        player.y + state.random.range(-220, 60), state.random.pick(colors), 14);
    }
  }
}
