// Boot and the one loop. Screens: title (live grid behind), countdown,
// racing, paused, results. Fixed 1/60 simulation steps whatever the
// display rate; rendering scales the 1280x720 stage to the window.
//
// ?seed=N fixes item rolls. ?shot=grid|race|item|finish stages that scene
// deterministically, paints it and sets window.__shotReady.

import { STEP, VIEW, BEST_KEY } from './config.js';
import { createRace, resetRace, stepRace } from './race.js';
import { createInput } from './input.js';
import { createRenderer, drawWorld } from './render.js';
import {
  drawHud, drawTitle, drawCountdown, drawPaused, drawResults,
  START_BUTTON, RESTART_BUTTON,
} from './hud.js';
import { stageShot } from './shots.js';
import { audio } from './audio.js';

const MAX_FRAME = 0.25;
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const state = createRace(seed);
const renderer = createRenderer(canvas);
const ctx = renderer.ctx;

// Exposed for automated smoke tests and curious drivers in the console.
window.__neonHarbourKart = { state };

function readBestLap() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}
state.bestLapEver = readBestLap();

function announce(message) {
  status.textContent = message;
}

function draw() {
  // Scale the logical stage into the canvas backing store.
  ctx.setTransform(canvas.width / VIEW.width, 0, 0, canvas.height / VIEW.height, 0, 0);
  drawWorld(ctx, state);
  drawHud(ctx, state);
  if (state.phase === 'title') drawTitle(ctx, state);
  else if (state.phase === 'countdown') drawCountdown(ctx, state);
  else if (state.phase === 'paused') drawPaused(ctx);
  else if (state.phase === 'results') drawResults(ctx, state);
}

if (shot) {
  stageShot(shot, state);
  let painted = 0;
  const paint = () => {
    draw();
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
} else {
  const input = createInput(canvas);
  let accumulator = 0;
  let last = performance.now();
  let savedBestFor = 0;

  function startRace() {
    audio.unlock();
    audio.click();
    resetRace(state);
    state.phase = 'countdown';
    state.countdown = 3.35;
    state.lastCountBeep = 9;
    announce('On the grid. Three, two, one…');
  }

  function handleActions(actions) {
    if (actions.mute) {
      state.muted = audio.toggleMute();
      announce(state.muted ? 'Sound muted.' : 'Sound on.');
    }
    if (state.phase === 'title' && actions.start) startRace();
    else if (state.phase === 'results' && (actions.start || actions.restart)) startRace();
    else if (state.phase === 'racing' && actions.pause) {
      state.phase = 'paused';
      announce('Paused.');
    } else if (state.phase === 'paused' && (actions.pause || actions.start)) {
      state.phase = 'racing';
      announce('Racing.');
    } else if ((state.phase === 'racing' || state.phase === 'paused' || state.phase === 'countdown') && actions.restart) {
      startRace();
    }
    return actions.item;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const useItem = handleActions(input.takeActions());
    input.setButtons(
      state.phase === 'title' ? [START_BUTTON]
        : state.phase === 'results' ? [RESTART_BUTTON] : [],
    );
    let itemQueued = useItem;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      if (state.phase === 'title') {
        state.time += STEP; // idle animation behind the title
      } else if (state.phase !== 'paused') {
        stepRace(state, STEP, input.driveControl(), itemQueued);
        itemQueued = false;
      }
    }
    // Persist a new personal best lap once per race.
    const player = state.karts[0];
    if (player.bestLap > 0 && savedBestFor !== state.raceTime &&
        (state.bestLapEver === 0 || player.bestLap < state.bestLapEver)) {
      state.bestLapEver = player.bestLap;
      savedBestFor = state.raceTime;
      try { window.localStorage.setItem(BEST_KEY, String(player.bestLap)); } catch { /* private mode */ }
    }
    audio.engine(Math.min(1, player.speed / 640), state.phase === 'racing' || state.phase === 'countdown');
    draw();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.phase === 'racing') state.phase = 'paused';
  });
  announce('Neon Harbour Kart GP. Press Enter or click Start Race.');
  requestAnimationFrame(frame);
}
