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
  const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(3, (window.devicePixelRatio || 1) * (cv.zoom || 1)), pw = Math.round(w * d), ph = Math.round(h * d); if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
  const c = cv.getContext('2d'), s = (h * d) / H; c.setTransform(s, 0, 0, s, pw - W * s, 0); c.lineCap = 'round'; c.lineJoin = 'round'; c.globalCompositeOperation = 'source-over'; return c;
}
const clear = (c) => c.clearRect(-W * 3, -9, W * 5, H + 20);
function whole(cv, name, hue, seed = 1) { const c = fit(cv); clear(c); for (const m of marks(name, seed)) { ink(c, m.kind, hue); m.draw(c, 0, m.n + 1); } }

function show(cv, name, hue, { wipe = true, time = 900, still = false } = {}) {
  cv.run = (cv.run || 0) + 1; const run = cv.run; if (!cv.clientWidth) return; if (still) return whole(cv, name, hue);
  const list = marks(name, 1), gap = 0.4; let t0 = 0, c = null; const rub = wipe && cv.width > 300 ? 190 : 0, old = cv.width;
  // lines overlap a little in time, so the hand never seems to stop. A solid shape waits for everything before it and is finished
  // before anything goes on top of it, or it would paint over lines that are already there
  let at = 0, end = 0; const plan = list.map((m) => { const solid = m.kind === 'f' || m.kind === 'h', len = solid ? Math.sqrt(m.n) * 0.7 + 1 : Math.sqrt(m.n) + 2, a = solid ? end : at, o = { m, a, b: a + len, done: 0 }; at = solid ? o.b : a + len * gap; end = Math.max(end, o.b); return o; });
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
window.Chalk = { show, whole, stop: (cv) => { cv.run = (cv.run || 0) + 1; } };
})();
