import { heartPath } from './pens.js';
import { drawWord, measureWord, hasWord, layout } from './lettering.js';
import { brandImg, brandDims } from './brand.js';

// Stickers, text, frames and the digicam date stamp — all drawn as vectors
// so they stay crisp at export size and can animate in video.

export const ROUNDED = '"Hiragino Maru Gothic ProN", "ヒラギノ丸ゴ ProN", "SF Pro Rounded", ui-rounded, "Arial Rounded MT Bold", "Hiragino Sans", "Noto Sans JP", system-ui, sans-serif';
const RETRO = 'Verdana, Tahoma, "Trebuchet MS", sans-serif';
const MONO = 'ui-monospace, Menlo, "Courier New", monospace';

export const ART = ['nekomimi', 'usamimi', 'crown', 'halo', 'heart', 'sparkle', 'bow', 'star', 'butterfly', 'phone', 'cd', 'error', 'loading', 'cursor', 'smiley', 'alien'];
export const EMOJI = ['💖', '✨', '🦋', '🌸', '⭐️', '💿', '📀', '💾', '📟', '📼', '🎀', '🍒', '👽', '🛼', '💅', '🌈', '🔮', '🪩', '👑', '💋', '🧚', '🍓', '😎', '🫶'];
// ことばスタンプ: pre-outlined 「うさみみ」 words + effect from suzukimemo.com/post-10548
export const WORDS = [
  { text: 'ゆかすた♡', style: 'balloon', color: '#ff3eb5' },
  { text: 'ユカスタ', style: 'fukuro', color: '#6478e0' },
  { text: 'ゆかすた', style: 'fukuro', color: '#a774ff' },
  { text: 'ユカスタ♡', style: 'kuro', color: '#d4703f' },
  { text: 'ずっともだょ♡', style: 'balloon', color: '#ff5fa8' },
  { text: 'なかよし', style: 'fukuro', color: '#ff3eb5' },
  { text: 'LOVE♡', style: 'stack', color: '#ff3eb5' },
  { text: 'さいきょう', style: 'kuro', color: '#ffe03d' },
  { text: 'ぁりがとぉ', style: 'pastel', color: '#a774ff' },
  { text: 'プリとったょ', style: 'colorful', color: '#ff3eb5' },
  { text: 'ちょ～かわ', style: 'balloon', color: '#3fb6ff' },
  { text: 'ほうかご', style: 'kuro', color: '#7dff6a' },
  { text: 'ふたりのおもいで', style: 'pastel', color: '#ff5fa8' },
  { text: 'ハピバ♪', style: 'colorful', color: '#ff3eb5' },
  { text: 'おそろい', style: 'fukuro', color: '#3fb6ff' },
  { text: 'らぶらぶ', style: 'stack', color: '#ff5fa8' },
];
export const CAPTION_PRESETS = ['ゆかすた♡', 'ユカスタ♡', 'なかよし♡', 'ずっともだょ♡', '♡LOVE♡', 'おそろい♡', 'ハピバ♪', 'プリ♡2K'];
const UPX = 130; // usamimi stamp size, px per em at scale 1
export const ANIMS = [
  { id: 'none', name: '止める' },
  { id: 'bob', name: 'ふわふわ' },
  { id: 'pulse', name: 'ドキドキ' },
  { id: 'wiggle', name: 'ゆらゆら' },
  { id: 'spin', name: 'くるくる' },
  { id: 'twinkle', name: 'キラキラ' },
];

const ART_DIMS = { error: [340, 200], loading: [340, 120], phone: [150, 290], cursor: [130, 190], nekomimi: [330, 160], usamimi: [250, 300], crown: [250, 190], halo: [270, 110] };
const ART_ANIM = { sparkle: 'twinkle', star: 'spin', heart: 'pulse', butterfly: 'wiggle', cd: 'spin', loading: 'none', error: 'bob', cursor: 'bob', nekomimi: 'wiggle', usamimi: 'wiggle', crown: 'twinkle', halo: 'bob' };

export function rrect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function sparklePath(ctx, x, y, r) {
  const k = r * 0.14;
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + k, y - k, x + r, y);
  ctx.quadraticCurveTo(x + k, y + k, x, y + r);
  ctx.quadraticCurveTo(x - k, y + k, x - r, y);
  ctx.quadraticCurveTo(x - k, y - k, x, y - r);
  ctx.closePath();
}

function chromeGrad(ctx, y0, y1) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.35, '#e3e9f3');
  g.addColorStop(0.5, '#8793ab');
  g.addColorStop(0.53, '#3f4862');
  g.addColorStop(0.78, '#cad3e3');
  g.addColorStop(1, '#ffffff');
  return g;
}

/* ---------- sticker factory ---------- */
let uid = 1;
export function makeSticker(kind, payload, x, y, measureCtx) {
  const st = { id: uid++, kind, x, y, s: 1, r: 0, anim: 'none' };
  if (kind === 'art') {
    st.key = payload;
    const d = ART_DIMS[payload] || [220, 220];
    st.w = d[0]; st.h = d[1];
    st.anim = ART_ANIM[payload] || 'bob';
  } else if (kind === 'emoji') {
    st.char = payload; st.w = 210; st.h = 210; st.anim = 'bob';
  } else if (kind === 'img') { // YUKA STUDIO brand stamp
    st.key = payload;
    [st.w, st.h] = brandDims(payload);
    st.anim = payload.startsWith('dog') ? 'bob' : 'none';
  } else if (kind === 'uword') {
    Object.assign(st, payload); // {text, style, color}
    const m = measureWord(st.text, UPX);
    st.w = m.w; st.h = m.h;
    st.anim = 'none';
  } else if (kind === 'text') {
    Object.assign(st, payload); // {text, style, color}
    measureText(st, measureCtx);
    st.anim = st.style === 'neon' ? 'pulse' : 'none';
  }
  return st;
}

