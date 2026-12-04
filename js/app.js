import { FilterRenderer, FILTERS, ANIMATED_FILTERS, DEFAULT_ADJUST } from './filters.js';
import { PENS, ANIMATED_PENS, MERGE_PENS, newStroke, addPoint, renderStroke, renderStrokes, renderList, drawPenPreview } from './pens.js';
import {
  ART, EMOJI, WORDS, ANIMS, FRAMES, makeSticker, drawSticker, drawFrame,
  drawDateStamp, dateString, rrect, CAPTION_PRESETS,
} from './decor.js';
import { BRAND, brandSrc, loadBrand } from './brand.js';
import { applyUI, EFFECTS, drawWord, measureWord, wordSVG, hasWord } from './lettering.js';

const W = 1080, H = 1440;           // design / photo export size (3:4)
const VW = 720, VH = 960;           // video export size
const LIVE_MS = 3000;

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const PALETTE = ['#ff3eb5', '#ff8ad8', '#ffc2e6', '#b48cff', '#d9c9ff', '#00a6d6', '#9fe8ff', '#7dff6a', '#b8ffd9', '#fff04d', '#ff7a1a', '#ff2d2d', '#ffffff', '#c7ccd6', '#222433'];

/* ================= state ================= */
const S = {
  facing: 'user',
  stream: null,
  mode: 'photo',
  timer: true,
  voiceOn: localStorage.getItem('puri2k-voice') !== 'off',
  busy: false,
  base: null,         // { still: canvas(1080x1440, mirror baked), video?, mirror, duration }
  filter: 0,
  adjust: { ...DEFAULT_ADJUST },
  frame: 'none',
  caption: 'なかよし♡',
  dateStamp: false,
  stickers: [],
  selected: null,
  strokes: [],
  pen: 'gel',
  color: '#ff3eb5',
  sizes: Object.fromEntries(PENS.map((p) => [p.id, p.size])),
  opacity: 1,
  flow: 0.5,          // stabilizer strength 0..1 (speed-adaptive)
  pencilOnly: false,
  pencilSeen: false,
  recent: [],
  textStyle: 'fuchi',
  textColor: '#ff3eb5',
  uwEffect: 'balloon',
  tab: 'filters',
  history: [],
  future: [],
  hover: null,
  export: null,       // { file, url, type }
};

const filterer = new FilterRenderer();
const display = $('#display');
const dctx = display.getContext('2d');

// Drawing layers at design resolution
const drawLayer = mk(W, H);   // committed strokes
const workLayer = mk(W, H);   // committed + in-progress stroke
const filtered = mk(W, H);    // cached filtered still
function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

let dirty = true;          // composite needs redraw
let filterDirty = true;    // still filter needs re-run
let current = null;        // in-progress stroke
let currentPointer = null;

/* ================= utils ================= */
function toast(msg, ms = 2200) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), ms);
}
function show(id) {
  $$('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
  if (id === 'editor') { fitCanvas(); startLoop(); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function stamp() {
  const d = new Date(), p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

// Crop any source to 3:4 into a 1080x1440 canvas (optionally mirrored).
function toStill(src, sw, sh, mirror) {
  const c = mk(W, H), x = c.getContext('2d');
  const A = W / H, a = sw / sh;
  let cw = sw, ch = sh;
  if (a > A) cw = sh * A; else ch = sw / A;
  if (mirror) { x.translate(W, 0); x.scale(-1, 1); }
  x.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, W, H);
  return c;
}

/* ================= camera ================= */
const camVideo = $('#camVideo');

async function startCamera() {
  stopCamera();
  $('#camError').classList.add('hidden');
  if (!navigator.mediaDevices?.getUserMedia) {
    camFail(window.isSecureContext ? 'このブラウザではカメラが使えません。' : 'カメラを使うには https のリンクで開いてね。');
    return;
  }
  try {
    S.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: S.facing, width: { ideal: 1920 }, height: { ideal: 1440 } },
      audio: false,
    });
    camVideo.srcObject = S.stream;
    camVideo.classList.toggle('mirror', S.facing === 'user');
    await camVideo.play().catch(() => {});
  } catch (e) {
    camFail(e.name === 'NotAllowedError' ? 'カメラが許可されていません。設定 › Safari › カメラ で許可するか、写真を選んでね。' : 'カメラを開けませんでした。');
  }
}
function camFail(msg) {
  $('#camErrorText').textContent = msg;
  $('#camError').classList.remove('hidden');
}
function stopCamera() {
  S.stream?.getTracks().forEach((t) => t.stop());
  S.stream = null;
}

/* ---------- purikura voice (ElevenLabs clips in audio/<voice>/<key>.mp3) ---------- */
const VOICE = 'hina'; // ElevenLabs "Hina – cute and friendly"
const CLIPS = ['ready', 'n3', 'n2', 'n1', 'cheese', 'next', 'done', 'done4'];
let actx = null;
const clipBuf = new Map();
let playing = null;

// Must be called from a tap so iOS allows audio for the rest of the session.
function unlockAudio() {
  if (!actx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    actx = new AC();
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
  }
  if (actx.state === 'suspended') actx.resume();
  loadVoice();
}
function loadVoice() {
  if (!actx) return;
  for (const k of CLIPS) {
    const key = `${VOICE}/${k}`;
    if (clipBuf.has(key)) continue;
    clipBuf.set(key, null);
    fetch(`audio/${key}.mp3`).then((r) => r.arrayBuffer())
      .then((b) => new Promise((res, rej) => actx.decodeAudioData(b, res, rej)))
      .then((buf) => clipBuf.set(key, buf))
      .catch(() => clipBuf.delete(key));
  }
}
// Plays a clip; resolves when it ends (immediately if voice is off or not loaded).
function say(k) {
  if (!S.voiceOn || !actx) return Promise.resolve();
  const buf = clipBuf.get(`${VOICE}/${k}`);
  if (!buf) return Promise.resolve();
  try { playing?.stop(); } catch {}
  const src = actx.createBufferSource();
  src.buffer = buf;
  src.connect(actx.destination);
  src.start();
  playing = src;
  return new Promise((r) => { src.onended = r; setTimeout(r, buf.duration * 1000 + 200); });
}

