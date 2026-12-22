// Heads-up display and full screens: lap counter, position, timer, speed,
// item slot, minimap, countdown, title, pause and results with trophy.

import { FONT, ITEMS, TOTAL_LAPS, VIEW, WORLD } from './config.js';
import { roundRectPath, starPath } from './render.js';

const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

export function formatTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function panel(ctx, x, y, w, h, fill = 'rgba(10,16,34,0.82)') {
  ctx.fillStyle = fill;
  roundRectPath(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,200,255,0.35)';
  ctx.lineWidth = 2;
  roundRectPath(ctx, x, y, w, h, 16);
  ctx.stroke();
}

function text(ctx, str, x, y, size, color = '#ffffff', align = 'left', weight = 'bold') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function drawItemSlot(ctx, state) {
  const player = state.karts[0];
  const x = 28, y = VIEW.height - 128, size = 100;
  panel(ctx, x, y, size, size, 'rgba(10,16,34,0.86)');
  text(ctx, 'ITEM', x + size / 2, y + 16, 15, '#9fd8ff', 'center');
  const shown = player.roulette > 0 ? player.rouletteShown : player.item;
  if (shown) {
    const item = ITEMS[shown];
    ctx.save();
    ctx.translate(x + size / 2, y + 56);
    ctx.shadowColor = item.color;
    ctx.shadowBlur = 16;
    ctx.fillStyle = item.color;
    if (shown === 'rocket') { starPath(ctx, 0, 0, 27, 12); ctx.fill(); }
    else if (shown === 'shield') {
      ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.globalAlpha = 0.35; ctx.fill(); ctx.globalAlpha = 1;
      ctx.lineWidth = 5; ctx.strokeStyle = item.color; ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(-8, -9, 6, 0, Math.PI * 2); ctx.fill();
    } else if (shown === 'slick') {
      ctx.beginPath(); ctx.ellipse(0, 4, 27, 18, 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.ellipse(-8, -2, 11, 5, 0.3, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.font = `bold 52px ${FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('»', 0, 2);
    }
    ctx.restore();
    if (player.roulette <= 0) {
      text(ctx, 'SPACE', x + size / 2, y + size - 13, 14, '#ffd23f', 'center');
    }
  } else {
    text(ctx, '?', x + size / 2, y + 58, 44, 'rgba(255,255,255,0.35)', 'center');
  }
}

function drawMinimap(ctx, state) {
  const w = 252, h = 158, x = VIEW.width - w - 24, y = VIEW.height - h - 24;
  panel(ctx, x, y, w, h, 'rgba(8,22,40,0.85)');
  const sx = (wx) => x + 14 + (wx / WORLD.width) * (w - 28);
  const sy = (wy) => y + 12 + (wy / WORLD.height) * (h - 24);
  ctx.beginPath();
  const pts = state.track.points;
  for (let i = 0; i <= pts.length; i += 6) {
    const p = pts[i % pts.length];
    if (i === 0) ctx.moveTo(sx(p.x), sy(p.y)); else ctx.lineTo(sx(p.x), sy(p.y));
  }
  ctx.closePath();
  ctx.strokeStyle = '#e8eefc';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#2b3247';
  ctx.lineWidth = 4;
  ctx.stroke();
  // Finish tick.
  const start = pts[0];
  ctx.fillStyle = '#ffd23f';
  ctx.fillRect(sx(start.x) - 2, sy(start.y) - 7, 4, 14);
  for (const kart of state.karts) {
    ctx.fillStyle = kart.racer.body;
    ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.5)';
    ctx.lineWidth = kart.isPlayer ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.arc(sx(kart.x), sy(kart.y), kart.isPlayer ? 7 : 5.2, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  text(ctx, 'NEON HARBOUR', x + w / 2, y + 14, 12, 'rgba(159,216,255,0.9)', 'center');
}

function drawStandings(ctx, state) {
  const order = [...state.karts].sort((a, b) => a.position - b.position);
  const x = 24, y = 118;
  panel(ctx, x, y, 176, 8 * 27 + 16, 'rgba(10,16,34,0.72)');
  order.forEach((kart, i) => {
    const rowY = y + 22 + i * 27;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,210,63,0.22)';
      roundRectPath(ctx, x + 6, rowY - 12, 164, 24, 8);
      ctx.fill();
    }
    ctx.fillStyle = kart.racer.body;
    ctx.beginPath(); ctx.arc(x + 24, rowY, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#141824';
    ctx.font = `bold 11px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(kart.racer.number), x + 24, rowY + 0.5);
    text(ctx, `${i + 1}`, x + 46, rowY, 16, '#9fd8ff', 'center');
    text(ctx, kart.racer.name, x + 60, rowY, 17, kart.isPlayer ? '#ffd23f' : '#ffffff');
    if (kart.finished) text(ctx, '🏁', x + 158, rowY, 15, '#ffffff', 'center');
  });
}

/** The racing HUD (also shown behind the title so the grid shot reads). */
export function drawHud(ctx, state) {
  const player = state.karts[0];
  // Lap counter, top-left, big enough to read at a glance.
  panel(ctx, 24, 20, 252, 84);
  text(ctx, 'LAP', 48, 48, 24, '#9fd8ff');
  const lapShown = Math.min(player.lap, TOTAL_LAPS);
  text(ctx, `${lapShown}/${TOTAL_LAPS}`, 48, 82, 40, player.lap === TOTAL_LAPS ? '#ffd23f' : '#ffffff');
  if (player.lap === TOTAL_LAPS && state.phase === 'racing') {
    text(ctx, 'FINAL LAP!', 150, 82, 19, '#ff4d7e');
  }
  text(ctx, formatTime(state.raceTime), 262, 48, 21, '#ffffff', 'right');
  text(ctx, `BEST ${formatTime(player.bestLap)}`, 262, 80, 15, '#9fd8ff', 'right');

  // Position, top-right.
  panel(ctx, VIEW.width - 216, 20, 192, 84);
  text(ctx, 'POSITION', VIEW.width - 120, 44, 16, '#9fd8ff', 'center');
  const posColor = player.position === 1 ? '#ffd23f' : '#ffffff';
  text(ctx, ORDINALS[player.position - 1], VIEW.width - 120, 80, 44, posColor, 'center');

  drawStandings(ctx, state);
  drawItemSlot(ctx, state);
  drawMinimap(ctx, state);

  // Speedometer, bottom centre-right.
  const kmh = Math.round(player.speed * 0.36);
  panel(ctx, VIEW.width / 2 + 150, VIEW.height - 84, 190, 60, 'rgba(10,16,34,0.78)');
  text(ctx, String(kmh), VIEW.width / 2 + 262, VIEW.height - 54, 40,
    player.boostTime > 0 ? '#ff9f2e' : '#ffffff', 'right');
  text(ctx, 'km/h', VIEW.width / 2 + 270, VIEW.height - 44, 16, '#9fd8ff');
  // Boost bar.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRectPath(ctx, VIEW.width / 2 + 166, VIEW.height - 36, 158, 8, 4);
  ctx.fill();
  if (player.boostTime > 0) {
    ctx.fillStyle = '#ff9f2e';
    roundRectPath(ctx, VIEW.width / 2 + 166, VIEW.height - 36,
      158 * Math.min(1, player.boostTime / 1.7), 8, 4);
    ctx.fill();
  }

  // Centre announcements (lap calls, item names, wrong way).
  if (state.banner && state.time < state.bannerUntil) {
    const age = state.bannerUntil - state.time;
    ctx.save();
    ctx.globalAlpha = Math.min(1, age * 2);
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 12;
    text(ctx, state.banner, VIEW.width / 2, 150, 52, state.bannerColor || '#ffd23f', 'center');
    ctx.restore();
  }
  if (player.wrongWay && state.phase === 'racing') {
    const blink = Math.sin(state.time * 9) > -0.2;
    if (blink) {
      panel(ctx, VIEW.width / 2 - 190, 196, 380, 58, 'rgba(140,16,40,0.9)');
      text(ctx, '⚠ WRONG WAY!', VIEW.width / 2, 226, 34, '#ffffff', 'center');
    }
  }
  if (state.muted) text(ctx, 'MUTED (M)', VIEW.width - 24, 128, 15, '#ff9db3', 'right');
}

export function drawButton(ctx, button, label, primary = true) {
  const { x, y, w, h } = button;
  ctx.save();
  ctx.shadowColor = primary ? 'rgba(255,77,126,0.65)' : 'rgba(57,213,255,0.5)';
  ctx.shadowBlur = 18;
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  if (primary) { grad.addColorStop(0, '#ff6b9d'); grad.addColorStop(1, '#e33e5a'); }
  else { grad.addColorStop(0, '#2b9df4'); grad.addColorStop(1, '#1668b4'); }
  ctx.fillStyle = grad;
  roundRectPath(ctx, x, y, w, h, h / 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2.5;
  roundRectPath(ctx, x, y, w, h, h / 2);
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, 27, '#ffffff', 'center');
  ctx.restore();
}

export const START_BUTTON = { id: 'start', x: VIEW.width / 2 - 170, y: 520, w: 340, h: 68 };
export const RESTART_BUTTON = { id: 'restart', x: VIEW.width / 2 - 170, y: 596, w: 340, h: 64 };

/** Title screen over the live grid: name, how to play, start button. */
export function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(6,12,28,0.42)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.shadowColor = '#ff4d9d';
  ctx.shadowBlur = 26;
  text(ctx, 'NEON HARBOUR', VIEW.width / 2, 118, 86, '#ffffff', 'center');
  ctx.shadowColor = '#39d5ff';
  text(ctx, 'KART GP', VIEW.width / 2, 196, 86, '#ffd23f', 'center');
  ctx.restore();
  text(ctx, '3 laps · 8 racers · one very shiny harbour', VIEW.width / 2, 248, 24, '#cfe9ff', 'center');

  panel(ctx, VIEW.width / 2 - 330, 282, 660, 196, 'rgba(10,16,34,0.88)');
  const lines = [
    ['➤  Drive', 'Arrow keys or WASD'],
    ['★  Use item', 'SPACE / SHIFT  (grab the ? boxes!)'],
    ['⏸  Pause · Restart · Mute', 'P · R · M'],
    ['🏁  Win', 'Cross the checker line first after 3 laps'],
  ];
  lines.forEach(([left, right], i) => {
    const y = 312 + i * 40;
    text(ctx, left, VIEW.width / 2 - 300, y, 22, '#ffd23f');
    text(ctx, right, VIEW.width / 2 + 300, y, 22, '#ffffff', 'right');
  });
  text(ctx, 'Tip: the DOCK ALLEY shortcut is shorter — but those cobbles are slow!',
    VIEW.width / 2, 464, 18, '#9fd8ff', 'center');
  drawButton(ctx, START_BUTTON, '▶  START RACE');
  text(ctx, 'or press ENTER', VIEW.width / 2, 612, 18, '#cfe9ff', 'center');
  if (state.bestLapEver > 0) {
    text(ctx, `Your best lap: ${formatTime(state.bestLapEver)}`, VIEW.width / 2, 646, 18, '#ffd23f', 'center');
  }
}