const FS = 120;
function textFont(style) {
  return style === 'lcd' ? `700 ${FS}px ${MONO}` : `900 ${FS}px ${ROUNDED}`;
}
function measureText(st, ctx) {
  ctx.save();
  ctx.font = textFont(st.style);
  const lines = st.text.split('\n');
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width));
  ctx.restore();
  st.w = w + FS * 0.5;
  st.h = lines.length * FS * 1.08 + FS * 0.4;
}

/* ---------- animation transform ---------- */
export function animXf(anim, t, id) {
  const ph = (id * 1.37) % 6.28;
  switch (anim) {
    case 'bob': return { dy: Math.sin(t * 2.6 + ph) * 14, k: 1, rot: 0, a: 1 };
    case 'pulse': return { dy: 0, k: 1 + 0.09 * Math.sin(t * 4 + ph), rot: 0, a: 1 };
    case 'wiggle': return { dy: 0, k: 1, rot: Math.sin(t * 6 + ph) * 0.16, a: 1 };
    case 'spin': return { dy: 0, k: 1, rot: t * 1.6, a: 1 };
    case 'twinkle': { const v = Math.sin(t * 3.4 + ph); return { dy: 0, k: 1 + 0.14 * v, rot: v * 0.12, a: 0.75 + 0.25 * v }; }
    default: return { dy: 0, k: 1, rot: 0, a: 1 };
  }
}