function popText(el, text, phrase = false) {
  if (hasWord(String(text))) el.innerHTML = wordSVG(String(text), { ink: '#ff3eb5', halo: '#ffffff', haloWidth: 16 });
  else el.textContent = text;
  el.classList.toggle('phrase', phrase);
  el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
}
const LEAD_TEXT = { ready: 'ポーズきめてね♡', next: 'つぎ、いくよ!' };
async function countdown(lead = '') {
  const el = $('#countdown');
  if (lead) {
    popText(el, LEAD_TEXT[lead], true);
    await Promise.all([say(lead), sleep(S.timer ? 900 : 600)]);
  }
  if (S.timer) {
    for (const n of [3, 2, 1]) {
      popText(el, n);
      say(`n${n}`);
      await sleep(900);
    }
  }
  popText(el, 'ハイ、チーズ♡', true);
  say('cheese');
  await sleep(750);
  el.textContent = '';
  el.classList.remove('phrase');
}
function flash() {
  const f = $('#flash');
  f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
}
function grabStill() {
  return toStill(camVideo, camVideo.videoWidth, camVideo.videoHeight, S.facing === 'user');
}

async function shoot() {
  if (S.busy || !S.stream || !camVideo.videoWidth) return;
  S.busy = true;
  try {
    if (S.mode === 'grid4') { await shootGrid(); return; }
    await countdown('ready');
    if (S.mode === 'photo') {
      flash();
      const still = grabStill();
      say('done');
      await setBase({ still, mirror: false });
    } else {
      await recordLive();
      say('done');
    }
  } finally { S.busy = false; }
}

// 4コマ: four shots in a row, laid out like a purikura sticker sheet
async function shootGrid() {
  const shots = [];
  const badge = $('#shotBadge');
  badge.classList.remove('hidden');
  for (let i = 0; i < 4; i++) {
    badge.textContent = `${i + 1} / 4 枚目`;
    await countdown(i === 0 ? 'ready' : 'next');
    flash();
    shots.push(grabStill());
    await sleep(400);
  }
  badge.classList.add('hidden');
  say('done4');
  await setBase({ still: gridSheet(shots) });
}
function gridSheet(shots) {
  const c = mk(W, H), x = c.getContext('2d');
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, W, H);
  const g = 24, tw = (W - 3 * g) / 2, th = (H - 3 * g) / 2;
  const A = tw / th;
  let sw = W, sh = H;
  if (W / H > A) sw = H * A; else sh = W / A;
  shots.forEach((shot, i) => {
    const dx = g + (i % 2) * (tw + g), dy = g + Math.floor(i / 2) * (th + g);
    x.save();
    x.beginPath(); rrect(x, dx, dy, tw, th, 22); x.clip();
    x.drawImage(shot, (W - sw) / 2, (H - sh) / 2, sw, sh, dx, dy, tw, th);
    x.restore();
  });
  return c;
}

function pickMime(list) {
  if (!window.MediaRecorder) return null;
  return list.find((m) => MediaRecorder.isTypeSupported?.(m)) || '';
}

async function recordLive() {
  const mime = pickMime(['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']);
  if (mime === null) { toast('動くプリはこのブラウザ非対応なので、写真で撮ったよ'); flash(); await setBase({ still: grabStill() }); return; }
  const still = grabStill();
  const rec = new MediaRecorder(S.stream, mime ? { mimeType: mime, videoBitsPerSecond: 8e6 } : undefined);
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise((r) => (rec.onstop = r));
  const shutter = $('#shutterBtn'), ring = $('.ring', shutter);
  shutter.classList.add('recording');
  $('#recBadge').classList.remove('hidden');
  const t0 = performance.now();
  rec.start(100);
  await new Promise((res) => {
    (function tick() {
      const k = Math.min(1, (performance.now() - t0) / LIVE_MS);
      ring.style.strokeDashoffset = String(289 * (1 - k));
      if (k < 1) requestAnimationFrame(tick); else res();
    })();
  });
  rec.stop();
  await done;
  shutter.classList.remove('recording');
  ring.style.strokeDashoffset = '289';
  $('#recBadge').classList.add('hidden');

  const blob = new Blob(chunks, { type: rec.mimeType || mime || 'video/mp4' });
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.loop = true; v.setAttribute('playsinline', '');
  v.preload = 'auto';
  v.src = URL.createObjectURL(blob);
  // iOS may not decode a blob video until play() is called
  const ready = new Promise((r) => { v.onloadeddata = r; v.onplaying = r; v.onerror = r; setTimeout(r, 3000); });
  v.play().catch(() => {});
  await ready;
  await setBase({ still, video: v, mirror: S.facing === 'user', duration: LIVE_MS / 1000 });
  v.play().catch(() => {});
}

async function loadFile(file) {
  if (!file) return;
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  try { await img.decode(); } catch { toast('この画像は開けませんでした'); return; }
  const still = toStill(img, img.naturalWidth, img.naturalHeight, false);
  URL.revokeObjectURL(url);
  await setBase({ still });
}

/* ================= editor setup ================= */
async function setBase(base) {
  if (S.base?.video) { S.base.video.pause(); URL.revokeObjectURL(S.base.video.src); }
  S.base = base;
  S.stickers = []; S.strokes = []; S.selected = null; S.history = []; S.future = [];
  current = null;
  drawLayer.getContext('2d').clearRect(0, 0, W, H);
  syncWork();
  filterDirty = true; dirty = true;
  stopCamera();
  show('editor');
  buildFilterThumbs();
  $('#videoChoiceSub').textContent = base.video ? 'MP4・3秒の動くプリ' : 'MP4・3秒 スタンプが動く';
  updateUndo();
}

function fitCanvas() {
  const stage = $('#stage');
  const r = stage.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const w = Math.min(r.width, r.height * (W / H));
  display.style.width = `${Math.floor(w)}px`;
  display.style.height = `${Math.floor(w * (H / W))}px`;
}
window.addEventListener('resize', () => { fitCanvas(); });

/* ================= rendering ================= */
function hasGlitter() { return S.strokes.some((s) => ANIMATED_PENS.has(s.pen)) || ANIMATED_PENS.has(current?.pen); }
function needsAnimation() {
  return !!S.base?.video || ANIMATED_FILTERS.has(S.filter) || hasGlitter() ||
    S.stickers.some((s) => s.anim !== 'none' || (s.kind === 'art' && ['loading', 'butterfly'].includes(s.key))) ||
    ['holo', 'digicam', 'chrome', 'hearts', 'lace', 'yukasta'].includes(S.frame);
}

// Base (filtered) layer → ctx at W x H
function drawBase(ctx, t, forExport = false) {
  const b = S.base;
  if (!b) return;
  if (b.video && b.video.readyState >= 2) {
    const v = b.video;
    const out = filterer.render(v, v.videoWidth, v.videoHeight, forExport ? VW : 720, forExport ? VH : 960, S.filter, S.adjust, b.mirror, t, true);
    ctx.drawImage(out, 0, 0, W, H);
    return;
  }
  if (ANIMATED_FILTERS.has(S.filter) || forExport === 'anim') {
    const out = filterer.render(b.still, W, H, W, H, S.filter, S.adjust, false, t);
    ctx.drawImage(out, 0, 0, W, H);
    return;
  }
  if (filterDirty) {
    const out = filterer.render(b.still, W, H, W, H, S.filter, S.adjust, false, 0.5);
    const f = filtered.getContext('2d');
    f.clearRect(0, 0, W, H);
    f.drawImage(out, 0, 0);
    filterDirty = false;
  }
  ctx.drawImage(filtered, 0, 0);
}

