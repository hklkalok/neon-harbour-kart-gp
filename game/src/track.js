// The harbour circuit: a closed Catmull-Rom spline through hand-placed
// control points, sampled into a centerline the whole game queries.
// Also owns the pre-rendered static scenery (water, docks, road, kerbs,
// neon signs, containers, boats) so each frame is one big blit.

import { ROAD_HALF, WORLD } from './config.js';

// Control points, clockwise from the start straight along the south quay.
const CONTROL = [
  [780, 1280], [1320, 1295], [1750, 1220], [2040, 1010], [1960, 720],
  [2140, 440], [1860, 250], [1380, 340], [1060, 210], [660, 270],
  [390, 490], [530, 770], [380, 1010], [470, 1190],
];

const SAMPLES_PER_SEGMENT = 90;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the sampled centerline: points with heading, normal and arc length. */
export function buildTrack() {
  const raw = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < SAMPLES_PER_SEGMENT; j++) {
      raw.push(catmullRom(p0, p1, p2, p3, j / SAMPLES_PER_SEGMENT));
    }
  }
  const points = [];
  let length = 0;
  for (let i = 0; i < raw.length; i++) {
    const [x, y] = raw[i];
    const [nx, ny] = raw[(i + 1) % raw.length];
    const dx = nx - x, dy = ny - y;
    const seg = Math.hypot(dx, dy) || 0.0001;
    points.push({
      x, y, s: length,
      tx: dx / seg, ty: dy / seg,       // tangent (direction of travel)
      px: -dy / seg, py: dx / seg,      // left normal
      angle: Math.atan2(dy, dx),
    });
    length += seg;
  }
  // The dock-alley shortcut cuts the north-east hairpin: a narrow lane
  // between two points on the main loop, slower cobbles but much shorter.
  const cutA = pointAtFraction(points, length, 0.335);
  const cutB = pointAtFraction(points, length, 0.452);
  return {
    points, length,
    shortcut: { ax: cutA.x, ay: cutA.y, bx: cutB.x, by: cutB.y, halfWidth: 46 },
    itemRows: [0.16, 0.47, 0.74].map((f) => f * length),
    boostPads: [
      { s: 0.055 * length, offset: -46 }, { s: 0.055 * length, offset: 46 },
      { s: 0.30 * length, offset: 0 },
      { s: 0.60 * length, offset: -48 }, { s: 0.60 * length, offset: 48 },
      { s: 0.86 * length, offset: 0 },
    ],
  };
}

/** Centerline point at a fraction of the lap, with a lateral offset. */
export function pointAtFraction(points, length, fraction, offset = 0) {
  return pointAtDistance(points, length, fraction * length, offset);
}

/** Centerline point at arc distance s (wraps), shifted sideways by offset. */
export function pointAtDistance(points, length, s, offset = 0) {
  const wrapped = ((s % length) + length) % length;
  // Binary search for the sample at or before s.
  let lo = 0, hi = points.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (points[mid].s <= wrapped) lo = mid; else hi = mid - 1;
  }
  const p = points[lo];
  return {
    x: p.x + p.px * offset, y: p.y + p.py * offset,
    angle: p.angle, tx: p.tx, ty: p.ty, px: p.px, py: p.py, index: lo,
  };
}

/**
 * Where is (x,y) relative to the circuit? Searches a window around the
 * kart's last known sample (karts move little per step), falling back to a
 * coarse full scan if the window looks wrong (teleports, big spins).
 * Returns { s, lateral, index, onRoad, onShortcut }.
 */
export function querySurface(track, x, y, hintIndex) {
  const pts = track.points, n = pts.length;
  let best = -1, bestD2 = Infinity;
  const scan = (from, to) => {
    for (let k = from; k <= to; k++) {
      const p = pts[((k % n) + n) % n];
      const dx = x - p.x, dy = y - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; best = ((k % n) + n) % n; }
    }
  };
  if (hintIndex >= 0) scan(hintIndex - 70, hintIndex + 70);
  if (bestD2 > 320 * 320) { bestD2 = Infinity; scan(0, n - 1); }
  const p = pts[best];
  const lateral = (x - p.x) * p.px + (y - p.y) * p.py;
  const along = (x - p.x) * p.tx + (y - p.y) * p.ty;
  // Shortcut lane: distance to the alley segment.
  const sc = track.shortcut;
  const abx = sc.bx - sc.ax, aby = sc.by - sc.ay;
  const t = Math.max(0, Math.min(1, ((x - sc.ax) * abx + (y - sc.ay) * aby) / (abx * abx + aby * aby)));
  const sx = sc.ax + abx * t, sy = sc.ay + aby * t;
  const shortcutDist = Math.hypot(x - sx, y - sy);
  const onShortcut = shortcutDist < sc.halfWidth;
  return {
    s: p.s + along, lateral, index: best,
    onRoad: Math.abs(lateral) < ROAD_HALF,
    onShortcut,
  };
}