export function drawSticker(ctx, st, t, animate) {
  const xf = animate ? animXf(st.anim, t, st.id) : { dy: 0, k: 1, rot: 0, a: 1 };
  ctx.save();
  ctx.translate(st.x, st.y + xf.dy * st.s);
  ctx.rotate(st.r + xf.rot);
  ctx.scale(st.s * xf.k, st.s * xf.k);
  ctx.globalAlpha *= xf.a;
  if (st.kind === 'art') drawArt(ctx, st.key, animate ? t : 0, animate);
  else if (st.kind === 'emoji') {
    ctx.font = `180px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(st.char, 0, 8);
  } else if (st.kind === 'img') {
    const img = brandImg(st.key);
    if (img) ctx.drawImage(img, -st.w / 2, -st.h / 2, st.w, st.h);
  } else if (st.kind === 'uword') drawWord(ctx, st.text, st.style, st.color, UPX);
  else if (st.kind === 'text') drawText(ctx, st);
  ctx.restore();
}

export function drawText(ctx, st) {
  ctx.font = textFont(st.style);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const lines = st.text.split('\n');
  const lh = FS * 1.08;
  const y0 = -((lines.length - 1) * lh) / 2;
  const color = st.color || '#ff3eb5';
  lines.forEach((line, i) => {
    const y = y0 + i * lh;
    switch (st.style) {
      case 'chrome': {
        ctx.save();
        ctx.shadowColor = 'rgba(40,20,90,0.35)'; ctx.shadowOffsetY = 8; ctx.shadowBlur = 0;
        ctx.lineWidth = FS * 0.24; ctx.strokeStyle = '#ffffff'; ctx.strokeText(line, 0, y);
        ctx.restore();
        ctx.lineWidth = FS * 0.1; ctx.strokeStyle = '#232a48'; ctx.strokeText(line, 0, y);
        ctx.fillStyle = chromeGrad(ctx, y - FS * 0.42, y + FS * 0.42); ctx.fillText(line, 0, y);
        break;
      }
      case 'neon': {
        ctx.save();
        ctx.shadowColor = color; ctx.shadowBlur = 34;
        ctx.lineWidth = FS * 0.1; ctx.strokeStyle = color;
        ctx.strokeText(line, 0, y); ctx.strokeText(line, 0, y);
        ctx.restore();
        ctx.fillStyle = '#ffffff'; ctx.fillText(line, 0, y);
        break;
      }
      case 'bubble': {
        ctx.save();
        ctx.shadowColor = 'rgba(60,0,60,0.25)'; ctx.shadowOffsetY = 10;
        ctx.lineWidth = FS * 0.32; ctx.strokeStyle = '#ffffff'; ctx.strokeText(line, 0, y);
        ctx.restore();
        ctx.fillStyle = color; ctx.fillText(line, 0, y);
        const g = ctx.createLinearGradient(0, y - FS * 0.45, 0, y + FS * 0.1);
        g.addColorStop(0, 'rgba(255,255,255,0.65)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.fillText(line, 0, y);
        break;
      }
      case 'fuchi': { // double-outlined purikura lettering
        ctx.lineWidth = FS * 0.44; ctx.strokeStyle = color; ctx.strokeText(line, 0, y);
        ctx.lineWidth = FS * 0.26; ctx.strokeStyle = '#ffffff'; ctx.strokeText(line, 0, y);
        const g = ctx.createLinearGradient(0, y - FS * 0.45, 0, y + FS * 0.45);
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, color); g.addColorStop(1, color);
        ctx.fillStyle = g; ctx.fillText(line, 0, y);
        break;
      }
      case 'lcd': {
        ctx.save();
        ctx.shadowColor = '#ff5a00'; ctx.shadowBlur = 22;
        ctx.fillStyle = '#ffa526'; ctx.fillText(line, 0, y);
        ctx.restore();
        break;
      }
    }
  });
}

/* ---------- vector art ---------- */
function drawArt(ctx, key, t, animate) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  switch (key) {
    case 'nekomimi': {
      for (const sx of [-1, 1]) {
        ctx.save();
        ctx.translate(sx * 95, 10); ctx.rotate(sx * 0.28);
        ctx.beginPath();
        ctx.moveTo(-58, 62); ctx.quadraticCurveTo(-48, -40, 0, -78); ctx.quadraticCurveTo(48, -40, 58, 62); ctx.closePath();
        const g = ctx.createLinearGradient(0, -78, 0, 62);
        g.addColorStop(0, '#ffb8e4'); g.addColorStop(1, '#ff6fc4');
        ctx.fillStyle = g; ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 8; ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-30, 54); ctx.quadraticCurveTo(-24, -14, 0, -40); ctx.quadraticCurveTo(24, -14, 30, 54); ctx.closePath();
        ctx.fillStyle = '#ffe3f4'; ctx.fill();
        ctx.restore();
      }
      break;
    }
    case 'usamimi': {
      for (const sx of [-1, 1]) {
        ctx.save();
        ctx.translate(sx * 56, 0); ctx.rotate(sx * 0.2);
        ctx.beginPath(); ctx.ellipse(0, 0, 44, 135, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff'; ctx.fill();
        ctx.strokeStyle = '#ffb3e0'; ctx.lineWidth = 7; ctx.stroke();
        ctx.beginPath(); ctx.ellipse(0, 12, 22, 100, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#ffc2e6'; ctx.fill();
        ctx.restore();
      }
      break;
    }
    case 'crown': {
      ctx.beginPath();
      ctx.moveTo(-100, 60); ctx.lineTo(-112, -48); ctx.lineTo(-55, 2); ctx.lineTo(0, -80);
      ctx.lineTo(55, 2); ctx.lineTo(112, -48); ctx.lineTo(100, 60); ctx.closePath();
      const g = ctx.createLinearGradient(0, -80, 0, 70);
      g.addColorStop(0, '#fff7c2'); g.addColorStop(0.45, '#ffd23f'); g.addColorStop(0.7, '#e3a400'); g.addColorStop(1, '#fff1a0');
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = '#b07800'; ctx.lineWidth = 6; ctx.stroke();
      ctx.beginPath(); rrect(ctx, -104, 42, 208, 36, 12);
      ctx.fillStyle = '#ffe066'; ctx.fill(); ctx.stroke();
      for (const [x, c] of [[-60, '#ff4fb0'], [0, '#5ce1ff'], [60, '#ff4fb0']]) {
        ctx.beginPath(); heartPath(ctx, x, 60, 15);
        ctx.fillStyle = c; ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.stroke();
      }
      ctx.fillStyle = '#ffffff';
      for (const [x, y] of [[-112, -48], [0, -80], [112, -48]]) { ctx.beginPath(); ctx.arc(x, y, 13, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#b07800'; ctx.lineWidth = 4; ctx.stroke(); }
      break;
    }
    case 'halo': {
      ctx.save();
      ctx.shadowColor = '#fff3a0'; ctx.shadowBlur = 24;
      ctx.beginPath(); ctx.ellipse(0, 0, 112, 34, 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffe680'; ctx.lineWidth = 22; ctx.stroke();
      ctx.restore();
      ctx.beginPath(); ctx.ellipse(0, -3, 112, 34, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 7; ctx.stroke();
      break;
    }
    case 'sparkle': {
      const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 100);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, '#ffe1f7'); g.addColorStop(1, '#b48cff');
      ctx.fillStyle = g; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5;
      ctx.beginPath(); sparklePath(ctx, -10, 10, 96); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); sparklePath(ctx, 70, -66, 30); ctx.fill();
      ctx.beginPath(); sparklePath(ctx, -78, -70, 16); ctx.fill();
      break;
    }
    case 'star': {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 46 : 104;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r + 6);
      }
      ctx.closePath();
      const g = ctx.createLinearGradient(-90, -100, 90, 100);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, '#c5cedd'); g.addColorStop(0.48, '#ffffff');
      g.addColorStop(0.55, '#6c7894'); g.addColorStop(0.8, '#e4e9f2'); g.addColorStop(1, '#9aa6bd');
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = '#4b5574'; ctx.lineWidth = 7; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 3;
      ctx.save(); ctx.scale(0.82, 0.82); ctx.stroke(); ctx.restore();
      break;
    }
    case 'heart': {
      ctx.beginPath();
      ctx.moveTo(0, -45);
      ctx.bezierCurveTo(-25, -100, -112, -92, -110, -18);
      ctx.bezierCurveTo(-108, 34, -42, 64, 0, 98);
      ctx.bezierCurveTo(42, 64, 108, 34, 110, -18);
      ctx.bezierCurveTo(112, -92, 25, -100, 0, -45);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, -90, 0, 100);
      g.addColorStop(0, '#ffb3e3'); g.addColorStop(1, '#ff2a9b');
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 9; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.ellipse(-55, -42, 24, 12, -0.7, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(-26, -62, 6, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'butterfly': {
      const g = ctx.createLinearGradient(-110, -80, 110, 80);
      g.addColorStop(0, '#c9a7ff'); g.addColorStop(0.5, '#ff9ad8'); g.addColorStop(1, '#7fe7ff');
      const flap = animate ? 0.75 + 0.25 * Math.cos(t * 9) : 1;
      ctx.save(); ctx.scale(flap, 1);
      ctx.fillStyle = g; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6;
      for (const [x, y, rx, ry, rot] of [[-52, -30, 54, 42, -0.6], [52, -30, 54, 42, 0.6], [-38, 40, 36, 30, 0.5], [38, 40, 36, 30, -0.5]]) {
        ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      for (const [x, y, r] of [[-62, -38, 12], [62, -38, 12], [-40, 44, 8], [40, 44, 8]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
      ctx.fillStyle = '#3b2a6e';
      ctx.beginPath(); ctx.ellipse(0, 6, 10, 58, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#3b2a6e'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(-3, -50); ctx.quadraticCurveTo(-18, -88, -36, -92); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(3, -50); ctx.quadraticCurveTo(18, -88, 36, -92); ctx.stroke();
      break;
    }
    case 'cd': {
      ctx.beginPath(); ctx.arc(0, 0, 102, 0, Math.PI * 2); ctx.arc(0, 0, 20, 0, Math.PI * 2, true);
      let g;
      if (ctx.createConicGradient) {
        g = ctx.createConicGradient(0.6, 0, 0);
        ['#e8f0ff', '#ffc4ef', '#c2b4ff', '#a9f3ff', '#d7ffc9', '#fff3b5', '#ffc4ef', '#e8f0ff'].forEach((c, i, a) => g.addColorStop(i / (a.length - 1), c));
      } else {
        g = ctx.createLinearGradient(-100, -100, 100, 100);
        g.addColorStop(0, '#ffc4ef'); g.addColorStop(0.5, '#a9f3ff'); g.addColorStop(1, '#fff3b5');
      }
      ctx.fillStyle = g; ctx.fill('evenodd');
      ctx.strokeStyle = '#b8c0d2'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 102, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 16;
      ctx.beginPath(); ctx.arc(0, 0, 36, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#b8c0d2'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 20, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.arc(0, 0, 74, -2.4, -1.6); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 74, 0.75, 1.5); ctx.stroke();
      break;
    }
    case 'phone': {
      const g1 = ctx.createLinearGradient(0, -130, 0, 0);
      g1.addColorStop(0, '#ffffff'); g1.addColorStop(1, '#9aa6bd');
      ctx.fillStyle = g1;
      ctx.beginPath(); rrect(ctx, 28, -140, 14, 50, 7); ctx.fill();
      const g = ctx.createLinearGradient(-60, 0, 60, 0);
      g.addColorStop(0, '#ff7ccc'); g.addColorStop(0.35, '#ffd3f0'); g.addColorStop(0.6, '#ff5fbf'); g.addColorStop(1, '#ff9adb');
      ctx.fillStyle = g; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6;
      ctx.beginPath(); rrect(ctx, -62, -105, 124, 230, 30); ctx.fill(); ctx.stroke();
      const sg = ctx.createLinearGradient(0, -80, 0, 0);
      sg.addColorStop(0, '#d6f8ff'); sg.addColorStop(1, '#58d8ff');
      ctx.fillStyle = sg; ctx.strokeStyle = '#7b3a8f'; ctx.lineWidth = 4;
      ctx.beginPath(); rrect(ctx, -42, -82, 84, 74, 10); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#2b2470'; ctx.font = `700 19px ${RETRO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('♡ ur', 0, -56); ctx.fillText('cute', 0, -32);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
        ctx.beginPath(); rrect(ctx, -38 + c * 28, 8 + r * 26, 20, 16, 6); ctx.fill();
      }
      break;
    }
    case 'error': {
      const W = 330, H = 190, x = -W / 2, y = -H / 2;
      ctx.fillStyle = '#ece8f8'; ctx.fillRect(x, y, W, H);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x + 2, y + H); ctx.lineTo(x + 2, y + 2); ctx.lineTo(x + W, y + 2); ctx.stroke();
      ctx.strokeStyle = '#5b5578';
      ctx.beginPath(); ctx.moveTo(x + W - 2, y); ctx.lineTo(x + W - 2, y + H - 2); ctx.lineTo(x, y + H - 2); ctx.stroke();
      const tg = ctx.createLinearGradient(x, 0, x + W, 0);
      tg.addColorStop(0, '#ff4fc4'); tg.addColorStop(0.55, '#8a5cff'); tg.addColorStop(1, '#38c8ff');
      ctx.fillStyle = tg; ctx.fillRect(x + 8, y + 8, W - 16, 36);
      ctx.fillStyle = '#ffffff'; ctx.font = `bold 20px ${RETRO}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText('cute.exe', x + 18, y + 27);
      ctx.fillStyle = '#ece8f8'; ctx.fillRect(x + W - 40, y + 13, 26, 26);
      ctx.fillStyle = '#2b2470'; ctx.font = `bold 20px ${RETRO}`; ctx.textAlign = 'center';
      ctx.fillText('×', x + W - 27, y + 26);
      // warning icon
      ctx.beginPath(); ctx.moveTo(x + 52, y + 62); ctx.lineTo(x + 82, y + 114); ctx.lineTo(x + 22, y + 114); ctx.closePath();
      ctx.fillStyle = '#ffe14d'; ctx.fill(); ctx.strokeStyle = '#2b2470'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#2b2470'; ctx.font = `bold 30px ${RETRO}`; ctx.fillText('!', x + 52, y + 98);
      ctx.textAlign = 'left'; ctx.font = `bold 22px ${RETRO}`;
      ctx.fillText('ERROR: too cute', x + 98, y + 78);
      ctx.font = `18px ${RETRO}`; ctx.fillText('to handle ♡', x + 98, y + 106);
      // OK button
      const bx = -45, by = y + H - 52;
      ctx.fillStyle = '#ece8f8'; ctx.fillRect(bx, by, 90, 36);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(bx, by + 36); ctx.lineTo(bx, by); ctx.lineTo(bx + 90, by); ctx.stroke();
      ctx.strokeStyle = '#5b5578';
      ctx.beginPath(); ctx.moveTo(bx + 90, by); ctx.lineTo(bx + 90, by + 36); ctx.lineTo(bx, by + 36); ctx.stroke();
      ctx.fillStyle = '#2b2470'; ctx.textAlign = 'center'; ctx.font = `bold 20px ${RETRO}`;
      ctx.fillText('OK', 0, by + 19);
      break;
    }
    case 'loading': {
      ctx.fillStyle = '#3b2a6e'; ctx.font = `bold 24px ${RETRO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('LOADING CUTENESS...', 0, -32);
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#3b2a6e'; ctx.lineWidth = 5;
      ctx.beginPath(); rrect(ctx, -160, -8, 320, 50, 14); ctx.fill(); ctx.stroke();
      const filled = animate ? Math.floor((t * 4) % 13) : 8;
      for (let i = 0; i < 10; i++) {
        if (i >= filled) break;
        const g = ctx.createLinearGradient(0, 0, 0, 34);
        g.addColorStop(0, '#b8ff9a'); g.addColorStop(1, '#2fd46b');
        ctx.fillStyle = g;
        ctx.beginPath(); rrect(ctx, -150 + i * 30.5, 0, 25, 34, 6); ctx.fill();
      }
      break;
    }
    case 'cursor': {
      ctx.translate(-50, -88);
      ctx.beginPath();
      [[0, 0], [0, 150], [36, 116], [60, 170], [86, 159], [62, 106], [110, 106]].forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fillStyle = '#ffffff'; ctx.fill();
      ctx.strokeStyle = '#111111'; ctx.lineWidth = 8; ctx.lineJoin = 'miter'; ctx.stroke();
      ctx.fillStyle = '#ff4fc4'; ctx.beginPath(); sparklePath(ctx, 112, 22, 22); ctx.fill();
      break;
    }
    case 'smiley': {
      const g = ctx.createRadialGradient(-30, -30, 10, 0, 0, 100);
      g.addColorStop(0, '#fff7a1'); g.addColorStop(1, '#ffc81f');
      ctx.fillStyle = g; ctx.strokeStyle = '#1d1d1d'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.arc(0, 0, 96, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1d1d1d';
      ctx.beginPath(); ctx.ellipse(-32, -26, 11, 21, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(32, -26, 11, 21, 0, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 10;
      ctx.beginPath(); ctx.arc(0, 4, 56, 0.16 * Math.PI, 0.84 * Math.PI); ctx.stroke();
      break;
    }
    case 'alien': {
      ctx.beginPath();
      ctx.moveTo(0, -100);
      ctx.bezierCurveTo(72, -100, 96, -40, 82, 10);
      ctx.bezierCurveTo(66, 62, 26, 100, 0, 100);
      ctx.bezierCurveTo(-26, 100, -66, 62, -82, 10);
      ctx.bezierCurveTo(-96, -40, -72, -100, 0, -100);
      const g = ctx.createLinearGradient(0, -100, 0, 100);
      g.addColorStop(0, '#c6ff9a'); g.addColorStop(1, '#3fd66b');
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = '#1e6b3a'; ctx.lineWidth = 6; ctx.stroke();
      ctx.fillStyle = '#111';
      ctx.beginPath(); ctx.ellipse(-38, 2, 32, 17, 0.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(38, 2, 32, 17, -0.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(-46, -4, 6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(30, -4, 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#1e6b3a'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(0, 52, 16, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
      break;
    }
    case 'bow': {
      const g = ctx.createLinearGradient(0, -70, 0, 90);
      g.addColorStop(0, '#ffc0ea'); g.addColorStop(1, '#ff3fa8');
      ctx.fillStyle = g; ctx.strokeStyle = '#c8147a'; ctx.lineWidth = 6;
      // tails
      ctx.beginPath(); ctx.moveTo(-10, 10); ctx.lineTo(-58, 96); ctx.lineTo(-34, 88); ctx.lineTo(-22, 108); ctx.lineTo(8, 18); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(10, 10); ctx.lineTo(58, 96); ctx.lineTo(34, 88); ctx.lineTo(22, 108); ctx.lineTo(-8, 18); ctx.closePath(); ctx.fill(); ctx.stroke();
      for (const sx of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.bezierCurveTo(sx * 40, -78, sx * 120, -66, sx * 110, 0);
        ctx.bezierCurveTo(sx * 118, 62, sx * 40, 70, 0, 0);
        ctx.fill(); ctx.stroke();
      }
      ctx.beginPath(); rrect(ctx, -22, -24, 44, 46, 14); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath(); ctx.ellipse(-70, -24, 18, 9, -0.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(70, -24, 18, 9, 0.5, 0, Math.PI * 2); ctx.fill();
      break;
    }
  }
}

/* ---------- frames ---------- */
export const FRAMES = [
  { id: 'none', name: 'なし' },
  { id: 'yukasta', name: 'ユカスタ' },
  { id: 'lace', name: 'レース' },
  { id: 'hearts', name: 'ハート' },
  { id: 'bubble', name: 'ドット' },
  { id: 'holo', name: 'ホロ' },
  { id: 'chrome', name: 'クローム' },
  { id: 'digicam', name: 'デジカメ' },
  { id: 'window', name: 'パソコン' },
];

// The photo area each frame leaves visible (used to place the date stamp).
export function frameInner(id, W, H) {
  switch (id) {
    case 'chrome': case 'holo': case 'bubble': case 'lace': case 'hearts': case 'yukasta': return { x: 60, y: 60, w: W - 120, h: H - 60 - 190 };
    case 'window': return { x: 24, y: 24 + 92, w: W - 48, h: H - 48 - 92 - 74 };
    default: return { x: 0, y: 0, w: W, h: H };
  }
}

function borderPath(ctx, W, H, inner) {
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  rrect(ctx, inner.x, inner.y, inner.w, inner.h, 42);
}

function seeded(n) { let s = n; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

export function drawFrame(ctx, id, W, H, t, animate, caption, dateText) {
  const inner = frameInner(id, W, H);
  ctx.save();
  switch (id) {
    case 'yukasta': { // YUKA STUDIO brand frame: navy + cream, logo at the bottom
      borderPath(ctx, W, H, inner); ctx.fillStyle = '#23215a'; ctx.fill('evenodd');
      ctx.save(); borderPath(ctx, W, H, inner); ctx.clip('evenodd');
      ctx.fillStyle = 'rgba(239,232,212,0.13)';
      for (let y = 18; y < H; y += 40) for (let x = (y / 40) % 2 ? 18 : 38; x < W; x += 40) { ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill(); }
      // hand-drawn orange loop, like the logo's doodle
      ctx.strokeStyle = '#d4703f'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(W - 40, 150); ctx.bezierCurveTo(W - 10, 80, W - 120, 20, W - 160, 40);
      ctx.bezierCurveTo(W - 210, 60, W - 170, 110, W - 140, 90); ctx.stroke();
      ctx.restore();
      ctx.beginPath(); rrect(ctx, inner.x, inner.y, inner.w, inner.h, 42);
      ctx.strokeStyle = '#efe8d4'; ctx.lineWidth = 10; ctx.stroke();
      const logo = brandImg('logo-yukastudio');
      if (logo) { const h = 150, w = h * logo.naturalWidth / logo.naturalHeight; ctx.drawImage(logo, W / 2 - w / 2, H - 95 - h / 2, w, h); }
      const icon = brandImg('yu-icon');
      if (icon) {
        const k = animate ? 1 + 0.05 * Math.sin(t * 3) : 1;
        ctx.save(); ctx.translate(92, 92); ctx.rotate(-0.12); ctx.scale(k, k); ctx.drawImage(icon, -62, -62, 124, 124); ctx.restore();
      }
      break;
    }
    case 'lace': {
      borderPath(ctx, W, H, inner); ctx.fillStyle = '#ffd3ea'; ctx.fill('evenodd');
      ctx.save(); borderPath(ctx, W, H, inner); ctx.clip('evenodd');
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      for (let y = 14; y < H; y += 44) for (let x = (y / 44) % 2 ? 14 : 36; x < W; x += 44) { ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
      // scalloped lace edge around the photo
      const r = 20, step = 36;
      const edge = [];
      for (let x = inner.x + 20; x <= inner.x + inner.w - 20; x += step) { edge.push([x, inner.y]); edge.push([x, inner.y + inner.h]); }
      for (let y = inner.y + 20; y <= inner.y + inner.h - 20; y += step) { edge.push([inner.x, y]); edge.push([inner.x + inner.w, y]); }
      ctx.fillStyle = '#ffffff';
      for (const [x, y] of edge) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#ffd3ea';
      for (const [x, y] of edge) { ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill(); }
      ctx.beginPath(); rrect(ctx, inner.x, inner.y, inner.w, inner.h, 42);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 10; ctx.stroke();
      ctx.save(); ctx.translate(W / 2, 46); ctx.scale(0.62, 0.62); drawArt(ctx, 'bow', t, animate); ctx.restore();
      drawCaption(ctx, caption, W / 2, H - 95, 'bubble');
      break;
    }
    case 'hearts': {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#ffb3dd'); g.addColorStop(0.5, '#e2c6ff'); g.addColorStop(1, '#ffc7e6');
      borderPath(ctx, W, H, inner); ctx.fillStyle = g; ctx.fill('evenodd');
      ctx.save(); borderPath(ctx, W, H, inner); ctx.clip('evenodd');
      const rnd = seeded(11);
      for (let i = 0; i < 60; i++) {
        const x = rnd() * W, y = rnd() * H, r = 14 + rnd() * 26;
        const k = animate ? 1 + 0.15 * Math.sin(t * 4 + i) : 1;
        ctx.beginPath(); heartPath(ctx, x, y, r * k, (rnd() - 0.5) * 0.8);
        ctx.fillStyle = ['#ffffff', '#ff5fbf', '#ff9ad8', '#ffffff'][i % 4]; ctx.fill();
      }
      ctx.restore();
      ctx.beginPath(); rrect(ctx, inner.x, inner.y, inner.w, inner.h, 42);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 12; ctx.stroke();
      drawCaption(ctx, caption, W / 2, H - 95, 'bubble');
      break;
    }
    case 'chrome': {
      const g = ctx.createLinearGradient(0, 0, W, H);
      [['#f8fbff', 0], ['#a9b4c8', 0.16], ['#ffffff', 0.3], ['#68758f', 0.48], ['#e9eef6', 0.64], ['#97a3ba', 0.82], ['#ffffff', 1]].forEach(([c, o]) => g.addColorStop(o, c));
      borderPath(ctx, W, H, inner); ctx.fillStyle = g; ctx.fill('evenodd');
      ctx.beginPath(); rrect(ctx, inner.x, inner.y, inner.w, inner.h, 42);
      ctx.strokeStyle = '#3b4560'; ctx.lineWidth = 7; ctx.stroke();
      ctx.beginPath(); rrect(ctx, inner.x - 8, inner.y - 8, inner.w + 16, inner.h + 16, 48);
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 4; ctx.stroke();
      drawCaption(ctx, caption, W / 2, H - 95, 'chrome');
      cornerSparkles(ctx, W, H, t, animate, '#ffffff');
      break;
    }
    case 'holo': {
      const g = ctx.createLinearGradient(0, 0, W, H);
      const shift = animate ? (t * 0.15) % 1 : 0;
      const cols = ['#ffd1f5', '#c9b8ff', '#b5f1ff', '#d4ffd9', '#fff3b8', '#ffd1f5'];
      cols.forEach((c, i) => g.addColorStop((i / (cols.length - 1) + shift) % 1, c));
      borderPath(ctx, W, H, inner); ctx.fillStyle = g; ctx.fill('evenodd');
      ctx.save(); borderPath(ctx, W, H, inner); ctx.clip('evenodd');
      ctx.globalAlpha = 0.35; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 40;
      for (let k = -H; k < W + H; k += 160) { ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(k + H * 0.6, H); ctx.stroke(); }
      ctx.globalAlpha = 1;
      const rnd = seeded(7);
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 26; i++) {
        const x = rnd() * W, y = rnd() * H, r = 8 + rnd() * 18;
        const tw = animate ? 0.6 + 0.4 * Math.sin(t * 3 + i) : 1;
        ctx.beginPath(); sparklePath(ctx, x, y, r * tw); ctx.fill();
      }
      ctx.restore();
      ctx.beginPath(); rrect(ctx, inner.x, inner.y, inner.w, inner.h, 42);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 8; ctx.stroke();
      drawCaption(ctx, caption, W / 2, H - 95, 'holo');
      break;
    }
    case 'bubble': {
      borderPath(ctx, W, H, inner); ctx.fillStyle = '#ff9fd8'; ctx.fill('evenodd');
      ctx.save(); borderPath(ctx, W, H, inner); ctx.clip('evenodd');
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      for (let y = 20; y < H; y += 56) for (let x = (y / 56) % 2 ? 20 : 48; x < W; x += 56) { ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
      ctx.beginPath(); rrect(ctx, inner.x, inner.y, inner.w, inner.h, 42);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 12; ctx.stroke();
      drawCaption(ctx, caption, W / 2, H - 95, 'bubble');
      break;
    }
    case 'digicam': {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 8; ctx.lineCap = 'round';
      ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 6;
      const m = 60, L = 90;
      for (const [x, y, dx, dy] of [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]]) {
        ctx.beginPath(); ctx.moveTo(x, y + dy * L); ctx.lineTo(x, y); ctx.lineTo(x + dx * L, y); ctx.stroke();
      }
      ctx.font = `700 44px ${MONO}`; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffffff';
      const blink = !animate || Math.floor(t * 2) % 2 === 0;
      if (blink) { ctx.fillStyle = '#ff2d4a'; ctx.beginPath(); ctx.arc(m + 40, m + 60, 14, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'left'; ctx.fillText('REC', m + 66, m + 62);
      // battery
      const bx = W - m - 130, by = m + 40;
      ctx.lineWidth = 5; ctx.strokeRect(bx, by, 90, 42); ctx.fillRect(bx + 92, by + 12, 10, 18);
      for (let i = 0; i < 3; i++) ctx.fillRect(bx + 8 + i * 27, by + 8, 21, 26);
      ctx.font = `700 34px ${MONO}`;
      ctx.fillText('AUTO  ISO400  F2.8', m + 30, H - m - 50);
      ctx.textAlign = 'center';
      ctx.lineWidth = 4; ctx.strokeRect(W / 2 - 60, H / 2 - 60, 120, 120);
      break;
    }
    case 'window': {
      borderPath(ctx, W, H, { x: inner.x, y: inner.y, w: inner.w, h: inner.h });
      ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.rect(inner.x, inner.y, inner.w, inner.h);
      ctx.fillStyle = '#e4dff5'; ctx.fill('evenodd');
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(3, H); ctx.lineTo(3, 3); ctx.lineTo(W, 3); ctx.stroke();
      ctx.strokeStyle = '#5b5578'; ctx.beginPath(); ctx.moveTo(W - 3, 0); ctx.lineTo(W - 3, H - 3); ctx.lineTo(0, H - 3); ctx.stroke();
      const tg = ctx.createLinearGradient(0, 0, W, 0);
      tg.addColorStop(0, '#ff4fc4'); tg.addColorStop(0.55, '#8a5cff'); tg.addColorStop(1, '#38c8ff');
      ctx.fillStyle = tg; ctx.fillRect(18, 18, W - 36, 80);
      ctx.fillStyle = '#ffffff'; ctx.font = `bold 40px ${RETRO}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(`✦ ${caption || 'booth2k'}.jpg`, 40, 59);
      ['_', '□', '×'].forEach((ch, i) => {
        const x = W - 36 - (3 - i) * 70 + 8, y = 30;
        ctx.fillStyle = '#e4dff5'; ctx.fillRect(x, y, 58, 56);
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x, y + 56); ctx.lineTo(x, y); ctx.lineTo(x + 58, y); ctx.stroke();
        ctx.strokeStyle = '#5b5578'; ctx.beginPath(); ctx.moveTo(x + 58, y); ctx.lineTo(x + 58, y + 56); ctx.lineTo(x, y + 56); ctx.stroke();
        ctx.fillStyle = '#2b2470'; ctx.font = `bold 38px ${RETRO}`; ctx.textAlign = 'center'; ctx.fillText(ch, x + 29, y + 28);
      });
      const sy = H - 24 - 74 + 12;
      ctx.font = `30px ${RETRO}`; ctx.textAlign = 'left'; ctx.fillStyle = '#2b2470';
      ctx.fillText(`${dateText}  ·  かわいさ 100%`, 40, sy + 26);
      ctx.strokeStyle = '#5b5578'; ctx.lineWidth = 3; ctx.strokeRect(inner.x, inner.y, inner.w, inner.h);
      break;
    }
  }
  ctx.restore();
}

function cornerSparkles(ctx, W, H, t, animate, color) {
  ctx.fillStyle = color;
  const pts = [[60, 60, 34], [W - 60, 60, 26], [70, H - 230, 22], [W - 64, H - 230, 34]];
  pts.forEach(([x, y, r], i) => {
    const k = animate ? 0.7 + 0.35 * Math.sin(t * 3 + i * 1.7) : 1;
    ctx.beginPath(); sparklePath(ctx, x, y, r * k); ctx.fill();
  });
}

function drawCaption(ctx, text, x, y, kind) {
  if (!text) return;
  if (hasWord(text)) { // usamimi lettering for preset captions
    const L = layout(text);
    const px = Math.min(118, (900 / (L.w + 32)) * 100);
    const style = { chrome: 'kuro', holo: 'pastel' }[kind] || 'fukuro';
    const color = { chrome: '#c9d3e3', holo: '#a774ff' }[kind] || '#ff3eb5';
    ctx.save(); ctx.translate(x, y); drawWord(ctx, text, style, color, px); ctx.restore();
    return;
  }
  ctx.save();
  ctx.font = `900 76px ${ROUNDED}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const maxW = 900;
  const w = ctx.measureText(text).width;
  if (w > maxW) { ctx.translate(x, y); ctx.scale(maxW / w, maxW / w); ctx.translate(-x, -y); }
  if (kind === 'chrome') {
    ctx.lineWidth = 14; ctx.strokeStyle = '#232a48'; ctx.strokeText(text, x, y);
    ctx.fillStyle = chromeGrad(ctx, y - 32, y + 32); ctx.fillText(text, x, y);
  } else if (kind === 'holo') {
    ctx.lineWidth = 14; ctx.strokeStyle = '#8a6cff'; ctx.strokeText(text, x, y);
    ctx.fillStyle = '#ffffff'; ctx.fillText(text, x, y);
  } else {
    ctx.lineWidth = 16; ctx.strokeStyle = '#ffffff'; ctx.strokeText(text, x, y);
    ctx.fillStyle = '#ff2a9b'; ctx.fillText(text, x, y);
  }
  ctx.restore();
}

export function dateString(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `'${p(d.getFullYear() % 100)} ${p(d.getMonth() + 1)} ${p(d.getDate())}`;
}

export function drawDateStamp(ctx, frameId, W, H, text) {
  const inner = frameInner(frameId, W, H);
  ctx.save();
  ctx.font = `700 64px ${MONO}`;
  ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
  ctx.shadowColor = '#ff5a00'; ctx.shadowBlur = 16;
  ctx.fillStyle = '#ffa526';
  ctx.fillText(text, inner.x + inner.w - 44, inner.y + inner.h - 44);
  ctx.restore();
}