/** 3 · 2 · 1 · GO over the grid. */
export function drawCountdown(ctx, state) {
  const t = state.countdown;
  const label = t > 2.2 ? '3' : t > 1.2 ? '2' : t > 0.2 ? '1' : 'GO!';
  const frac = 1 - ((t - 0.2) % 1);
  ctx.save();
  ctx.translate(VIEW.width / 2, 300);
  const scale = label === 'GO!' ? 1.25 : 0.8 + frac * 0.45;
  ctx.scale(scale, scale);
  ctx.shadowColor = label === 'GO!' ? '#39d98a' : '#ff4d7e';
  ctx.shadowBlur = 30;
  text(ctx, label, 0, 0, label === 'GO!' ? 120 : 150,
    label === 'GO!' ? '#39d98a' : '#ffffff', 'center');
  ctx.restore();
  // Start lights.
  const lit = t > 2.2 ? 1 : t > 1.2 ? 2 : t > 0.2 ? 3 : 0;
  panel(ctx, VIEW.width / 2 - 110, 96, 220, 62, 'rgba(10,16,34,0.9)');
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = label === 'GO!' ? '#39d98a' : i < lit ? '#ff4757' : '#39415c';
    ctx.beginPath();
    ctx.arc(VIEW.width / 2 - 62 + i * 62, 127, 21, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(6,12,28,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  text(ctx, 'PAUSED', VIEW.width / 2, 300, 76, '#ffffff', 'center');
  text(ctx, 'P to resume · R to restart', VIEW.width / 2, 368, 26, '#cfe9ff', 'center');
}

function drawTrophy(ctx, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.shadowColor = '#ffd23f';
  ctx.shadowBlur = 24;
  const gold = ctx.createLinearGradient(-40, -50, 40, 60);
  gold.addColorStop(0, '#ffe082');
  gold.addColorStop(0.55, '#ffb300');
  gold.addColorStop(1, '#ff8f00');
  ctx.fillStyle = gold;
  ctx.beginPath();
  ctx.moveTo(-42, -52);
  ctx.lineTo(42, -52);
  ctx.quadraticCurveTo(40, 6, 12, 22);
  ctx.lineTo(8, 38);
  ctx.lineTo(26, 38);
  ctx.lineTo(26, 54);
  ctx.lineTo(-26, 54);
  ctx.lineTo(-26, 38);
  ctx.lineTo(-8, 38);
  ctx.lineTo(-12, 22);
  ctx.quadraticCurveTo(-40, 6, -42, -52);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#b26a00';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(-48, -34, 17, Math.PI * 0.4, Math.PI * 1.55); ctx.stroke();
  ctx.beginPath(); ctx.arc(48, -34, 17, -Math.PI * 0.55, Math.PI * 0.6); ctx.stroke();
  ctx.fillStyle = '#fff8e1';
  starPath(ctx, 0, -22, 17, 7.5);
  ctx.fill();
  ctx.restore();
}

/** Results table with finish times; trophy and confetti for the winner. */
export function drawResults(ctx, state) {
  ctx.fillStyle = 'rgba(6,12,28,0.58)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const order = state.results || [...state.karts].sort((a, b) => a.position - b.position);
  const player = state.karts[0];
  const won = order[0] === player;
  panel(ctx, VIEW.width / 2 - 360, 56, 720, 520, 'rgba(10,16,34,0.94)');
  text(ctx, won ? '🏆 YOU WIN THE HARBOUR GP!' : `FINISHED ${ORDINALS[player.position - 1].toUpperCase()}`,
    VIEW.width / 2, 104, 44, won ? '#ffd23f' : '#ffffff', 'center');
  text(ctx, won ? 'First across the line — the harbour lights are yours tonight.'
    : 'So close! Grab more ? boxes and try the dock alley.',
    VIEW.width / 2, 146, 20, '#cfe9ff', 'center');
  if (won) drawTrophy(ctx, VIEW.width / 2 - 292, 250, 1.05);

  order.forEach((kart, i) => {
    const y = 196 + i * 44;
    const x0 = VIEW.width / 2 - (won ? 196 : 300);
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,210,63,0.20)';
      roundRectPath(ctx, x0 - 16, y - 20, 632, 40, 12);
      ctx.fill();
    }
    text(ctx, ORDINALS[i], x0 + 8, y, 26, i === 0 ? '#ffd23f' : '#9fd8ff');
    ctx.fillStyle = kart.racer.body;
    ctx.beginPath(); ctx.arc(x0 + 86, y, 14, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#141824';
    ctx.font = `bold 14px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(kart.racer.number), x0 + 86, y + 0.5);
    text(ctx, kart.racer.name, x0 + 116, y, 27, kart.isPlayer ? '#ffd23f' : '#ffffff');
    text(ctx, formatTime(kart.finishTime), x0 + 470, y, 26, '#ffffff', 'right');
    text(ctx, kart.bestLap ? `best ${formatTime(kart.bestLap)}` : '', x0 + 600, y, 19, '#9fd8ff', 'right');
  });
  drawButton(ctx, RESTART_BUTTON, '↻  RACE AGAIN');
  text(ctx, 'or press ENTER', VIEW.width / 2, 682, 17, '#cfe9ff', 'center');
}
