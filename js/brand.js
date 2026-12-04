// YUKA STUDIO brand assets (stamps/brand/*.png), used as image stamps and in the ユカスタ frame.

export const BRAND = [
  { id: 'logo-yukastudio', label: 'YUKA STUDIO', size: 330, dark: true },
  { id: 'yu-icon', label: 'yu アイコン', size: 200 },
  { id: 'logo-studio-navy', label: 'yu STUDIO（ネイビー）', size: 420 },
  { id: 'logo-studio-cream', label: 'yu STUDIO（クリーム）', size: 420, dark: true },
  { id: 'yuka-avatar', label: 'ゆか', size: 240 },
  { id: 'dog-hearts', label: 'わんこ ハート', size: 240 },
  { id: 'dog-fire', label: 'わんこ メラメラ', size: 240 },
  { id: 'dog-peek', label: 'わんこ ひょっこり', size: 240 },
  { id: 'dog-wave', label: 'わんこ バイバイ', size: 240 },
  { id: 'word-arigato', label: 'ありがと', size: 230 },
  { id: 'word-otsukare', label: 'おつかれ', size: 230 },
  { id: 'word-ganbaro', label: 'がんばろ', size: 230 },
  { id: 'word-mokumoku', label: 'もくもく', size: 230 },
  { id: 'word-pomo', label: 'ポモ', size: 230 },
];

export const brandSrc = (id) => `stamps/brand/${id}.png`;

const cache = new Map();
// Returns the decoded image (or null while it is still loading).
export function brandImg(id) {
  let e = cache.get(id);
  if (!e) {
    const img = new Image();
    e = { img, ready: false, promise: null };
    e.promise = new Promise((res) => {
      img.onload = () => { e.ready = true; res(img); };
      img.onerror = () => res(null);
    });
    img.src = brandSrc(id);
    cache.set(id, e);
  }
  return e.ready ? e.img : null;
}
export function loadBrand() {
  return Promise.all(BRAND.map((b) => { brandImg(b.id); return cache.get(b.id).promise; }));
}

// Sticker size in design units: the longest side equals the stamp's `size`.
export function brandDims(id) {
  const b = BRAND.find((x) => x.id === id);
  const img = brandImg(id);
  const s = b?.size || 240;
  if (!img) return [s, s];
  const k = s / Math.max(img.naturalWidth, img.naturalHeight);
  return [img.naturalWidth * k, img.naturalHeight * k];
}