function composite(ctx, t, { animate = true, preview = false, exportMode = false } = {}) {
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  drawBase(ctx, t, exportMode);
  if (S.frame !== 'none') drawFrame(ctx, S.frame, W, H, t, animate, S.caption, dateString());
  if (S.dateStamp) drawDateStamp(ctx, S.frame, W, H, dateString());
  for (const st of S.stickers) drawSticker(ctx, st, t, animate);

  // drawing layer (re-rendered per frame only when glitter needs to twinkle)
  if (animate && hasGlitter() && !current) {
    const w = workLayer.getContext('2d');
    renderStrokes(w, S.strokes, t, true);
  }
  // still exports use the static (non-twinkling) committed layer
  ctx.drawImage(!animate && !current ? drawLayer : workLayer, 0, 0);

  if (preview) drawOverlay(ctx);
  ctx.restore();
}

function drawOverlay(ctx) {
  const st = S.selected;
  if (st && S.stickers.includes(st)) {
    const k = handleScale();
    ctx.save();
    ctx.translate(st.x, st.y);
    ctx.rotate(st.r);
    const w = st.w * st.s, h = st.h * st.s;
    ctx.setLineDash([16 * k, 10 * k]);
    ctx.lineWidth = 3 * k;
    ctx.strokeStyle = '#ffffff';
    ctx.shadowColor = 'rgba(43,36,112,0.6)'; ctx.shadowBlur = 6;
    ctx.beginPath(); rrect(ctx, -w / 2, -h / 2, w, h, 12 * k); ctx.stroke();
    ctx.setLineDash([]);
    // delete handle (top-left)
    handle(ctx, -w / 2, -h / 2, 21 * k, '#ff2a9b', 'close');
    // scale/rotate handle (bottom-right)
    handle(ctx, w / 2, h / 2, 21 * k, '#2b2470', 'resize');
    ctx.restore();
  }
  if (S.hover && S.tab === 'draw') {
    const size = S.sizes[S.pen];
    ctx.save();
    ctx.lineWidth = 2 * handleScale();
    ctx.strokeStyle = S.pen === 'eraser' ? '#2b2470' : S.color;
    ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.arc(S.hover.x, S.hover.y, Math.max(4, size / 2), 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
}
// Corner handle with a vector icon, so it is always exactly centered.
function handle(ctx, x, y, r, fill, icon) {
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.translate(x, y);
  ctx.fillStyle = fill; ctx.strokeStyle = '#fff'; ctx.lineWidth = r * 0.18;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.lineWidth = r * 0.17; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath();
  if (icon === 'close') {
    const k = r * 0.36;
    ctx.moveTo(-k, -k); ctx.lineTo(k, k);
    ctx.moveTo(k, -k); ctx.lineTo(-k, k);
  } else {
    // resize (+ rotate by dragging around): diagonal double arrow
    const k = r * 0.4, hd = r * 0.32;
    ctx.moveTo(-k, -k); ctx.lineTo(k, k);
    ctx.moveTo(k - hd, k); ctx.lineTo(k, k); ctx.lineTo(k, k - hd);
    ctx.moveTo(-k + hd, -k); ctx.lineTo(-k, -k); ctx.lineTo(-k, -k + hd);
  }
  ctx.stroke();
  ctx.restore();
}
// design units per CSS pixel — keeps handles finger-sized at any zoom
function handleScale() {
  const r = display.getBoundingClientRect();
  return r.width ? W / r.width : 1;
}

let looping = false;
let lastGlitter = 0;
function startLoop() {
  if (looping) return;
  looping = true;
  requestAnimationFrame(loop);
}
function loop(now) {
  if (!$('#editor').classList.contains('active')) { looping = false; return; }
  const t = now / 1000;
  const anim = needsAnimation();
  if (dirty || anim) {
    // throttle glitter-only animation to ~20fps to save battery
    if (!dirty && anim && !S.base?.video && now - lastGlitter < 48) { requestAnimationFrame(loop); return; }
    lastGlitter = now;
    composite(dctx, t, { animate: true, preview: true });
    dirty = false;
  }
  requestAnimationFrame(loop);
}

// While drawing, temporarily extend the stroke to the real pen position so the
// smoothed ink always reaches the pen tip (no visible lag).
let lastRaw = null; // latest unsmoothed pen position
function withTip(fn) {
  const pts = current.points;
  const last = pts[pts.length - 1];
  const tip = lastRaw && Math.hypot(lastRaw.x - last.x, lastRaw.y - last.y) > 0.5;
  if (tip) pts.push({ ...lastRaw });
  try { fn(); } finally { if (tip) pts.pop(); }
}

// Layer with every stroke before the trailing ふちどり/ネオン run, cached while drawing.
const prefixLayer = mk(W, H);
let prefixFor = null, prefixK = -1;
function syncWork() {
  const w = workLayer.getContext('2d');
  w.clearRect(0, 0, W, H);
  const t = performance.now() / 1000;
  if (current && MERGE_PENS.has(current.pen)) {
    let k = S.strokes.length;
    while (k > 0 && S.strokes[k - 1].pen === current.pen) k--;
    if (prefixFor !== S.strokes || prefixK !== k) {
      renderStrokes(prefixLayer.getContext('2d'), S.strokes.slice(0, k), 0, false);
      prefixFor = S.strokes; prefixK = k;
    }
    w.drawImage(prefixLayer, 0, 0);
    withTip(() => renderList(w, [...S.strokes.slice(k), current], t, true));
  } else {
    w.drawImage(drawLayer, 0, 0);
    if (current) withTip(() => renderStroke(w, current, t, true));
  }
  dirty = true;
}
function rebuildDrawLayer() {
  renderStrokes(drawLayer.getContext('2d'), S.strokes, 0, false);
  syncWork();
}

/* ================= history ================= */
function snapshot() {
  return { strokes: S.strokes.slice(), stickers: S.stickers.map((s) => ({ ...s })) };
}
function pushHistory(snap = snapshot()) {
  S.history.push(snap);
  if (S.history.length > 80) S.history.shift();
  S.future = [];
  updateUndo();
}
function restore(snap) {
  S.strokes = snap.strokes;
  S.stickers = snap.stickers.map((s) => ({ ...s }));
  S.selected = null;
  rebuildDrawLayer();
  updateSelBar();
  updateUndo();
}
function undo() { if (!S.history.length) return; S.future.push(snapshot()); restore(S.history.pop()); }
function redo() { if (!S.future.length) return; S.history.push(snapshot()); restore(S.future.pop()); }
function updateUndo() {
  $('#undoBtn').disabled = !S.history.length;
  $('#redoBtn').disabled = !S.future.length;
  $('#undoBtn').style.opacity = S.history.length ? 1 : 0.45;
  $('#redoBtn').style.opacity = S.future.length ? 1 : 0.45;
}

/* ================= pointer input ================= */
function toDesign(e) {
  const r = display.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
}

const pointers = new Map();
let gesture = null;

function isDrawPointer(e) {
  if (S.tab !== 'draw') return false;
  if (e.pointerType === 'pen') return true;
  return !S.pencilOnly;
}

function capture(e) { try { display.setPointerCapture(e.pointerId); } catch {} }

display.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (e.pointerType === 'pen' && !S.pencilSeen) {
    S.pencilSeen = true;
    if (!S.pencilOnly) {
      S.pencilOnly = true;
      $('#pencilOnly').checked = true;
      showPencilHint();
    }
  }
  // A pen landing cancels any accidental palm/finger stroke in progress.
  if (e.pointerType === 'pen' && current && currentPointer?.type !== 'pen') {
    current = null; currentPointer = null; syncWork();
  }
  if (isDrawPointer(e)) {
    if (current) return; // one stroke at a time
    capture(e);
    beginStroke(e);
    return;
  }
  capture(e);
  pointers.set(e.pointerId, toDesign(e));
  stickerDown(e);
});

