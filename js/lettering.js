// 「うさみみ」lettering: fixed words pre-outlined from the free font by 鈴木メモ,
// drawn with the layered effects from suzukimemo.com/post-10548
// (Stroke = 主線, Fill = 塗り, StrokePlus = 太い主線).
import { GLYPHS, WORDS } from './usamimi-words.js';
import { mix } from './pens.js';

export const UW_WORDS = new Set(WORDS);
export const hasWord = (t) => UW_WORDS.has(t);

export const EFFECTS = [
  { id: 'balloon', name: 'バルーン' },
  { id: 'colorful', name: 'カラフル' },
  { id: 'kuro', name: '黒フチ' },
  { id: 'pastel', name: 'パステル' },
  { id: 'fukuro', name: '袋文字' },
  { id: 'stack', name: 'つみあげ' },
];

const RAINBOW = ['#ff5fa8', '#ffa21f', '#ffd43b', '#4fd17a', '#3fb6ff', '#a774ff'];
const INK = '#2b1d55';
const PAD = 16; // room for outer outlines, in em units
// Optical spacing: glyphs are packed by their ink bounds (StrokePlus outline),
// so wide and narrow characters sit equally close. Negative = slight overlap.
const GAP = -2.5;

const cache = new Map();
function glyph(ch) {
  let g = cache.get(ch);
  if (!g) {
    const [adv, s, f, p, x0, x1] = GLYPHS[ch];
    g = { adv, x0, x1, s: new Path2D(s), f: new Path2D(f), p: new Path2D(p), d: { s, f, p } };
    cache.set(ch, g);
  }
  return g;
}

export function layout(text) {
  let cur = 0;
  const gs = [];
  for (const ch of text) {
    if (ch === ' ') { cur += 24; continue; }
    if (!GLYPHS[ch]) continue;
    const g = glyph(ch);
    const x = cur - g.x0;
    gs.push({ x, g, i: gs.length });
    cur = x + g.x1 + GAP;
  }
  return { w: Math.max(10, cur - GAP), h: 100, glyphs: gs };
}

// Size of a word drawn at `px` pixels per em, including outline padding.
export function measureWord(text, px) {
  const L = layout(text);
  const k = px / 100;
  return { w: (L.w + PAD * 2) * k, h: (L.h + PAD * 2) * k };
}

function each(ctx, L, fn) {
  for (const it of L.glyphs) { ctx.save(); ctx.translate(it.x, 0); fn(it.g, it.i); ctx.restore(); }
}
function fat(ctx, path, color, lw) { // filled + slightly fattened so it meets the 主線
  ctx.fillStyle = color; ctx.fill(path);
  ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.stroke(path);
}
function halo(ctx, L, layer, color, lw) {
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = lw;
  each(ctx, L, (g) => { ctx.stroke(g[layer]); ctx.fill(g[layer]); ctx.stroke(g.f); ctx.fill(g.f); });
}

