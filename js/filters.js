// WebGL filter renderer: crops any source (image, canvas, video) to the
// output aspect, optionally mirrors it, and applies a Y2K look + adjustments.

export const FILTERS = [
  { id: 0, name: 'ナチュラル' },
  { id: 9, name: '美肌' },
  { id: 10, name: '美白盛り' },
  { id: 5, name: 'ゆめかわ' },
  { id: 1, name: '平成デジカメ' },
  { id: 11, name: 'セピア' },
  { id: 12, name: 'モノクロ' },
  { id: 6, name: 'ガラケー' },
  { id: 2, name: 'サイバー' },
  { id: 7, name: 'ホロ' },
  { id: 3, name: 'クローム' },
  { id: 4, name: 'グリッチ' },
  { id: 8, name: 'ソーダ' },
];

// Filters whose look changes over time (animate in preview + video export).
export const ANIMATED_FILTERS = new Set([4, 7]);

export const DEFAULT_ADJUST = { bright: 0, contrast: 1, sat: 1, warmth: 0, grain: 0 };

const VERT = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main(){
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FRAG = `
precision mediump float;
varying vec2 v_uv;
uniform sampler2D u_tex;
uniform vec4 u_crop;
uniform float u_mirror;
uniform int u_mode;
uniform float u_bright, u_contrast, u_sat, u_warmth, u_grain, u_time;
uniform vec2 u_res;

vec2 srcUV(vec2 uv){
  uv = clamp(uv, 0.0, 1.0);
  if (u_mirror > 0.5) uv.x = 1.0 - uv.x;
  return u_crop.xy + uv * u_crop.zw;
}
vec3 tex(vec2 uv){ return texture2D(u_tex, srcUV(uv)).rgb; }
float luma(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
float rand(vec2 co){ return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 hue(float h){ return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }

void main(){
  vec2 uv = v_uv;
  vec3 c;

  if (u_mode == 6) { // webcam: chunky pixels
    vec2 px = vec2(7.0) / u_res;
    uv = (floor(uv / px) + 0.5) * px;
  }

  if (u_mode == 4) { // glitch: RGB split + band shifts
    float band = floor(uv.y * 22.0);
    float tick = floor(u_time * 6.0);
    float on = step(0.78, rand(vec2(band, tick)));
    float off = (rand(vec2(band * 1.7, tick + 3.0)) - 0.5) * 0.06 * on;
    vec2 o = vec2(0.007, 0.0);
    c.r = tex(uv + o + vec2(off, 0.0)).r;
    c.g = tex(uv + vec2(off, 0.0)).g;
    c.b = tex(uv - o + vec2(off, 0.0)).b;
  } else {
    c = tex(uv);
  }

  // Radius in UV units, so thumbnails and full-size renders look the same.
  vec2 px = vec2(1.0 / 1080.0, 1.0 / 1440.0);

  if (u_mode == 5 || u_mode == 9 || u_mode == 10) {
    // Edge-preserving (bilateral) smoothing: neighbours only count when their
    // colour is close, so skin evens out but eyes, brows, lips and hair stay crisp.
    vec3 c0 = c;
    vec3 sum = c0;
    float wsum = 1.0;
    for (int i = 0; i < 12; i++) {
      float a = float(i) * 0.5236;
      vec2 dir = vec2(cos(a), sin(a)) * px;
      for (int j = 1; j <= 3; j++) {
        vec3 sc = tex(uv + dir * (4.5 * float(j)));
        vec3 d = sc - c0;
        float w = exp(-dot(d, d) * 40.0) * (1.0 - float(j) * 0.15);
        sum += sc * w;
        wsum += w;
      }
    }
    vec3 smooth_ = sum / wsum;
    if (u_mode == 5) {
      // ゆめかわ: light smoothing; only bright areas glow (dark eyes/brows stay clean), pastel wash.
      c = mix(c0, smooth_, 0.5);
      vec3 glow = vec3(0.0);
      for (int i = 0; i < 12; i++) {
        float a = float(i) * 0.5236;
        glow += max(tex(uv + vec2(cos(a), sin(a)) * px * 22.0) - 0.6, 0.0);
      }
      glow = glow / 12.0 * smoothstep(0.35, 0.8, luma(c));
      c += glow * vec3(1.6, 1.25, 1.7);
      c = c * 0.93 + vec3(0.06, 0.04, 0.07);
      c = mix(c, vec3(1.0, 0.85, 0.97), 0.1);
    } else if (u_mode == 9) { // 美肌: smooth + a touch brighter and rosier, contrast kept
      c = mix(c0, smooth_, 0.8);
      c = c * 1.03 + 0.025;
      c *= vec3(1.02, 0.99, 1.0);
    } else { // 美白盛り: smooth, lifted whites, cool-pink, keeps dark features
      c = mix(c0, smooth_, 0.75);
      float L = luma(c);
      c += (1.0 - c) * 0.32 * smoothstep(0.15, 0.85, L);  // brighten mids/highs, not shadows
      c *= vec3(0.99, 0.98, 1.03);
      c = (c - 0.5) * 1.06 + 0.5;
    }
  }

  // user adjustments
  c += u_bright;
  c = (c - 0.5) * u_contrast + 0.5;
  float l = luma(c);
  c = mix(vec3(l), c, u_sat);
  c.r += u_warmth * 0.08;
  c.b -= u_warmth * 0.08;

  if (u_mode == 1) { // digicam: warm, punchy, on-camera flash falloff
    c = c * vec3(1.07, 1.0, 0.9) + vec3(0.03, 0.02, 0.0);
    c = (c - 0.5) * 1.1 + 0.5;
    float d = distance(v_uv, vec2(0.5, 0.56));
    c += 0.1 - d * 0.22;
  } else if (u_mode == 2) { // cyber duotone
    float L = luma(c);
    vec3 a = vec3(0.07, 0.04, 0.42), m = vec3(1.0, 0.25, 0.74), w = vec3(0.86, 1.0, 1.0);
    c = L < 0.5 ? mix(a, m, L * 2.0) : mix(m, w, (L - 0.5) * 2.0);
  } else if (u_mode == 3) { // liquid chrome
    float L = smoothstep(0.04, 0.96, luma(c));
    float sheen = 0.5 + 0.5 * sin(L * 7.0 + v_uv.y * 3.0);
    c = mix(vec3(0.16, 0.18, 0.25), vec3(0.96, 0.98, 1.0), L) + (sheen - 0.5) * 0.14;
  } else if (u_mode == 4) {
    c *= 0.9 + 0.1 * sin(v_uv.y * u_res.y * 1.1);
    c = mix(c, c * vec3(0.9, 1.04, 1.18), 0.5);
  } else if (u_mode == 6) {
    c = floor(c * 6.0) / 6.0;
    c *= vec3(0.93, 1.05, 0.95);
    c *= 0.88 + 0.12 * step(0.5, fract(v_uv.y * u_res.y / 7.0));
  } else if (u_mode == 7) { // holographic shimmer
    float L = luma(c);
    vec3 h = hue(fract(v_uv.x * 0.6 + v_uv.y * 0.4 + L * 0.8 + u_time * 0.08));
    c = mix(c, c * 0.6 + h * 0.55, 0.42);
  } else if (u_mode == 11) { // sepia memories
    float L = luma(c);
    c = vec3(L) * vec3(1.08, 0.93, 0.74) + vec3(0.04, 0.02, 0.0);
  } else if (u_mode == 12) { // high-contrast mono
    c = vec3(smoothstep(0.05, 0.95, luma(c)));
  } else if (u_mode == 8) { // soda blue mono
    float L = luma(c);
    c = mix(vec3(0.0, 0.17, 0.3), vec3(0.76, 1.0, 1.0), L);
  }

  if (u_mode == 1 || u_mode == 3 || u_mode == 6 || u_mode == 11) {
    float d = distance(v_uv, vec2(0.5));
    c *= 1.0 - smoothstep(0.45, 0.88, d) * 0.45;
  }

  float g = u_grain + (u_mode == 1 ? 0.06 : 0.0) + (u_mode == 6 ? 0.05 : 0.0);
  c += (rand(v_uv * u_res + fract(u_time)) - 0.5) * g;

  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

export class FilterRenderer {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1080;
    this.canvas.height = 1440;
    const gl = this.canvas.getContext('webgl', { preserveDrawingBuffer: true, premultipliedAlpha: false, antialias: false });
    this.gl = gl;
    this.lastSource = null;
    if (!gl) {
      this.ctx2d = this.canvas.getContext('2d');
      return;
    }
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    this.prog = prog;

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    this.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

    this.u = {};
    for (const n of ['u_tex', 'u_crop', 'u_mirror', 'u_mode', 'u_bright', 'u_contrast', 'u_sat', 'u_warmth', 'u_grain', 'u_time', 'u_res']) {
      this.u[n] = gl.getUniformLocation(prog, n);
    }
  }

  // Render `source` (sw x sh) into this.canvas at outW x outH. Returns the canvas.
  render(source, sw, sh, outW, outH, filter, adjust, mirror = false, time = 0, isVideo = false) {
    const cv = this.canvas;
    if (cv.width !== outW || cv.height !== outH) { cv.width = outW; cv.height = outH; }

    // center-crop to the output aspect
    const A = outW / outH, a = sw / sh;
    let cw = 1, ch = 1;
    if (a > A) cw = A / a; else ch = a / A;
    const crop = [(1 - cw) / 2, (1 - ch) / 2, cw, ch];

    const gl = this.gl;
    if (!gl) { // 2D fallback: crop + mirror, no filter
      const c = this.ctx2d;
      c.save();
      if (mirror) { c.translate(outW, 0); c.scale(-1, 1); }
      c.drawImage(source, crop[0] * sw, crop[1] * sh, cw * sw, ch * sh, 0, 0, outW, outH);
      c.restore();
      return cv;
    }

    gl.viewport(0, 0, outW, outH);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    if (isVideo || source !== this.lastSource) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
      this.lastSource = source;
    }
    const u = this.u;
    gl.uniform1i(u.u_tex, 0);
    gl.uniform4f(u.u_crop, crop[0], crop[1], crop[2], crop[3]);
    gl.uniform1f(u.u_mirror, mirror ? 1 : 0);
    gl.uniform1i(u.u_mode, filter);
    gl.uniform1f(u.u_bright, adjust.bright);
    gl.uniform1f(u.u_contrast, adjust.contrast);
    gl.uniform1f(u.u_sat, adjust.sat);
    gl.uniform1f(u.u_warmth, adjust.warmth);
    gl.uniform1f(u.u_grain, adjust.grain);
    gl.uniform1f(u.u_time, time);
    gl.uniform2f(u.u_res, outW, outH);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return cv;
  }
}