// ---------------------------------------------------------------- scenery

const SIGNS = [
  { x: 1180, y: 1420, text: 'NEON HARBOUR', color: '#ff4d9d' },
  { x: 2280, y: 760, text: 'KART GP', color: '#39d5ff' },
  { x: 1240, y: 120, text: '★ STARLIGHT PIER ★', color: '#ffd23f' },
  { x: 180, y: 720, text: 'DOCK 9', color: '#39d98a' },
  { x: 1250, y: 760, text: 'TURBO!', color: '#ff9f2e' },
];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function strokeCenterline(ctx, track, width, style, offset = 0, dash = null) {
  ctx.beginPath();
  const pts = track.points;
  for (let i = 0; i <= pts.length; i += 2) {
    const p = pts[i % pts.length];
    const x = p.x + p.px * offset, y = p.y + p.py * offset;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  ctx.lineJoin = 'round';
  ctx.setLineDash(dash || []);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawContainer(ctx, x, y, w, h, color, angle) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(angle);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(-w / 2 + 5, -h / 2 + 7, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 3;
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2;
  for (let i = 1; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(-w / 2 + (w / 6) * i, -h / 2 + 4);
    ctx.lineTo(-w / 2 + (w / 6) * i, h / 2 - 4);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBoat(ctx, x, y, scale, hull, angle) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(angle); ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(120,220,255,0.20)';
  ctx.beginPath(); ctx.ellipse(0, 6, 95, 34, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(-80, -16); ctx.lineTo(46, -20); ctx.quadraticCurveTo(92, 0, 46, 20);
  ctx.lineTo(-80, 16); ctx.quadraticCurveTo(-92, 0, -80, -16);
  ctx.fill();
  ctx.fillStyle = '#f4f6fb'; ctx.fillRect(-46, -13, 52, 26);
  ctx.fillStyle = '#22304a'; ctx.fillRect(-40, -9, 40, 7);
  ctx.fillStyle = '#ffd23f'; ctx.fillRect(14, -4, 22, 8);
  ctx.strokeStyle = '#e8eefc'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(-8, -44); ctx.stroke();
  ctx.fillStyle = '#ff4d7e';
  ctx.beginPath(); ctx.moveTo(-8, -44); ctx.lineTo(20, -36); ctx.lineTo(-8, -28); ctx.fill();
  ctx.restore();
}

function drawLamp(ctx, x, y) {
  const glow = ctx.createRadialGradient(x, y, 2, x, y, 66);
  glow.addColorStop(0, 'rgba(255,214,120,0.55)');
  glow.addColorStop(1, 'rgba(255,214,120,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y, 66, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#39415c'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.stroke();
}

/** Pre-render everything that never moves into one off-screen canvas. */
export function renderStaticScenery(track) {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD.width; canvas.height = WORLD.height;
  const ctx = canvas.getContext('2d');

  // Harbour water with moonlit ripples.
  const water = ctx.createLinearGradient(0, 0, 0, WORLD.height);
  water.addColorStop(0, '#0a2e4a'); water.addColorStop(0.55, '#0d3d5c'); water.addColorStop(1, '#082238');
  ctx.fillStyle = water;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  ctx.strokeStyle = 'rgba(140,220,255,0.16)'; ctx.lineWidth = 2;
  let seed = 12345;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let i = 0; i < 420; i++) {
    const x = rnd() * WORLD.width, y = rnd() * WORLD.height, w = 18 + rnd() * 46;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.stroke();
  }
  // Neon reflections in the water.
  for (const [x, y, c] of [[700, 1500, '#ff4d9d'], [1500, 1510, '#39d5ff'], [2350, 500, '#ffd23f'], [120, 300, '#39d98a']]) {
    ctx.fillStyle = c + '33';
    for (let i = 0; i < 7; i++) ctx.fillRect(x - 60 + rnd() * 90, y + i * 13, 26 + rnd() * 60, 4);
  }

  // The island: quay pavement ring, then parkland inside the circuit.
  const island = () => {
    ctx.beginPath();
    const pts = track.points;
    for (let i = 0; i <= pts.length; i += 3) {
      const p = pts[i % pts.length];
      const x = p.x + p.px * 0, y = p.y + p.py * 0;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  };
  ctx.save();
  ctx.lineWidth = 470; ctx.strokeStyle = '#2c3550'; ctx.lineJoin = 'round';
  island(); ctx.stroke();
  ctx.lineWidth = 420; ctx.strokeStyle = '#39415e';
  island(); ctx.stroke();
  ctx.restore();
  // Paving joints on the quay.
  ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = 2;
  for (let x = 0; x < WORLD.width; x += 90) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, WORLD.height); ctx.stroke(); }
  for (let y = 0; y < WORLD.height; y += 90) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(WORLD.width, y); ctx.stroke(); }
  // Inner parkland.
  ctx.save();
  island();
  ctx.fillStyle = '#14532d';
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = '#17603a';
  for (let i = 0; i < 260; i++) {
    ctx.beginPath();
    ctx.arc(300 + rnd() * 1960, 160 + rnd() * 1280, 14 + rnd() * 42, 0, Math.PI * 2);
    ctx.fill();
  }
  // A little inner pond with a fountain.
  ctx.fillStyle = '#0e4d73';
  ctx.beginPath(); ctx.ellipse(1250, 620, 210, 110, -0.2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(160,230,255,0.7)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(1250, 620, 150, 72, -0.2, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#cfe9ff';
  ctx.beginPath(); ctx.arc(1250, 620, 12, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // Trees (dark canopies with a lit rim) scattered on the parkland.
  for (let i = 0; i < 90; i++) {
    const x = 420 + rnd() * 1720, y = 300 + rnd() * 1000;
    const q = querySurface(track, x, y, -1);
    if (Math.abs(q.lateral) < ROAD_HALF + 70) continue;
    ctx.fillStyle = '#0b3d24';
    ctx.beginPath(); ctx.arc(x, y, 20 + rnd() * 16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1d7a4a';
    ctx.beginPath(); ctx.arc(x - 6, y - 7, 13 + rnd() * 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.arc(x + 8, y + 4, 2.6, 0, Math.PI * 2); ctx.fill();
  }

  // Containers and crates on the quays.
  const boxColors = ['#c94f4f', '#3f7fbf', '#39a06b', '#d98a2b', '#7b5ea7', '#2b9db3'];
  const containerSpots = [
    [900, 1460, 0.04], [1040, 1470, -0.03], [1620, 1390, 0.1], [2330, 1150, 1.2],
    [2380, 620, 1.65], [2150, 150, 0.2], [760, 110, -0.08], [150, 1050, 1.45],
    [240, 300, 0.7], [1500, 880, 0.5], [900, 560, -0.4], [1720, 560, 1.1],
  ];
  containerSpots.forEach(([x, y, a], i) => {
    const q = querySurface(track, x, y, -1);
    if (Math.abs(q.lateral) < ROAD_HALF + 60) return;
    drawContainer(ctx, x, y, 150, 62, boxColors[i % boxColors.length], a);
    if (i % 3 === 0) drawContainer(ctx, x + 14, y - 8, 132, 56, boxColors[(i + 2) % boxColors.length], a + 0.05);
  });

  // Boats moored around the island.
  drawBoat(ctx, 620, 1510, 1.1, '#c94f4f', 0.08);
  drawBoat(ctx, 2050, 1490, 1.25, '#2b6cb0', -0.05);
  drawBoat(ctx, 2440, 950, 1.0, '#39a06b', 1.5);
  drawBoat(ctx, 130, 1280, 1.15, '#d98a2b', 0.5);
  drawBoat(ctx, 1050, 70, 1.0, '#7b5ea7', 0.02);
  drawBoat(ctx, 2440, 250, 0.9, '#2b9db3', 1.35);

  // The shortcut alley (cobbles) under the main road edges.
  const sc = track.shortcut;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#4a4038'; ctx.lineWidth = sc.halfWidth * 2 + 16;
  ctx.beginPath(); ctx.moveTo(sc.ax, sc.ay); ctx.lineTo(sc.bx, sc.by); ctx.stroke();
  ctx.strokeStyle = '#6b5d4f'; ctx.lineWidth = sc.halfWidth * 2;
  ctx.beginPath(); ctx.moveTo(sc.ax, sc.ay); ctx.lineTo(sc.bx, sc.by); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,210,63,0.75)'; ctx.lineWidth = 4; ctx.setLineDash([16, 18]);
  ctx.beginPath(); ctx.moveTo(sc.ax, sc.ay); ctx.lineTo(sc.bx, sc.by); ctx.stroke();
  ctx.setLineDash([]);
  const midX = (sc.ax + sc.bx) / 2, midY = (sc.ay + sc.by) / 2;
  ctx.save();
  ctx.translate(midX, midY);
  ctx.rotate(Math.atan2(sc.by - sc.ay, sc.bx - sc.ax));
  ctx.fillStyle = 'rgba(20,16,10,0.75)';
  roundRect(ctx, -86, -20, 172, 40, 10); ctx.fill();
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 24px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('DOCK ALLEY →', 0, 1);
  ctx.restore();

  // Kerbs: alternating red/white blocks along both edges.
  for (const side of [-1, 1]) {
    const offset = side * (ROAD_HALF + 9);
    for (let i = 0; i < track.points.length; i += 6) {
      const p = track.points[i];
      ctx.save();
      ctx.translate(p.x + p.px * offset, p.y + p.py * offset);
      ctx.rotate(p.angle);
      ctx.fillStyle = (Math.floor(i / 6) % 2 === 0) ? '#e33e5a' : '#f4f6fb';
      ctx.fillRect(-17, -9, 34, 18);
      ctx.restore();
    }
  }

  // Tarmac with a subtle centre sheen, then lane dashes and edge lines.
  strokeCenterline(ctx, track, ROAD_HALF * 2, '#232838');
  strokeCenterline(ctx, track, ROAD_HALF * 2 - 26, '#2b3247');
  strokeCenterline(ctx, track, 5, 'rgba(255,255,255,0.85)', -(ROAD_HALF - 12));
  strokeCenterline(ctx, track, 5, 'rgba(255,255,255,0.85)', ROAD_HALF - 12);
  strokeCenterline(ctx, track, 6, 'rgba(255,235,170,0.8)', 0, [34, 40]);
  // Tyre-polished racing line.
  strokeCenterline(ctx, track, 64, 'rgba(0,0,0,0.13)', 0);

  // Start/finish checker band across the road at s = 0.
  const start = pointAtDistance(track.points, track.length, 0);
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(start.angle);
  const cols = 8, rows = 3, cw = (ROAD_HALF * 2) / cols, ch = 15;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#141824';
      ctx.fillRect(-ch * rows / 2 + r * ch, -ROAD_HALF + c * cw, ch, cw);
    }
  }
  ctx.restore();

  // Grid slots behind the line (two columns, four rows).
  for (let row = 0; row < 4; row++) {
    for (const side of [-1, 1]) {
      const slot = pointAtDistance(track.points, track.length, -70 - row * 86, side * 48);
      ctx.save();
      ctx.translate(slot.x, slot.y);
      ctx.rotate(slot.angle);
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 4;
      ctx.strokeRect(-34, -26, 68, 52);
      ctx.restore();
    }
  }

  // Start gantry: two posts and a banner over the line.
  const gantry = pointAtDistance(track.points, track.length, 92);
  ctx.save();
  ctx.translate(gantry.x, gantry.y);
  ctx.rotate(gantry.angle);
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#39415c';
    ctx.fillRect(-8, side * (ROAD_HALF + 26) - 8, 16, 16);
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.arc(0, side * (ROAD_HALF + 26), 6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = 'rgba(16,20,36,0.92)';
  roundRect(ctx, -21, -(ROAD_HALF + 20), 42, (ROAD_HALF + 20) * 2, 12); ctx.fill();
  ctx.strokeStyle = '#ff4d9d'; ctx.lineWidth = 3;
  roundRect(ctx, -21, -(ROAD_HALF + 20), 42, (ROAD_HALF + 20) * 2, 12); ctx.stroke();
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.shadowColor = '#ff4d9d'; ctx.shadowBlur = 14;
  ctx.fillText('★ NEON HARBOUR GP ★', 0, 0);
  ctx.restore();

  // Neon signs with glow.
  for (const sign of SIGNS) {
    ctx.save();
    ctx.translate(sign.x, sign.y);
    ctx.font = 'bold 40px "Trebuchet MS", sans-serif';
    const w = ctx.measureText(sign.text).width + 44;
    ctx.fillStyle = 'rgba(10,14,28,0.88)';
    roundRect(ctx, -w / 2, -34, w, 68, 14); ctx.fill();
    ctx.strokeStyle = sign.color; ctx.lineWidth = 3;
    ctx.shadowColor = sign.color; ctx.shadowBlur = 18;
    roundRect(ctx, -w / 2, -34, w, 68, 14); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(sign.text, 0, 2);
    ctx.restore();
  }

  // Street lamps along the circuit.
  for (let i = 0; i < track.points.length; i += 55) {
    const p = track.points[i];
    const side = (Math.floor(i / 55) % 2 === 0) ? 1 : -1;
    drawLamp(ctx, p.x + p.px * side * (ROAD_HALF + 44), p.y + p.py * side * (ROAD_HALF + 44));
  }

  // Grandstand block near the start straight.
  ctx.save();
  ctx.translate(980, 1085);
  ctx.fillStyle = '#1d2440';
  roundRect(ctx, -190, -52, 380, 104, 14); ctx.fill();
  const crowd = ['#ff5d8f', '#ffd23f', '#39d5ff', '#39d98a', '#f4f6fb', '#ff8c42'];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 34; c++) {
      ctx.fillStyle = crowd[Math.floor(rnd() * crowd.length)];
      ctx.beginPath();
      ctx.arc(-172 + c * 10.4 + rnd() * 4, -36 + r * 22 + rnd() * 5, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 21px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HARBOUR GRANDSTAND', 0, 66);
  ctx.restore();

  return canvas;
}
