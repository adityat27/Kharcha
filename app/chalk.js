/* Kharcha: a chalk brush. Every line is a bundle of dry bristles, so edges stay rough like real chalk.
   Chalk.show rubs out what is on the canvas, then draws the new picture stroke by stroke. */
(function () {
'use strict';
const W = 360, H = 250, P = window.Pictures;
const rand = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const wave = (r, n, step) => { const k = Array.from({ length: Math.ceil(n / step) + 2 }, r); return (i) => { const x = i / step, a = Math.floor(x), t = x - a; return k[a] + (k[a + 1] - k[a]) * t * t * (3 - 2 * t); }; };
const fine = (p) => { const o = []; for (let i = 0; i + 3 < p.length; i += 2) { const n = Math.max(1, Math.round(Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]) / 3)); for (let k = 0; k < n; k++) o.push([p[i] + (p[i + 2] - p[i]) * k / n, p[i + 1] + (p[i + 3] - p[i + 1]) * k / n]); } o.push(p.slice(-2)); return o; };

function line(p, w, seed) { // gives back a function that draws steps a to b of the line
  const r = rand(seed), q = fine(p), n = q.length, B = Math.max(5, Math.round(w * 1.7)), thick = wave(r, n, 14), sx = wave(r, n, 9), sy = wave(r, n, 9), hair = [];
  for (let j = 0; j < B; j++) { const e = Math.abs(j / (B - 1) - 0.5) * 2; hair.push({ o: j / (B - 1) - 0.5, dry: e > 0.55 ? 0.24 + e * 0.3 : 0.06, on: wave(r, n, 1 + r() * 4), sway: wave(r, n, 6), lw: (w / B) * (1.5 + r()) }); }
  const at = (i) => { const a = q[Math.max(0, i - 1)], b = q[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, end = Math.min(1, 0.45 + Math.min(i, n - 1 - i) / 5); return { x: q[i][0] + (sx(i) - 0.5) * 2.2, y: q[i][1] + (sy(i) - 0.5) * 2.2, nx: -(b[1] - a[1]) / l, ny: (b[0] - a[0]) / l, w: w * (0.72 + thick(i) * 0.5) * end }; };
  return { n, draw(c, from, to) {
    for (let i = Math.max(1, from); i < Math.min(n, to); i++) { const a = at(i - 1), b = at(i);
      for (const h of hair) { if (h.on(i) < h.dry) continue; const u = (h.o + (h.sway(i - 1) - 0.5) * 0.16) * a.w, v = (h.o + (h.sway(i) - 0.5) * 0.16) * b.w; c.lineWidth = h.lw; c.beginPath(); c.moveTo(a.x + a.nx * u, a.y + a.ny * u); c.lineTo(b.x + b.nx * v, b.y + b.ny * v); c.stroke(); } }
  } };
}
function shape(p, seed) { // a solid shape, coloured in with wide strokes, kept inside its rough outline
  const r = rand(seed), q = fine(p).map(([x, y]) => [x + (r() - 0.5) * 2.4, y + (r() - 0.5) * 2.4]), xs = q.map((a) => a[0]), ys = q.map((a) => a[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const path = new Path2D(); q.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y))); path.closePath();
  const n = Math.max(8, Math.round((y1 - y0 + (x1 - x0) * 0.5) / 5));
  return { n, draw(c, from, to) { if (to >= n) return c.fill(path); c.save(); c.clip(path); c.lineWidth = 9; for (let i = from; i < to; i++) { const y = y0 + ((y1 - y0 + (x1 - x0) * 0.5) * i) / n; c.beginPath(); c.moveTo(x0 - 4, y); c.lineTo(x1 + 4, y - (x1 - x0) * 0.5); c.stroke(); } c.restore(); } };
}
const made = {};
const marks = (name, seed) => made[name + seed] || (made[name + seed] = P[name].map((m, i) => ({ kind: m[0], ...(m[0] === 'f' || m[0] === 'h' ? shape(m.slice(2), seed * 97 + i) : line(m.slice(2), m[1], seed * 97 + i)) })));
const ink = (c, kind, hue) => { c.strokeStyle = c.fillStyle = hue[kind === 'h' ? 'd' : kind]; };
function fit(cv) { // the picture hangs from the right-hand edge, as tall as its card
  if (cv.kept) { cv.kept = false; for (const k of ['width', 'height', 'left', 'right', 'top', 'bottom']) cv.style[k] = ''; } const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(3, (window.devicePixelRatio || 1) * (cv.zoom || 1)), pw = Math.round(w * d), ph = Math.round(h * d); if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; } cv.last = [w, h];
  const c = cv.getContext('2d'), s = (h * d) / H; c.setTransform(s, 0, 0, s, pw - W * s, 0); c.lineCap = 'round'; c.lineJoin = 'round'; c.globalCompositeOperation = 'source-over'; return c;
}
const clear = (c) => c.clearRect(-W * 3, -9, W * 5, H + 20);
function whole(cv, name, hue, seed = 1) { const c = fit(cv); clear(c); for (const m of marks(name, seed)) { ink(c, m.kind, hue); m.draw(c, 0, m.n + 1); } }