display.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'pen' && e.buttons === 0 && S.tab === 'draw') {
    S.hover = toDesign(e); dirty = true; return;
  }
  if (current && currentPointer?.id === e.pointerId) {
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of (evs.length ? evs : [e])) extendStroke(ev);
    syncWork();
    return;
  }
  if (pointers.has(e.pointerId)) {
    pointers.set(e.pointerId, toDesign(e));
    stickerMove();
  }
});

function endPointer(e) {
  if (current && currentPointer?.id === e.pointerId) { endStroke(e.type === 'pointercancel'); return; }
  if (pointers.has(e.pointerId)) { pointers.delete(e.pointerId); stickerUp(); }
}
display.addEventListener('pointerup', endPointer);
display.addEventListener('pointercancel', endPointer);
display.addEventListener('pointerleave', (e) => { if (e.pointerType === 'pen') { S.hover = null; dirty = true; } });
['gesturestart', 'gesturechange', 'touchmove'].forEach((ev) => display.addEventListener(ev, (e) => e.preventDefault(), { passive: false }));

/* ---------- drawing ---------- */
function readPoint(e, prev) {
  const p = toDesign(e);
  let pr;
  if (e.pointerType === 'pen') {
    pr = Math.pow(Math.max(0.05, e.pressure || 0.5), 0.7);
    if (prev) pr = prev.p * 0.55 + pr * 0.45;
    let az = e.azimuthAngle;
    if (az === undefined && (e.tiltX || e.tiltY)) az = Math.atan2(e.tiltY, e.tiltX);
    if (az !== undefined) p.az = az + Math.PI / 2;
  } else pr = 0.6;
  p.p = pr;
  return p;
}
function beginStroke(e) {
  S.selected = null; updateSelBar();
  currentPointer = { id: e.pointerId, type: e.pointerType };
  current = newStroke(S.pen, S.color, S.sizes[S.pen], S.opacity);
  lastRaw = readPoint(e);
  addPoint(current, lastRaw);
  S.hover = null;
  syncWork();
}
// Stabilizer ("flow"): the ink trails the pen a little, which irons out jitter.
function extendStroke(e) {
  const pts = current.points;
  const last = pts[pts.length - 1];
  const raw = readPoint(e, last);
  if (lastRaw && Math.hypot(raw.x - lastRaw.x, raw.y - lastRaw.y) < 0.8) return;
  lastRaw = raw;
  // Speed-adaptive: small, slow movements (hand jitter) are smoothed;
  // fast movements pass through almost directly, so the ink never lags behind.
  const dist = Math.hypot(raw.x - last.x, raw.y - last.y);
  const a = 1 - S.flow * 0.75 * Math.exp(-dist / 14);
  const p = { ...raw, x: last.x + (raw.x - last.x) * a, y: last.y + (raw.y - last.y) * a };
  if (Math.hypot(p.x - last.x, p.y - last.y) < 1) return;
  addPoint(current, p);
}
// Ease the trailing ink up to where the pen lifted.
function catchUp() {
  if (!current || !lastRaw) return;
  const pts = current.points;
  for (let i = 0; i < 6; i++) {
    const last = pts[pts.length - 1];
    const d = Math.hypot(lastRaw.x - last.x, lastRaw.y - last.y);
    if (d < 1) break;
    addPoint(current, { ...lastRaw, x: last.x + (lastRaw.x - last.x) * 0.5, y: last.y + (lastRaw.y - last.y) * 0.5 });
  }
}
function endStroke(cancel) {
  if (!cancel) catchUp();
  const st = current;
  current = null; currentPointer = null; lastRaw = null;
  if (!cancel && st && st.points.length) {
    pushHistory();
    S.strokes = [...S.strokes, st];
    if (MERGE_PENS.has(st.pen)) renderStrokes(drawLayer.getContext('2d'), S.strokes, 0, false);
    else renderStroke(drawLayer.getContext('2d'), st, 0, false);
  }
  syncWork();
}

/* ---------- sticker gestures ---------- */
function localPoint(st, p) {
  const dx = p.x - st.x, dy = p.y - st.y;
  const c = Math.cos(-st.r), s = Math.sin(-st.r);
  return { x: (dx * c - dy * s) / st.s, y: (dx * s + dy * c) / st.s };
}
function hitSticker(p) {
  for (let i = S.stickers.length - 1; i >= 0; i--) {
    const st = S.stickers[i];
    const l = localPoint(st, p);
    if (Math.abs(l.x) <= st.w / 2 && Math.abs(l.y) <= st.h / 2) return st;
  }
  return null;
}
function handlePos(st, which) {
  const w = (st.w * st.s) / 2, h = (st.h * st.s) / 2;
  const [lx, ly] = which === 'del' ? [-w, -h] : [w, h];
  const c = Math.cos(st.r), s = Math.sin(st.r);
  return { x: st.x + lx * c - ly * s, y: st.y + lx * s + ly * c };
}
function hitHandle(st, which, p) {
  const h = handlePos(st, which);
  return Math.hypot(p.x - h.x, p.y - h.y) < 34 * handleScale();
}

