// Painting Dawnwater: a dawn-to-dusk sky, layered water, the dock and
// angler, fish shadows that resolve into colour as they near the surface,
// and the line — slack, singing, or snapping.

export const VIEW = { w: 940, h: 720, waterTop: 300, waterBottom: 700, dockX: 150 };

function lerp(a, b, t) { return a + (b - a) * t; }
function mix(c1, c2, t) {
  return [0, 1, 2].map((i) => Math.round(lerp(c1[i], c2[i], t)));
}
function css(c, a = 1) { return `rgba(${c[0]},${c[1]},${c[2]},${a})`; }

// sunT: 0 dawn, 0.5 noon, 1 dusk.
function skyPalette(sunT) {
  const dawn = { top: [58, 74, 120], mid: [232, 138, 90], low: [255, 205, 130], sun: [255, 190, 90] };
  const noon = { top: [74, 150, 196], mid: [150, 205, 228], low: [224, 242, 240], sun: [255, 246, 200] };
  const dusk = { top: [44, 40, 88], mid: [196, 84, 92], low: [255, 150, 96], sun: [255, 130, 80] };
  const [a, b, t] = sunT < 0.5 ? [dawn, noon, sunT * 2] : [noon, dusk, (sunT - 0.5) * 2];
  return {
    top: mix(a.top, b.top, t), mid: mix(a.mid, b.mid, t),
    low: mix(a.low, b.low, t), sun: mix(a.sun, b.sun, t),
  };
}

