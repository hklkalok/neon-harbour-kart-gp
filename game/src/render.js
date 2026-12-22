// World rendering: camera follow, the pre-rendered harbour, item boxes,
// boost pads, oil, rockets, particles and the karts themselves (body,
// wheels, spoiler, helmeted driver, racing number).

import { VIEW, WORLD } from './config.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  function resize() {
    const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
    canvas.width = Math.round(VIEW.width * scale * (window.devicePixelRatio || 1));
    canvas.height = Math.round(VIEW.height * scale * (window.devicePixelRatio || 1));
    canvas.style.width = `${VIEW.width * scale}px`;
    canvas.style.height = `${VIEW.height * scale}px`;
  }
  window.addEventListener('resize', resize);
  resize();
  return { ctx, resize };
}

/** Camera centred on the player with look-ahead, clamped to the world. */
export function cameraFor(state) {
  const player = state.karts[0];
  const focus = state.cameraFocus || player;
  const lookX = focus === player ? player.vx * 0.32 : 0;
  const lookY = focus === player ? player.vy * 0.32 : 0;
  let x = focus.x + lookX - VIEW.width / 2;
  let y = focus.y + lookY - VIEW.height / 2;
  x = Math.max(-140, Math.min(WORLD.width - VIEW.width + 140, x));
  y = Math.max(-110, Math.min(WORLD.height - VIEW.height + 110, y));
  return { x, y };
}