function stickerDown() {
  const pts = [...pointers.values()];
  if (pts.length === 1) {
    const p = pts[0];
    const sel = S.selected;
    if (sel && hitHandle(sel, 'del', p)) { deleteSelected(); pointers.clear(); return; }
    if (sel && hitHandle(sel, 'rot', p)) {
      gesture = { type: 'handle', st: sel, s0: sel.s, r0: sel.r, v0: { x: p.x - sel.x, y: p.y - sel.y }, snap: snapshot(), changed: false };
      return;
    }
    const hit = hitSticker(p);
    if (hit) {
      S.selected = hit;
      gesture = { type: 'drag', st: hit, ox: p.x - hit.x, oy: p.y - hit.y, snap: snapshot(), changed: false };
    } else {
      S.selected = null; gesture = null;
    }
    updateSelBar(); dirty = true;
  } else if (pts.length === 2 && S.selected) {
    const [a, b] = pts, st = S.selected;
    gesture = {
      type: 'pinch', st,
      d0: Math.hypot(b.x - a.x, b.y - a.y), a0: Math.atan2(b.y - a.y, b.x - a.x),
      c0: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, s0: st.s, r0: st.r, x0: st.x, y0: st.y,
      snap: gesture?.snap || snapshot(), changed: gesture?.changed || false,
    };
  }
}
function stickerMove() {
  if (!gesture) return;
  const pts = [...pointers.values()];
  const st = gesture.st;
  if (gesture.type === 'drag' && pts.length === 1) {
    st.x = pts[0].x - gesture.ox; st.y = pts[0].y - gesture.oy;
  } else if (gesture.type === 'handle' && pts.length === 1) {
    const v = { x: pts[0].x - st.x, y: pts[0].y - st.y };
    st.s = clampScale(gesture.s0 * Math.hypot(v.x, v.y) / Math.max(1, Math.hypot(gesture.v0.x, gesture.v0.y)));
    st.r = gesture.r0 + Math.atan2(v.y, v.x) - Math.atan2(gesture.v0.y, gesture.v0.x);
  } else if (gesture.type === 'pinch' && pts.length >= 2) {
    const [a, b] = pts;
    const d = Math.hypot(b.x - a.x, b.y - a.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
    const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    st.s = clampScale(gesture.s0 * d / Math.max(1, gesture.d0));
    st.r = gesture.r0 + ang - gesture.a0;
    st.x = gesture.x0 + c.x - gesture.c0.x; st.y = gesture.y0 + c.y - gesture.c0.y;
  } else return;
  gesture.changed = true;
  dirty = true;
}
function clampScale(s) { return Math.max(0.15, Math.min(6, s)); }
function stickerUp() {
  if (!gesture) return;
  const pts = [...pointers.values()];
  if (pts.length === 1 && gesture.type === 'pinch') {
    // continue as a drag with the remaining finger
    const st = gesture.st;
    gesture = { type: 'drag', st, ox: pts[0].x - st.x, oy: pts[0].y - st.y, snap: gesture.snap, changed: gesture.changed };
    return;
  }
  if (pts.length === 0) {
    if (gesture.changed) pushHistory(gesture.snap);
    gesture = null;
  }
}

function addSticker(kind, payload) {
  pushHistory();
  const st = makeSticker(kind, payload, W * (0.25 + Math.random() * 0.5), H * (0.22 + Math.random() * 0.5), dctx);
  S.stickers.push(st);
  S.selected = st;
  updateSelBar();
  dirty = true;
}
function deleteSelected() {
  if (!S.selected) return;
  pushHistory();
  S.stickers = S.stickers.filter((s) => s !== S.selected);
  S.selected = null;
  updateSelBar(); dirty = true;
}

/* ================= UI: selection bar ================= */
function buildAnimRow() {
  const row = $('#animRow');
  row.innerHTML = '';
  for (const a of ANIMS) {
    const b = document.createElement('button');
    b.textContent = a.name; b.dataset.anim = a.id;
    b.onclick = () => {
      if (!S.selected) return;
      pushHistory(); S.selected.anim = a.id; updateSelBar(); dirty = true;
    };
    row.appendChild(b);
  }
}
let handleHintShown = false;
function updateSelBar() {
  const on = !!S.selected && S.stickers.includes(S.selected);
  if (on && !handleHintShown) { handleHintShown = true; toast('右下の ⤡ で大きさと向き、2本指でも変えられるよ'); }
  $('#selBar').classList.toggle('hidden', !on);
  if (on) $$('#animRow button').forEach((b) => b.classList.toggle('on', b.dataset.anim === S.selected.anim));
  dirty = true;
}
$$('[data-sel]').forEach((b) => b.addEventListener('click', () => {
  const st = S.selected;
  if (!st) return;
  if (b.dataset.sel === 'del') return deleteSelected();
  pushHistory();
  if (b.dataset.sel === 'dup') {
    const c = makeSticker(st.kind, (st.kind === 'art' || st.kind === 'img') ? st.key : st.kind === 'emoji' ? st.char : { text: st.text, style: st.style, color: st.color }, st.x + 50, st.y + 50, dctx);
    Object.assign(c, { s: st.s, r: st.r, anim: st.anim });
    S.stickers.push(c); S.selected = c;
  } else if (b.dataset.sel === 'front') {
    S.stickers = [...S.stickers.filter((s) => s !== st), st];
  }
  updateSelBar();
}));

/* ================= UI: tabs ================= */
$$('.tabs button').forEach((b) => b.addEventListener('click', () => {
  S.tab = b.dataset.tab;
  $$('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
  $$('.pane').forEach((p) => p.classList.toggle('on', p.dataset.pane === S.tab));
  if (S.tab === 'draw') { S.selected = null; updateSelBar(); }
  S.hover = null; dirty = true;
}));

/* ================= UI: filters ================= */
function buildFilterChips() {
  const wrap = $('#filterChips');
  wrap.innerHTML = '';
  for (const f of FILTERS) {
    const b = document.createElement('button');
    b.className = 'thumb-chip' + (f.id === S.filter ? ' on' : '');
    b.dataset.filter = f.id;
    const c = mk(132, 176);
    b.append(c, document.createTextNode(f.name));
    b.onclick = () => {
      S.filter = f.id; filterDirty = true; dirty = true;
      $$('.thumb-chip', wrap).forEach((x) => x.classList.toggle('on', x === b));
    };
    wrap.appendChild(b);
  }
}
function buildFilterThumbs() {
  if (!S.base) return;
  $$('#filterChips canvas').forEach((c, i) => {
    const out = filterer.render(S.base.still, W, H, 132, 176, FILTERS[i].id, DEFAULT_ADJUST, false, 0.5);
    const x = c.getContext('2d');
    x.clearRect(0, 0, c.width, c.height);
    x.drawImage(out, 0, 0);
  });
  filterDirty = true;
}
$$('[data-adj]').forEach((inp) => inp.addEventListener('input', () => {
  S.adjust[inp.dataset.adj] = parseFloat(inp.value);
  filterDirty = true; dirty = true;
}));
$('#resetAdj').onclick = () => {
  S.adjust = { ...DEFAULT_ADJUST };
  $$('[data-adj]').forEach((i) => (i.value = S.adjust[i.dataset.adj]));
  filterDirty = true; dirty = true;
};

/* ================= UI: stickers ================= */
function buildStickerPanels() {
  const brand = $('#brandGrid');
  for (const b of BRAND) {
    const btn = document.createElement('button');
    btn.setAttribute('aria-label', b.label);
    if (b.dark) btn.classList.add('on-dark');
    const img = new Image(); img.src = brandSrc(b.id); img.alt = ''; img.draggable = false;
    btn.appendChild(img);
    btn.onclick = async () => { await loadBrand(); addSticker('img', b.id); };
    brand.appendChild(btn);
  }
  const art = $('#artGrid');
  for (const key of ART) {
    const b = document.createElement('button');
    b.setAttribute('aria-label', key);
    const c = mk(120, 120);
    const st = makeSticker('art', key, 60, 60, dctx);
    st.s = Math.min(100 / st.w, 100 / st.h);
    drawSticker(c.getContext('2d'), st, 0, false);
    b.appendChild(c);
    b.onclick = () => addSticker('art', key);
    art.appendChild(b);
  }
  const words = $('#wordChips');
  for (const w of WORDS) {
    const b = document.createElement('button');
    b.className = 'word-chip';
    const st = makeSticker('uword', { ...w }, 0, 0, dctx);
    const k = 46 / st.h;
    const c = mk(Math.ceil(st.w * k * 2), 92);
    c.style.width = `${c.width / 2}px`;
    st.x = c.width / 2; st.y = c.height / 2; st.s = k * 2;
    drawSticker(c.getContext('2d'), st, 0, false);
    b.appendChild(c);
    b.onclick = () => addSticker('uword', { ...w });
    words.appendChild(b);
  }
  const em = $('#emojiGrid');
  for (const ch of EMOJI) {
    const b = document.createElement('button');
    b.textContent = ch;
    b.onclick = () => addSticker('emoji', ch);
    em.appendChild(b);
  }
}

/* ================= UI: draw ================= */
function buildPens() {
  const row = $('#penRow');
  row.innerHTML = '';
  for (const p of PENS) {
    const b = document.createElement('button');
    b.className = 'pen-btn' + (p.id === S.pen ? ' on' : '');
    b.dataset.pen = p.id;
    const c = mk(144, 72);
    b.append(c, document.createTextNode(p.name));
    b.onclick = () => {
      S.pen = p.id;
      $$('.pen-btn').forEach((x) => x.classList.toggle('on', x === b));
      syncSize();
    };
    row.appendChild(b);
  }
  refreshPenPreviews();
}
function refreshPenPreviews() {
  $$('.pen-btn').forEach((b) => drawPenPreview($('canvas', b), b.dataset.pen, S.color));
}
function syncSize() {
  $('#sizeIn').value = S.sizes[S.pen];
  $('#sizeOut').textContent = S.sizes[S.pen];
}
$('#sizeIn').addEventListener('input', (e) => { S.sizes[S.pen] = +e.target.value; $('#sizeOut').textContent = e.target.value; });
$('#flowIn').addEventListener('input', (e) => { S.flow = +e.target.value; $('#flowOut').textContent = Math.round(S.flow * 10); });
$('#opIn').addEventListener('input', (e) => { S.opacity = +e.target.value; $('#opOut').textContent = `${Math.round(S.opacity * 100)}%`; });
$('#pencilOnly').addEventListener('change', (e) => { S.pencilOnly = e.target.checked; if (S.pencilOnly) showPencilHint(); });
$('#clearDraw').onclick = () => {
  if (!S.strokes.length) return;
  pushHistory(); S.strokes = []; rebuildDrawLayer(); toast('らくがきを消したよ（↶ で戻せるよ）');
};
function showPencilHint() {
  const h = $('#pencilHint');
  h.classList.remove('hidden');
  clearTimeout(showPencilHint._t);
  showPencilHint._t = setTimeout(() => h.classList.add('hidden'), 3200);
}

function buildColorRow(el, get, set) {
  el.innerHTML = '';
  const add = (hex) => {
    const b = document.createElement('button');
    b.className = 'swatch' + (hex.toLowerCase() === get().toLowerCase() ? ' on' : '');
    b.style.background = hex;
    b.setAttribute('aria-label', `色 ${hex}`);
    b.onclick = () => { set(hex); buildAllColorRows(); };
    el.appendChild(b);
  };
  PALETTE.forEach(add);
  if (S.recent.length) {
    const sep = document.createElement('span'); sep.className = 'color-sep'; el.appendChild(sep);
    S.recent.forEach(add);
  }
  const custom = document.createElement('label');
  custom.className = 'swatch custom';
  custom.title = '好きな色を選ぶ';
  const inp = document.createElement('input');
  inp.type = 'color'; inp.value = get();
  inp.addEventListener('change', () => {
    const hex = inp.value;
    if (!PALETTE.includes(hex) && !S.recent.includes(hex)) S.recent = [hex, ...S.recent].slice(0, 5);
    set(hex); buildAllColorRows();
  });
  custom.appendChild(inp);
  el.appendChild(custom);
}
function buildAllColorRows() {
  buildColorRow($('#colorRow'), () => S.color, (c) => { S.color = c; refreshPenPreviews(); });
  buildColorRow($('#textColorRow'), () => S.textColor, (c) => {
    S.textColor = c;
    const st = S.selected;
    if (st && (st.kind === 'uword' || st.kind === 'text')) { pushHistory(); st.color = c; dirty = true; }
    buildUwWords();
  });
}

/* ================= UI: うさみみ文字 ================= */
function buildUwEffects() {
  const row = $('#uwEffects');
  row.innerHTML = '';
  for (const e of EFFECTS) {
    const b = document.createElement('button');
    b.textContent = e.name;
    b.classList.toggle('on', e.id === S.uwEffect);
    b.onclick = () => {
      S.uwEffect = e.id;
      $$('#uwEffects button').forEach((x) => x.classList.toggle('on', x === b));
      const st = S.selected;
      if (st?.kind === 'uword') { pushHistory(); st.style = e.id; dirty = true; }
      buildUwWords();
    };
    row.appendChild(b);
  }
}
function buildUwWords() {
  const wrap = $('#uwWords');
  wrap.innerHTML = '';
  for (const w of WORDS) {
    const b = document.createElement('button');
    b.className = 'uw-chip';
    b.setAttribute('aria-label', w.text);
    const m = measureWord(w.text, 120);
    const c = mk(Math.ceil(m.w), Math.ceil(m.h));
    c.style.width = `${(c.width * 52) / c.height}px`;
    const x = c.getContext('2d');
    x.translate(c.width / 2, c.height / 2);
    drawWord(x, w.text, S.uwEffect, S.textColor, 120);
    b.appendChild(c);
    b.onclick = () => addSticker('uword', { text: w.text, style: S.uwEffect, color: S.textColor });
    wrap.appendChild(b);
  }
}
function buildCaptionChips() {
  const wrap = $('#captionChips');
  wrap.innerHTML = '';
  for (const t of CAPTION_PRESETS) {
    const b = document.createElement('button');
    b.className = 'cap-chip' + (t === S.caption ? ' on' : '');
    b.dataset.cap = t;
    b.innerHTML = `<span class="uw">${wordSVG(t, { ink: '#3b1f6e' })}</span><span class="sr">${t}</span>`;
    b.onclick = () => {
      S.caption = t; $('#captionIn').value = t; dirty = true;
      $$('.cap-chip').forEach((x) => x.classList.toggle('on', x === b));
      buildFrameChips();
    };
    wrap.appendChild(b);
  }
}

/* ================= UI: text ================= */
$$('#textStyles button').forEach((b) => b.addEventListener('click', () => {
  S.textStyle = b.dataset.style;
  $$('#textStyles button').forEach((x) => x.classList.toggle('on', x === b));
}));
$('#addText').onclick = () => {
  const text = $('#textIn').value.trim();
  if (!text) { toast('まず文字を入力してね♡'); return; }
  $('#textIn').blur();
  addSticker('text', { text, style: S.textStyle, color: S.textColor });
};

/* ================= UI: frames ================= */
function buildFrameChips() {
  const wrap = $('#frameChips');
  wrap.innerHTML = '';
  for (const f of FRAMES) {
    const b = document.createElement('button');
    b.className = 'thumb-chip' + (f.id === S.frame ? ' on' : '');
    const c = mk(132, 176);
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 176);
    g.addColorStop(0, '#7a8cc4'); g.addColorStop(1, '#c4a1d9');
    x.fillStyle = g; x.fillRect(0, 0, 132, 176);
    x.save(); x.scale(132 / W, 176 / H);
    drawFrame(x, f.id, W, H, 0, false, S.caption, dateString());
    x.restore();
    b.append(c, document.createTextNode(f.name));
    b.onclick = () => {
      S.frame = f.id;
      if (f.id === 'digicam' && !S.dateStamp) { S.dateStamp = true; $('#dateToggle').checked = true; }
      $$('.thumb-chip', wrap).forEach((el) => el.classList.toggle('on', el === b));
      dirty = true;
    };
    wrap.appendChild(b);
  }
}
$('#captionIn').addEventListener('input', (e) => {
  S.caption = e.target.value; dirty = true;
  $$('.cap-chip').forEach((x) => x.classList.toggle('on', x.dataset.cap === S.caption));
});
$('#captionIn').addEventListener('change', buildFrameChips);
$('#dateToggle').addEventListener('change', (e) => { S.dateStamp = e.target.checked; dirty = true; });

/* ================= export + share ================= */
function openSheet() {
  S.selected = null; updateSelBar();
  $('#shareSheet').classList.remove('hidden');
  $('#sheetChoose').classList.remove('hidden');
  $('#sheetProgress').classList.add('hidden');
  $('#sheetResult').classList.add('hidden');
}
function closeSheet() {
  $('#shareSheet').classList.add('hidden');
  if (S.export?.url) URL.revokeObjectURL(S.export.url);
  S.export = null;
  if (S.base?.video) { S.base.video.loop = true; S.base.video.play().catch(() => {}); }
}
function progress(k, text) {
  $('#progFill').style.width = `${Math.round(k * 100)}%`;
  if (text) $('#progText').textContent = text;
}

async function exportPhoto() {
  const c = mk(W, H);
  composite(c.getContext('2d'), 0, { animate: false });
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92));
  return new File([blob], `purista-${stamp()}.jpg`, { type: 'image/jpeg' });
}