// Draws `text` centered at (0,0), `px` pixels per em.
export function drawWord(ctx, text, style, color, px) {
  const L = layout(text);
  const k = px / 100;
  ctx.save();
  ctx.scale(k, k);
  ctx.translate(-L.w / 2, -50);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const c = color || '#ff3eb5';

  switch (style) {
    case 'balloon': { // ふっくら風船：文字ごとのグラデ＋ハイライト
      halo(ctx, L, 's', '#ffffff', 11);
      each(ctx, L, (g, i) => {
        const base = i % 2 ? mix(c, '#a774ff', 0.35) : c;
        const gr = ctx.createLinearGradient(0, 8, 0, 92);
        gr.addColorStop(0, mix(base, '#ffffff', 0.7)); gr.addColorStop(0.55, base); gr.addColorStop(1, mix(base, '#000000', 0.12));
        fat(ctx, g.f, gr, 4);
        ctx.save(); ctx.clip(g.f);
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        const gw = g.x1 - g.x0;
        ctx.beginPath(); ctx.ellipse(g.x0 + gw * 0.3, 30, 9, 4.5, -0.6, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(g.x0 + gw * 0.48, 22, 2.6, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      });
      each(ctx, L, (g, i) => { ctx.fillStyle = mix(i % 2 ? mix(c, '#a774ff', 0.35) : c, '#000000', 0.5); ctx.fill(g.s); });
      break;
    }
    case 'colorful': { // 塗りをずらして重ねるカラフル文字
      halo(ctx, L, 's', '#ffffff', 11);
      each(ctx, L, (g, i) => {
        ctx.save(); ctx.translate(4, 4);
        fat(ctx, g.f, RAINBOW[i % RAINBOW.length], 7);
        ctx.restore();
      });
      each(ctx, L, (g) => { ctx.fillStyle = INK; ctx.fill(g.s); });
      break;
    }
    case 'kuro': { // くっきり黒フチ
      halo(ctx, L, 's', '#ffffff', 12);
      each(ctx, L, (g) => fat(ctx, g.f, c, 4));
      each(ctx, L, (g) => { ctx.fillStyle = '#16121f'; ctx.fill(g.s); });
      break;
    }
    case 'pastel': { // パステル：版ズレ風ハイライト
      halo(ctx, L, 's', '#ffffff', 10);
      each(ctx, L, (g) => {
        fat(ctx, g.f, mix(c, '#ffffff', 0.62), 4);
      });
      each(ctx, L, (g) => {
        ctx.save(); ctx.translate(1.8, 1.8); ctx.fillStyle = '#ffffff'; ctx.fill(g.s); ctx.restore();
        ctx.fillStyle = mix(c, '#000000', 0.15); ctx.fill(g.s);
      });
      break;
    }
    case 'fukuro': { // 多重袋文字（StrokePlus）
      halo(ctx, L, 'p', mix(c, '#000000', 0.35), 30);
      halo(ctx, L, 'p', '#ffffff', 19);
      halo(ctx, L, 'p', mix(c, '#ffffff', 0.45), 9);
      each(ctx, L, (g) => fat(ctx, g.f, '#ffffff', 4));
      each(ctx, L, (g) => { ctx.fillStyle = c; ctx.fill(g.p); });
      break;
    }
    case 'stack': { // 積み上げ風の重ね文字
      const layers = [mix(c, '#000000', 0.45), c, mix(c, '#ffffff', 0.5), '#ffffff', mix(c, '#000000', 0.2)];
      for (let n = layers.length; n >= 1; n--) {
        const col = layers[n - 1];
        ctx.save(); ctx.translate(n * 2.6, n * 2.6);
        each(ctx, L, (g) => { fat(ctx, g.f, col, 5); ctx.fillStyle = col; ctx.fill(g.p); });
        ctx.restore();
      }
      each(ctx, L, (g) => fat(ctx, g.f, mix(c, '#ffffff', 0.78), 4));
      each(ctx, L, (g) => { ctx.fillStyle = mix(c, '#000000', 0.3); ctx.fill(g.p); });
      break;
    }
    default: { // UI-style plain: ink + white fill
      each(ctx, L, (g) => fat(ctx, g.f, '#ffffff', 3));
      each(ctx, L, (g) => { ctx.fillStyle = c; ctx.fill(g.s); });
    }
  }
  ctx.restore();
}

/* ---------- inline SVG for the interface ---------- */
let gradId = 0;
// opts: { ink, fill, halo, haloWidth, grad: [top, bottom] }
export function wordSVG(text, opts = {}) {
  const L = layout(text);
  const hw = opts.halo ? (opts.haloWidth || 10) : 0;
  const pad = Math.max(4, hw / 2 + 2);
  const ink = opts.ink || 'currentColor';
  let defs = '', fill = opts.fill || 'var(--uw-fill, #ffffff)';
  if (opts.grad) {
    const id = `uwg${gradId++}`;
    defs = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${opts.grad[0]}"/><stop offset="1" stop-color="${opts.grad[1]}"/></linearGradient></defs>`;
    fill = `url(#${id})`;
  }
  // Layer by layer across the whole word: every halo first (as one background),
  // then every fill, then every outline, so no letter's halo cuts into its neighbour.
  const pass = (fn) => L.glyphs.map((it) => `<g transform="translate(${it.x} 0)">${fn(it.g.d)}</g>`).join('');
  let body = '';
  if (hw) body += pass((d) => `<path d="${d.s}" style="fill:${opts.halo};stroke:${opts.halo};stroke-width:${hw};stroke-linejoin:round"/><path d="${d.f}" style="fill:${opts.halo};stroke:${opts.halo};stroke-width:${hw};stroke-linejoin:round"/>`);
  body += pass((d) => `<path d="${d.f}" style="fill:${fill};stroke:${fill};stroke-width:3;stroke-linejoin:round"/>`);
  body += pass((d) => `<path d="${d.s}" style="fill:${ink}"/>`);
  return `<svg viewBox="${-pad} ${-pad} ${L.w + pad * 2} ${100 + pad * 2}" aria-hidden="true" focusable="false">${defs}${body}</svg>`;
}

// Replace the text of every [data-uw] element with usamimi lettering.
export function applyUI(root = document) {
  root.querySelectorAll('[data-uw]').forEach((el) => {
    const text = el.dataset.uw;
    if (!hasWord(text)) return;
    const o = {};
    if (el.dataset.uwInk) o.ink = el.dataset.uwInk;
    if (el.dataset.uwHalo) o.halo = el.dataset.uwHalo;
    if (el.dataset.uwGrad) o.grad = el.dataset.uwGrad.split(',');
    if (el.dataset.uwHaloWidth) o.haloWidth = +el.dataset.uwHaloWidth;
    el.innerHTML = `${wordSVG(text, o)}<span class="sr">${text}</span>`;
    el.classList.add('uw');
  });
}
