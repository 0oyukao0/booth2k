// Pen engine: strokes are stored as data (points + generated particles) so
// they can be re-rendered for undo, for export, and animated (glitter).

export const PENS = [
  { id: 'fuchi', name: 'ふちどり', size: 12 },
  { id: 'gel', name: 'ゲルペン', size: 10 },
  { id: 'glitter', name: 'ラメ', size: 24 },
  { id: 'hearts', name: 'ハート', size: 22 },
  { id: 'neon', name: 'ネオン', size: 14 },
  { id: 'holo', name: 'ホロ', size: 18 },
  { id: 'puffy', name: 'ぷっくり', size: 24 },
  { id: 'marker', name: 'マーカー', size: 34 },
  { id: 'calli', name: '筆ペン', size: 24 },
  { id: 'spray', name: 'スプレー', size: 60 },
  { id: 'eraser', name: '消しゴム', size: 44 },
];

// Pens whose ink animates (twinkle / pulse) in preview and video.
export const ANIMATED_PENS = new Set(['glitter', 'hearts']);

/* ---------- color helpers ---------- */
export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function mix(hex, toHex, t) {
  const a = hexToRgb(hex), b = hexToRgb(toHex);
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
export function hueOf(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (!d) return 300;
  let h;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

/* ---------- stroke creation ---------- */
export function newStroke(pen, color, size, opacity) {
  return { pen, color, size, opacity, points: [], particles: [], dots: [], hue0: hueOf(color) };
}

const rnd = (a, b) => a + Math.random() * (b - a);

// Adds a point and generates any per-pen particles for the new segment.
export function addPoint(st, pt) {
  const pts = st.points;
  const prev = pts[pts.length - 1];
  pts.push(pt);
  const s = st.size;
  if (st.pen === 'glitter') {
    const dist = prev ? Math.hypot(pt.x - prev.x, pt.y - prev.y) : 0;
    const n = Math.max(prev ? 0 : 4, Math.round(dist * 0.45 * (0.6 + pt.p)));
    const shades = [st.color, mix(st.color, '#ffffff', 0.45), '#ffffff', mix(st.color, '#000000', 0.15)];
    for (let i = 0; i < n; i++) {
      const t = Math.random();
      const bx = prev ? prev.x + (pt.x - prev.x) * t : pt.x;
      const by = prev ? prev.y + (pt.y - prev.y) * t : pt.y;
      const a = Math.random() * Math.PI * 2;
      const r = (Math.random() + Math.random() - 1) * s * 0.55;
      st.particles.push({
        x: bx + Math.cos(a) * r,
        y: by + Math.sin(a) * r,
        r: rnd(1.2, 3.4) * (s / 22),
        c: shades[(Math.random() * shades.length) | 0],
        star: Math.random() < 0.14,
        ph: Math.random() * Math.PI * 2,
      });
    }
  } else if (st.pen === 'hearts') {
    const gap = s * 1.55;
    const shades = [st.color, mix(st.color, '#ffffff', 0.5), st.color, '#ffffff'];
    const put = (x, y) => st.particles.push({
      x, y, r: s * (0.7 + 0.35 * pt.p), rot: rnd(-0.35, 0.35),
      c: shades[st.particles.length % shades.length], ph: Math.random() * Math.PI * 2,
    });
    if (!prev) { put(pt.x, pt.y); st.since = 0; }
    else {
      const d = Math.hypot(pt.x - prev.x, pt.y - prev.y);
      let pos = gap - (st.since || 0);
      while (pos <= d) { const k = pos / d; put(prev.x + (pt.x - prev.x) * k, prev.y + (pt.y - prev.y) * k); pos += gap; }
      st.since = d - (pos - gap);
    }
  } else if (st.pen === 'spray') {
    const dist = prev ? Math.hypot(pt.x - prev.x, pt.y - prev.y) : 0;
    const n = Math.round((s * 0.25 + dist * 0.6) * (0.35 + pt.p));
    for (let i = 0; i < n; i++) {
      const t = Math.random();
      const bx = prev ? prev.x + (pt.x - prev.x) * t : pt.x;
      const by = prev ? prev.y + (pt.y - prev.y) * t : pt.y;
      const a = Math.random() * Math.PI * 2;
      const r = (s / 2) * Math.pow(Math.random(), 0.75);
      st.dots.push(bx + Math.cos(a) * r, by + Math.sin(a) * r, rnd(0.6, 1.8) * (s / 50));
    }
  }
}

/* ---------- path helpers ---------- */
function smoothPath(ctx, pts) {
  ctx.beginPath();
  if (!pts.length) return;
  ctx.moveTo(pts[0].x, pts[0].y);
  if (pts.length === 1) { ctx.lineTo(pts[0].x + 0.01, pts[0].y); return; }
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2, my = (pts[i].y + pts[i + 1].y) / 2;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
  }
  const l = pts[pts.length - 1];
  ctx.lineTo(l.x, l.y);
}

// Iterate smoothed quadratic segments, each with its own pressure.
function eachSeg(pts, fn) {
  if (pts.length === 1) { const p = pts[0]; fn(p, p, { x: p.x + 0.01, y: p.y }, p.p, p); return; }
  let prev = pts[0];
  for (let i = 1; i < pts.length; i++) {
    const end = i < pts.length - 1 ? { x: (pts[i].x + pts[i + 1].x) / 2, y: (pts[i].y + pts[i + 1].y) / 2 } : pts[i];
    fn(prev, pts[i], end, pts[i].p, pts[i]);
    prev = end;
  }
}

function star4(ctx, x, y, r) {
  const k = r * 0.18;
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + k, y - k, x + r, y);
  ctx.quadraticCurveTo(x + k, y + k, x, y + r);
  ctx.quadraticCurveTo(x - k, y + k, x - r, y);
  ctx.quadraticCurveTo(x - k, y - k, x, y - r);
}