async function exportVideo() {
  const mime = pickMime(['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']);
  const out = mk(VW, VH);
  if (mime === null || !out.captureStream) throw new Error('このブラウザは動画の書き出しに対応していません');
  out.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;';
  document.body.appendChild(out);
  const octx = out.getContext('2d');
  const comp = mk(W, H);
  const cctx = comp.getContext('2d');

  const v = S.base.video;
  const duration = v ? (S.base.duration || 3) : 3;
  if (v) {
    v.pause(); v.loop = false;
    v.currentTime = 0;
    await new Promise((r) => { v.onseeked = r; setTimeout(r, 600); });
  }
  // paint a first frame before the recorder starts
  composite(cctx, 0, { animate: true, exportMode: v ? true : 'anim' });
  octx.drawImage(comp, 0, 0, VW, VH);

  const stream = out.captureStream(30);
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 6e6 } : undefined);
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const stopped = new Promise((r) => (rec.onstop = r));
  rec.start(100);
  if (v) await v.play().catch(() => {});
  const t0 = performance.now();
  await new Promise((res) => {
    (function frame() {
      const t = (performance.now() - t0) / 1000;
      composite(cctx, t, { animate: true, exportMode: v ? true : 'anim' });
      octx.drawImage(comp, 0, 0, VW, VH);
      progress(Math.min(1, t / duration), `動画をつくってるよ… ${Math.min(duration, t).toFixed(1)} / ${duration} 秒`);
      if (t < duration + 0.3) requestAnimationFrame(frame); else res();
    })();
  });
  rec.stop();
  await stopped;
  stream.getTracks().forEach((t) => t.stop());
  out.remove();
  filterDirty = true; // the shared GL canvas was used at another size
  const type = (rec.mimeType || mime || 'video/mp4').split(';')[0];
  const ext = type.includes('mp4') ? 'mp4' : 'webm';
  return new File(chunks, `purista-${stamp()}.${ext}`, { type });
}