function show(cv, name, hue, { wipe = true, time = 900, still = false } = {}) {
  cv.run = (cv.run || 0) + 1; const run = cv.run; if (!cv.clientWidth) return; if (still) return whole(cv, name, hue);
  if (cv.last && (cv.last[0] !== cv.clientWidth || cv.last[1] !== cv.clientHeight)) { cv.kept = true; Object.assign(cv.style, { width: cv.last[0] + 'px', height: cv.last[1] + 'px', left: 'auto', right: '0', top: 'auto', bottom: '0' }); } // its card has just changed size: the old picture keeps its own size while it is rubbed out
  const list = marks(name, 1), gap = 0.4; let t0 = 0, c = null; const rub = wipe && cv.width > 300 ? 190 : 0, old = cv.width;
  // lines overlap a little in time, so the hand never seems to stop. A solid shape waits for everything before it and is finished
  // before anything goes on top of it, or it would paint over lines that are already there
  let at = 0, end = 0; const plan = list.map((m) => { const solid = m.kind === 'f' || m.kind === 'h', len = solid ? Math.sqrt(m.n) * 0.7 + 1 : Math.sqrt(m.n) + 2, a = solid ? end : at, o = { m, a, b: a + len, done: 0 }; at = solid ? o.b : a + len * gap; end = Math.max(end, o.b); return o; });
  if (end > 100) { // a busy picture: marks that do not touch each other may be drawn at the same time, so it flows like the simple ones
    const box = P[name].map((m) => { let a = 1e9, b = 1e9, x = -1e9, y = -1e9; for (let i = 2; i < m.length; i += 2) { a = Math.min(a, m[i]); x = Math.max(x, m[i]); b = Math.min(b, m[i + 1]); y = Math.max(y, m[i + 1]); } return [a - m[1], b - m[1], x + m[1], y + m[1]]; }), meet = (p, q) => p[0] < q[2] && q[0] < p[2] && p[1] < q[3] && q[1] < p[3], solid = (i) => list[i].kind === 'f' || list[i].kind === 'h'; at = end = 0;
    plan.forEach((o, i) => { const len = o.b - o.a; let a = at; for (let j = 0; j < i; j++) if ((solid(i) || solid(j)) && meet(box[i], box[j])) a = Math.max(a, plan[j].b); o.a = a; o.b = a + len; at = a + len * 0.28; end = Math.max(end, o.b); });
  }
  time *= Math.max(1, Math.min(1.9, end / 72)); cv.busyFor = rub + time;
  let wiped = 0, started = false;
  const tick = (now) => {
    if (run !== cv.run) return; t0 = t0 || now; const t = now - t0;
    if (t < rub && old) { const g = cv.getContext('2d'); g.globalCompositeOperation = 'destination-out'; g.strokeStyle = '#000'; g.lineWidth = 64; const k = t / rub; g.beginPath(); for (let u = wiped; u <= k + 0.03; u += 0.03) { const x = W * (1.02 - u * 1.1), y = Math.floor(u * 6) % 2 ? 1 : 0, v = (u * 6) % 1; g.lineTo(x, H * (y ? v : 1 - v)); } g.stroke(); wiped = Math.max(0, k - 0.12); return requestAnimationFrame(tick); }
    if (!started) { started = true; c = fit(cv); clear(c); }
    const k = Math.min(1, (t - rub) / time), pos = end * (1 - Math.pow(1 - k, 1.5));
    for (const s of plan) { if (pos <= s.a || s.done > s.m.n) continue; const to = pos >= s.b ? s.m.n + 1 : Math.floor(((pos - s.a) / (s.b - s.a)) * s.m.n); if (to > s.done) { ink(c, s.m.kind, hue); s.m.draw(c, s.done, to); s.done = to; } }
    if (k < 1) return requestAnimationFrame(tick);
    let n = 0; const wobble = () => { if (run !== cv.run || n > 6) return; whole(cv, name, hue, [2, 3, 1][n % 3]); n++; setTimeout(wobble, 130); }; whole(cv, name, hue, 1); setTimeout(wobble, 130);
  };
  requestAnimationFrame(tick);
}
function blank(cv) { cv.run = (cv.run || 0) + 1; if (cv.width) cv.getContext('2d').clearRect(-9999, -9999, 29999, 29999); }
// The torn note: its two halves come together by "part" (1 is whole again), and drift apart after a moment unless they are to stay
const HALF = [[0, -15, 122, 66, -5, 128, 80], [1, 12, 250, 44, -5, 226.3, 71.4]]; // which half, then turn and place: torn, and whole
function join(cv, hue, { part = 1, stay = false, met } = {}) {
  const run = (cv.run = (cv.run || 0) + 1), c = fit(cv), T = c.getTransform(), list = marks('Owed', 1), cut = [], P0 = P.Owed; let n = 0; P0.forEach((m, i) => { if (m[0] === 'f') n++; cut.push(Math.min(2, n - 1)); }); // each half, and then the coin, starts with its solid shape
  const layer = [0, 1, 2].map((k) => { const o = document.createElement('canvas'); o.width = cv.width; o.height = cv.height; const x = o.getContext('2d'); x.setTransform(T); x.lineCap = x.lineJoin = 'round'; list.forEach((m, i) => { if (cut[i] === k) { ink(x, m.kind, hue); m.draw(x, 0, m.n + 1); } }); return o; });
  const paint = (k, hop) => { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); layer.forEach((o, i) => { c.setTransform(T); const h = HALF[i]; if (h) { const a = h[1] + (h[4] - h[1]) * k, x = h[2] + (h[5] - h[2]) * k, y = h[3] + (h[6] - h[3]) * k; c.translate(x, y); c.rotate(((a - h[1]) * Math.PI) / 180); c.translate(-h[2], -h[3]); } else c.translate(0, -hop); c.transform(...inverse(T)); c.drawImage(o, 0, 0); }); };
  return new Promise((ok) => { let t0 = 0, told = false; const back = (t) => { const s = 1.9, u = t - 1; return 1 + (s + 1) * u * u * u + s * u * u; }, tick = (now) => {
    if (run !== cv.run) return ok(); t0 = t0 || now; const t = now - t0, go = 520, hold = 760, apart = 620; let k = t < go ? back(t / go) : 1; if (part === 1) k = Math.min(k, 1.02);
    if (t >= go && !told) { told = true; if (met) met(); } if (t > go + hold && !stay) { const u = Math.min(1, (t - go - hold) / apart); k = 1 - u * u * (3 - 2 * u); }
    paint(k * part, part === 1 && t > go - 60 ? Math.max(0, Math.sin(Math.min(1, (t - go + 60) / 420) * Math.PI)) * 26 : 0);
    if (t < go + (stay ? 420 : hold + apart)) return requestAnimationFrame(tick); whole(cv, stay ? 'Whole' : 'Owed', hue); ok();
  }; requestAnimationFrame(tick); });
}
const inverse = (T) => { const m = T.inverse(); return [m.a, m.b, m.c, m.d, m.e, m.f]; };
// A black hole opens at x, y, swallows one background with its chalk dust, waits as a dot, and bursts into another
function space(cv, { x, y, from, hole, to, dust, ring, times, fast }) {
  const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, (window.devicePixelRatio || 1) * (cv.zoom || 1)); cv.width = Math.round(w * d); cv.height = Math.round(h * d); const c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); c.lineCap = 'round';
  const far = Math.hypot(Math.max(x, w - x), Math.max(y, h - y)) + 30, r = rand(5), TAU = Math.PI * 2, bits = Array.from({ length: 84 }, (_, i) => ({ r: 90 + r() * far, a: (i * 2.39996) % TAU, late: r() * 0.4, size: 0.7 + r() * 1.1, v: 0.75 + r() * 0.5 })), [A, B, C] = times;
  const smooth = (k) => k * k * k * (k * (6 * k - 15) + 10), disc = (R, fill) => { if (R <= 0) return; c.fillStyle = fill; c.beginPath(); c.arc(x, y, R, 0, TAU); c.fill(); };
  const ring1 = (R, wide, col, see) => { if (R < 0.5 || see <= 0) return; c.globalAlpha = see; c.strokeStyle = col; c.lineWidth = wide; c.beginPath(); c.arc(x, y, R, 0, TAU); c.stroke(); c.globalAlpha = 1; };
  const glow = (R, wide, col, see) => { if (R < 1 || see <= 0) return; const g = c.createRadialGradient(x, y, Math.max(0, R - wide), x, y, R + wide); g.addColorStop(0, col + '00'); g.addColorStop(0.5, col + 'ff'); g.addColorStop(1, col + '00'); c.globalAlpha = see; c.fillStyle = g; c.beginPath(); c.arc(x, y, R + wide, 0, TAU); c.arc(x, y, Math.max(0, R - wide), 0, TAU, true); c.fill(); c.globalAlpha = 1; };
  const speck = (b, r1, a1, r2, a2, col, see) => { c.globalAlpha = Math.max(0, Math.min(1, see)); c.strokeStyle = col; c.lineWidth = b.size; c.beginPath(); c.moveTo(x + Math.cos(a1) * r1, y + Math.sin(a1) * r1); c.lineTo(x + Math.cos(a2) * r2, y + Math.sin(a2) * r2); c.stroke(); c.globalAlpha = 1; };
  return new Promise((ok) => { let last = 0, t = 0; const run = (cv.run = (cv.run || 0) + 1), tick = (now) => {
    if (run !== cv.run || !cv.isConnected) return ok(); t += last ? Math.min(50, now - last) * fast() : 0; last = now;
    if (t < A) { const k = t / A, R = far * smooth(Math.min(1, k * 1.04)); c.fillStyle = from; c.fillRect(0, 0, w, h); disc(R, hole); glow(R, 16, ring[0], 0.55 * Math.min(1, k * 5)); ring1(R, 2.5, ring[0], Math.min(1, k * 8));
      for (const b of bits) { const p = Math.max(0, (k - b.late) / (1 - b.late)), q = Math.max(0, p - 0.05), e = p * p * p, f = q * q * q, d1 = b.r * (1 - e); if (p > 0 && d1 < R) speck(b, b.r * (1 - f), b.a + 1.5 * f, d1, b.a + 1.5 * e, dust[0], 0.15 + e * 1.1); } }
    else if (t < A + B) { const k = (t - A) / B, s = Math.sin(k * Math.PI); c.fillStyle = hole; c.fillRect(0, 0, w, h); glow(1, 26 + 30 * s, dust[0], 0.5); disc(3 + 4 * s, dust[0]); ring1(64 * (1 - k) * (1 - k), 1.5, ring[0], k); }
    else { const k = Math.min(1, (t - A - B) / C), e = 1 - Math.pow(1 - k, 3), R = far * e; c.fillStyle = hole; c.fillRect(0, 0, w, h); for (const b of bits) { const o = far * 1.35 * e * b.v, a = b.a + 0.5 * e; if (o > R) speck(b, o * 0.94, a, o, a, dust[1], 1 - k); } glow(R, 30, ring[1], 0.75 * (1 - k)); disc(R, to); ring1(R, 3 * (1 - k) + 1, ring[1], 1 - k * 0.4); ring1(R * 0.72, 2, ring[1], 0.55 * (1 - k)); if (k === 1) { c.fillStyle = to; c.fillRect(0, 0, w, h); return ok(); } }
    requestAnimationFrame(tick);
  }; requestAnimationFrame(tick); });
}
window.Chalk = { show, whole, join, space, blank, stop: (cv) => { cv.run = (cv.run || 0) + 1; } };
})();