export function heartPath(ctx, x, y, r, rot = 0) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot); ctx.scale(r / 100, r / 100);
  ctx.moveTo(0, -45);
  ctx.bezierCurveTo(-25, -100, -112, -92, -110, -18);
  ctx.bezierCurveTo(-108, 34, -42, 64, 0, 98);
  ctx.bezierCurveTo(42, 64, 108, 34, 110, -18);
  ctx.bezierCurveTo(112, -92, 25, -100, 0, -45);
  ctx.closePath();
  ctx.restore();
}

/* ---------- per-pen drawing ---------- */
function drawPen(ctx, st, t, animate) {
  const pts = st.points;
  const s = st.size;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (st.pen) {
    case 'fuchi': { // classic purikura outlined pen
      smoothPath(ctx, pts);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = s * 1.9;
      ctx.stroke();
      ctx.strokeStyle = st.color;
      ctx.lineWidth = s;
      ctx.stroke();
      break;
    }
    case 'hearts': {
      ctx.lineWidth = Math.max(2, s * 0.14);
      ctx.strokeStyle = '#ffffff';
      for (const q of st.particles) {
        const k = animate ? 1 + 0.12 * Math.sin(t * 4.5 + q.ph) : 1;
        ctx.beginPath(); heartPath(ctx, q.x, q.y, q.r * k, q.rot);
        ctx.fillStyle = q.c; ctx.fill(); ctx.stroke();
      }
      break;
    }
    case 'gel': {
      ctx.strokeStyle = st.color;
      eachSeg(pts, (a, c, b, p) => {
        ctx.lineWidth = s * (0.25 + 0.95 * p);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(c.x, c.y, b.x, b.y); ctx.stroke();
      });
      break;
    }
    case 'marker': {
      ctx.strokeStyle = st.color;
      const avg = pts.reduce((m, p) => m + p.p, 0) / pts.length;
      ctx.lineWidth = s * (0.8 + 0.4 * avg);
      smoothPath(ctx, pts); ctx.stroke();
      break;
    }
    case 'neon': {
      ctx.shadowColor = st.color;
      ctx.shadowBlur = s * 1.6;
      ctx.strokeStyle = st.color;
      ctx.lineWidth = s;
      smoothPath(ctx, pts); ctx.stroke(); ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = mix(st.color, '#ffffff', 0.8);
      ctx.lineWidth = s * 0.38;
      ctx.stroke();
      break;
    }
    case 'glitter': {
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = st.color;
      ctx.lineWidth = s * 0.45;
      smoothPath(ctx, pts); ctx.stroke();
      ctx.globalAlpha = 1;
      for (const q of st.particles) {
        const tw = animate ? 0.35 + 0.65 * Math.abs(Math.sin(t * 3.2 + q.ph)) : 0.55 + 0.45 * Math.abs(Math.sin(q.ph));
        ctx.globalAlpha = q.star ? tw : 0.6 + 0.4 * tw;
        ctx.fillStyle = q.c;
        ctx.beginPath();
        if (q.star) star4(ctx, q.x, q.y, q.r * 2.8 * (animate ? 0.7 + 0.5 * tw : 1));
        else ctx.arc(q.x, q.y, q.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      break;
    }
    case 'holo': {
      let d = 0;
      eachSeg(pts, (a, c, b, p) => {
        d += Math.hypot(b.x - a.x, b.y - a.y);
        ctx.strokeStyle = `hsl(${(st.hue0 + d * 0.35) % 360},100%,68%)`;
        ctx.lineWidth = s * (0.6 + 0.6 * p);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(c.x, c.y, b.x, b.y); ctx.stroke();
      });
      ctx.save();
      ctx.translate(-s * 0.14, -s * 0.14);
      ctx.globalAlpha = 0.6;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = s * 0.22;
      smoothPath(ctx, pts); ctx.stroke();
      ctx.restore();
      break;
    }
    case 'puffy': {
      smoothPath(ctx, pts);
      ctx.strokeStyle = mix(st.color, '#000000', 0.35);
      ctx.lineWidth = s + 5;
      ctx.stroke();
      ctx.strokeStyle = st.color;
      ctx.lineWidth = s;
      ctx.stroke();
      ctx.save();
      ctx.translate(-s * 0.17, -s * 0.17);
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = s * 0.28;
      smoothPath(ctx, pts); ctx.stroke();
      ctx.restore();
      break;
    }
    case 'calli': {
      ctx.fillStyle = st.color;
      ctx.strokeStyle = st.color;
      ctx.lineWidth = 1.5;
      for (let i = 0; i < pts.length; i++) {
        const p0 = pts[Math.max(0, i - 1)], p1 = pts[i];
        const w0 = s * (0.3 + 0.9 * p0.p) / 2, w1 = s * (0.3 + 0.9 * p1.p) / 2;
        const a0 = p0.az ?? -Math.PI / 4, a1 = p1.az ?? -Math.PI / 4;
        const n0x = Math.cos(a0) * w0, n0y = Math.sin(a0) * w0;
        const n1x = Math.cos(a1) * w1, n1y = Math.sin(a1) * w1;
        ctx.beginPath();
        ctx.moveTo(p0.x + n0x, p0.y + n0y);
        ctx.lineTo(p1.x + n1x, p1.y + n1y);
        ctx.lineTo(p1.x - n1x, p1.y - n1y);
        ctx.lineTo(p0.x - n0x, p0.y - n0y);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
      break;
    }
    case 'spray': {
      ctx.fillStyle = st.color;
      ctx.beginPath();
      const d = st.dots;
      for (let i = 0; i < d.length; i += 3) {
        ctx.moveTo(d[i] + d[i + 2], d[i + 1]);
        ctx.arc(d[i], d[i + 1], d[i + 2], 0, Math.PI * 2);
      }
      ctx.fill();
      break;
    }
  }
}

function bounds(st, W, H) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of st.points) {
    if (p.x < x0) x0 = p.x; if (p.y < y0) y0 = p.y;
    if (p.x > x1) x1 = p.x; if (p.y > y1) y1 = p.y;
  }
  const pad = st.size * 3 + 10;
  x0 = Math.max(0, Math.floor(x0 - pad)); y0 = Math.max(0, Math.floor(y0 - pad));
  x1 = Math.min(W, Math.ceil(x1 + pad)); y1 = Math.min(H, Math.ceil(y1 + pad));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

const scratchCache = new Map();
function scratchFor(w, h) {
  const k = `${w}x${h}`;
  let c = scratchCache.get(k);
  if (!c) { c = document.createElement('canvas'); c.width = w; c.height = h; scratchCache.set(k, c); }
  return c;
}

export function renderStroke(ctx, st, t = 0, animate = false) {
  if (!st.points.length) return;
  const W = ctx.canvas.width, H = ctx.canvas.height;
  ctx.save();
  if (st.pen === 'eraser') {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = st.size;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    smoothPath(ctx, st.points); ctx.stroke();
    ctx.restore();
    return;
  }
  const alpha = st.opacity * (st.pen === 'marker' ? 0.55 : 1);
  if (alpha >= 0.999) { drawPen(ctx, st, t, animate); ctx.restore(); return; }

  // Translucent: draw opaque on scratch, then composite once so overlaps don't darken.
  const bb = bounds(st, W, H);
  if (bb.w <= 0 || bb.h <= 0) { ctx.restore(); return; }
  const sc = scratchFor(W, H);
  const s = sc.getContext('2d');
  s.clearRect(bb.x, bb.y, bb.w, bb.h);
  s.save(); drawPen(s, st, t, animate); s.restore();
  ctx.globalAlpha = alpha;
  ctx.drawImage(sc, bb.x, bb.y, bb.w, bb.h, bb.x, bb.y, bb.w, bb.h);
  s.clearRect(bb.x, bb.y, bb.w, bb.h);
  ctx.restore();
}

// Pens whose consecutive strokes merge where they cross: every stroke's
// outline/glow is drawn first, then every core on top (purikura style).
export const MERGE_PENS = new Set(['fuchi', 'neon']);

// Three passes over the whole run so a later stroke never paints over an
// earlier stroke's inner layer:  under = white rim / glow,  mid = colour,  top = bright core.
function mergePass(ctx, st, pass) {
  const s = st.size;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (st.pen === 'fuchi') {
    if (pass === 'top') return;
    smoothPath(ctx, st.points);
    ctx.strokeStyle = pass === 'under' ? '#ffffff' : st.color;
    ctx.lineWidth = pass === 'under' ? s * 1.9 : s;
    ctx.stroke();
    return;
  }
  // neon
  smoothPath(ctx, st.points);
  if (pass === 'under') {
    ctx.shadowColor = st.color; ctx.shadowBlur = s * 1.6;
    ctx.strokeStyle = st.color; ctx.lineWidth = s;
    ctx.stroke(); ctx.stroke();
  } else if (pass === 'mid') {
    ctx.strokeStyle = st.color; ctx.lineWidth = s; ctx.stroke();
  } else {
    ctx.strokeStyle = mix(st.color, '#ffffff', 0.8); ctx.lineWidth = s * 0.38; ctx.stroke();
  }
}
function renderRun(ctx, run) {
  for (const pass of ['under', 'mid', 'top']) {
    for (const st of run) {
      if (!st.points.length) continue;
      ctx.save(); ctx.globalAlpha = st.opacity; mergePass(ctx, st, pass); ctx.restore();
    }
  }
}

// Renders strokes in order; consecutive ふちどり/ネオン strokes are merged.
export function renderList(ctx, strokes, t = 0, animate = false) {
  let i = 0;
  while (i < strokes.length) {
    const st = strokes[i];
    if (MERGE_PENS.has(st.pen)) {
      let j = i;
      while (j < strokes.length && strokes[j].pen === st.pen) j++;
      renderRun(ctx, strokes.slice(i, j));
      i = j;
    } else { renderStroke(ctx, st, t, animate); i++; }
  }
}
export function renderStrokes(ctx, strokes, t = 0, animate = false) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  renderList(ctx, strokes, t, animate);
}

// Small sample stroke for the pen picker buttons.
export function drawPenPreview(canvas, penId, color) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  if (penId === 'eraser') {
    ctx.save();
    ctx.translate(W / 2, H / 2); ctx.rotate(-0.5);
    const g = ctx.createLinearGradient(-30, 0, 30, 0);
    g.addColorStop(0, '#ff8ad8'); g.addColorStop(0.5, '#ff8ad8'); g.addColorStop(0.5, '#ffffff'); g.addColorStop(1, '#e9edf5');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#7d6aa8'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-34, -14, 68, 28, 8) : ctx.rect(-34, -14, 68, 28);
    ctx.fill(); ctx.stroke();
    ctx.restore();
    return;
  }
  const sizes = { fuchi: 6, gel: 7, marker: 14, neon: 7, glitter: 12, hearts: 9, holo: 10, puffy: 11, calli: 12, spray: 26 };
  const st = newStroke(penId, color, sizes[penId] * (W / 96), 1);
  const n = 28;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    addPoint(st, {
      x: W * 0.14 + u * W * 0.72,
      y: H / 2 + Math.sin(u * Math.PI * 2) * H * 0.2,
      p: 0.25 + 0.75 * Math.sin(u * Math.PI),
      az: -Math.PI / 4,
    });
  }
  renderStroke(ctx, st, 0, false);
}