async function runExport(kind) {
  $('#sheetChoose').classList.add('hidden');
  $('#sheetProgress').classList.remove('hidden');
  progress(0, kind === 'photo' ? 'プリント中…' : '動画をつくってるよ…');
  try {
    const file = kind === 'photo' ? await exportPhoto() : await exportVideo();
    const url = URL.createObjectURL(file);
    S.export = { file, url, type: kind };
    const media = $('#resultMedia');
    media.innerHTML = '';
    if (kind === 'photo') {
      const img = new Image(); img.src = url; img.alt = 'できあがったプリ'; media.appendChild(img);
    } else {
      const vid = document.createElement('video');
      vid.src = url; vid.muted = true; vid.loop = true; vid.autoplay = true; vid.playsInline = true; vid.setAttribute('playsinline', '');
      media.appendChild(vid);
      vid.play().catch(() => {});
    }
    $('#sheetProgress').classList.add('hidden');
    $('#sheetResult').classList.remove('hidden');
  } catch (err) {
    console.error(err);
    toast(err.message || '書き出しに失敗しました');
    $('#sheetProgress').classList.add('hidden');
    $('#sheetChoose').classList.remove('hidden');
  }
}

// Must run directly inside the tap handler so iOS allows the share sheet.
// Files only (no title/text), so iOS offers 画像を保存／ビデオを保存 and Instagram's ストーリーズ.
const canShareFiles = (f) => !!(f && navigator.canShare && navigator.canShare({ files: [f] }));
function shareFiles(fallback) {
  const f = S.export?.file;
  if (!f) return;
  if (canShareFiles(f)) {
    navigator.share({ files: [f] }).catch((e) => { if (e.name !== 'AbortError') fallback(); });
  } else fallback();
}
function shareNow() {
  shareFiles(() => { toast('共有できなかったので保存するね'); download(); });
}
// A web page can't write to Photos by itself; on iPhone/iPad the share sheet's
// 画像を保存／ビデオを保存 is the one-tap way into the camera roll.
function saveToPhotos() {
  if (canShareFiles(S.export?.file)) {
    toast(S.export.type === 'photo' ? '「画像を保存」をタップしてね' : '「ビデオを保存」をタップしてね');
    shareFiles(download);
  } else download();
}
function shareInsta() {
  if (canShareFiles(S.export?.file)) {
    toast('「Instagram」→「ストーリーズ」を選んでね');
    shareFiles(() => toast('共有できなかったよ。保存してからインスタで選んでね'));
  } else toast('スマホで開くとインスタに送れるよ');
}
function download() {
  const ex = S.export;
  if (!ex) return;
  const a = document.createElement('a');
  a.href = ex.url; a.download = ex.file.name;
  document.body.appendChild(a); a.click(); a.remove();
}