function drawItemBox(ctx, box, time) {
  const bob = Math.sin(time * 3 + box.phase) * 4;
  const spin = Math.sin(time * 2.2 + box.phase) * 0.16;
  ctx.save();
  ctx.translate(box.x, box.y + bob);
  ctx.rotate(spin);
  ctx.shadowColor = '#39d5ff';
  ctx.shadowBlur = 18;
  const grad = ctx.createLinearGradient(-22, -22, 22, 22);
  grad.addColorStop(0, '#7be7ff');
  grad.addColorStop(0.5, '#2b9df4');
  grad.addColorStop(1, '#ff4d9d');
  ctx.fillStyle = grad;
  roundRectPath(ctx, -23, -23, 46, 46, 10);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 3;
  roundRectPath(ctx, -23, -23, 46, 46, 10);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 2;
  roundRectPath(ctx, -15, -15, 30, 30, 7);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 32px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, 2);
  ctx.restore();
  // Ground shadow stays put while the box bobs.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(box.x, box.y + 26, 20, 6, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawBoostPad(ctx, pad, time) {
  ctx.save();
  ctx.translate(pad.x, pad.y);
  ctx.rotate(pad.angle);
  const pulse = 0.72 + Math.sin(time * 6) * 0.28;
  ctx.fillStyle = 'rgba(20,24,40,0.85)';
  roundRectPath(ctx, -34, -40, 68, 80, 10);
  ctx.fill();
  ctx.strokeStyle = `rgba(57,213,255,${pulse})`;
  ctx.lineWidth = 3;
  roundRectPath(ctx, -34, -40, 68, 80, 10);
  ctx.stroke();
  for (let i = 0; i < 3; i++) {
    const x = -20 + i * 20;
    ctx.fillStyle = i === 1 ? '#ffd23f' : '#39d5ff';
    ctx.globalAlpha = 0.45 + 0.55 * Math.abs(Math.sin(time * 6 - i * 0.9));
    ctx.beginPath();
    ctx.moveTo(x - 8, -26);
    ctx.lineTo(x + 10, 0);
    ctx.lineTo(x - 8, 26);
    ctx.lineTo(x - 16, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawSlick(ctx, slick, time) {
  ctx.save();
  ctx.translate(slick.x, slick.y);
  ctx.fillStyle = 'rgba(12,10,22,0.88)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 30, 21, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(90,60,160,0.55)';
  ctx.beginPath();
  ctx.ellipse(-8, -5, 16, 9, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = `rgba(160,220,255,${0.35 + Math.sin(time * 4) * 0.2})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(4, 3, 20, 12, 0.4, 0.3, 2.4);
  ctx.stroke();
  ctx.restore();
}

function drawRocket(ctx, rocket) {
  ctx.save();
  ctx.translate(rocket.x, rocket.y);
  ctx.rotate(rocket.angle);
  ctx.shadowColor = '#ff4d7e';
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#f4f6fb';
  ctx.beginPath();
  ctx.ellipse(0, 0, 24, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ff4d7e';
  ctx.beginPath();
  ctx.moveTo(24, 0); ctx.lineTo(8, -10); ctx.lineTo(8, 10); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath();
  ctx.moveTo(-14, -8); ctx.lineTo(-28, -18); ctx.lineTo(-22, -2); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-14, 8); ctx.lineTo(-28, 18); ctx.lineTo(-22, 2); ctx.closePath(); ctx.fill();
  // Star badge on the body.
  ctx.fillStyle = '#ffd23f';
  starPath(ctx, -2, 0, 8, 3.6);
  ctx.fill();
  ctx.restore();
}

export function starPath(ctx, x, y, outer, inner) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** One kart, drawn facing +x: shadow, wheels, body, spoiler, driver. */
export function drawKart(ctx, kart, time) {
  const { racer } = kart;
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Soft shadow, offset like the lamps lean.
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath();
  ctx.ellipse(4, 9, 34, 20, kart.angle, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(kart.angle);
  const bounce = Math.min(2.2, kart.speed * 0.004) * Math.sin(time * 26 + kart.index * 2);
  ctx.translate(0, bounce * 0.4);

  // Wheels (front pair steers).
  const wheel = (x, y, steer) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(steer);
    ctx.fillStyle = '#151824';
    roundRectPath(ctx, -11, -6.5, 22, 13, 5);
    ctx.fill();
    ctx.fillStyle = '#39415c';
    ctx.beginPath(); ctx.arc(0, 0, 4.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(200,210,232,0.75)'; ctx.lineWidth = 1.5;
    const a = kart.wheelSpin;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 4, Math.sin(a) * 4);
    ctx.lineTo(-Math.cos(a) * 4, -Math.sin(a) * 4);
    ctx.moveTo(Math.cos(a + 1.57) * 4, Math.sin(a + 1.57) * 4);
    ctx.lineTo(-Math.cos(a + 1.57) * 4, -Math.sin(a + 1.57) * 4);
    ctx.stroke();
    ctx.restore();
  };
  wheel(19, -19, kart.steerVisual * 0.45);
  wheel(19, 19, kart.steerVisual * 0.45);
  wheel(-19, -20, 0);
  wheel(-19, 20, 0);

  // Rear spoiler on two struts.
  ctx.fillStyle = racer.trim;
  ctx.fillRect(-30, -17, 7, 6);
  ctx.fillRect(-30, 11, 7, 6);
  roundRectPath(ctx, -38, -24, 13, 48, 5);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = 'bold 15px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.translate(-31.5, 0);
  ctx.rotate(Math.PI / 2);
  ctx.fillText(String(racer.number), 0, 0);
  ctx.restore();

  // Body: nose cone, side pods, cockpit rim.
  const bodyGrad = ctx.createLinearGradient(-26, -20, 30, 20);
  bodyGrad.addColorStop(0, racer.trim);
  bodyGrad.addColorStop(0.45, racer.body);
  bodyGrad.addColorStop(1, racer.body);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(34, 0);
  ctx.quadraticCurveTo(30, -13, 14, -15);
  ctx.lineTo(-16, -17);
  ctx.quadraticCurveTo(-27, -16, -27, -6);
  ctx.lineTo(-27, 6);
  ctx.quadraticCurveTo(-27, 16, -16, 17);
  ctx.lineTo(14, 15);
  ctx.quadraticCurveTo(30, 13, 34, 0);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Racing stripe and nose number roundel.
  ctx.fillStyle = racer.trim;
  ctx.fillRect(-24, -4.5, 52, 9);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(21, 0, 9.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1b2138';
  ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
  ctx.fillText(String(racer.number), 21, 0.5);
  // Exhausts.
  ctx.fillStyle = '#8b93a8';
  ctx.fillRect(-31, -12, 6, 5);
  ctx.fillRect(-31, 7, 6, 5);
  // Headlights.
  ctx.fillStyle = '#fff6c9';
  ctx.beginPath(); ctx.arc(30, -8, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(30, 8, 3.4, 0, Math.PI * 2); ctx.fill();

  // Driver: suit shoulders, arms to the wheel, helmet with visor.
  ctx.fillStyle = racer.trim;
  ctx.beginPath(); ctx.ellipse(-6, 0, 13, 12.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = racer.trim;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-2, -10); ctx.lineTo(9, -7); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-2, 10); ctx.lineTo(9, 7); ctx.stroke();
  ctx.strokeStyle = '#1b2138';
  ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.arc(11, 0, 7.5, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = racer.helmet;
  ctx.beginPath(); ctx.arc(-6, 0, 10.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = racer.trim;
  ctx.fillRect(-16.5, -1.9, 21, 3.8); // helmet stripe
  ctx.fillStyle = '#16213c';
  ctx.beginPath(); ctx.ellipse(1.5, 0, 5.5, 7.6, 0, -1.25, 1.25); ctx.fill(); // visor
  ctx.fillStyle = 'rgba(160,230,255,0.85)';
  ctx.beginPath(); ctx.ellipse(3.4, -2.6, 2.4, 3.6, 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // Bubble shield.
  if (kart.shieldTime > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    const pulse = 1 + Math.sin(time * 5 + kart.index) * 0.04;
    const grad = ctx.createRadialGradient(-14, -16, 6, 0, 0, 52 * pulse);
    grad.addColorStop(0, 'rgba(190,245,255,0.10)');
    grad.addColorStop(0.8, 'rgba(57,213,255,0.20)');
    grad.addColorStop(1, 'rgba(57,213,255,0.55)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(0, 0, 52 * pulse, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(160,235,255,0.9)';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.ellipse(-18, -22, 12, 6, -0.7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // Spin stars circling a dizzy driver.
  if (kart.spinTime > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y - 30);
    ctx.fillStyle = '#ffd23f';
    for (let i = 0; i < 3; i++) {
      const a = time * 7 + i * (Math.PI * 2 / 3);
      starPath(ctx, Math.cos(a) * 20, Math.sin(a) * 7, 7, 3.2);
      ctx.fill();
    }
    ctx.restore();
  }
  // Name plate for rivals (the player gets a bouncing arrow instead).
  ctx.save();
  ctx.translate(kart.x, kart.y - 46);
  if (kart.isPlayer) {
    const bob = Math.sin(time * 5) * 4;
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = '#8a5a00';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 8 + bob);
    ctx.lineTo(-11, -8 + bob);
    ctx.lineTo(11, -8 + bob);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else {
    ctx.font = 'bold 14px "Trebuchet MS", sans-serif';
    const w = ctx.measureText(racer.name).width + 16;
    ctx.fillStyle = 'rgba(10,14,28,0.72)';
    roundRectPath(ctx, -w / 2, -11, w, 22, 9);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(racer.name, 0, 0.5);
  }
  ctx.restore();
}

/** Draw the world for one frame (HUD is hud.js's job). */
export function drawWorld(ctx, state) {
  const cam = cameraFor(state);
  ctx.save();
  // Letterbox backdrop in case the window is an odd shape.
  ctx.fillStyle = '#07182b';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  if (state.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  ctx.translate(-cam.x, -cam.y);
  ctx.drawImage(state.scenery, 0, 0);

  for (const pad of state.pickups.pads) drawBoostPad(ctx, pad, state.time);
  for (const slick of state.slicks) drawSlick(ctx, slick, state.time);
  for (const box of state.pickups.boxes) {
    if (box.active) drawItemBox(ctx, box, state.time);
  }
  // Particles under karts (flames, smoke), sparks above.
  for (const p of state.particles) {
    if (p.kind === 'spark') continue;
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = p.kind === 'flame' ? alpha * 0.95 : alpha * 0.55;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (p.kind === 'smoke' ? 1.6 - alpha * 0.6 : alpha), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const sorted = [...state.karts].sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(ctx, kart, state.time);
  for (const rocket of state.rockets) drawRocket(ctx, rocket);
  for (const p of state.particles) {
    if (p.kind !== 'spark') continue;
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    starPath(ctx, p.x, p.y, p.size, p.size * 0.45);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  return cam;
}