export function drawScene(ctx, state, t) {
  const { w, h, waterTop, waterBottom } = VIEW;
  const pal = skyPalette(state.sunT);

  // Sky
  const sky = ctx.createLinearGradient(0, 0, 0, waterTop);
  sky.addColorStop(0, css(pal.top));
  sky.addColorStop(0.62, css(pal.mid));
  sky.addColorStop(1, css(pal.low));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, waterTop);

  // Sun on its arc, with a halo
  const sunX = lerp(120, w - 120, state.sunT);
  const sunY = waterTop - 26 - Math.sin(state.sunT * Math.PI) * 205;
  const halo = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 130);
  halo.addColorStop(0, css(pal.sun, 0.85));
  halo.addColorStop(1, css(pal.sun, 0));
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 140, sunY - 140, 280, 280);
  ctx.fillStyle = css(pal.sun);
  ctx.beginPath(); ctx.arc(sunX, sunY, 27, 0, Math.PI * 2); ctx.fill();

  // Far hills and pines, two silhouettes deep
  drawHills(ctx, waterTop, 66, css(mix(pal.top, [30, 52, 58], 0.55), 0.75), 11);
  drawHills(ctx, waterTop, 34, css(mix(pal.top, [18, 38, 40], 0.72), 0.92), 29);
  drawPines(ctx, waterTop, t);

  // Water body
  const water = ctx.createLinearGradient(0, waterTop, 0, h);
  water.addColorStop(0, css(mix(pal.mid, [38, 110, 128], 0.45)));
  water.addColorStop(0.35, "#1d5d70");
  water.addColorStop(1, "#0d2f42");
  ctx.fillStyle = water;
  ctx.fillRect(0, waterTop, w, h - waterTop);

  // Sun glitter path on the surface
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 46; i++) {
    const yy = waterTop + 6 + (i * 37) % 150;
    const spread = 26 + (yy - waterTop) * 0.55;
    const xx = sunX + Math.sin(i * 12.9898 + t * 1.7) * spread;
    const len = 14 + ((i * 53) % 30);
    ctx.strokeStyle = css(pal.sun, 0.16 + 0.13 * Math.sin(t * 2.4 + i));
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(xx - len / 2, yy); ctx.lineTo(xx + len / 2, yy); ctx.stroke();
  }
  ctx.restore();

  // Light shafts and drifting motes under water
  ctx.save();
  ctx.globalAlpha = 0.07;
  ctx.fillStyle = "#cfeef2";
  for (let i = 0; i < 5; i++) {
    const x0 = 240 + i * 150 + Math.sin(t * 0.3 + i * 2) * 22;
    ctx.beginPath();
    ctx.moveTo(x0, waterTop); ctx.lineTo(x0 + 54, waterTop);
    ctx.lineTo(x0 + 130, waterBottom); ctx.lineTo(x0 + 30, waterBottom);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();

  drawLakeBed(ctx, t);
  drawWeeds(ctx, t);

  // Fish shadows (deep ones are silhouettes; the lantern reveals colour)
  for (const fish of state.fishes) {
    if (fish === state.hooked) continue;
    const depthFrac = (fish.y - waterTop) / (waterBottom - waterTop);
    const reveal = Math.max(0, 1 - depthFrac * 1.15 + state.upgrades.lantern * 0.22);
    drawFish(ctx, fish, t, 0.35 + reveal * 0.65, reveal);
  }

  drawDockAndAngler(ctx, state, t);
  drawLineAndBobber(ctx, state, t);

  if (state.hooked) {
    const f = state.hooked;
    drawFish(ctx, f, t, 1, 1);
    if (f.y < waterTop + 26) drawSplash(ctx, f.x, waterTop + 4, t, 1.4);
  }

  // Surface ripple rings
  for (const ring of state.rings) {
    ctx.strokeStyle = `rgba(235,250,248,${Math.max(0, 0.55 - ring.age * 0.5)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(ring.x, waterTop + 5, ring.age * 46, ring.age * 9, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawHudOnCanvas(ctx, state);
}

function drawHills(ctx, baseY, amp, color, seed) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, baseY);
  for (let x = 0; x <= VIEW.w; x += 24) {
    const y = baseY - amp * (0.45 + 0.55 * Math.abs(Math.sin(x * 0.004 + seed) * Math.cos(x * 0.0016 + seed * 2)));
    ctx.lineTo(x, y);
  }
  ctx.lineTo(VIEW.w, baseY);
  ctx.closePath(); ctx.fill();
}

function drawPines(ctx, baseY, t) {
  ctx.fillStyle = "rgba(16,34,34,0.95)";
  for (let i = 0; i < 26; i++) {
    const x = 330 + i * 25 + ((i * 37) % 13);
    const hh = 34 + ((i * 53) % 30);
    ctx.beginPath();
    ctx.moveTo(x, baseY - hh);
    ctx.lineTo(x - 9, baseY - 4);
    ctx.lineTo(x + 9, baseY - 4);
    ctx.closePath(); ctx.fill();
  }
  // Two birds crossing, far away
  ctx.strokeStyle = "rgba(30,34,48,0.8)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 2; i++) {
    const bx = ((t * 14 + i * 190) % (VIEW.w + 160)) - 80;
    const by = 84 + i * 34 + Math.sin(t * 1.3 + i * 2) * 7;
    const flap = Math.sin(t * 7 + i * 3) * 5;
    ctx.beginPath();
    ctx.moveTo(bx - 11, by + flap); ctx.quadraticCurveTo(bx - 4, by - 4, bx, by);
    ctx.quadraticCurveTo(bx + 4, by - 4, bx + 11, by + flap);
    ctx.stroke();
  }
}

function drawLakeBed(ctx, t) {
  const { w, h } = VIEW;
  ctx.fillStyle = "#12333d";
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 30) {
    ctx.lineTo(x, h - 26 - Math.abs(Math.sin(x * 0.008 + 2)) * 26);
  }
  ctx.lineTo(w, h);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(190,170,120,0.5)";
  for (let i = 0; i < 34; i++) {
    const x = (i * 173) % w;
    const y = h - 14 - ((i * 61) % 34);
    ctx.beginPath(); ctx.ellipse(x, y, 9 + (i % 5) * 3, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  }
}

function drawWeeds(ctx, t) {
  const { h } = VIEW;
  for (let i = 0; i < 15; i++) {
    const x = 250 + i * 47 + ((i * 31) % 19);
    const hh = 70 + ((i * 67) % 110);
    ctx.strokeStyle = i % 3 ? "rgba(46,120,84,0.75)" : "rgba(70,150,96,0.8)";
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(x, h - 18);
    ctx.quadraticCurveTo(x + Math.sin(t * 1.1 + i) * 12, h - hh * 0.6,
      x + Math.sin(t * 1.4 + i * 1.7) * 20, h - hh);
    ctx.stroke();
  }
}

// One fish, drawn from its species colours; `colour` fades it to a shadow.
export function drawFish(ctx, fish, t, alpha, colour) {
  const s = fish.species;
  const len = 54 * fish.size;
  const hgt = len * 0.36;
  const wag = Math.sin(fish.phase * 2.2) * 0.16;
  ctx.save();
  ctx.translate(fish.x, fish.y);
  ctx.scale(fish.dir, 1);
  ctx.rotate(wag * 0.35);
  ctx.globalAlpha = alpha;

  const body = colour > 0.45 ? s.body : "#14313f";
  const belly = colour > 0.45 ? s.belly : "#1d4356";
  const fin = colour > 0.45 ? s.fin : "#0f2836";

  // Tail
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(-len * 0.42, 0);
  ctx.quadraticCurveTo(-len * 0.72, -hgt * (0.75 + wag), -len * 0.78, -hgt * 0.95);
  ctx.quadraticCurveTo(-len * 0.6, 0, -len * 0.78, hgt * 0.95);
  ctx.quadraticCurveTo(-len * 0.72, hgt * (0.75 - wag), -len * 0.42, 0);
  ctx.fill();
  // Body
  const grad = ctx.createLinearGradient(0, -hgt, 0, hgt);
  grad.addColorStop(0, body);
  grad.addColorStop(0.72, body);
  grad.addColorStop(1, belly);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-len * 0.48, 0);
  ctx.quadraticCurveTo(-len * 0.1, -hgt * 1.05, len * 0.34, -hgt * 0.55);
  ctx.quadraticCurveTo(len * 0.55, -hgt * 0.12, len * 0.55, 0);
  ctx.quadraticCurveTo(len * 0.55, hgt * 0.12, len * 0.34, hgt * 0.55);
  ctx.quadraticCurveTo(-len * 0.1, hgt * 1.05, -len * 0.48, 0);
  ctx.fill();
  // Dorsal fin
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(-len * 0.18, -hgt * 0.82);
  ctx.quadraticCurveTo(len * 0.02, -hgt * 1.5, len * 0.2, -hgt * 0.66);
  ctx.quadraticCurveTo(0, -hgt * 0.6, -len * 0.18, -hgt * 0.82);
  ctx.fill();
  if (colour > 0.45) {
    // Gill curve, flank stripe, eye
    ctx.strokeStyle = "rgba(0,0,0,0.28)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(len * 0.24, 0, hgt * 0.62, -1.1, 1.1);
    ctx.stroke();
    ctx.strokeStyle = s.fin;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-len * 0.4, hgt * 0.08);
    ctx.quadraticCurveTo(0, -hgt * 0.12, len * 0.42, hgt * 0.04);
    ctx.stroke();
    ctx.fillStyle = "#10151c";
    ctx.beginPath(); ctx.arc(len * 0.4, -hgt * 0.22, Math.max(2.2, len * 0.045), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.beginPath(); ctx.arc(len * 0.415, -hgt * 0.28, Math.max(0.9, len * 0.016), 0, Math.PI * 2); ctx.fill();
    if (s.id === "koi") {
      ctx.fillStyle = "#d84f35";
      ctx.beginPath(); ctx.ellipse(-len * 0.05, -hgt * 0.3, len * 0.17, hgt * 0.42, 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(len * 0.22, hgt * 0.25, len * 0.11, hgt * 0.3, -0.3, 0, Math.PI * 2); ctx.fill();
    }
    if (s.id === "catfish") {
      ctx.strokeStyle = "#d8dbe8";
      ctx.lineWidth = 2;
      for (const dy of [-0.16, 0.1]) {
        ctx.beginPath();
        ctx.moveTo(len * 0.52, hgt * dy);
        ctx.quadraticCurveTo(len * 0.78, hgt * (dy + 0.22), len * 0.92, hgt * (dy + 0.5));
        ctx.stroke();
      }
    }
    if (s.id === "golden") {
      ctx.fillStyle = "rgba(255,240,160,0.85)";
      for (let i = 0; i < 7; i++) {
        const sx = -len * 0.4 + i * len * 0.14;
        const sy = Math.sin(t * 5 + i * 2.1) * hgt * 0.5;
        ctx.beginPath(); ctx.arc(sx, sy, 2.1, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  ctx.restore();
}

function drawDockAndAngler(ctx, state, t) {
  const { waterTop, dockX } = VIEW;
  // Dock planks and posts
  ctx.fillStyle = "#5d4226";
  ctx.fillRect(0, waterTop - 16, dockX + 96, 15);
  ctx.fillStyle = "#6f4f2e";
  for (let x = 4; x < dockX + 92; x += 26) ctx.fillRect(x, waterTop - 16, 22, 15);
  ctx.fillStyle = "#463117";
  for (const px of [36, 128, 222]) ctx.fillRect(px, waterTop - 4, 13, 86);
  // Lantern post on the dock; brighter with the lantern upgrade
  const lx = 52, ly = waterTop - 96;
  ctx.fillStyle = "#3c2a16";
  ctx.fillRect(lx - 3, ly, 6, 82);
  const glow = 0.35 + state.upgrades.lantern * 0.22 + (state.sunT > 0.72 ? 0.3 : 0);
  const lg = ctx.createRadialGradient(lx, ly - 8, 2, lx, ly - 8, 74);
  lg.addColorStop(0, `rgba(255,205,110,${glow})`);
  lg.addColorStop(1, "rgba(255,205,110,0)");
  ctx.fillStyle = lg;
  ctx.fillRect(lx - 80, ly - 88, 160, 160);
  ctx.fillStyle = "#ffd873";
  ctx.beginPath(); ctx.arc(lx, ly - 8, 8, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#2c1d0c"; ctx.lineWidth = 2;
  ctx.strokeRect(lx - 10, ly - 20, 20, 24);

  // The angler: hat, coat, boots, and a rod that bends with the fight
  const ax = dockX + 34, ay = waterTop - 16;
  const lean = state.mode === "reeling" ? state.tension * 7 : Math.sin(t * 0.9) * 1.6;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.fillStyle = "#2e3d54"; // legs
  ctx.fillRect(-11, -46, 9, 46);
  ctx.fillRect(3, -46, 9, 46);
  ctx.fillStyle = "#1d1409"; // boots
  ctx.fillRect(-13, -7, 14, 7);
  ctx.fillRect(2, -7, 14, 7);
  ctx.rotate(lean * Math.PI / 180 * 0.35);
  ctx.fillStyle = "#a03d2d"; // coat
  ctx.beginPath();
  ctx.moveTo(-15, -44); ctx.lineTo(-12, -96); ctx.quadraticCurveTo(0, -104, 13, -96);
  ctx.lineTo(16, -44); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#e8b98d"; // head
  ctx.beginPath(); ctx.arc(2, -112, 12.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#c9a45c"; // hat
  ctx.beginPath(); ctx.ellipse(2, -121, 21, 5.5, -0.06, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(2, -127, 12, 8, 0, Math.PI, Math.PI * 2); ctx.fill();
  // Arm to the rod grip
  const grip = rodGrip(state);
  ctx.strokeStyle = "#a03d2d"; ctx.lineWidth = 9; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(8, -88); ctx.lineTo(grip.x - ax, grip.y - ay); ctx.stroke();
  ctx.fillStyle = "#e8b98d";
  ctx.beginPath(); ctx.arc(grip.x - ax, grip.y - ay, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // Creel basket showing the counted catch
  const cx = dockX - 44, cy = waterTop - 16;
  ctx.fillStyle = "#8a652f";
  ctx.beginPath();
  ctx.moveTo(cx - 24, cy - 30); ctx.lineTo(cx + 24, cy - 30);
  ctx.lineTo(cx + 18, cy); ctx.lineTo(cx - 18, cy); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(60,40,14,0.7)"; ctx.lineWidth = 2;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath(); ctx.moveTo(cx + i * 9, cy - 30); ctx.lineTo(cx + i * 7, cy); ctx.stroke();
  }
  ctx.fillStyle = "#ffe9b8";
  ctx.font = "bold 15px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText(`× ${state.caughtToday}`, cx, cy - 38);
}

export function rodGrip(state) {
  return { x: VIEW.dockX + 58, y: VIEW.waterTop - 104 };
}

export function rodTip(state, t) {
  const grip = rodGrip(state);
  const bend = state.mode === "reeling" ? state.tension * 46
    : state.mode === "casting" ? -Math.sin(state.castAnim * Math.PI) * 30
    : Math.sin(t * 1.4) * 3;
  const reach = 168 + state.upgrades.rod * 16;
  return {
    x: grip.x + reach * 0.86,
    y: grip.y - reach * 0.52 + bend,
    grip, bend, reach,
  };
}

function drawLineAndBobber(ctx, state, t) {
  const tip = rodTip(state, t);
  // Rod
  ctx.strokeStyle = "#4a2f16";
  ctx.lineWidth = 4.5; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(tip.grip.x - 22, tip.grip.y + 14);
  ctx.quadraticCurveTo(tip.grip.x + tip.reach * 0.45, tip.grip.y - tip.reach * 0.42,
    tip.x, tip.y);
  ctx.stroke();
  ctx.strokeStyle = "#c9a45c"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(tip.grip.x + 4, tip.grip.y + 8, 7, 0, Math.PI * 2); ctx.stroke();

  const target = state.hooked
    ? { x: state.hooked.x + state.hooked.dir * 26 * state.hooked.size, y: state.hooked.y - 4 }
    : state.bobber;
  if (!target) {
    // Idle: hook dangles from the tip, aim arc shows the planned cast
    const hx = tip.x + Math.sin(t * 1.8) * 4, hy = tip.y + 44;
    ctx.strokeStyle = "rgba(240,248,250,0.75)"; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.fillStyle = "#d84f35";
    ctx.beginPath(); ctx.arc(hx, hy + 4, 4.5, 0, Math.PI * 2); ctx.fill();
    if (state.mode === "aim") drawAimArc(ctx, state, tip);
    return;
  }

  // The line itself: sagging when slack, straight and trembling under load
  const tension = state.mode === "reeling" ? state.tension : 0.12;
  const midX = (tip.x + target.x) / 2;
  const midY = (tip.y + target.y) / 2 + (1 - tension) * 46;
  ctx.strokeStyle = tension > 0.78 ? "rgba(255,120,90,0.95)" : "rgba(240,248,250,0.88)";
  ctx.lineWidth = tension > 0.78 ? 2.2 : 1.5;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.quadraticCurveTo(midX + Math.sin(t * 26) * tension * 2.2, midY, target.x, target.y);
  ctx.stroke();

  if (state.bobber && !state.hooked) {
    const b = state.bobber;
    const dip = state.mode === "bite" ? 9 : Math.sin(t * 2.6 + b.x) * 2.2;
    ctx.fillStyle = "#e8e2d2";
    ctx.beginPath(); ctx.arc(b.x, b.y + dip, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#d84f35";
    ctx.beginPath(); ctx.arc(b.x, b.y + dip, 7, Math.PI, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.35)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(b.x, b.y + dip, 7, 0, Math.PI * 2); ctx.stroke();
    if (state.mode === "bite") {
      ctx.fillStyle = "#ffe9b8";
      ctx.font = "bold 34px Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillText("!", b.x, b.y - 26 - Math.abs(Math.sin(t * 9)) * 7);
      drawSplash(ctx, b.x, VIEW.waterTop + 4, t, 0.9);
    }
  }
}

function drawAimArc(ctx, state, tip) {
  const power = state.aimPower;
  const vx = 125 + power * 345 + state.upgrades.rod * 22;
  const vy = -(330 + power * 190);
  ctx.fillStyle = "rgba(255,233,184,0.85)";
  let x = tip.x, y = tip.y, px = vx, py = vy;
  for (let i = 0; i < 26; i++) {
    const dt = 0.075;
    py += 620 * dt; x += px * dt; y += py * dt;
    if (y > VIEW.waterTop + 4) break;
    if (i % 2 === 0) {
      ctx.beginPath(); ctx.arc(x, y, 3.1, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.strokeStyle = "rgba(255,233,184,0.9)"; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(Math.min(x, VIEW.w - 24), VIEW.waterTop + 5, 20, 5.5, 0, 0, Math.PI * 2);
  ctx.stroke();
}

export function drawSplash(ctx, x, y, t, scale) {
  ctx.fillStyle = "rgba(238,250,250,0.92)";
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI - Math.PI;
    const r = (16 + ((i * 29) % 22)) * scale * (0.8 + 0.3 * Math.sin(t * 11 + i));
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r * 0.62 - 4;
    ctx.beginPath(); ctx.arc(px, py, 2.6 * scale, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = "rgba(238,250,250,0.65)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(x, y + 2, 30 * scale, 7 * scale, 0, 0, Math.PI * 2); ctx.stroke();
}

function drawHudOnCanvas(ctx, state) {
  // Tension meter while reeling — the heart of the fight
  if (state.mode === "reeling" && state.hooked) {
    const x = 300, y = 36, w = 420, hgt = 22;
    ctx.fillStyle = "rgba(13,20,28,0.78)";
    roundRect(ctx, x - 12, y - 30, w + 24, 76, 10); ctx.fill();
    ctx.fillStyle = "#ffe9b8";
    ctx.font = "bold 16px Georgia, serif";
    ctx.textAlign = "left";
    ctx.fillText(`${state.hooked.species.name} on the line — ${state.hooked.weightKg.toFixed(1)} kg`, x, y - 8);
    ctx.fillStyle = "rgba(255,255,255,0.16)";
    roundRect(ctx, x, y, w, hgt, 6); ctx.fill();
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, "#7fc46a"); grad.addColorStop(0.62, "#ffd23e"); grad.addColorStop(0.85, "#e05a35");
    ctx.fillStyle = grad;
    roundRect(ctx, x, y, Math.max(8, w * state.tension), hgt, 6); ctx.fill();
    ctx.strokeStyle = "rgba(255,233,184,0.7)"; ctx.lineWidth = 1.5;
    roundRect(ctx, x, y, w, hgt, 6); ctx.stroke();
    ctx.fillStyle = "#f3e9d2";
    ctx.font = "13.5px Georgia, serif";
    ctx.fillText(state.tension > 0.78 ? "Ease off — the line is singing!" : "Hold to reel · release to give line",
      x, y + hgt + 19);
    // Distance to the dock
    ctx.textAlign = "right";
    ctx.fillText(`${Math.max(0, state.hookDist).toFixed(0)} m out`, x + w, y - 8);
  }
  if (state.mode === "aim" && state.charging) {
    const x = 330, y = 640, w = 360;
    ctx.fillStyle = "rgba(13,20,28,0.75)";
    roundRect(ctx, x - 12, y - 26, w + 24, 58, 10); ctx.fill();
    ctx.fillStyle = "#ffe9b8";
    ctx.font = "bold 15px Georgia, serif"; ctx.textAlign = "left";
    ctx.fillText("Cast power", x, y - 6);
    ctx.fillStyle = "rgba(255,255,255,0.16)";
    roundRect(ctx, x, y, w, 16, 5); ctx.fill();
    ctx.fillStyle = "#ffd873";
    roundRect(ctx, x, y, w * state.aimPower, 16, 5); ctx.fill();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