$$('[data-export]').forEach((b) => b.addEventListener('click', () => runExport(b.dataset.export)));
$('#doShare').onclick = shareNow;
$('#doDownload').onclick = saveToPhotos;
$('#doInsta').onclick = shareInsta;
$('#doAnother').onclick = () => { closeSheet(); goCamera(); };
$('#sheetClose').onclick = closeSheet;
$('#shareSheet').addEventListener('click', (e) => { if (e.target.id === 'shareSheet') closeSheet(); });

/* ================= wiring ================= */
function goCamera() {
  if (S.base?.video) S.base.video.pause();
  show('camera');
  startCamera();
}
$('#startBtn').onclick = () => { unlockAudio(); goCamera(); };
$('#uploadStartBtn').onclick = () => $('#fileInput').click();
$$('[data-action="upload"]').forEach((b) => (b.onclick = () => $('#fileInput').click()));
$('#fileInput').addEventListener('change', (e) => { loadFile(e.target.files[0]); e.target.value = ''; });
$('#shutterBtn').onclick = () => { unlockAudio(); shoot(); };
$('#flipBtn').onclick = () => { S.facing = S.facing === 'user' ? 'environment' : 'user'; startCamera(); };
$('#timerBtn').onclick = (e) => {
  S.timer = !S.timer;
  const b = e.currentTarget;
  b.classList.toggle('on', S.timer); b.setAttribute('aria-pressed', S.timer);
  $('span', b).textContent = S.timer ? 'タイマー3秒' : 'タイマーなし';
};
function syncVoiceBtn() {
  const b = $('#voiceBtn');
  b.classList.toggle('on', S.voiceOn);
  b.setAttribute('aria-pressed', S.voiceOn);
  $('span', b).textContent = S.voiceOn ? 'こえ あり' : 'こえ なし';
}
$('#voiceBtn').onclick = () => {
  unlockAudio();
  S.voiceOn = !S.voiceOn;
  localStorage.setItem('puri2k-voice', S.voiceOn ? 'on' : 'off');
  syncVoiceBtn();
  if (S.voiceOn) {
    const t0 = performance.now();
    (function tryPlay() {
      if (clipBuf.get(`${VOICE}/cheese`)) say('cheese');
      else if (performance.now() - t0 < 2500) setTimeout(tryPlay, 120);
    })();
  } else { try { playing?.stop(); } catch {} }
};
syncVoiceBtn();
$$('.mode-switch button').forEach((b) => b.addEventListener('click', () => {
  S.mode = b.dataset.mode;
  $$('.mode-switch button').forEach((x) => x.classList.toggle('on', x === b));
  $('#shutterBtn').classList.toggle('live', S.mode === 'live');
  $('#shutterBtn').setAttribute('aria-label', { photo: '撮影する', grid4: '4コマ撮影する', live: '3秒の動くプリを撮る' }[S.mode]);
}));
$('#retakeBtn').onclick = () => {
  if (S.history.length && !confirm('撮り直す？ このプリとデコは消えちゃうよ。')) return;
  goCamera();
};
$('#undoBtn').onclick = undo;
$('#redoBtn').onclick = redo;
$('#shareBtn').onclick = openSheet;

document.addEventListener('keydown', (e) => {
  if (!$('#editor').classList.contains('active') || e.target.matches('input, textarea')) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  if ((e.key === 'Backspace' || e.key === 'Delete') && S.selected) deleteSelected();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopCamera();
  else if ($('#camera').classList.contains('active')) startCamera();
});
new ResizeObserver(fitCanvas).observe($('#stage'));

// init
applyUI();
loadBrand().then(() => { dirty = true; buildFrameChips(); });
buildUwEffects();
buildUwWords();
buildCaptionChips();
buildFilterChips();
buildStickerPanels();
buildPens();
syncSize();
buildAllColorRows();
buildAnimRow();
buildFrameChips();
if (!window.MediaRecorder) $('[data-mode="live"]').classList.add('hidden');

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// Hook for automated testing in a browser without a camera.
window.__booth = { S, setBase, toStill, gridSheet, W, H };
