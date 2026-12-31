// SkiRun — daily downhill drift game. Three.js, no build step.
import * as THREE from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const $ = (id) => document.getElementById(id);
window.__gameStarted = true; // three.js arrived; the page's watchdog checks this
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const fmt = (t) => { if (t == null || !isFinite(t)) return '-:--.---'; const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(3); };
const G = 9.81;

// ---------------------------------------------------------------- difficulty
const SYM = {
  green: '<svg width="30" height="30" viewBox="0 0 30 30"><circle cx="15" cy="15" r="12" fill="#25b350"/></svg>',
  blue: '<svg width="30" height="30" viewBox="0 0 30 30"><rect x="4" y="4" width="22" height="22" fill="#2f6fe4"/></svg>',
  red: '<svg width="30" height="30" viewBox="0 0 30 30"><rect x="4" y="4" width="22" height="22" rx="3" fill="#e23a2f"/></svg>',
  black: '<svg width="30" height="30" viewBox="0 0 30 30"><path d="M15 2 28 15 15 28 2 15z" fill="#111" stroke="#fff" stroke-width="1.5"/></svg>',
  dblack: '<svg width="34" height="30" viewBox="0 0 34 30"><path d="M9 4 17 15 9 26 1 15z M25 4 33 15 25 26 17 15z" fill="#111" stroke="#ffd23d" stroke-width="1.5"/></svg>',
};
// ten track designs; every day three of them are on (each layout is also new every day)
const DIFFS = {
  trk0: { name: 'Pine Circuit', tag: 'Hairpins + jumps', W: 6.2, len: 1630, kMin: 11, kMax: 13, rMin: 6, rMax: 10, wig: 8.5, grade: 0.12, ramps: 4, rocks: 0, gates: 0, pen: 0 },
  trk1: { name: 'Suncrest Ridge', tag: 'Big hills', W: 6.7, len: 1560, kMin: 9, kMax: 11, rMin: 6, rMax: 10, wig: 9, grade: 0.18, ramps: 3, rocks: 0, gates: 0, pen: 0 },
  trk2: { name: 'Gorge Bridge', tag: 'Jump park', W: 6.2, len: 1630, kMin: 10, kMax: 12, rMin: 6, rMax: 10, wig: 7.5, grade: 0.08, ramps: 7, rocks: 0, gates: 0, pen: 0 },
  trk3: { name: 'Cedar Slalom', tag: 'Endless S-bends', W: 6.2, len: 1540, kMin: 9, kMax: 10, rMin: 6, rMax: 10, wig: 10.5, grade: 0.10, ramps: 2, rocks: 0, gates: 0, pen: 0 },
  trk4: { name: 'Gondola Peak', tag: 'Steep + fast', W: 6.7, len: 1520, kMin: 9, kMax: 10, rMin: 6, rMax: 10, wig: 6.5, grade: 0.22, ramps: 2, rocks: 0, gates: 0, pen: 0 },
  trk5: { name: 'Alpine Chalets', tag: 'Tight corners', W: 6.2, len: 1620, kMin: 12, kMax: 13, rMin: 6, rMax: 10, wig: 5.5, grade: 0.10, ramps: 2, rocks: 0, gates: 0, pen: 0 },
  trk6: { name: 'Summit Station', tag: 'Hills + kickers', W: 6.2, len: 1560, kMin: 10, kMax: 11, rMin: 6, rMax: 10, wig: 7.5, grade: 0.17, ramps: 5, rocks: 0, gates: 0, pen: 0 },
  trk7: { name: 'Frozen Lake Run', tag: 'Narrow + twisty', W: 5.7, len: 1590, kMin: 11, kMax: 12, rMin: 6, rMax: 10, wig: 9.5, grade: 0.11, ramps: 3, rocks: 0, gates: 0, pen: 0 },
  trk8: { name: 'Glacier Cove', tag: 'Fast sweepers', W: 6.7, len: 1520, kMin: 8, kMax: 9, rMin: 6, rMax: 10, wig: 7.5, grade: 0.14, ramps: 3, rocks: 0, gates: 0, pen: 0 },
  trk9: { name: 'Icefall Loop', tag: 'A bit of everything', W: 6.2, len: 1590, kMin: 11, kMax: 12, rMin: 6, rMax: 10, wig: 8.5, grade: 0.16, ramps: 5, rocks: 0, gates: 0, pen: 0 },
};
const ALL_TRACKS = Object.keys(DIFFS);
const TRACKS = (() => { // today's track: one of the eight sites on the map, a different one every day
  const d = new Date(), day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
  const on = ALL_TRACKS.filter((k) => k !== 'trk0' && k !== 'trk9'); return [on[day % on.length]];
})();

// ---------------------------------------------------------------- storage
const store = {
  get(k, d) { try { const v = localStorage.getItem('skirun.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('skirun.' + k, JSON.stringify(v)); } catch {} },
};
const today = new Date();
const dayKey = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');

// ---------------------------------------------------------------- rng
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- renderer / scene
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
const PHONE = matchMedia('(pointer:coarse)').matches; // phones/tablets get a lighter scene so it runs smoothly
const PR_BASE = Math.min(devicePixelRatio, PHONE ? 1.0 : 1.25), PR_TOP = PR_BASE * Math.sqrt(3), PR_START = PR_BASE * 1.3; // three times the pixels of the plain picture
const WEAK = PHONE || (() => { try { const g = renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return /intel|mali|adreno|powervr|swiftshader|basic render/i.test(e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''); } catch { return false; } })();
let PR = clamp(store.get('pr', WEAK ? PR_START : PR_TOP), 0.7, PR_TOP); // small graphics chips start lower and climb if there is power to spare renderer.setPixelRatio(PR); THREE.Texture.DEFAULT_ANISOTROPY = 16;
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
document.body.prepend(renderer.domElement);
renderer.domElement.addEventListener('pointerdown', () => window.focus());

const scene = new THREE.Scene();
const SKY = new THREE.Color('#cfe0f3');
scene.background = SKY;
scene.fog = new THREE.Fog(SKY, 110, PHONE ? 300 : 420);
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 1500);
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

const hemi = new THREE.HemisphereLight('#e3efff', '#9fb4d0', 0.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff6e8', 2.6);
sun.castShadow = true;
sun.shadow.mapSize.setScalar((PHONE ? 512 : 1024) * (PR > PR_BASE ? 2 : 1));
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 200 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);
const SUNDIR = new THREE.Vector3(-0.6, 0.55, -0.55).normalize();

// photo sky (equirect) is loaded with the other assets; until then a plain blue
let skyDome = null;
async function loadSky() {
  try {
    const url = URL.createObjectURL(new Blob([await getBytes('assets/sky/sky.jpg')], { type: 'image/jpeg' }));
    const t = await new THREE.TextureLoader().loadAsync(url);
    t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
    scene.background = t;
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(t).texture; pm.dispose();
    scene.environmentIntensity = 0.45;
  } catch (e) { console.warn('sky', e); }
}

// ---------------------------------------------------------------- audio (procedural)
const audio = {
  ctx: null, on: store.get('sound', true), raw: {}, buf: {},
  init() {
    if (this.ctx) return; try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    const c = this.ctx, len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    let b = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = (b + 0.02 * w) / 1.02; d[i] = b * 3.5 + w * 0.15; }
    const mk = (type, f, q) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const gn = c.createGain(); gn.gain.value = 0; s.connect(fl).connect(gn).connect(this.master); s.start(); return gn; };
    this.master = c.createGain(); this.master.gain.value = this.on ? 0.7 : 0; this.master.connect(c.destination);
    this.musicG = c.createGain(); this.musicG.gain.value = this.musicOn ? 0.55 : 0; this.musicG.connect(this.master);
    this.wind = mk('lowpass', 500, 0.5); this.carve = mk('bandpass', 1800, 0.8); this.scrape = mk('highpass', 2500, 0.4);
    // recorded loops replace the synth carve / scrape once decoded
    for (const [n, raw] of Object.entries(this.raw)) {
      c.decodeAudioData(raw.slice().buffer).then((b) => {
        this.buf[n] = b;
        if (n === this.want && this.cur !== n) this.music(n);
        if (n === 'air') { // mountain wind and a far bird, always there behind everything (the file holds 24 s plus a bit of its own start)
          const src = c.createBufferSource(); src.buffer = b; src.loop = true; src.loopStart = 0.2; src.loopEnd = 24.2;
          this.airG = c.createGain(); this.airG.gain.value = 0; src.connect(this.airG).connect(this.master); src.start(0, 0.2); this.airLevel();
        }
        if (n === 'carve' || n === 'drift') {
          const src = c.createBufferSource(); src.buffer = b; src.loop = true; src.loopStart = 0.06; src.loopEnd = b.duration - 0.06;
          const g = c.createGain(); g.gain.value = 0; src.connect(g).connect(this.master); src.start();
          this[n + 'Loop'] = { src, g };
        }
      }).catch(() => {});
    }
  },
  set(speed, drift, active) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this.wind.gain.setTargetAtTime(active ? clamp(speed / 30, 0, 1) * 0.5 : 0.05, t, 0.1);
    const cv = active ? clamp(speed / 25, 0, 1) : 0, dr = active ? clamp(drift, 0, 1) * clamp(speed / 15, 0, 1) : 0;
    if (this.carveLoop) { this.carve.gain.setTargetAtTime(0, t, 0.1); this.carveLoop.g.gain.setTargetAtTime(cv * 0.55, t, 0.1); this.carveLoop.src.playbackRate.setTargetAtTime(0.75 + cv * 0.25 + (S.rpm || 0) * 0.35, t, 0.05); }
    else this.carve.gain.setTargetAtTime(cv * 0.12, t, 0.08);
    if (this.driftLoop) { this.scrape.gain.setTargetAtTime(dr * 0.08, t, 0.05); this.driftLoop.g.gain.setTargetAtTime(dr * 0.5, t, 0.06); this.driftLoop.src.playbackRate.setTargetAtTime(0.85 + dr * 0.3, t, 0.1); }
    else this.scrape.gain.setTargetAtTime(dr * 0.35, t, 0.05);
  },
  beep(f = 880, d = 0.12, type = 'sine', v = 0.25) {
    if (!this.ctx || !this.on) return; const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = f; g.gain.setValueAtTime(v, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + d);
    o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + d);
  },
  play(n, rate = 1, vol = 0.8) {
    if (!this.ctx || !this.on || !this.buf[n]) return false; const c = this.ctx, s = c.createBufferSource(), g = c.createGain();
    s.buffer = this.buf[n]; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g).connect(this.master); s.start(); return true;
  },
  thud() { if (!this.play('fall', 1, 0.9)) { this.beep(90, 0.35, 'triangle', 0.6); this.beep(60, 0.5, 'sine', 0.5); } },
  // background music: one original loop for the menu, one for the run; crossfades between them
  musicOn: store.get('music', true), want: null, cur: null, mSrc: null, mGain: null,
  LOOPS: { menu: 20.0, race: 30.967732426 },
  airLevel() { if (this.airG) this.airG.gain.setTargetAtTime(this.want === 'race' ? 0.3 : 0.55, this.ctx.currentTime, 0.6); },
  music(name) {
    this.want = name; this.airLevel();
    if (!this.ctx || this.cur === name) return;
    const c = this.ctx, t = c.currentTime;
    if (name && !this.buf[name]) return; // starts once decoded
    if (this.mSrc) { const old = this.mSrc; this.mGain.gain.setTargetAtTime(0, t, 0.3); setTimeout(() => { try { old.stop(); } catch {} }, 1600); this.mSrc = null; }
    this.cur = name; if (!name) return;
    const b = this.buf[name], d = b.getChannelData(0); let a0 = 0; for (let i = 0; i < Math.min(d.length, c.sampleRate * 0.3); i++) if (Math.abs(d[i]) > 0.002) { a0 = i / c.sampleRate; break; }
    const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = a0; s.loopEnd = Math.min(b.duration, a0 + this.LOOPS[name]);
    const g = c.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(name === 'race' ? 0.8 : 1, t, 0.5); s.connect(g).connect(this.musicG); s.start(0, a0);
    this.mSrc = s; this.mGain = g;
  },
  musicLevel(paused) { if (this.musicG) this.musicG.gain.setTargetAtTime(this.musicOn ? (paused ? 0.2 : 0.55) : 0, this.ctx.currentTime, 0.2); },
  toggleMusic() { this.musicOn = !this.musicOn; store.set('music', this.musicOn); this.musicLevel(!!S.paused); toast(this.musicOn ? 'Music on' : 'Music off', 'small'); },
  toggle() { this.on = !this.on; store.set('sound', this.on); if (this.master) this.master.gain.value = this.on ? 0.7 : 0; toast(this.on ? 'Sound on' : 'Sound off', 'small'); },
};

// ---------------------------------------------------------------- assets
const loadbar = $('loadbar').firstElementChild;
const manager = new THREE.LoadingManager();
// real download progress (bytes), shown under the bar: phones on mobile data need to see it moving
const DL = { got: 0, total: 3.3e6 };
function showDL(done) { const f = done ? 1 : Math.min(0.99, DL.got / DL.total), t = (DL.total / 1e6).toFixed(1); loadbar.style.transform = `scaleX(${f})`; loadbar.parentElement.setAttribute('aria-valuenow', Math.round(f * 100)); $('loadMb').textContent = `${(done ? DL.total / 1e6 : Math.min(DL.got, DL.total) / 1e6).toFixed(1)} / ${t} MB`; $('loadTxt').textContent = done ? 'Ready!' : 'Loading...'; }
async function getBytes(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  if (!r.body || !r.body.getReader) { const b = new Uint8Array(await r.arrayBuffer()); DL.got += b.length; showDL(); return b; }
  const rd = r.body.getReader(), chunks = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); n += value.length; DL.got += value.length; showDL(); }
  const out = new Uint8Array(n); let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; } return out;
}
const getText = async (url) => new TextDecoder().decode(await getBytes(url));
const getJSON = async (url) => JSON.parse(await getText(url));

async function parseMTL(url) {
  const txt = await getText(url); const mats = {}; let cur = null;
  for (const line of txt.split('\n')) {
    const p = line.trim().split(/\s+/);
    if (p[0] === 'newmtl') cur = p[1];
    else if (p[0] === 'Kd' && cur) mats[cur] = [+p[1], +p[2], +p[3]];
  }
  return mats;
}
const matCache = {};
function natMat(name, kd) {
  const key = name + kd.join();
  if (matCache[key]) return matCache[key];
  let col = new THREE.Color().setRGB(kd[0], kd[1], kd[2]);
  if (/snow/i.test(name)) col = new THREE.Color('#eef4ff');
  else col.multiplyScalar(1.5);
  return (matCache[key] = new THREE.MeshStandardMaterial({ color: col, roughness: .92, metalness: 0, flatShading: true }));
}
const objLoader = new OBJLoader(manager);
async function loadNature(name) {
  const [kd, obj] = await Promise.all([parseMTL('assets/nature/' + name + '.mtl.txt'), getText('assets/nature/' + name + '.obj.txt').then((t) => objLoader.parse(t))]);
  const parts = [];
  obj.traverse((o) => {
    if (!o.isMesh) return;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    const mats = ms.map((m) => natMat(m.name, kd[m.name] || [.5, .5, .5]));
    o.geometry.computeVertexNormals();
    parts.push({ geo: o.geometry, mat: Array.isArray(o.material) ? mats : mats[0] });
  });
  const box = new THREE.Box3(); for (const p of parts) { p.geo.computeBoundingBox(); box.union(p.geo.boundingBox); }
  return { name, parts, box };
}

const NAT = {};
async function loadChair() {
  try {
    const j = await getJSON('assets/lift/chair.json');
    const geo = (arr) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); g.computeVertexNormals(); return g; };
    CHAIR.seat = geo(j.seat); CHAIR.metal = geo(j.metal); CHAIR.model = true;
    playerChair.children[0].geometry = CHAIR.seat; playerChair.children[1].geometry = CHAIR.metal;
  } catch (e) { console.warn('chair', e); }
}
async function loadSfx() {
  for (const n of ['carve', 'drift', 'beep', 'fall', 'crowd']) { try { audio.raw[n] = await getBytes('assets/sfx/' + n + '.mp3'); } catch (e) { console.warn('sfx', n, e); } }
  for (const n of ['menu', 'race', 'air']) { try { audio.raw[n] = await getBytes('assets/music/' + n + '.mp3'); } catch (e) { console.warn('music', n, e); } }
}
// ---------------------------------------------------------------- outfit from the folder: ski mask + jacket, skinned to the rider's skeleton
const jacketMat = new THREE.MeshStandardMaterial({ color: '#1a1c22', roughness: .5, metalness: 0, side: THREE.DoubleSide });
jacketMat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;')); }; // normals already point outward
// average every vertex's bone weights with its neighbours' a few times, then keep the strongest four
function blendWeights(g, nb, times) {
  const n = g.attributes.position.count, ix = g.index.array, si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array;
  const used = [...new Set(si)], slot = new Int16Array(nb); used.forEach((b, k) => { slot[b] = k; }); const m = used.length;
  let W = new Float32Array(n * m), N = new Float32Array(n * m); const deg = new Float32Array(n);
  for (let i = 0; i < n * 4; i++) W[(i >> 2) * m + slot[si[i]]] += sw[i];
  for (const v of ix) deg[v] += 2;
  for (let t = 0; t < times; t++) {
    N.fill(0);
    for (let f = 0; f < ix.length; f += 3) { const a = ix[f] * m, b = ix[f + 1] * m, c = ix[f + 2] * m; for (let k = 0; k < m; k++) { const x = W[a + k], y = W[b + k], z = W[c + k]; N[a + k] += y + z; N[b + k] += x + z; N[c + k] += x + y; } }
    for (let i = 0; i < n; i++) for (let k = 0, o = i * m; k < m; k++, o++) N[o] = deg[i] ? 0.35 * W[o] + 0.65 * N[o] / deg[i] : W[o];
    [W, N] = [N, W];
  }
  for (let i = 0; i < n; i++) {
    const top = used.map((b, k) => [W[i * m + k], b]).sort((x, y) => y[0] - x[0]).slice(0, 4), tot = top.reduce((q, x) => q + x[0], 0) || 1;
    for (let k = 0; k < 4; k++) { si[i * 4 + k] = top[k] ? top[k][1] : 0; sw[i * 4 + k] = top[k] ? top[k][0] / tot : 0; }
  }
}
async function loadOutfit() {
  if (!SK.model || SK.fallback) return;
  try {
    let sm = null; SK.model.traverse((o) => { if (o.isSkinnedMesh && !sm) sm = o; }); if (!sm) return;
    const sk = sm.skeleton, idx = {}; sk.bones.forEach((b, i) => { idx[b.name] = i; });
    const bindW = sk.boneInverses.map((m) => m.clone().invert()); // every bone in the rest (A) pose, mesh space (cm)
    const P = (mats, n) => new THREE.Vector3().setFromMatrixPosition(mats[idx[n]]);
    const SEGS = [['hip', 'spine_01'], ['spine_01', 'spine_02'], ['spine_02', 'spine_03'], ['spine_03', 'neck'], ['neck', 'head'], ['head', 'head_end'],
      ...['l', 'r'].flatMap((q) => [['shoulder_' + q, 'upperarm_' + q], ['upperarm_' + q, 'lowerarm_' + q], ['lowerarm_' + q, 'hand_' + q], ['hand_' + q, 'middle_01_' + q], ['upperleg_' + q, 'lowerleg_' + q]])]
      .filter(([a, b]) => idx[a] != null && idx[b] != null);
    // each vertex follows its three nearest bone segments (closer = stronger)
    const skinFor = (geo, mats, allow, inflate = 0) => {
      const segs = SEGS.filter(([a]) => !allow || allow.includes(a)).map(([a, b]) => [idx[a], P(mats, a), P(mats, b)]);
      const pos = geo.attributes.position, n = pos.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
      const v = new THREE.Vector3(), t = new THREE.Vector3(), ab = new THREE.Vector3(), best = segs.map(() => [0, 0]);
      for (let i = 0; i < n; i++) {
        v.fromBufferAttribute(pos, i);
        segs.forEach(([bi, a, b], k) => { ab.subVectors(b, a); const u = clamp(t.subVectors(v, a).dot(ab) / ab.lengthSq(), 0, 1); best[k][0] = t.copy(a).addScaledVector(ab, u).distanceTo(v); best[k][1] = bi; });
        const top = best.slice().sort((x, y) => x[0] - y[0]).slice(0, 3); let tot = 0;
        if (inflate) { // push the cloth a little away from the bone it hugs, so the shirt underneath stays hidden
          const [, a, b] = segs.find((sg) => sg[0] === top[0][1]) || []; if (a) { ab.subVectors(b, a); const u = clamp(t.subVectors(v, a).dot(ab) / ab.lengthSq(), 0, 1); t.copy(a).addScaledVector(ab, u); const d = v.distanceTo(t); if (d > 0.5) { v.sub(t).multiplyScalar((d + inflate) / d).add(t); pos.setXYZ(i, v.x, v.y, v.z); } }
        }
        const w = top.map(([d]) => { const ww = 1 / Math.pow(Math.max(d, 1.5), 4); tot += ww; return ww; });
        top.forEach(([, bi], k) => { si[i * 4 + k] = bi; sw[i * 4 + k] = w[k] / tot; });
      }
      geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    };
    const attach = (geo, mat, inverses) => {
      const m = new THREE.SkinnedMesh(geo, mat); m.castShadow = true; m.frustumCulled = false; m.bindMode = sm.bindMode;
      m.position.copy(sm.position); m.quaternion.copy(sm.quaternion); m.scale.copy(sm.scale); sm.parent.add(m);
      m.bind(new THREE.Skeleton(sk.bones, inverses), sm.bindMatrix.clone()); return m;
    };
    SK.wear = { sm, idx, attach: (g, mat) => attach(g, mat, sk.boneInverses.map((m) => m.clone())) }; // for the boots
    const [mj, jj, texBytes] = await Promise.all([getJSON('assets/outfit/mask.json'), getJSON('assets/outfit/jacket2.json'), getBytes('assets/outfit/mask_col.jpg')]);
    // ski mask: knitted balaclava over head and neck (already sized for this head), puffed out a touch so no skin pokes through
    {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(mj.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(mj.nrm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(mj.uv, 2)); g.setIndex(mj.idx);
      // stretch it to this rider's head (hair and nose included) with a little room to spare
      const hp = sm.geometry.attributes.position, hb = new THREE.Box3(), tv = new THREE.Vector3();
      for (let i = 0; i < hp.count; i++) { if (hp.getY(i) > 158) hb.expandByPoint(tv.fromBufferAttribute(hp, i)); }
      g.computeBoundingBox(); const mb = g.boundingBox, pad = 1.1, mp = g.attributes.position;
      const fit = (v, a0, a1, b0, b1) => b0 + (v - a0) * (b1 - b0) / (a1 - a0);
      for (let i = 0; i < mp.count; i++) {
        mp.setXYZ(i, fit(mp.getX(i), mb.min.x, mb.max.x, hb.min.x - pad, hb.max.x + pad), fit(mp.getY(i), mb.min.y, mb.max.y, mb.min.y - 1, hb.max.y + pad), fit(mp.getZ(i), mb.min.z, mb.max.z, hb.min.z - pad, hb.max.z + pad));
      }
      // tuck the hair and the back of the head in, so nothing shows through a coloured mask (eyes, nose and mouth stay as they are)
      { const cx = (hb.min.x + hb.max.x) / 2, cz = (hb.min.z + hb.max.z) / 2, top = hb.max.y;
        for (let i = 0; i < hp.count; i++) { const x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i); if (y < top - 17) continue; if (y > top - 8.5 || z < cz + 4 || Math.abs(x - cx) > 5.2) hp.setXYZ(i, cx + (x - cx) * 0.86, y > top - 8.5 ? y - (y - top + 8.5) * 0.14 : y, cz + (z - cz) * 0.88); }
        hp.needsUpdate = true; }
      const tex = await new THREE.TextureLoader().loadAsync(URL.createObjectURL(new Blob([texBytes], { type: 'image/jpeg' }))); tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = false;
      skinFor(g, bindW, ['spine_03', 'neck', 'head']);
      SK.mask = attach(g, new THREE.MeshStandardMaterial({ map: tex, roughness: 1, side: THREE.DoubleSide }), sk.boneInverses.map((m) => m.clone()));
    }
    // jacket: modelled with arms straight out (T-pose). Swing a copy of the skeleton's arms up to match it, bind there.
    {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(jj.pos.map((v) => v * 0.1), 3)); g.setIndex(jj.idx); // mm -> cm
      const pos = g.attributes.position, slice = (x0) => { const c = new THREE.Vector3(); let n = 0; for (let i = 0; i < pos.count; i++) { const x = pos.getX(i); if (Math.abs(x - x0) < 2.5 && pos.getY(i) > 118) { c.x += x; c.y += pos.getY(i); c.z += pos.getZ(i); n++; } } return n ? c.divideScalar(n) : null; };
      const T = bindW.map((m) => m.clone()), tm = new THREE.Matrix4(), q = new THREE.Quaternion();
      const off = new THREE.Vector3(); let offN = 0;
      const spin = (root, pivot, from, to) => {
        q.setFromUnitVectors(from.normalize(), to.normalize());
        tm.makeTranslation(pivot.x, pivot.y, pivot.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z));
        sk.bones[idx[root]].traverse((b) => { if (b.isBone && idx[b.name] != null) T[idx[b.name]].premultiply(tm); });
      };
      for (const [q2, sg] of [['l', 1], ['r', -1]]) {
        const a = slice(sg * 30), b = slice(sg * 58); if (!a || !b) continue;
        const dir = b.clone().sub(a);
        const pu = P(T, 'upperarm_' + q2); spin('upperarm_' + q2, pu, P(T, 'lowerarm_' + q2).sub(pu), dir.clone());
        const pl = P(T, 'lowerarm_' + q2); spin('lowerarm_' + q2, pl, P(T, 'hand_' + q2).sub(pl), dir.clone());
        // where the arm bone passes x = +-30 vs where the sleeve centre is: the jacket sits a little low / back on this body
        const u0 = P(T, 'upperarm_' + q2), u1 = P(T, 'lowerarm_' + q2), f = (sg * 30 - u0.x) / (u1.x - u0.x);
        off.add(u0.lerp(u1, f).sub(a)); offN++;
      }
      if (offN) { off.divideScalar(offN); off.x = 0; g.translate(0, off.y, off.z); }
      if (!jj.solid) // the reduced scan is bumpy: relax it a few times (each point moves toward the average of its neighbours)
      { const nb = Array.from({ length: pos.count }, () => new Set()), ix = g.index.array;
        for (let i = 0; i < ix.length; i += 3) { const [a2, b2, c2] = [ix[i], ix[i + 1], ix[i + 2]]; nb[a2].add(b2).add(c2); nb[b2].add(a2).add(c2); nb[c2].add(a2).add(b2); }
        const arr = pos.array;
        for (let it = 0; it < 4; it++) { const src = arr.slice(); for (let i = 0; i < nb.length; i++) { if (!nb[i].size) continue; let x = 0, y = 0, z = 0; for (const j of nb[i]) { x += src[j * 3]; y += src[j * 3 + 1]; z += src[j * 3 + 2]; } const k = nb[i].size; arr[i * 3] = src[i * 3] * .4 + x / k * .6; arr[i * 3 + 1] = src[i * 3 + 1] * .4 + y / k * .6; arr[i * 3 + 2] = src[i * 3 + 2] * .4 + z / k * .6; } } }
      const allowJ = SEGS.map(([a]) => a).filter((n) => n !== 'head');
      if (jj.solid) { // closed jacket: a little roomier, and the bone weights are blended across the cloth so armpits fold instead of tearing
        for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) - 6 * (1 - THREE.MathUtils.smoothstep(Math.abs(pos.getX(i)), 15, 34)));
        g.computeVertexNormals(); const nn = g.attributes.normal; for (let i = 0; i < pos.count; i++) pos.setXYZ(i, pos.getX(i) + nn.getX(i) * 1.1, pos.getY(i) + nn.getY(i) * 1.1, pos.getZ(i) + nn.getZ(i) * 1.1);
        skinFor(g, T, allowJ); blendWeights(g, sk.bones.length, 10); g.computeVertexNormals();
      } else skinFor(g, T, allowJ, 2.4);
      if (!jj.solid) // the scan's triangles face random ways: orient every face away from the nearest bone, then smooth
      { const segs = SEGS.filter(([a]) => allowJ.includes(a)).map(([a, b]) => [P(T, a), P(T, b)]), ix = g.index.array, pa = pos.array, nr = new Float32Array(pa.length);
        const A = new THREE.Vector3(), B = new THREE.Vector3(), Cc = new THREE.Vector3(), fn = new THREE.Vector3(), c = new THREE.Vector3(), t = new THREE.Vector3(), ab = new THREE.Vector3(), best = new THREE.Vector3();
        for (let f = 0; f < ix.length; f += 3) {
          A.fromArray(pa, ix[f] * 3); B.fromArray(pa, ix[f + 1] * 3); Cc.fromArray(pa, ix[f + 2] * 3);
          fn.subVectors(B, A).cross(t.subVectors(Cc, A)); c.copy(A).add(B).add(Cc).divideScalar(3);
          let bd = 1e9; for (const [sa, sb] of segs) { ab.subVectors(sb, sa); const u = clamp(t.subVectors(c, sa).dot(ab) / ab.lengthSq(), 0, 1); t.copy(sa).addScaledVector(ab, u); const d = t.distanceToSquared(c); if (d < bd) { bd = d; best.copy(t); } }
          if (fn.dot(c.sub(best)) < 0) fn.negate();
          for (let k = 0; k < 3; k++) { const o = ix[f + k] * 3; nr[o] += fn.x; nr[o + 1] += fn.y; nr[o + 2] += fn.z; }
        }
        g.setAttribute('normal', new THREE.Float32BufferAttribute(nr, 3)); g.normalizeNormals(); }
      SK.jacket = attach(g, jacketMat, T.map((m) => m.clone().invert()));
      // tuck the rider's shirt and vest in under the jacket, so they can't poke through when he bends
      { const bp = sm.geometry.attributes.position, v = new THREE.Vector3(), t = new THREE.Vector3(), ab = new THREE.Vector3();
        const segs = [['hip', 'spine_01'], ['spine_01', 'spine_02'], ['spine_02', 'spine_03'], ['spine_03', 'neck'], ...['l', 'r'].flatMap((q) => [['shoulder_' + q, 'upperarm_' + q], ['upperarm_' + q, 'lowerarm_' + q], ['lowerarm_' + q, 'hand_' + q], ['upperleg_' + q, 'lowerleg_' + q]])]
          .filter(([a2, b2]) => idx[a2] != null && idx[b2] != null).map(([a2, b2]) => [a2, P(bindW, a2), P(bindW, b2)]);
        const under = new Uint8Array(bp.count); // parts of the body the closed jacket always covers
        for (let i = 0; i < bp.count; i++) {
          v.fromBufferAttribute(bp, i); if (v.y < 70 || v.y > 154) continue;
          let bd = 1e9, bu = 0, bn = ''; const best = new THREE.Vector3();
          for (const [n2, sa, sb] of segs) { ab.subVectors(sb, sa); const u = clamp(t.subVectors(v, sa).dot(ab) / ab.lengthSq(), 0, 1); t.copy(sa).addScaledVector(ab, u); const d = t.distanceTo(v); if (d < bd) { bd = d; bu = u; bn = n2; best.copy(t); } }
          if (bn.startsWith('lowerarm') && bu > 0.8) continue; // keep the wrists and hands
          const arm = /arm/.test(bn), collar = !arm && ((Math.abs(v.x) < 11 && v.y > 149) || (Math.abs(v.x) < 6 && v.y > 140 && v.z > 0)); // shirt and tie show in the neck opening
          if (jj.solid && v.y > 74 && !collar) under[i] = 1;
          if (jj.solid && collar) continue;
          v.sub(best).multiplyScalar(lerp(1, 0.5, clamp((v.y - 70) / 16, 0, 1))).add(best); // seat and thighs too, easing out toward the hem
          bp.setXYZ(i, v.x, v.y, v.z);
        }
        bp.needsUpdate = true; sm.geometry.computeBoundingSphere();
        if (jj.solid) { const ix = sm.geometry.index ? sm.geometry.index.array : Array.from({ length: bp.count }, (_, i) => i), keep = []; for (let f = 0; f < ix.length; f += 3) if (!(under[ix[f]] && under[ix[f + 1]] && under[ix[f + 2]])) keep.push(ix[f], ix[f + 1], ix[f + 2]); sm.geometry.setIndex(keep); } }
    }
  } catch (e) { console.warn('outfit', e); }
}
// start arch (checkered, with START on it) + the cabin by the start, from the folder
const PROPS = {};
async function loadProps() {
  try {
    const [aj, sj, tb] = await Promise.all([getJSON('assets/outfit/arch.json'), getJSON('assets/outfit/shack.json'), getBytes('assets/outfit/arch.jpg')]);
    const tex = await new THREE.TextureLoader().loadAsync(URL.createObjectURL(new Blob([tb], { type: 'image/jpeg' }))); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 16;
    const ag = new THREE.BufferGeometry(); ag.setAttribute('position', new THREE.Float32BufferAttribute(aj.pos, 3)); ag.setAttribute('uv', new THREE.Float32BufferAttribute(aj.uv, 2)); ag.setIndex(aj.idx); ag.computeVertexNormals();
    PROPS.arch = { geo: ag, mat: new THREE.MeshStandardMaterial({ map: tex, roughness: .5, metalness: .1 }) };
    PROPS.shack = sj.parts.map((pt) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pt.pos.map((v) => v * 0.01), 3)); g.setIndex(pt.idx); g.computeVertexNormals();
      return { geo: g, mat: new THREE.MeshStandardMaterial({ color: pt.color, roughness: /Metal/.test(pt.name) ? .45 : .85, metalness: /Metal/.test(pt.name) ? .5 : 0, flatShading: pt.name === 'Roof', transparent: pt.name === 'Transparent', opacity: pt.name === 'Transparent' ? .45 : 1 }) }; });
  } catch (e) { console.warn('props', e); }
}
function propMesh(geo, mat) { const m = new THREE.Mesh(geo, mat); m.userData.shared = true; m.castShadow = m.receiveShadow = true; return m; }
function buildProps() {
  const ty = Math.atan2(C.TX[0], C.TZ[0]);
  if (PROPS.arch) { // spans the whole road at the start/finish line
    const p = trackPt(0, 0), s = (C.FW * 2 + 1.6) / 16.6, g = new THREE.Group(); g.add(propMesh(PROPS.arch.geo, PROPS.arch.mat));
    g.scale.setScalar(s); g.position.set(p.x, C.H(p.x, p.z) - 0.1, p.z); g.rotation.y = ty + Math.PI / 2; world.add(g);
  }
  if (PROPS.shack) { // across the track from the lift, a little before the start
    let side = 1; { const a = trackPt(0, C.FW + 12), b = trackPt(0, -(C.FW + 12)); side = Math.hypot(a.x, a.z) > Math.hypot(b.x, b.z) ? 1 : -1; }
    const p = trackPt(-22, -side * (C.FW + 11)), g = new THREE.Group(); for (const pt of PROPS.shack) g.add(propMesh(pt.geo, pt.mat));
    g.scale.setScalar(0.62); let y = 1e9; for (const [dx, dz] of [[-4, -5], [4, -5], [-4, 6], [4, 6], [0, 0]]) y = Math.min(y, C.H(p.x + dx, p.z + dz));
    g.position.set(p.x, y - 0.2, p.z); g.rotation.y = ty + (side > 0 ? Math.PI / 2 : -Math.PI / 2); world.add(g);
  }
}
// boots are worn, not carried: the sole follows the foot bone, the shaft follows the shin, and the ankle blends between them
async function loadBoots() {
  try {
    if (!SK.wear) return;
    const j = await getJSON('assets/boots/boots.json'), { sm, idx, attach } = SK.wear;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .32, metalness: .05, side: THREE.DoubleSide });
    const smooth = THREE.MathUtils.smoothstep, LEG_X = 9.7, LEG_Z = -2.2; // middle of the calf, rest pose, cm
    SK.boots = {};
    for (const [side, q, sg] of [['left', 'l', 1], ['right', 'r', -1]]) {
      const d = j[side], g = new THREE.BufferGeometry(), c = new Float32Array(d.col.length);
      for (let i = 0; i < c.length; i++) c[i] = Math.pow(d.col[i], 2.2); // texture colours are sRGB
      g.setAttribute('position', new THREE.Float32BufferAttribute(d.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setIndex(d.idx);
      g.computeBoundingBox(); const bb = g.boundingBox; g.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, 0);
      g.scale(124, 117, 117); g.translate(sg * LEG_X, -0.5, 1.4); g.computeVertexNormals();
      const p = g.attributes.position, si = new Uint16Array(p.count * 4), sw = new Float32Array(p.count * 4);
      for (let i = 0; i < p.count; i++) { const w = smooth(p.getY(i), 9, 22); si[i * 4] = idx['foot_' + q]; si[i * 4 + 1] = idx['lowerleg_' + q]; sw[i * 4] = 1 - w; sw[i * 4 + 1] = w; }
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
      SK.boots[side] = attach(g, mat);
    }
    // trousers go into the boots: narrow them at the opening and drop the part of the leg and foot that is inside
    const G = sm.geometry, bp = G.attributes.position, inside = new Uint8Array(bp.count);
    for (let i = 0; i < bp.count; i++) {
      const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i); if (y > 54) continue;
      if (y < 30) inside[i] = 1;
      const k = 0.7 + 0.3 * smooth(y, 38, 54), cx = Math.sign(x) * LEG_X; bp.setXYZ(i, cx + (x - cx) * k, y, LEG_Z + (z - LEG_Z) * k);
    }
    bp.needsUpdate = true;
    const ix = G.index ? G.index.array : Array.from({ length: bp.count }, (_, i) => i), keep = [];
    for (let f = 0; f < ix.length; f += 3) if (!(inside[ix[f]] && inside[ix[f + 1]] && inside[ix[f + 2]])) keep.push(ix[f], ix[f + 1], ix[f + 2]);
    G.setIndex(keep);
  } catch (e) { console.warn('boots', e); }
}
// ---------------------------------------------------------------- real-looking nature: firs made of photographed branches, stone with snow on top
const _u8 = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0)).buffer;
const NOISE = `
float nh(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vn(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(nh(i),nh(i+vec3(1,0,0)),f.x),mix(nh(i+vec3(0,1,0)),nh(i+vec3(1,1,0)),f.x),f.y),mix(mix(nh(i+vec3(0,0,1)),nh(i+vec3(1,0,1)),f.x),mix(nh(i+vec3(0,1,1)),nh(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fb(vec3 p){ return vn(p)*.5+vn(p*2.03+7.)*.27+vn(p*4.1+3.)*.15+vn(p*8.3+5.)*.08; }
`;
const oneSide = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;')); };
async function loadFirs() {
  const tex = async (f) => { const t = await new THREE.TextureLoader().loadAsync(URL.createObjectURL(new Blob([await getBytes(f)], { type: 'image/webp' }))); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = PHONE ? 2 : 6; return t; };
  const [j, near, far] = await Promise.all([getJSON('assets/fir/firs.json'), tex('assets/fir/fir.webp'), tex('assets/fir/fir_far.webp')]);
  const leaf = (map, w, h) => {
    const m = new THREE.MeshStandardMaterial({ map, alphaTest: .42, side: THREE.DoubleSide, roughness: .95, metalness: 0, envMapIntensity: .7 });
    m.onBeforeCompile = (sh) => { oneSide(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { vec2 q = vMapUv * vec2(${w}., ${h}.), a = dFdx(q), b = dFdy(q); diffuseColor.a *= 1. + max(0., .5 * log2(max(dot(a, a), dot(b, b)))) * .3; } // far away the small needles stay full`); };
    return m;
  };
  const mat = leaf(near, 1024, 1024), farMat = leaf(far, 1536, 640);
  j.trees.forEach((lods, t) => {
    const gs = lods.map((d) => {
      const g = new THREE.BufferGeometry(), p = new Int16Array(_u8(d.p)), P = new Float32Array(p.length); for (let i = 0; i < p.length; i++) P[i] = p[i] / 32767 * j.scale;
      g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(new Int8Array(_u8(d.n)), (v) => v / 127), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(_u8(d.u)), 2, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(_u8(d.i)), 1)); return g;
    });
    const f = new THREE.BufferGeometry(), P = [], U = [], I = [], w = 3.24;
    for (let k = 0; k < 2; k++) { const c = Math.cos(k * Math.PI / 2) * w, s = Math.sin(k * Math.PI / 2) * w, b = k * 4; P.push(-c, -.3, -s, c, -.3, s, c, 10.5, s, -c, 10.5, -s); U.push(t / 4, 0, (t + 1) / 4, 0, (t + 1) / 4, 1, t / 4, 1); I.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    f.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); f.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); f.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? .92 : i % 3 === 0 ? .2 : .3), 3)); f.setIndex(I);
    NAT['Fir_' + (t + 1)] = { parts: [{ geo: gs[0], mat, lods: [gs[0], gs[1], f], mats: [mat, mat, farMat] }], box: new THREE.Box3(new THREE.Vector3(-w, 0, -w), new THREE.Vector3(w, 10.1, w)) };
  });
}
function makeRocks() {
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .96, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; varying vec3 vW;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vO = position; vW = normal;
      #ifdef USE_INSTANCING
        vW = mat3(instanceMatrix) * vW;
      #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; varying vec3 vW;' + NOISE).replace('#include <color_fragment>', `#include <color_fragment>
      float rk = fb(vO * 5.), crack = smoothstep(.0, .07, abs(vn(vO * vec3(3., 7., 3.) + rk * 2.) - .5));
      vec3 stone = mix(vec3(.10, .105, .115), vec3(.34, .335, .33), rk) * (.55 + .45 * crack);
      float sn = smoothstep(.42, .62, normalize(vW).y + (fb(vO * 4. + 9.) - .5) * .7);
      diffuseColor.rgb = mix(stone, vec3(.88, .92, .98), sn);`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 dx = dFdx(vViewPosition), dy = dFdy(vViewPosition); float hh = (rk + crack * .25) * (1. - sn) * .16; vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float dt = dot(dx, r1); normal = normalize(abs(dt) * normal - sign(dt) * (dFdx(hh) * r1 + dFdy(hh) * r2) * -1.); }`);
  };
  for (let k = 1; k <= 7; k++) {
    const r = mulberry(k * 77), cuts = Array.from({ length: 11 }, () => { const a = r() * 6.283, y = r() * 1.7 - .7, s = Math.sqrt(Math.max(0, 1 - y * y)); return [Math.cos(a) * s, y, Math.sin(a) * s, .62 + r() * .3]; }), sx = .8 + r() * .5, sy = .55 + r() * .4, ph = r() * 9;
    const lods = [PHONE ? 4 : 7, 3, 1].map((d) => {
      const g0 = new THREE.IcosahedronGeometry(1, d), p = g0.attributes.position;
      for (let i = 0; i < p.count; i++) { // a ball with flat faces cut off, like broken stone, and a little roughness
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i); let R = 1.05; for (const c of cuts) { const q = x * c[0] + y * c[1] + z * c[2]; if (q > .05) R = Math.min(R, c[3] / q); }
        R *= 1 + .035 * (Math.sin(x * 9 + ph) * Math.sin(y * 11 + ph * 2) + Math.sin(z * 13 + x * 5)); p.setXYZ(i, x * R * sx, y * R * sy, z * R);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', p); const m = mergeVertices(g, 1e-3); m.computeVertexNormals(); return m;
    });
    lods[0].computeBoundingBox(); NAT['Rock_Snow_' + k] = { parts: [{ geo: lods[0], mat, lods }], box: lods[0].boundingBox.clone() };
  }
}
async function loadAssets() {
  makeRocks();
  try { await loadFirs(); } catch (e) { console.warn('firs', e); }
}

// ---------------------------------------------------------------- skier character
const SK = { root: new THREE.Group(), body: new THREE.Group(), bones: {}, rest: {}, model: null, footY: 0 };
SK.root.add(SK.body);
scene.add(SK.root);
const goldMat = new THREE.MeshStandardMaterial({ color: '#ffcc33', emissive: '#8a5a00', emissiveIntensity: .8, roughness: .35, metalness: .35 });
// the coin from the folder (laurel-wreath relief): gold rim + both faces carry the relief as colour + normal map
const coinFaceMat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#7a5200', emissiveIntensity: .55, roughness: .35, metalness: .4 });
const COIN_G = new THREE.CylinderGeometry(0.5, 0.5, 0.09, 40).rotateX(Math.PI / 2);
const COIN_MATS = [goldMat, coinFaceMat, coinFaceMat];
const coinMesh = () => { const m = new THREE.Mesh(COIN_G, COIN_MATS); m.userData.shared = true; return m; };
async function loadCoin() {
  try {
    const ct = await new THREE.TextureLoader().loadAsync('assets/coin/coin.svg');
    ct.colorSpace = THREE.SRGBColorSpace; ct.anisotropy = 16; coinFaceMat.map = ct; coinFaceMat.color.set('#fff'); coinFaceMat.needsUpdate = true;
  } catch (e) { console.warn('coin', e); }
}
const poleMat = new THREE.MeshStandardMaterial({ color: '#222', roughness: .4, metalness: .6 });
// snowboard: the board model from the asset folder (shrunk to 1.55 m), procedural bindings
const boardMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .45, metalness: .1 });
const bindMat = new THREE.MeshStandardMaterial({ color: '#151515', roughness: .6 });
SK.board = new THREE.Group(); SK.body.add(SK.board);
SK.rider = new THREE.Group(); SK.body.add(SK.rider);
// ---- board, boots and bindings, all built here. Everything around the foot is shaped from one boot outline, so the parts fit each other.
const BOARD_TOP = 0.034, SOLE = 0.03, STANCE = 0.24, BIND_ANG = { l: 0.26, r: -0.1 }, FOOT = { x: .091, y: .1263, z: -.0414 }; // FOOT: the ankle joint, measured in the boot
const smooth01 = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
// collects curved sheets into one coloured mesh; `mir` mirrors left into right
class Sheets {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; }
  add(rows, cols, at, col, { wrap = false, flip = false } = {}) {
    const base = this.p.length / 3, m = wrap ? cols : cols + 1, P = [], N = new Float32Array((rows + 1) * m * 3), K = new THREE.Color();
    for (let r = 0; r <= rows; r++) for (let c = 0; c < m; c++) { P.push(...at(r / rows, c / cols, r, c)); K.set(typeof col === 'function' ? col(r / rows, c / cols, r, c) : col); this.c.push(K.r, K.g, K.b); }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const a = r * m + c, b = r * m + (c + 1) % m, d = a + m, e = b + m; for (const t of [[a, b, e], [a, e, d]]) { if (flip) t.reverse(); const [q, u, v] = t.map((k) => k * 3), ax = P[u] - P[q], ay = P[u + 1] - P[q + 1], az = P[u + 2] - P[q + 2], bx = P[v] - P[q], by = P[v + 1] - P[q + 1], bz = P[v + 2] - P[q + 2], nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; for (const k of [q, u, v]) { N[k] += nx; N[k + 1] += ny; N[k + 2] += nz; } this.i.push(...t.map((k) => k + base)); } }
    for (let k = 0; k < N.length; k += 3) { const l = Math.hypot(N[k], N[k + 1], N[k + 2]) || 1; N[k] /= l; N[k + 1] /= l; N[k + 2] /= l; }
    this.p.push(...P); for (const v of N) this.n.push(v); return this;
  }
  // a tube through points
  tube(pts, r, col, seg = 5) { const V = pts.map((p) => new THREE.Vector3(...p)), t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(); return this.add(V.length - 1, seg, (u, v, i) => { t.subVectors(V[Math.min(i + 1, V.length - 1)], V[Math.max(i - 1, 0)]).normalize(); a.set(0, 1, .3).cross(t).normalize(); b.crossVectors(t, a); const q = v * 6.2832; return [0, 1, 2].map((k) => V[i].getComponent(k) + (a.getComponent(k) * Math.cos(q) + b.getComponent(k) * Math.sin(q)) * r); }, col, { wrap: true }); }
  geometry(mir = false) {
    const g = new THREE.BufferGeometry(), f = (a) => { const o = Float32Array.from(a); if (mir) for (let k = 0; k < o.length; k += 3) o[k] = -o[k]; return new THREE.BufferAttribute(o, 3); };
    g.setAttribute('position', f(this.p)); g.setAttribute('normal', f(this.n)); g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(this.c), 3));
    const ix = this.i.slice(); if (mir) for (let k = 0; k < ix.length; k += 3) [ix[k], ix[k + 1]] = [ix[k + 1], ix[k]]; g.setIndex(ix); return g;
  }
}
// the left boot, cut into level slices: height, heel, toe, half width
const BOOT = [[0, -.148, .172, .050], [.012, -.156, .184, .0565], [.036, -.156, .186, .057], [.06, -.152, .181, .0555], [.085, -.149, .168, .0535], [.105, -.147, .148, .052], [.125, -.144, .120, .0505], [.145, -.141, .092, .050], [.165, -.138, .071, .050], [.19, -.135, .055, .0515], [.22, -.132, .048, .0555], [.26, -.127, .049, .060], [.30, -.120, .054, .063], [.35, -.110, .064, .066]], BOOT_X = .083;
function bootSlice(y) {
  y = clamp(y, 0, .35); let k = 0; while (k < BOOT.length - 2 && y > BOOT[k + 1][0]) k++; const A = BOOT[Math.max(0, k - 1)], B = BOOT[k], C2 = BOOT[k + 1], D = BOOT[Math.min(BOOT.length - 1, k + 2)], h = C2[0] - B[0], t = (y - B[0]) / h, o = [];
  for (let q = 1; q < 4; q++) { const m1 = (C2[q] - A[q]) / (C2[0] - A[0] || h) * h, m2 = (D[q] - B[q]) / (D[0] - B[0] || h) * h, t2 = t * t, t3 = t2 * t; o.push((2 * t3 - 3 * t2 + 1) * B[q] + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * C2[q] + (t3 - t2) * m2); } return o;
}
const bootTaper = (y, z) => 1 - .2 * (1 - smooth01(-.13, .05, z)) * (1 - smooth01(.09, .17, y)), BOOT_E = .8;
function bootAt(a, y, off = 0) { // a: 0 at the toe, half a turn at the heel
  const [zb, zf, w] = bootSlice(y), c = Math.cos(a), s = Math.sin(a), z = (zb + zf) / 2 + ((zf - zb) / 2 + off) * Math.sign(c) * Math.abs(c) ** BOOT_E; return [BOOT_X + (w * bootTaper(y, z) + off) * Math.sign(s) * Math.abs(s) ** BOOT_E, y, z];
}
function inBoot(x, y, z) { if (y < 0 || y > .35) return false; const [zb, zf, w] = bootSlice(y), c = Math.abs((z - (zb + zf) / 2) / ((zf - zb) / 2)); if (c >= 1) return false; const co = c ** (1 / BOOT_E); return Math.abs(x - BOOT_X) < w * bootTaper(y, z) * Math.sqrt(1 - co * co) ** BOOT_E; }
function buildBoot() {
  const B = new Sheets(), T = 6.28319, front = (v) => Math.abs(v > .5 ? v - 1 : v) * T, COL = { body: '#20252e', panel: '#39424f', cap: '#12151b', tongue: '#aebccb', sole: '#eef2f6', grip: '#161a20', line: '#2f86ff', cuff: '#0d1015' };
  B.add(1, 36, (u, v) => bootAt(v * T, .001, -.0005 - (1 - u) * .04), COL.grip, { wrap: true }); // tread
  B.add(5, 36, (u, v) => bootAt(v * T, u * .036, u > .5 && u < .95 ? .0025 : .001), (u) => u < .3 ? COL.grip : COL.sole, { wrap: true });
  B.add(1, 36, (u, v) => bootAt(v * T, .036, .001 - u * .006), COL.sole, { wrap: true });
  B.add(34, 48, (u, v) => { const a = v * T, y = .034 + u * .314, f = front(v), tong = y > .1 ? .004 * (1 - smooth01(.4, .62, f)) : 0, seam = Math.abs(y - .2) < .006 ? -.002 : 0, p = bootAt(a, y, tong + seam); p[1] += u * u * .016 * Math.cos(a); return p; }, (u, v) => {
    const y = .034 + u * .314, f = front(v), p = bootAt(v * T, y); if (y > .102 && f < .5 + .1 * u) return COL.tongue; if (y > .325) return COL.cuff; if (y > .1 && f < .66 + .1 * u) return COL.cap;
    if (y < .085 && p[2] > .105) return COL.cap; if (y < .1 && p[2] < -.09) return COL.cap; if (y > .215 && y < .236 || y > .30 && y < .312) return COL.line; if (y > .236 && f > 1.1 && f < 2.3) return COL.panel; if (y < .16 && p[2] > -.075 && p[2] < .06 + .1 * (.16 - y)) return COL.panel; return COL.body; }, { wrap: true });
  B.add(3, 36, (u, v) => { const a = v * T, p = bootAt(a, .348 - Math.max(0, u - .34) * .09, [0, -.003, -.011, -.013][Math.round(u * 3)]); p[1] += .016 * Math.cos(a) + (u > .2 && u < .5 ? .004 : 0); return p; }, COL.cuff, { wrap: true }); // padded rim, turning into the boot
  for (let k = 0; k < 7; k++) { const y0 = .162 + k * .024, L = []; for (let q = 0; q <= 8; q++) { const s = q / 4 - 1, a = s * .56, y = y0 + (k % 2 ? 1 : -1) * s * .008; const p = bootAt(a, y, .006); p[1] += ((y - .034) / .314) ** 2 * .016; L.push(p); } B.tube(L, .0026, '#f4f7fa', 4); }
  return B;
}
function buildBinding() {
  const B = new Sheets(), T = 6.28319, DARK = '#15181e', MID = '#2c323c', ACC = '#2f86ff', lim = (p) => { p[2] = Math.min(p[2], .15); return p; };
  B.add(3, 40, (u, v, r) => { const p = lim(bootAt(v * T, 0, [.004, .010, .010, -.012][r])); p[1] = [-SOLE, -.018, -.002, -.0015][r]; return p; }, (u) => u < .3 ? DARK : MID, { wrap: true }); // base plate, a little wider than the sole
  const wall = (a0, a1, y0, y1, off, th, n, m, col) => { // a curved wall round the boot, with thickness
    const at = (u, v, o) => { const a = a0 + (a1 - a0) * u, lo = y0(u), hi = y1(u), y = lo + (hi - lo) * v, p = lim(bootAt(a, Math.max(0, y), o)); p[1] = y; return p; };
    B.add(n, m, (u, v) => at(u, v, off + th), col); B.add(n, m, (u, v) => at(u, v, off), DARK, { flip: true }); B.add(n, 1, (u, v) => at(u, 1, off + th * (1 - v)), col); B.add(1, m, (v, u) => at(0, u, off + th * v), col); B.add(1, m, (v, u) => at(1, u, off + th * (1 - v)), col); };
  wall(1.12, T - 1.12, () => -.012, (u) => { const r = Math.sin(u * Math.PI); return .016 + .062 * smooth01(.35, .95, r); }, .003, .007, 40, 3, MID); // heel cup
  wall(Math.PI - 1.12, Math.PI + 1.12, () => .05, (u) => .282 - .085 * Math.abs(u * 2 - 1) ** 2.6, .0045, .008, 22, 12, (u, v) => { const s = Math.abs(u * 2 - 1); return v > .16 && v < .86 && s < .5 && s > .3 ? ACC : v > .2 && v < .8 && s < .3 ? '#0b0d11' : MID; }); // high back
  // a strap wraps the boot: from a point inside it, go out until the surface is reached
  const strap = (z0, y0, dy, dz, wide, phi, col, pad) => {
    const l = Math.hypot(dy, dz); dy /= l; dz /= l; const at = (f, b, o) => { const x = Math.sin(f), k = Math.cos(f), oy = y0 - dz * b, oz = z0 + dy * b; let r = .01; while (r < .24 && inBoot(BOOT_X + x * r, oy + dy * k * r, oz + dz * k * r)) r += .0015; r = Math.max(r, .02) + o; return [BOOT_X + x * r, oy + dy * k * r, oz + dz * k * r]; };
    const sm = (f, b, o) => { const q = [0, 0, 0]; for (const e of [-.09, 0, .09]) { const p = at(f + e, b, o); for (let k = 0; k < 3; k++) q[k] += p[k] / 3; } return q; }, prof = [[-.5, .001], [-.47, .007], [-.2, .0095], [.2, .0095], [.47, .007], [.5, .001]];
    B.add(30, 5, (u, v, i, j) => sm((u * 2 - 1) * phi, prof[j][0] * wide * (1 - .35 * smooth01(.45, 1, Math.abs(u * 2 - 1))), prof[j][1]), (u, v, i, j) => { const s = Math.abs(u * 2 - 1); return s < pad ? (j > 0 && j < 5 && s < pad - .12 ? col : DARK) : MID; }, { flip: true });
    const c = sm(phi * .66, 0, .012), n = [Math.sin(phi * .66), dy * Math.cos(phi * .66), dz * Math.cos(phi * .66)]; // buckle on the outer side
    const t = [Math.cos(phi * .66), -dy * Math.sin(phi * .66), -dz * Math.sin(phi * .66)], b = [0, -dz, dy], cr = [[-1, -1], [1, -1], [1, 1], [-1, 1]], box = (e, h) => cr.map(([i, j]) => [0, 1, 2].map((k) => c[k] + t[k] * i * .017 * e + b[k] * j * wide * .33 * e + n[k] * h)), lo = box(1, -.008), hi = box(.8, .006);
    B.add(1, 4, (u, v, r, q) => (r ? hi : lo)[q % 4], '#cfd8e2', { flip: true }); B.add(1, 1, (u, v, r, q) => hi[r ? 3 - q : q], '#cfd8e2', { flip: true });
  };
  strap(.0, .05, .66, .75, .05, 1.75, ACC, .62); strap(.092, .035, .78, .63, .034, 1.7, ACC, .6);
  return B;
}
const gearMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .08, side: THREE.DoubleSide });
function makeBindings(parent) {
  const B = buildBinding();
  for (const side of ['l', 'r']) { // boot space -> board space: the toe points across the board
    const k = side === 'l' ? 1 : -1, m = new THREE.Mesh(B.geometry(k < 0), gearMat), g = new THREE.Group(), M = new THREE.Matrix4().set(0, 0, -1, ANKLE_BACK + FOOT.z, 0, 1, 0, BOARD_TOP + SOLE, 1, 0, 0, -k * FOOT.x, 0, 0, 0, 1);
    m.geometry.applyMatrix4(M); m.castShadow = true; g.add(m); g.position.z = k * STANCE; g.rotation.y = BIND_ANG[side]; parent.add(g);
  }
}
// the racer's own feet are replaced by snowboard boots: they join the body mesh and bend at the ankle with it
function wearBoots(geo, names) {
  const pos = geo.attributes.position, ix = geo.index.array, keep = [], n0 = pos.count; for (let k = 0; k < ix.length; k += 3) if ((pos.getY(ix[k]) + pos.getY(ix[k + 1]) + pos.getY(ix[k + 2])) / 3 > .27) keep.push(ix[k], ix[k + 1], ix[k + 2]);
  const nor = geo.attributes.normal; for (let i = 0; i < n0; i++) { const y = pos.getY(i); if (y < .43) { // the lower leg becomes one smooth sleeve that runs over the foot
    const k = 1 - smooth01(.36, .43, y), cx = Math.sign(pos.getX(i)) * .0905, cz = -.041 + .07 * clamp((y - .126) / .388, 0, 1), dx = pos.getX(i) - cx, dz = pos.getZ(i) - cz, r = Math.hypot(dx, dz) || 1, R = .058 + .03 * smooth01(.3, .43, y);
    pos.setX(i, lerp(pos.getX(i), cx + dx / r * R, k)); pos.setZ(i, lerp(pos.getZ(i), cz + dz / r * R, k)); nor.setXYZ(i, lerp(nor.getX(i), dx / r, k), nor.getY(i) * (1 - k), lerp(nor.getZ(i), dz / r, k)); } }
  const B = buildBoot(), sides = [['l', B.geometry(false)], ['r', B.geometry(true)]], n = sides[0][1].attributes.position.count, N = n0 + n * 2, grow = (a) => { const o = new a.array.constructor(N * a.itemSize); o.set(a.array); return new THREE.BufferAttribute(o, a.itemSize, a.normalized); };
  for (const k of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) geo.setAttribute(k, grow(geo.attributes[k])); const bc = new THREE.BufferAttribute(new Float32Array(N * 4), 4), A = geo.attributes;
  sides.forEach(([side, g], s) => { const o = n0 + s * n, f = names.indexOf('foot_' + side), q = names.indexOf('lowerleg_' + side), P = g.attributes.position, G = g.attributes.normal, K = g.attributes.color;
    for (let i = 0; i < n; i++) { const y = P.getY(i), w = Math.round(255 * smooth01(.15, .235, y)); { const cx = (s ? -1 : 1) * BOOT_X, q = 1 - .34 * smooth01(.14, .25, y); A.position.setXYZ(o + i, cx + (P.getX(i) - cx) * q, y, -.03 + (P.getZ(i) + .03) * q); } A.normal.setXYZ(o + i, G.getX(i), G.getY(i), G.getZ(i)); A.skinIndex.array.set([f, q, 0, 0], (o + i) * 4); A.skinWeight.array.set([255 - w, w, 0, 0], (o + i) * 4); bc.setXYZW(o + i, K.getX(i), K.getY(i), K.getZ(i), 1); }
    for (const i of g.index.array) keep.push(o + i); });
  for (let i = 0; i < n0; i++) if (pos.getY(i) < .395) bc.setXYZW(i, .1, .1, .1, 1);
  geo.setAttribute('bc', bc); geo.setIndex(keep);
}
const bootShade = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 bc; varying vec4 vBc;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvBc = bc;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vBc;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vBc.rgb, step(.5, vBc.a));'); };
// snowboard: a sidecut outline with the nose and tail turned up, steel edge, graphic on both faces
function buildBoard() {
  const L = .775, K = .5, half = (z) => { const a = Math.abs(z); return a < .56 ? .124 + .025 * (a / .56) ** 2 : .149 * Math.max(0, 1 - ((a - .56) / (L - .56)) ** 2.5) ** (1 / 2.1); }, rise = (z) => { const a = Math.max(0, Math.abs(z) - K) / (L - K); return .088 * a ** 1.9; }, TH = .019, R = 64, zOf = (u) => { const s = u * 2 - 1; return L * Math.sin(s * Math.PI / 2 * .999) * (1 - .22 * (1 - s * s)) ; };
  const B = new Sheets(), U = [], uv = (rows, m, f) => { for (let r = 0; r <= rows; r++) for (let c = 0; c < m; c++) U.push(...f(r, c)); }, at = (z, s, y, inset) => [Math.sign(s) * Math.abs(s) * Math.max(0, half(z) - inset), rise(z) + y, z], uvAt = (p) => [(p[0] + .16) / .32, 1 - (p[2] + L) / (2 * L)];
  const face = (y, inset, flip, col, n = 8) => { B.add(R, n, (u, v) => at(zOf(u), v * 2 - 1, y, inset), col, { flip }); uv(R, n + 1, (r, c) => uvAt(at(zOf(r / R), c / n * 2 - 1, y, inset))); };
  face(BOARD_TOP, .004, true, '#ffffff'); face(BOARD_TOP - TH, .002, false, '#ffffff');
  for (const s of [1, -1]) for (const [y0, i0, y1, i1, col] of [[0, .004, -.003, .0005, '#ffffff'], [-.003, .0005, -.0145, 0, '#1b2029'], [-.0145, 0, -TH, .002, '#c3ccd6']]) { // bevel, side wall, steel edge
    B.add(R, 1, (u, v) => at(zOf(u), s, BOARD_TOP + (v ? y1 : y0), v ? i1 : i0), col, { flip: s > 0 }); uv(R, 2, (r, c) => uvAt(at(zOf(r / R), s, 0, .004))); }
  const g = B.geometry(); g.setAttribute('uv1', new THREE.BufferAttribute(Float32Array.from(U), 2)); g.setAttribute('uv', g.attributes.uv1); return g;
}
let BOARD_MODEL = null;
async function loadBoard() {
  boardMat.vertexColors = true; boardMat.side = THREE.DoubleSide; boardMat.map = artTex('plain'); const m = new THREE.Mesh(buildBoard(), boardMat); m.castShadow = true;
  BOARD_MODEL = new THREE.Group(); BOARD_MODEL.add(m); SK.board.add(BOARD_MODEL); makeBindings(SK.board);
}
function makePole() {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 1.2, 6), poleMat); shaft.position.y = -0.6; g.add(shaft);
  const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.01, 10), poleMat); basket.position.y = -1.08; g.add(basket);
  g.traverse((o) => o.castShadow = true); return g;
}

// fallback low-poly skier if the FBX can't load
// ---- the rider: an original character built entirely in code (no model files)
// A loft is a tube through a few key rings [t, x, y, z, ru, rv]; chain = [[bone, tStart], ...] gives soft skinning along it.
const RIDER = { list: [], idx: {} };
function loft(keys, chain, o = {}) {
  const n = o.n || 26, m = o.m || 22, a0 = o.a0 ?? 0, a1 = o.a1 ?? Math.PI * 2, open = o.a0 != null, k0 = o.t0 ?? keys[0][0], k1 = o.t1 ?? keys[keys.length - 1][0];
  const at = (t, c) => { let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++; const p = keys[Math.max(0, i - 1)], a = keys[i], b = keys[i + 1], q = keys[Math.min(keys.length - 1, i + 2)], h = b[0] - a[0], f = clamp((t - a[0]) / h, 0, 1);
    const ma = i ? (b[c] - p[c]) / (b[0] - p[0]) * h : b[c] - a[c], mb = i < keys.length - 2 ? (q[c] - a[c]) / (q[0] - a[0]) * h : b[c] - a[c], f2 = f * f, f3 = f2 * f;
    return (2 * f3 - 3 * f2 + 1) * a[c] + (f3 - 2 * f2 + f) * ma + (-2 * f3 + 3 * f2) * b[c] + (f3 - f2) * mb; };
  const P0 = keys[0], P1 = keys[keys.length - 1], dir = new THREE.Vector3(P1[1] - P0[1], P1[2] - P0[2], P1[3] - P0[3]).normalize();
  const u = o.u || new THREE.Vector3(1, 0, 0), v = o.v || new THREE.Vector3(0, 0, 1), flip = new THREE.Vector3().crossVectors(u, v).dot(dir) < 0;
  const pos = [], si = [], sw = [], uv = [], ix = [], cols = open ? m + 1 : m, bl = o.blend || 0.06;
  const push = (x, y, z, t, uu) => {
    pos.push(x, y, z); uv.push(uu, (t - k0) / (k1 - k0));
    let i = 0; while (i < chain.length - 1 && t > chain[i + 1][1]) i++;
    let a = i, b = i, w = 0; // weight of b
    if (i < chain.length - 1 && chain[i + 1][1] - t < bl) { b = i + 1; w = THREE.MathUtils.smoothstep(t, chain[i + 1][1] - bl, chain[i + 1][1] + bl); }
    else if (i > 0 && t - chain[i][1] < bl) { b = i - 1; w = 1 - THREE.MathUtils.smoothstep(t, chain[i][1] - bl, chain[i][1] + bl); }
    si.push(RIDER.idx[chain[a][0]], RIDER.idx[chain[b][0]], 0, 0); sw.push(1 - w, w, 0, 0);
  };
  for (let r = 0; r <= n; r++) {
    const t = lerp(k0, k1, r / n), c = [1, 2, 3, 4, 5].map((i) => at(t, i)), g = o.grow || 0;
    for (let j = 0; j < cols; j++) {
      const a = lerp(a0, a1, j / m), fold = 1 + (o.fold || 0) * Math.sin(t * (o.ff || 60) + Math.sin(a * 2) * 1.6), ca = Math.cos(a) * (c[3] * fold + g), sa = Math.sin(a) * (c[4] * fold + g);
      push(c[0] + u.x * ca + v.x * sa, c[1] + u.y * ca + v.y * sa, c[2] + u.z * ca + v.z * sa, t, j / m);
    }
  }
  const tri = (a, b, c) => flip ? ix.push(a, c, b) : ix.push(a, b, c);
  for (let r = 0; r < n; r++) for (let j = 0; j < m; j++) { const q = (j + 1) % cols, a = r * cols + j, b = r * cols + q, c = a + cols, d = b + cols; tri(a, b, c); tri(b, d, c); }
  if (!open) for (const end of [0, 1]) { // closed ends
    const t = end ? k1 : k0, id = pos.length / 3; push(at(t, 1), at(t, 2), at(t, 3), t, 0.5);
    for (let j = 0; j < m; j++) { const a = end * n * cols + j, b = end * n * cols + (j + 1) % m; end ? tri(id, a, b) : tri(id, b, a); }
  }
  const G = new THREE.BufferGeometry();
  G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  G.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); G.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  G.setIndex(ix); G.computeVertexNormals(); return G;
}
function peakLogo() { // the mountain badge on the back of the jacket
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  const poly = (f, ...p) => { x.fillStyle = f; x.beginPath(); p.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.fill(); };
  poly('#2f7bff', [14, 200], [100, 46], [186, 200]); poly('#79b4ff', [112, 200], [172, 96], [242, 200]);
  poly('#ffffff', [100, 46], [134, 108], [114, 98], [100, 122], [84, 100], [66, 108]); poly('#ffffff', [172, 96], [196, 134], [178, 128], [168, 142], [150, 134]);
  x.fillStyle = '#ffffff'; x.fillRect(14, 212, 228, 12);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t;
}
function buildRider() {
  jacketMat.roughness = .82; const g = new THREE.Group(), V = (x, y, z) => new THREE.Vector3(x, y, z), M = (color, roughness = .7, more = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...more });
  // skeleton: every bone rests unrotated, so the game's poses work on it directly
  const AX = 0.72, AY = -0.69, at = {};
  const bone = (name, parent, x, y, z) => { const b = new THREE.Bone(); b.name = name; at[name] = V(x, y, z); if (parent) { b.position.copy(at[name]).sub(at[parent]); SK.bones[parent].add(b); } else { b.position.set(x, y, z); g.add(b); }
    SK.bones[name] = b; SK.rest[name] = { local: new THREE.Quaternion(), world: new THREE.Quaternion() }; RIDER.idx[name] = RIDER.list.push(b) - 1; };
  bone('hip', null, 0, .92, 0); bone('spine_01', 'hip', 0, 1.0, -.01); bone('spine_02', 'spine_01', 0, 1.13, -.015); bone('spine_03', 'spine_02', 0, 1.27, -.015); bone('neck', 'spine_03', 0, 1.46, -.005); bone('head', 'neck', 0, 1.54, .005);
  for (const [s, k] of [['l', 1], ['r', -1]]) {
    bone('upperarm_' + s, 'spine_03', k * .175, 1.4, -.01); bone('lowerarm_' + s, 'upperarm_' + s, k * (.175 + AX * .27), 1.4 + AY * .27, -.01); bone('hand_' + s, 'lowerarm_' + s, k * (.175 + AX * .51), 1.4 + AY * .51, -.01);
    bone('upperleg_' + s, 'hip', k * .1, .9, 0); bone('lowerleg_' + s, 'upperleg_' + s, k * .1, .5, 0); bone('foot_' + s, 'lowerleg_' + s, k * .1, .126, 0); bone('ball_' + s, 'foot_' + s, k * .1, .03, .13);
  }
  g.updateMatrixWorld(true); const sk = new THREE.Skeleton(RIDER.list);
  const skin = (G, m) => { const o = new THREE.SkinnedMesh(G, m); o.frustumCulled = false; o.castShadow = true; g.add(o); o.bind(sk, new THREE.Matrix4()); return o; };
  const on = (b, G, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(G, m); o.position.set(x, y, z); o.castShadow = true; SK.bones[b].add(o); return o; };
  const pants = M('#343a46', .85), trim = M('#2f7bff', .55), dark = M('#14161b', .7), glove = M('#20242c', .6), white = M('#eef4ff', .5), sole = M('#dfe8f5', .7);
  const spine = [['hip', 0], ['spine_01', 1.0], ['spine_02', 1.13], ['spine_03', 1.27], ['neck', 1.47]];
  // jacket body, waistband, collar
  const body = [[.8, 0, .8, 0, .186, .15], [.85, 0, .85, 0, .2, .16], [.92, 0, .92, -.002, .19, .146], [1.02, 0, 1.02, -.007, .176, .134], [1.15, 0, 1.15, -.012, .182, .138], [1.3, 0, 1.3, -.014, .2, .14], [1.4, 0, 1.4, -.012, .176, .118], [1.46, 0, 1.46, -.006, .108, .098], [1.55, 0, 1.55, .004, .094, .094]];
  skin(loft(body, spine, { n: 44, m: 30, fold: .012, ff: 46 }), jacketMat);
  skin(loft(body, spine, { n: 5, m: 30, t0: .805, t1: .845, grow: .006 }), dark);
  skin(loft(body, spine, { n: 5, m: 30, t0: 1.125, t1: 1.15, grow: .005 }), trim);
  const logo = skin(loft(body, spine, { n: 14, m: 14, t0: 1.17, t1: 1.375, a0: Math.PI * 1.5 - .62, a1: Math.PI * 1.5 + .62, grow: .006 }), new THREE.MeshStandardMaterial({ map: peakLogo(), transparent: true, roughness: .6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 })); logo.castShadow = false;
  { const zip = [Math.PI / 2 - .035, Math.PI / 2 + .035]; skin(loft(body, spine, { n: 30, m: 2, t0: .9, t1: 1.5, a0: zip[0], a1: zip[1], grow: .005 }), white).castShadow = false; }
  // trousers: seat and two loose legs
  skin(loft([[.76, 0, .78, 0, .09, .09], [.82, 0, .82, -.004, .165, .128], [.92, 0, .92, -.004, .172, .132], [1.0, 0, 1.0, 0, .16, .12]], [['hip', 0]], { n: 14, m: 26 }), pants);
  for (const [s, k] of [['l', 1], ['r', -1]]) {
    const x = k * .1, leg = [[0, x * .8, .9, -.004, .07, .085], [.12, x, .81, 0, .094, .104], [.3, x, .63, .002, .086, .092], [.43, x, .5, .006, .083, .09], [.6, x, .33, 0, .08, .086], [.75, x, .18, -.002, .087, .094], [.78, x, .15, -.002, .08, .088]], lc = [['upperleg_' + s, -1], ['lowerleg_' + s, .43]];
    skin(loft(leg, lc, { n: 40, m: 20, blend: .09, fold: .022, ff: 52 }), pants);
    skin(loft(leg, lc, { n: 24, m: 2, t0: .14, t1: .72, blend: .09, a0: (k > 0 ? 0 : Math.PI) - .13, a1: (k > 0 ? 0 : Math.PI) + .13, grow: .006 }), trim).castShadow = false;
    // sleeves
    const d = V(k * AX, AY, 0).normalize(), u = V(0, 0, 1), v = V(0, 0, 0).crossVectors(d, u), p = (t) => [k * .175 + d.x * t, 1.4 + d.y * t, -.01];
    const arm = [[-.06, .03, .035], [-.02, .066, .07], [.035, .081, .083], [.12, .073, .073], [.27, .067, .067], [.4, .062, .062], [.48, .065, .065], [.5, .055, .055]].map(([t, a, b]) => [t, ...p(t), a, b]), ac = [['spine_03', -1], ['upperarm_' + s, -.03], ['lowerarm_' + s, .27]];
    skin(loft(arm, ac, { n: 36, m: 18, u, v, blend: .055, fold: .02, ff: 70 }), jacketMat);
    skin(loft(arm, ac, { n: 4, m: 18, u, v, t0: .1, t1: .135, blend: .055, grow: .005 }), trim);
    skin(loft(arm, ac, { n: 4, m: 18, u, v, t0: .455, t1: .492, blend: .055, grow: .004 }), dark);
    // gloves
    const palm = on('hand_' + s, new THREE.SphereGeometry(1, 16, 12), glove, d.x * .055, d.y * .055, .004); palm.scale.set(.04, .075, .052); palm.quaternion.setFromUnitVectors(V(0, 1, 0), d);
    const th = on('hand_' + s, new THREE.CapsuleGeometry(.017, .04, 4, 8), glove, d.x * .035, d.y * .035, .05); th.quaternion.setFromUnitVectors(V(0, 1, 0), V(d.x, d.y, .7).normalize());
    // boots
    const F = 'foot_' + s, sh = new THREE.Shape(); sh.absarc(0, .13, .058, 0, Math.PI); sh.absarc(0, -.035, .05, Math.PI, Math.PI * 2);
    const so = new THREE.ExtrudeGeometry(sh, { depth: .022, bevelEnabled: true, bevelSize: .004, bevelThickness: .004, bevelSegments: 2, curveSegments: 14 }); so.rotateX(Math.PI / 2); on(F, so, sole, 0, -.1, 0);
    const up = new THREE.SphereGeometry(1, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2); const vamp = on(F, up, dark, 0, -.102, .052); vamp.scale.set(.057, .1, .132);
    on(F, new THREE.CylinderGeometry(.062, .057, .2, 18), dark, 0, .0, -.012); on(F, new THREE.TorusGeometry(.061, .009, 8, 20).rotateX(Math.PI / 2), trim, 0, .06, -.012);
  }
  // head: ski mask, goggles and the hood pulled up
  const mask = SK.mask = on('head', new THREE.SphereGeometry(.112, 26, 20), M('#ffffff', .9), 0, .1, .012); mask.scale.set(.95, 1.14, 1.04);
  on('head', new THREE.CylinderGeometry(.07, .085, .12, 18), mask.material, 0, 0, 0);
  const patch = (r, p, t, l) => new THREE.SphereGeometry(r, 24, 8, Math.PI / 2 - p, p * 2, t, l);
  const gs = M('#2f7bff', .6, { side: THREE.DoubleSide }), fr = on('head', patch(.123, 1.0, 1.13, .68), M('#101216', .5, { side: THREE.DoubleSide }), 0, .1, .012), le = on('head', patch(.1265, .9, 1.2, .54), M('#ff9b2f', .12, { metalness: .55, emissive: '#c2410c', emissiveIntensity: .35 }), 0, .1, .012); fr.scale.set(.97, 1.08, 1.05); le.scale.copy(fr.scale);
  const hg = new THREE.SphereGeometry(.142, 30, 22, 0, Math.PI * 2, 0, Math.PI * .6); hg.rotateX(-Math.PI / 2);
  // soft cloth: a drooping point behind, folds, and a skirt that falls on the shoulders
  const cloth = (x, y, z, k = 1) => { const R = .142 * k, b = clamp(-z, 0, 1), low = THREE.MathUtils.smoothstep(-y, .1, .9), f = 1 + .025 * Math.sin(y * 9 + Math.abs(x) * 5) * (b + .3), droop = Math.exp(-((y - .25) ** 2 + x * x * 1.6) * 2.2) * b;
    return [x * R * f * (1 + low * .22), y * R * 1.12 * f - low * .035 - droop * .012, z * R * 1.04 * f - droop * .055 * k - low * b * .02]; };
  { const p = hg.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, ...cloth(p.getX(i) / .142, p.getY(i) / .142, p.getZ(i) / .142)); hg.computeVertexNormals(); }
  on('head', hg, jacketMat, 0, .095, .004);
  const rz = -.142 * Math.cos(Math.PI * .6) * 1.06, rr = .142 * Math.sin(Math.PI * .6), rim = on('head', new THREE.TorusGeometry(rr, .012, 10, 36), jacketMat, 0, .095, .004 + rz); rim.scale.y = 1.14;
skin(loft([[1.4, 0, 1.405, -.016, .165, .122], [1.45, 0, 1.45, -.018, .15, .13], [1.5, 0, 1.5, -.014, .125, .122], [1.55, 0, 1.55, -.006, .108, .112]], [['spine_03', 0], ['neck', 1.47]], { n: 14, m: 30, fold: .035, ff: 95 }), jacketMat);
  // goggle strap round the hood, readable from behind
  { const p = [], ix = [], n = 40; for (let i = 0; i <= n; i++) { const a = lerp(-1.86, 1.86, i / n); for (const y of [-.06, .06, .18]) { const r = Math.sqrt(1 - y * y); p.push(...cloth(Math.sin(a) * r, y, -Math.cos(a) * r, 1.022)); } if (i < n) for (const k of [0, 1]) { const q = i * 3 + k; ix.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); } }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.setIndex(ix); G.computeVertexNormals(); const st = on('head', G, gs, 0, .095, .004); SK.gog = { lens: le.material, frame: fr.material, strap: gs, parts: [le, fr, st] }; }
  return g;
}

const qTmp = new THREE.Quaternion(), qTmp2 = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
// ---- the racer: one skinned model in a race suit, with helmet, goggles and ski boots. Suit and goggle colours are swapped in the shader through a small colour map.
const heroU = { hMask: { value: null }, hOn: { value: 0 }, hJ: { value: new THREE.Color() }, hM: { value: new THREE.Color() }, hD: { value: new THREE.Color() }, hG: { value: 0 }, hL: { value: new THREE.Color() }, hL2: { value: new THREE.Color() }, hF: { value: new THREE.Color() } };
// ---- the dinosaur suits: scales painted over the race suit, a head with open jaws around the helmet, spikes, a tail that swings, and clawed feet.
// Everything is built here; the colours of each suit come from three uniforms (skin, belly, spikes).
const DINO = { mesh: null, tail: [], t: 0, on: false }, dinoU = { hDino: { value: 0 }, dA: { value: new THREE.Color() }, dB: { value: new THREE.Color() }, dC: { value: new THREE.Color() }, hB: { value: new THREE.Color('#1a2340') } };
const DINO_GLSL = `uniform float hDino; uniform vec3 dA, dB, dC, hB; varying vec3 vDp, vDn;
  float dHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  vec3 dScales(vec3 c, vec3 p, vec3 n, float f) { // rows of overlapping scales, laid flat on whichever side of the body we look at
    vec3 a = abs(n); vec2 q = (a.z > a.x && a.z > a.y ? p.xy : a.x > a.y ? p.zy : p.xz) * f; float far = smoothstep(.35, 1.1, fwidth(q.x) + fwidth(q.y)); q.y *= 1.25; float r = floor(q.y); q.x += .5 * mod(r, 2.);
    vec2 id = vec2(floor(q.x), r), u = vec2(fract(q.x) - .5, fract(q.y)); float d = length(vec2(u.x * 1.15, u.y - .72)); float h = 1. - smoothstep(.34, .62, d), rim = smoothstep(.0, .3, u.y);
    float v = mix(.5, 1.18, h) * mix(.72, 1., rim) * (.84 + .34 * dHash(id)); return c * mix(v, .92, far); }
  vec3 dSuit(vec3 p, vec3 n) {
    float s = sign(p.x), ax = abs(p.x); vec3 c = dA * mix(.62, 1.15, smoothstep(-.6, .7, n.z + n.y * .4)); c = dScales(c, p, n, 46.);
    float arm = smoothstep(.165, .185, ax) * step(p.y, 1.43), out_ = smoothstep(.35, .8, n.x * s);
    float y = p.y, wb = mix(.0, .118, smoothstep(.80, 1.16, y)) * (1. - .3 * smoothstep(1.3, 1.45, y)), b = (1. - smoothstep(wb - .006, wb + .004, ax)) * smoothstep(.05, .3, n.z) * step(y, 1.455) * step(.8, y);
    float pl = fract(y / .046 + ax * 1.1), ln = smoothstep(.0, .13, pl) * (1. - smoothstep(.93, 1., pl)); vec3 bel = dB * mix(.42, 1., ln) * mix(.82, 1.08, pl) * mix(.35, 1., smoothstep(.002, .005, ax)); c = mix(c, bel, b);
    float bd = abs(ax - wb) ; c *= mix(.45, 1., smoothstep(.0, .007, bd + (1. - smoothstep(.05, .3, n.z)) + step(1.455, y) + step(y, .8)));
    float k = fract((y - 1.10) / .062), sc = arm * out_ * step(1.11, y) * step(y, 1.40) * smoothstep(.06, .16, k) * (1. - smoothstep(.72, .86, k)); c = mix(c, dC * mix(.7, 1.1, k), sc * .9);
    float th = smoothstep(.45, .8, n.x * s) * step(.60, y) * step(y, .82) * (1. - arm), k2 = fract((y - .6) / .055); c = mix(c, dC * .95, th * smoothstep(.1, .2, k2) * (1. - smoothstep(.55, .75, k2)) * .8);
    float glove = arm * (1. - smoothstep(.985, 1., y)); c = mix(c, dA * .22, glove * .85); float cuff = arm * smoothstep(.985, .99, y) * (1. - smoothstep(1.005, 1.01, y)); c = mix(c, dC, cuff * .8);
    float knee = (1. - smoothstep(.045, .062, length(vec2(ax - .09, y - .53)))) * smoothstep(.2, .5, n.z); c = mix(c, dA * 1.5, knee * .6); return c; }`;
const dinoShade = (sh, body) => {
  Object.assign(sh.uniforms, dinoU);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDp, vDn;' + (body ? '' : '\nattribute float lit; varying float vLit;')).replace('#include <uv_vertex>', '#include <uv_vertex>\nvDp = position; vDn = normal;' + (body ? '' : ' vLit = lit;'));
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + DINO_GLSL + (body ? '' : '\nvarying float vLit;'));
  if (body) sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
    if (vBc.a > .5) { float l = dot(vBc.rgb, vec3(.3, .6, .1)); vec3 foot = hB * (.92 + .2 * min(l, .5)); if (hDino > .5) foot = dScales(dA * (.75 + .5 * vDn.y), vDp, normalize(vDn), 40.); diffuseColor.rgb = foot; }
    else if (hDino > .5 && (vDp.y < 1.485 || (vDp.y < 1.56 && vDp.z < .07))) { diffuseColor.rgb = dSuit(vDp, normalize(vDn)); roughnessFactor = .55; }`);
  else sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `vec3 m = vColor.rgb; if (vLit < .5) { vec3 n = normalize(vDn); m = dScales(dA * mix(.6, 1.15, smoothstep(-.7, .8, n.y + n.z * .3)), vDp, n, 38.) * vColor.r + dC * vColor.g * (.75 + .35 * n.y) + dB * vColor.b * mix(.6, 1., smoothstep(.0, .2, fract(vDp.z * 22.))); } diffuseColor.rgb = m;`);
};
const mixAt = (T, z) => { let k = 0; while (k < T.length - 2 && z > T[k + 1][0]) k++; const a = T[k], b = T[k + 1], t = clamp((z - a[0]) / (b[0] - a[0]), 0, 1), s = t * t * (3 - 2 * t); return a.map((v, i) => i ? lerp(v, b[i], (s + t) / 2) : z); };
function buildDino(bones, parent) {
  const names = bones.map((b) => b.name), parts = [], SKIN = '#ff0000', SPIKE = '#00ff00', BELLY = '#0000ff', part = (bone, lit) => { const s = new Sheets(); parts.push({ s, lit, w: typeof bone === 'string' ? () => [names.indexOf(bone), 0, 1, 0] : bone }); return s; };
  const spike = (B, p, d, len, r, col, flat = .55, bend = .25) => { // a flattened, slightly bent horn from p towards d
    const D = new THREE.Vector3(...d).normalize(), side = new THREE.Vector3(1, 0, 0); if (Math.abs(D.x) > .8) side.set(0, 0, 1); const U = new THREE.Vector3().crossVectors(D, side).normalize(), V = new THREE.Vector3().crossVectors(U, D).normalize();
    B.add(6, 12, (u, v) => { const a = v * 6.28319, q = r * (1 - u) ** .85, h = u * len, k = bend * u * u * len; return [0, 1, 2].map((i) => p[i] + D.getComponent(i) * h + V.getComponent(i) * Math.cos(a) * q * flat + U.getComponent(i) * (Math.sin(a) * q + k)); }, col, { wrap: true }); };
  // the head: arches from the nape to the tip of the snout. z, half width, lower edge, top
  const TOP_ = [[-.155, .012, 1.60, 1.64], [-.14, .075, 1.50, 1.74], [-.10, .118, 1.475, 1.805], [-.04, .142, 1.475, 1.835], [.015, .146, 1.50, 1.842], [.05, .146, 1.60, 1.845], [.085, .142, 1.712, 1.848], [.13, .132, 1.728, 1.838], [.18, .114, 1.732, 1.812], [.24, .096, 1.730, 1.797], [.29, .084, 1.722, 1.792], [.325, .064, 1.716, 1.777], [.345, .020, 1.722, 1.752]];
  const JAW = [[-.02, .143, 1.50, 1.60], [.04, .139, 1.478, 1.575], [.10, .126, 1.470, 1.548], [.17, .106, 1.476, 1.540], [.23, .088, 1.486, 1.540], [.275, .068, 1.498, 1.543], [.30, .022, 1.515, 1.540]];
  const zT = (u) => -.155 + .5 * u, zJ = (u) => -.02 + .32 * u, H = part('head'), L = part('head', 1);
  const arch = (z, v, o = 0) => { const [, w, b, t] = mixAt(TOP_, z), a = v * Math.PI, c = Math.cos(a), s = Math.sin(a); return [(w + o) * Math.sign(c) * Math.abs(c) ** .72, b + (t - b + o) * s ** .62, z]; };
  H.add(54, 34, (u, v) => { const z = zT(u), p = arch(z, v), brow = Math.exp(-(((z - .075) / .035) ** 2)) * Math.exp(-(((Math.abs(p[0]) - .092) / .03) ** 2)); p[1] += brow * .022; const nos = Math.exp(-(((z - .305) / .02) ** 2)) * Math.exp(-(((Math.abs(p[0]) - .04) / .016) ** 2)); p[1] += nos * .010; return p; }, (u, v) => { const z = zT(u), e = Math.min(v, 1 - v); return z > .09 && e < .05 ? BELLY : SKIN; });
  // lip and roof of the mouth, one long strip under the snout, and the inside of the shell
  L.add(30, 10, (u, v) => { const z = .07 + .272 * u, [, w, b] = mixAt(TOP_, z), x = 1 - v * 2; return [x * w * .985, b + .004 + .022 * (1 - x * x), z]; }, (u, v) => Math.abs(v - .5) > .42 ? '#3a1512' : '#8a2a2c');
  L.add(24, 24, (u, v) => { const z = -.13 + .22 * u; return arch(z, v, -.006); }, '#101410');
  H.add(30, 24, (u, v) => { const z = zJ(u), [, w, b, t] = mixAt(JAW, z), a = v * Math.PI, c = Math.cos(a), s = Math.sin(a); return [w * Math.sign(c) * Math.abs(c) ** .7, t - (t - b) * s ** .7, z]; }, (u, v) => Math.min(v, 1 - v) > .2 ? BELLY : SKIN);
  L.add(22, 10, (u, v) => { const z = .125 + .172 * u, [, w, , t] = mixAt(JAW, z), x = 1 - v * 2, tg = Math.exp(-((x / .42) ** 2)) * smooth01(0, .3, u) * (1 - smooth01(.75, .95, u)); return [x * w * .98, t - .014 * (1 - x * x) + tg * .016, z]; }, (u, v) => { const x = Math.abs(1 - v * 2); return x < .45 && u < .9 ? '#d0524f' : x > .86 ? '#3a1512' : '#7c2426'; });
  // teeth: big ones at the front of the jaws, smaller towards the corners
  for (const s of [1, -1]) {
    for (let i = 0; i < 9; i++) { const z = .10 + i * .0265, [, w, b] = mixAt(TOP_, z), g = i === 7 ? 1.5 : i > 4 ? 1.15 : .8 + (i % 2) * .25; spike(L, [s * w * .93, b + .006, z], [s * .05, -1, .06], .026 * g, .0085 * Math.sqrt(g), '#f4ecd2', .8, 0); }
    for (let i = 0; i < 7; i++) { const z = .125 + i * .0245, [, w, , t] = mixAt(JAW, z); spike(L, [s * w * .92, t - .006, z], [s * .04, 1, .04], .022 * (i > 4 ? 1.35 : .85 + (i % 2) * .2), .0075, '#f0e7ca', .8, 0); }
    for (const x of [.018, .046]) spike(L, [s * x, 1.722, .333 - x * .25], [0, -1, .08], .022, .0075, '#f4ecd2', .8, 0); spike(L, [s * .018, 1.535, .292], [0, 1, .1], .019, .007, '#f0e7ca', .8, 0);
    // eye: a yellow ball with a slit, under a heavy lid
    const E = [s * .112, 1.812, .088], ball = (r, o, col, B, f) => B.add(10, 16, (u, v) => { const a = u * Math.PI, q = v * 6.28319, d = [Math.sin(a) * Math.cos(q), Math.cos(a), Math.sin(a) * Math.sin(q)]; return [0, 1, 2].map((k) => E[k] + o[k] + d[k] * r * (f ? f[k] : 1)); }, col, { wrap: true });
    ball(.0225, [0, 0, 0], '#ffc21a', L); ball(.0225, [s * .0022, 0, .0022], '#050505', L, [.98, .82, .20]); ball(.0045, [s * .018, .011, .013], '#ffffff', L); H.add(8, 18, (u, v) => { const a = u * 1.35, q = v * 6.28319, r = .029; return [E[0] + Math.sin(a) * Math.cos(q) * r - s * .004, E[1] + Math.cos(a) * r * .95 + .001, E[2] + Math.sin(a) * Math.sin(q) * r * 1.15]; }, SKIN, { wrap: true });
    ball(.0085, [-s * .074, -.026, .226], '#0b0f0b', L, [1, .6, 1.2]);
    spike(H, [s * .098, 1.836, .055], [s * .35, 1, -.45], .062, .021, SPIKE, .8, .2); spike(H, [s * .132, 1.70, -.055], [s * 1, .25, -.8], .05, .02, SPIKE, .7, .15);
  }
  for (const [y, z, l, dy, dz] of [[1.836, .015, .075, 1, -.35], [1.815, -.075, .080, .8, -.7], [1.73, -.133, .075, .35, -1], [1.61, -.140, .062, .05, -1]]) spike(H, [0, y, z], [0, dy, dz], l, .034, SPIKE, .42, .28);
  // down the back
  for (const [b, y, z, l] of [['spine_03', 1.425, -.128, .072], ['spine_03', 1.335, -.142, .088], ['spine_03', 1.245, -.108, .088], ['spine_02', 1.15, -.074, .080], ['spine_01', 1.055, -.056, .068]]) spike(part(b), [0, y, z], [0, .28, -1], l, .042, SPIKE, .36, .28);
  // the tail has its own joints, hanging from the hip
  const TB = 7, T_ = (u) => [0, .935 - .52 * u + .33 * u * u, -.045 - .74 * u], hip = SK.bones.hip, joints = []; let up = hip, prev = [0, .922, 0];
  for (let i = 0; i < TB; i++) { const b = new THREE.Bone(), p = T_(i / TB); b.name = 'tail_' + i; b.position.set(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]); up.add(b); joints.push(b); up = b; prev = p; } DINO.tail = joints;
  const base = names.length, tw = (p) => { const u = clamp((-.045 - p[2]) / .74, 0, 1) * TB - .5, i = clamp(Math.floor(u), 0, TB - 1), k = clamp(u - i, 0, 1); return [base + i, base + Math.min(TB - 1, i + 1), 1 - k, k]; }, rad = (u) => .092 * (1 - u) ** .82 + .010, Tl = part(tw);
  Tl.add(44, 20, (u, v) => { const c = T_(u), e = T_(Math.min(1, u + .02)), e0 = T_(Math.max(0, u - .02)), ty = e[1] - e0[1], tz = e[2] - e0[2], l = Math.hypot(ty, tz), a = v * 6.28319, r = rad(u) * (u > .985 ? .3 : 1); return [Math.cos(a) * r, c[1] + Math.sin(a) * r * (-tz / l), c[2] + Math.sin(a) * r * (ty / l)]; }, (u, v) => { const d = Math.sin(v * 6.28319); return d < -.62 ? BELLY : SKIN; }, { wrap: true });
  for (let i = 0; i < 9; i++) { const u = .05 + i * .1, c = T_(u), r = rad(u); spike(Tl, [0, c[1] + r * .8, c[2] - r * .25], [0, 1, -.5], .062 * (1 - u * .55), .030 * (1 - u * .45), SPIKE, .4, .25); }
  // three claws on each foot
  for (const [n, s] of [['foot_l', 1], ['foot_r', -1]]) { const C = part(n); for (const k of [-1, 0, 1]) spike(C, [s * BOOT_X + k * .034, .034, .150 - Math.abs(k) * .022], [k * .25, -.12, 1], .058, .017, SPIKE, .8, -.12); }
  const P = [], N = [], C = [], LI = [], SI = [], SW = [], IX = []; for (const { s, lit, w } of parts) { const o = P.length / 3; for (let i = 0; i < s.p.length; i += 3) { const p = [s.p[i], s.p[i + 1], s.p[i + 2]], [a, b, x, y] = w(p); P.push(...p); N.push(s.n[i], s.n[i + 1], s.n[i + 2]); C.push(s.c[i], s.c[i + 1], s.c[i + 2]); LI.push(lit ? 1 : 0); SI.push(a, b, 0, 0); SW.push(x, y, 0, 0); } for (const i of s.i) IX.push(o + i); }
  const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('normal', new F(N, 3)); g.setAttribute('color', new F(C, 3)); g.setAttribute('lit', new F(LI, 1)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new F(SW, 4)); g.setIndex(IX);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .02, side: THREE.DoubleSide }); mat.onBeforeCompile = (sh) => dinoShade(sh, false); mat.customProgramCacheKey = () => 'dino';
  parent.updateMatrixWorld(true); const m = DINO.mesh = new THREE.SkinnedMesh(g, mat); m.castShadow = true; m.frustumCulled = false; m.visible = false; parent.add(m); m.bind(new THREE.Skeleton([...bones, ...joints]), new THREE.Matrix4());
  let last = 0, sway = 0, lift = 0; m.onBeforeRender = () => { // the tail follows the turns a moment late and never hangs quite still
    const t = performance.now() / 1000; if (t === last) return; const dt = Math.min(.05, t - last); last = t; const go = S.mode === 'run', v = go ? Math.hypot(S.vx, S.vz) : 0;
    sway += ((go ? clamp(-(pose.lean || 0) * .5 - (pose.drift || 0) * .30, -.42, .42) : 0) - sway) * (1 - Math.exp(-dt * 5)); lift += ((S.air && go ? .16 : v * .004) - lift) * (1 - Math.exp(-dt * 6)); const calm = CALM ? 0 : 1;
    joints.forEach((b, i) => { b.rotation.y = sway * (.35 + i * .12) + calm * Math.sin(t * (1.7 + v * .10) - i * .62) * (.045 + i * .012); b.rotation.x = lift * (i < 4 ? .7 : .3) + calm * Math.sin(t * 1.3 - i * .5) * .014; }); };
}
function dinoLook(o) {
  const d = o.dino; dinoU.hDino.value = d ? 1 : 0; if (d) { dinoU.dA.value.set(d[0]); dinoU.dB.value.set(d[1]); dinoU.dC.value.set(d[2]); }
  dinoU.hB.value.set(o.orig ? '#22357f' : o.j); if (!d) dinoU.hB.value.multiplyScalar(.75); if (DINO.mesh) DINO.mesh.visible = !!d;
}
async function loadHero() {
  const pic = async (n) => { const t = await new THREE.TextureLoader().loadAsync(URL.createObjectURL(new Blob([await getBytes('assets/hero/' + n + '.webp')], { type: 'image/webp' }))); t.flipY = false; return t; };
  const [j, map, mask] = await Promise.all([getJSON('assets/hero/hero.json'), pic('hero'), pic('mask')]);
  const raw = (k) => Uint8Array.from(atob(j[k]), (c) => c.charCodeAt(0)).buffer, geo = new THREE.BufferGeometry(), g = new THREE.Group();
  geo.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(new Int16Array(raw('pos')), (v) => v / 10000), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(new Int8Array(raw('nrm')), (v) => v / 127), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(raw('uv')), 2, true));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(raw('si')), 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(raw('sw')), 4, true)); geo.setIndex(new THREE.BufferAttribute(new Uint16Array(raw('idx')), 1));
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 16; heroU.hMask.value = mask;
  wearBoots(geo, j.bones.map((b) => b[0]));
  const mat = new THREE.MeshStandardMaterial({ map, roughness: .62, metalness: .02 });
  mat.onBeforeCompile = (sh) => {
    bootShade(sh); dinoShade(sh, true);
    Object.assign(sh.uniforms, heroU);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D hMask; uniform float hOn, hG; uniform vec3 hJ, hM, hD, hL, hL2, hF;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 c = diffuseColor.rgb, k = texture2D(hMask, vMapUv * vec2(.5, 1.)).rgb, q = texture2D(hMask, vMapUv * vec2(.5, 1.) + vec2(.5, 0.)).rgb; float l = dot(c, vec3(.2126, .7152, .0722));
        vec3 s = c * max(0., 1. - k.r - k.g - k.b) + min(vec3(1.), hJ * (.3 + .7 * l / .1)) * k.r + min(vec3(1.), hM * (.3 + .7 * l / .24)) * k.g + hD * (.3 + .7 * l / .026) * k.b;
        c = mix(c, s, hOn); float t = l / .22; vec3 e = c * max(0., 1. - q.r - q.g) + min(vec3(1.), mix(hL2, hL, smoothstep(.3, 1.3, t)) * (.35 + .65 * t)) * q.r + hF * min(1.1, l / .6) * q.g; diffuseColor.rgb = mix(c, e, hG); }`);
  };
  // rest pose: the model stands with its arms lower than the pose the moves were made for, so each limb remembers the turn between the two
  const V = (x, y, z) => new THREE.Vector3(x, y, z), at = {}, list = [], I = new THREE.Quaternion();
  for (const [n, p, x, y, z] of j.bones) { const b = new THREE.Bone(); b.name = n; at[n] = V(x, y, z); if (p) { b.position.copy(at[n]).sub(at[p]); SK.bones[p].add(b); } else { b.position.copy(at[n]); g.add(b); } SK.bones[n] = b; list.push(b); SK.rest[n] = { local: I.clone(), world: I.clone() }; }
  const turn = (n, to, dir) => SK.rest[n].world.setFromUnitVectors(at[to].clone().sub(at[n]).normalize(), dir.normalize());
  for (const [s, k] of [['l', 1], ['r', -1]]) { turn('upperarm_' + s, 'lowerarm_' + s, V(k * .72, -.69, 0)); turn('lowerarm_' + s, 'hand_' + s, V(k * .72, -.69, .12)); SK.rest['hand_' + s].world.copy(SK.rest['lowerarm_' + s].world); turn('upperleg_' + s, 'lowerleg_' + s, V(0, -1, 0)); turn('lowerleg_' + s, 'foot_' + s, V(0, -1, 0)); }
  for (const [n, p] of j.bones) if (p) SK.rest[n].local.copy(SK.rest[p].world).invert().multiply(SK.rest[n].world);
  const m = new THREE.SkinnedMesh(geo, mat); m.castShadow = true; m.frustumCulled = false; g.add(m); g.updateMatrixWorld(true); m.bind(new THREE.Skeleton(list), new THREE.Matrix4());
  try { buildDino(list, g); } catch (e) { console.warn('dino', e); }
  SK.hero = m; SK.model = g; SK.rider.add(g);
}
function heroLook(o, q) {
  dinoLook(o);
  const U = heroU; U.hOn.value = o.orig ? 0 : 1; U.hJ.value.set(o.j); U.hM.value.set(o.m); U.hD.value.set(o.j).lerp(new THREE.Color('#0b0c10'), .78);
  U.hG.value = q.orig ? 0 : 1; if (!q.orig) { U.hL.value.set(q.l); U.hL2.value.set(q.l2); U.hF.value.set(q.f); }
}
async function loadSkier() { SK.model = buildRider(); SK.rider.add(SK.model); }

// model-space pose: local = inv(restWorld(parent)) * delta * restWorld(bone)
const poseQ = {};
function setBone(name, ax, ang, ax2, ang2) {
  const b = SK.bones[name]; if (!b) return;
  const q = qTmp.setFromAxisAngle(ax, ang);
  if (ax2) q.multiply(qTmp2.setFromAxisAngle(ax2, ang2));
  const r = SK.rest[name], pr = b.parent && SK.rest[b.parent.name];
  const pw = pr ? pr.world : new THREE.Quaternion();
  b.quaternion.copy(pw).invert().multiply(q).multiply(r.world);
}
const pose = { crouch: 0.5, tuck: 0, lean: 0, sit: 0, drift: 0, arms: 0, crash: 0 };
const vA = new THREE.Vector3(), vB = new THREE.Vector3();
// bend one leg so its boot stands flat in its binding
const ANKLE_BACK = 0.055, ANKLE_Y = BOARD_TOP + SOLE + FOOT.y; // ankle sits behind the middle of the sole, this high above it
const _ka = new THREE.Vector3(), _kb = new THREE.Vector3(), _kc = new THREE.Vector3(), _kt = new THREE.Vector3(), _k1 = new THREE.Vector3(), _k2 = new THREE.Vector3(), _kq = new THREE.Quaternion(), _kp = new THREE.Quaternion();
function turnWorld(bone, q) { bone.parent.getWorldQuaternion(_kp); bone.quaternion.premultiply(_kp).premultiply(q).premultiply(_kp.invert()); bone.updateMatrixWorld(true); }
function plantFoot(side, z) {
  const up = SK.bones['upperleg_' + side], lo = SK.bones['lowerleg_' + side], ft = SK.bones['foot_' + side], ang = BIND_ANG[side];
  if (!up || !lo || !ft) return;
  SK.body.localToWorld(_kt.set(ANKLE_BACK * Math.cos(ang), ANKLE_Y, z - ANKLE_BACK * Math.sin(ang)));
  up.getWorldPosition(_ka); lo.getWorldPosition(_kb); ft.getWorldPosition(_kc);
  const a = _ka.distanceTo(_kb), b = _kb.distanceTo(_kc), d = clamp(_ka.distanceTo(_kt), Math.abs(a - b) + 0.01, (a + b) * 0.998);
  _k1.subVectors(_ka, _kb); _k2.subVectors(_kc, _kb); const now = _k1.angleTo(_k2), want = Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1));
  _k1.cross(_k2); if (_k1.lengthSq() > 1e-9) turnWorld(lo, _kq.setFromAxisAngle(_k1.normalize(), want - now)); // knee: right length
  ft.getWorldPosition(_kc); turnWorld(up, _kq.setFromUnitVectors(_k1.subVectors(_kc, _ka).normalize(), _k2.subVectors(_kt, _ka).normalize())); // hip: right direction
  ft.parent.getWorldQuaternion(_kp).invert(); SK.model.getWorldQuaternion(_kq); // ankle: flat, at the binding's angle
  ft.quaternion.copy(_kp).multiply(_kq).multiply(_kp.setFromAxisAngle(Y, ang)).multiply(SK.rest['foot_' + side].world); ft.updateMatrixWorld(true);
}
function applyPose(dt) {
  // rider stands sideways on the board (regular stance: left foot forward), and turns to face forward on the lift
  SK.rider.rotation.y = lerp(-Math.PI / 2, 0, pose.sit);
  if (!SK.model || SK.fallback) {
    if (SK.model) SK.model.position.y = BOARD_TOP - pose.crouch * 0.12;
    return;
  }
  const F = S.crashT > 0 && !STAGE.on ? S.fall : null, loose = F ? F.loose : 0;
  const c = F ? lerp(pose.crouch, 0.15 + 0.85 * (1 - F.lying) * (0.6 + 0.4 * Math.sin(F.t * 9)), loose) : pose.crouch, t = pose.tuck * (1 - loose), s = pose.sit, o = 1 - s;
  const hip = -(0.45 + c * 0.5 + t * 0.35) * o - 1.5 * s;
  const knee = (0.75 + c * 0.6 + t * 0.35) * o + 1.55 * s;
  const ankle = -(hip + knee) * o * 0.95 - 0.05 * s;
  const sp = (0.12 + c * 0.2 + t * 0.3) * o + 0.1 * s;
  const look = 0.95 * o; // head and shoulders turned toward the nose of the board
  setBone('spine_01', X, -sp * 0.45, Y, look * 0.15 + pose.drift * 0.2);
  setBone('spine_02', X, -sp * 0.35, Y, look * 0.15);
  setBone('spine_03', X, -sp * 0.25, Y, look * 0.2);
  setBone('neck', X, sp * 0.5, Y, look * 0.3);
  setBone('head', X, sp * 0.3, Y, look * 0.35);
  for (const side of ['l', 'r']) {
    const sg = side === 'l' ? 1 : -1;
    setBone('upperleg_' + side, X, hip, Z, sg * 0.19 * o);
    setBone('lowerleg_' + side, X, knee);
    setBone('foot_' + side, X, ankle, Z, -sg * 0.19 * o);
    // arms loose and out a bit for balance; lead arm points down the hill
    const lead = side === 'l' ? 1 : 0;
    let ax = (-0.35 - lead * 0.35 - t * 0.3) * o - 0.45 * s, az = sg * (0.02 + lead * 0.15) * o - sg * 0.55 * s, el = -(0.45 + t * 0.2) * o - 1.0 * s;
    if (loose) { // flailing in the air, spread out in the snow
      const w = F.t * 15 + lead * 2.4, k = 1 - F.lying;
      ax = lerp(ax, -0.5 + 0.9 * Math.sin(w) * k, loose); az = lerp(az, sg * (0.75 + 0.45 * Math.cos(w * 0.8) * k + 0.25 * lead * F.lying), loose); el = lerp(el, -0.5 - 0.5 * Math.sin(w * 1.2) * k, loose);
    }
    setBone('upperarm_' + side, X, ax, Z, az);
    setBone('lowerarm_' + side, X, el);
  }
  SK.model.updateMatrixWorld(true);
  // put the feet on the bindings
  const fl = SK.bones.foot_l, fr = SK.bones.foot_r;
  if (fl && fr) {
    SK.body.worldToLocal(fl.getWorldPosition(vA)); SK.body.worldToLocal(fr.getWorldPosition(vB));
    const mx = (vA.x + vB.x) / 2, mz = (vA.z + vB.z) / 2;
    if (s > 0.5) {
      // sitting: hips on the bench (root sits at bench height), board hangs off the front foot
      const hp = SK.bones.hip; SK.body.worldToLocal(hp.getWorldPosition(vB));
      SK.rider.position.y += (0.12 - vB.y); SK.rider.position.z += (0.02 - vB.z); SK.rider.position.x -= vB.x;
      SK.rider.updateMatrixWorld(true);
      SK.body.worldToLocal(fl.getWorldPosition(vA));
      SK.board.position.set(vA.x, vA.y - 0.12, vA.z - 0.2); SK.board.rotation.set(0.35, 0.9, 0);
    } else {
      SK.rider.position.y += ANKLE_Y - (vA.y + vB.y) / 2;
      SK.rider.position.x += ANKLE_BACK - mx; SK.rider.position.z -= mz;
      SK.rider.updateMatrixWorld(true);
      plantFoot('l', STANCE); plantFoot('r', -STANCE);
      SK.board.position.set(0, 0, 0); SK.board.rotation.set(0, 0, 0);
    }
  }
  if (SK.helmet) {
    const hd = SK.bones.head; hd.getWorldPosition(vA); SK.body.worldToLocal(vA);
    const hq = hd.getWorldQuaternion(qTmp).premultiply(SK.body.getWorldQuaternion(qTmp2).invert());
    hq.multiply(qTmp2.copy(SK.rest.head.world).invert()); // delta from rest pose (rest = upright, facing +z)
    SK.helmet.quaternion.copy(hq); SK.goggles.quaternion.copy(hq);
    SK.helmet.position.copy(vA).add(vB.set(0, 0.1, -0.025).applyQuaternion(hq));
    SK.goggles.position.copy(vA).add(vB.set(0, 0.085, 0.075).applyQuaternion(hq));
  }
}

// ---------------------------------------------------------------- course generation
let C = null; // current course
// The track is a closed loop sampled every metre: centre X/Z, unit tangent TX/TZ, signed curvature K.
// Left normal = (TZ, -TX)... we only need *a* normal, used consistently: n = (TZ, -TX).
function genLoop(rnd, P) {
  const W = P.W, targetLen = P.len;
  // a star-shaped polygon (so it never crosses itself) ...
  const K = P.kMin + (rnd() * (P.kMax - P.kMin + 1) | 0), V = [];
  for (let k = 0; k < K; k++) {
    const a = (k + (rnd() - .5) * 0.5) / K * Math.PI * 2;
    // deep notches between the outer points: each one is a hairpin with a sharp entry and exit
    const r = k % 2 === 1 ? 0.16 + rnd() * 0.26 : 0.85 + rnd() * 0.4;
    V.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  let per = 0; for (let k = 0; k < K; k++) { const q = V[(k + 1) % K]; per += Math.hypot(q[0] - V[k][0], q[1] - V[k][1]); }
  let sc = targetLen * 1.12 / per; for (const v of V) { v[0] *= sc; v[1] *= sc; }
  // long straights get a kink in the middle: a fast sweeper instead of a boring drag strip
  for (let k = V.length - 1; k >= 0; k--) {
    const a = V[k], b = V[(k + 1) % V.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < (P.bendMin || 150)) continue;
    const nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, sg = rnd() < .5 ? -1 : 1;
    const pts = l > 230 && rnd() < 0.75 ? [[0.3, 1], [0.5, -1], [0.7, 1]] : [[0.5, 1]];   // esses on the long ones
    const amp = l * (pts.length > 1 ? 0.05 + rnd() * 0.03 : 0.08 + rnd() * 0.07);
    V.splice(k + 1, 0, ...pts.map(([t, d]) => [lerp(a[0], b[0], t) + nx * amp * d * sg, lerp(a[1], b[1], t) + nz * amp * d * sg]));
  }
  const KV = V.length;
  // ... whose corners are rounded with tight arcs: straights + sharp corners, like a rally stage
  const path = [];
  for (let k = 0; k < KV; k++) {
    const P0 = V[(k - 1 + KV) % KV], P1 = V[k], P2 = V[(k + 1) % KV];
    const l1 = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]), l2 = Math.hypot(P2[0] - P1[0], P2[1] - P1[1]);
    const d1 = [(P1[0] - P0[0]) / l1, (P1[1] - P0[1]) / l1], d2 = [(P2[0] - P1[0]) / l2, (P2[1] - P1[1]) / l2];
    const cross = d1[0] * d2[1] - d1[1] * d2[0], phi = Math.acos(clamp(d1[0] * d2[0] + d1[1] * d2[1], -1, 1));
    if (phi < 0.05) { path.push([P1[0], P1[1]]); continue; }
    let r = P.rMin + rnd() * (P.rMax - P.rMin);
    const tmax = 0.46 * Math.min(l1, l2); if (r * Math.tan(phi / 2) > tmax) r = tmax / Math.tan(phi / 2);
    if (r < P.rMin - 0.5) return null;
    const t = r * Math.tan(phi / 2), sg = Math.sign(cross);
    const A = [P1[0] - d1[0] * t, P1[1] - d1[1] * t], n = [-d1[1] * sg, d1[0] * sg], Cc = [A[0] + n[0] * r, A[1] + n[1] * r];
    const a0 = Math.atan2(A[1] - Cc[1], A[0] - Cc[0]), steps = Math.max(2, Math.ceil(r * phi / 0.5));
    for (let i = 0; i <= steps; i++) { const a = a0 + sg * phi * i / steps; path.push([Cc[0] + Math.cos(a) * r, Cc[1] + Math.sin(a) * r]); }
  }
  // resample every metre
  const cum = [0]; for (let i = 1; i <= path.length; i++) { const p0 = path[i - 1], p1 = path[i % path.length]; cum.push(cum[i - 1] + Math.hypot(p1[0] - p0[0], p1[1] - p0[1])); }
  const Ltot = cum[cum.length - 1], sp = []; let N = Math.round(Ltot);
  for (let i = 0, j = 0; i < N; i++) {
    const d = i * Ltot / N; while (cum[j + 1] < d) j++;
    const p0 = path[j], p1 = path[(j + 1) % path.length], f = (d - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]);
    sp.push({ x: lerp(p0[0], p1[0], f), z: lerp(p0[1], p1[1], f) });
  }
  // snake the long straights: a chain of S-bends (each about 40 m), easing in and out so it joins the corners smoothly
  if (P.wig) {
    const n0 = sp.length, hd = new Float32Array(n0), kk = new Float32Array(n0);
    for (let i = 0; i < n0; i++) { const a = sp[(i + 1) % n0], b = sp[(i - 1 + n0) % n0]; hd[i] = Math.atan2(a.x - b.x, a.z - b.z); }
    for (let i = 0; i < n0; i++) { let d = hd[(i + 2) % n0] - hd[(i - 2 + n0) % n0]; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; kk[i] = Math.abs(d / 4); }
    const straight = new Uint8Array(n0); for (let i = 0; i < n0; i++) { let m = 0; for (let k = -12; k <= 12; k += 2) m = Math.max(m, kk[(i + k + n0) % n0]); straight[i] = m < 1 / 45 ? 1 : 0; }
    let s0 = 0; while (s0 < n0 && straight[s0]) s0++; // start scanning at a corner so no run wraps
    const off = new Float32Array(n0);
    for (let c = 0; c < n0;) {
      const i = (s0 + c) % n0; if (!straight[i]) { c++; continue; }
      let len = 0; while (c + len < n0 && straight[(s0 + c + len) % n0]) len++;
      if (len > 55) { const m = Math.max(2, Math.round(len / (34 + rnd() * 10))), hw = len / m, A = Math.min(P.wig, hw * hw / (Math.PI * Math.PI * 24)) * (0.85 + rnd() * 0.3), sg = rnd() < .5 ? -1 : 1;
        for (let k = 0; k < len; k++) { const t = k / (len - 1), env = Math.pow(Math.sin(Math.PI * t), 1.5); off[(s0 + c + k) % n0] = sg * A * env * Math.sin(Math.PI * m * t); } }
      c += len;
    }
    const moved = sp.map((q, i) => ({ x: q.x + Math.cos(hd[i]) * off[i], z: q.z - Math.sin(hd[i]) * off[i] }));
    const cm = [0]; for (let i = 1; i <= n0; i++) { const a = moved[i - 1], b = moved[i % n0]; cm.push(cm[i - 1] + Math.hypot(b.x - a.x, b.z - a.z)); }
    const L2 = cm[n0], N2 = Math.round(L2); sp.length = 0;
    for (let i = 0, j = 0; i < N2; i++) { const d = i * L2 / N2; while (cm[j + 1] < d) j++; const a = moved[j], b = moved[(j + 1) % n0], f = (d - cm[j]) / Math.max(1e-6, cm[j + 1] - cm[j]); sp.push({ x: lerp(a.x, b.x, f), z: lerp(a.z, b.z, f) }); }
  }
  N = sp.length;
  const X = new Float32Array(N), Z = new Float32Array(N), TX = new Float32Array(N), TZ = new Float32Array(N), KK = new Float32Array(N);
  let cx = 0, cz = 0; for (const q of sp) { cx += q.x; cz += q.z; } cx /= N; cz /= N;
  for (let i = 0; i < N; i++) { X[i] = sp[i].x - cx; Z[i] = sp[i].z - cz; }
  for (let i = 0; i < N; i++) { const a = (i + 1) % N, b = (i - 1 + N) % N; let tx = X[a] - X[b], tz = Z[a] - Z[b]; const l = Math.hypot(tx, tz) || 1; TX[i] = tx / l; TZ[i] = tz / l; }
  let minR = 1e9, tight = 0;
  for (let i = 0; i < N; i++) {
    const a = (i + 2) % N, b = (i - 2 + N) % N;
    let d = Math.atan2(TX[a], TZ[a]) - Math.atan2(TX[b], TZ[b]); while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    KK[i] = d / 4; const R = 1 / Math.max(1e-4, Math.abs(KK[i])); minR = Math.min(minR, R);
  }
  for (let i = 0; i < N; i += 6) if (1 / Math.max(1e-4, Math.abs(KK[i])) < 26) tight++;
  if (minR < P.rMin - 1.5 || tight < 8 || N < targetLen * 0.8 || N > targetLen * 1.25) return null;
  // no part of the loop may come close to another part
  for (let i = 0; i < N; i += 3) for (let j = i + 60; j < N; j += 3) {
    if (N - (j - i) < 60) continue;
    if (Math.hypot(X[i] - X[j], Z[i] - Z[j]) < W + 18) return null;
  }
  // start/finish on the straightest stretch, so the race begins with a run-up
  let best = 0, bestV = 1e9;
  for (let i = 0; i < N; i += 2) { let v = 0; for (let k = -35; k <= 35; k += 5) v += Math.abs(KK[(i + k + N) % N]); if (v < bestV) { bestV = v; best = i; } }
  const rot = (A) => { const B = new Float32Array(N); for (let i = 0; i < N; i++) B[i] = A[(i + best) % N]; return B; };
  return { X: rot(X), Z: rot(Z), TX: rot(TX), TZ: rot(TZ), K: rot(KK), N };
}

function makeCourse(diffKey, seedStr) {
  const P = DIFFS[diffKey], W = P.W;
  let tr = null, rnd = null;
  for (let attempt = 0; attempt < 300 && !tr; attempt++) { rnd = mulberry(hashStr(seedStr + '|' + diffKey + '|' + attempt)); tr = genLoop(rnd, P); }
  // never leave the player without a track: ease off the corner count until one fits
  for (let ease = 1; !tr && ease <= 4; ease++) { const P2 = { ...P, kMin: Math.max(5, P.kMin - ease), kMax: Math.max(6, P.kMax - ease), bendMin: 150 }; for (let attempt = 0; attempt < 120 && !tr; attempt++) { rnd = mulberry(hashStr(seedStr + '|' + diffKey + '|e' + ease + '|' + attempt)); tr = genLoop(rnd, P2); } }
  const { X, Z, TX, TZ, K, N } = tr, L = N, FW = W / 2 + 0.9;
  // grade (slope) along the loop: a mix of long waves, zero near the start/finish, summing to zero so the loop closes
  const E = new Float32Array(N), gr = new Float32Array(N);
  { const waves = [[2, 1], [3, .8], [4, .7], [6, .55], [9, .35]].map(([f, a]) => [f, a * (0.5 + rnd()), rnd() * 6.28]);
    let sg = 0, sm = 0;
    for (let i = 0; i < N; i++) {
      const m = smooth(14, 60, Math.min(i, N - i)); let g = 0;
      for (const [f, a, ph] of waves) g += a * Math.sin(f * i / N * 6.283 + ph);
      gr[i] = g * m; sg += gr[i]; sm += m;
    }
    let mx = 0; for (let i = 0; i < N; i++) { gr[i] -= sg / sm * smooth(14, 60, Math.min(i, N - i)); mx = Math.max(mx, Math.abs(gr[i])); }
    for (let i = 0; i < N; i++) gr[i] *= P.grade / mx;
    // short rolls on top of the long hills: a climb or a drop every few seconds, a different size each time
    const rr = mulberry(hashStr(seedStr + '|roll|' + diffKey)), n1 = Math.round(N / 105), n2 = Math.round(N / 160), p1 = rr() * 6.28, p2 = rr() * 6.28;
    let rs = 0; const ro = new Float32Array(N);
    for (let i = 0; i < N; i++) { ro[i] = (0.095 * Math.sin(n1 * i / N * 6.283 + p1) + 0.06 * Math.sin(n2 * i / N * 6.283 + p2)) * smooth(20, 70, Math.min(i, N - i)); rs += ro[i]; }
    for (let i = 0; i < N; i++) gr[i] += ro[i] - rs / N;
    for (let i = 1; i < N; i++) E[i] = E[i - 1] + gr[i - 1];
    const e0 = E[N - 1] + gr[N - 1]; for (let i = 0; i < N; i++) E[i] -= e0 * i / N; // remove any rounding drift
  }
  // jump ramps on straight, calm stretches
  const ramps = [];
  for (let tries = 0; tries < 600 && ramps.length < P.ramps; tries++) {
    const i = 80 + (rnd() * (N - 170) | 0); let ok = true;
    for (let k = -14; k <= 42 && ok; k++) if (Math.abs(K[(i + k) % N]) > 1 / 48) ok = false;
    if (!ok || ramps.some((r) => Math.abs(r.i - i) < 100)) continue;
    ramps.push({ i, L: 7, h: 1.0 + rnd() * 0.5, w: W + 1.0, bc: 0 });
  }
  // not enough calm straights (the snakes eat them): allow jumps on gentle bends too, a little smaller
  for (let tries = 0; tries < 800 && ramps.length < P.ramps; tries++) {
    const i = 80 + (rnd() * (N - 170) | 0); let ok = true;
    for (let k = -8; k <= 30 && ok; k++) if (Math.abs(K[(i + k) % N]) > 1 / 30) ok = false;
    if (!ok || ramps.some((r) => Math.abs(r.i - i) < 90)) continue;
    ramps.push({ i, L: 7, h: 0.9 + rnd() * 0.3, w: W + 1.0, bc: 0 });
  }
  ramps.sort((a2, b2) => a2.i - b2.i);
  // distance + height rasters (2 m) around the loop
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < N; i++) { x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i]); z0 = Math.min(z0, Z[i]); z1 = Math.max(z1, Z[i]); }
  const M = 130, CELL = 2, gx0 = x0 - M, gz0 = z0 - M;
  const GW = Math.ceil((x1 - x0 + 2 * M) / CELL) + 1, GH = Math.ceil((z1 - z0 + 2 * M) / CELL) + 1;
  const DI = new Float32Array(GW * GH), NI = new Int32Array(GW * GH), HT = new Float32Array(GW * GH);
  const E4 = []; for (let k = 0; k < N; k += 4) E4.push(E[k]);
  const ph = [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28];
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const x = gx0 + i * CELL, z = gz0 + j * CELL;
    let bd = 1e18, bi = 0, sw = 0, se = 0;
    for (let k = 0, q = 0; k < N; k += 4, q++) { const dx = X[k] - x, dz = Z[k] - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = k; } const w = 1 / ((d + 9) * (d + 9)); sw += w; se += w * E4[q]; }
    for (let k = bi - 3; k <= bi + 3; k++) { const kk = (k + N) % N, dx = X[kk] - x, dz = Z[kk] - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = kk; } }
    const d = Math.sqrt(bd), c = j * GW + i; DI[c] = d; NI[c] = bi;
    const u = d - FW;
    let h = se / sw; // the track's own hills, blended smoothly into the land around it
    if (u > 0) h += 1.3 * (1 - Math.exp(-u / 2.2));                       // snow bank behind the barrier
    h += smooth(6, 40, u) * (1 - smooth(M - 45, M - 8, d)) * (5 + 4 * Math.sin(x * 0.03 + ph[0]) * Math.sin(z * 0.026 + ph[1]) + 2 * Math.sin(x * 0.08 + z * 0.06 + ph[2]));
    HT[c] = h;
  }
  const bil = (A, x, z, out) => {
    const fx = (x - gx0) / CELL, fz = (z - gz0) / CELL;
    if (fx < 0 || fz < 0 || fx >= GW - 1 || fz >= GH - 1) return out;
    const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j, c = j * GW + i;
    return (A[c] * (1 - tx) + A[c + 1] * tx) * (1 - tz) + (A[c + GW] * (1 - tx) + A[c + GW + 1] * tx) * tz;
  };
  const H = (x, z) => bil(HT, x, z, 0);
  // jump ramps sit on top of the snow: a curved kicker rising to a sharp lip
  const rampAt = (x, z) => {
    for (const r of ramps) {
      const i = r.i, dx = x - X[i], dz = z - Z[i], a = dx * TX[i] + dz * TZ[i];
      if (a < 0 || a > r.L) continue;
      if (Math.abs(dx * TZ[i] - dz * TX[i] - r.bc) > r.w / 2) continue;
      return r.h * Math.pow(a / r.L, 1.4);
    }
    return 0;
  };
  const Gd = (x, z) => H(x, z) + rampAt(x, z);
  const D = (x, z) => bil(DI, x, z, 999);
  const nearest = (x, z) => { const i = Math.round((x - gx0) / CELL), j = Math.round((z - gz0) / CELL); if (i < 0 || j < 0 || i >= GW || j >= GH) return 0; return NI[j * GW + i]; };
  // exact local lookup around a hint index: {i, u (signed offset along n=(TZ,-TX)), d}
  const Q = { i: 0, u: 0, d: 0 };
  const trackAt = (x, z, hint) => {
    if (hint == null || hint < 0) hint = nearest(x, z);
    let bi = hint, bd = 1e18;
    for (let k = -30; k <= 30; k++) { const kk = (hint + k + N) % N, dx = X[kk] - x, dz = Z[kk] - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = kk; } }
    if (bd > 900) return trackAt(x, z, nearest(x, z) === hint ? (hint + 61) % N : nearest(x, z));
    Q.i = bi; Q.u = (x - X[bi]) * TZ[bi] - (z - Z[bi]) * TX[bi]; Q.d = Math.sqrt(bd); return Q;
  };
  return { key: diffKey, P, L, W, FW, fenceW: FW, X, Z, TX, TZ, K, N, H, D, G: Gd, E, ramps, rampAt, nearest, trackAt, M, bbox: [gx0, gz0, gx0 + (GW - 1) * CELL, gz0 + (GH - 1) * CELL], rnd, seed: seedStr,
    obstacles: [], grid: new Map(), gates: [], eggs: [], coins: [], sectors: [Math.round(L / 3), Math.round(2 * L / 3), L] };
}
const at = (i) => ((i % C.N) + C.N) % C.N;
// point on the track: index i, offset u along the normal
function trackPt(i, u, out = { x: 0, z: 0 }) { i = at(Math.round(i)); out.x = C.X[i] + C.TZ[i] * u; out.z = C.Z[i] - C.TX[i] * u; out.i = i; return out; }

// ---------------------------------------------------------------- course meshes
const world = new THREE.Group(); scene.add(world);
function clearWorld() { CHUNKS.length = 0; world.traverse((o) => { if (o.geometry && !o.userData.shared) o.geometry.dispose(); }); world.clear(); }

function corduroyTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 4) { x.fillStyle = `rgba(150,170,205,${0.10 + Math.random() * 0.06})`; x.fillRect(i, 0, 2, 256); }
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(120,140,180,${Math.random() * 0.12})`; x.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t;
}
const CORD = corduroyTex();
// ground material: starts with the drawn corduroy, swapped for the downloaded snow texture once it arrives
const GROUND_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, map: CORD, roughness: .82, metalness: 0 });
async function loadSnow() {
  try {
    const [cb, nb] = await Promise.all([getBytes('assets/snow/snow_col.jpg'), getBytes('assets/snow/snow_nor.jpg')]);
    const tl = new THREE.TextureLoader(), mk = (b) => tl.loadAsync(URL.createObjectURL(new Blob([b], { type: 'image/jpeg' })));
    const [ct, nt] = await Promise.all([mk(cb), mk(nb)]);
    for (const t of [ct, nt]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; }
    ct.colorSpace = THREE.SRGBColorSpace;
    GROUND_MAT.map = ct; GROUND_MAT.normalMap = nt; GROUND_MAT.normalScale.set(0.7, 0.7); GROUND_MAT.roughness = .9; GROUND_MAT.needsUpdate = true;
  } catch (e) { console.warn('snow', e); }
}

function buildTerrain() {
  const { H, D, W, FW, bbox } = C, STEP = 2.5;
  const nx = Math.floor((bbox[2] - bbox[0]) / STEP) + 1, nz = Math.floor((bbox[3] - bbox[1]) / STEP) + 1;
  const pos = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2);
  const cPiste = new THREE.Color('#d9e5f4'), cOff = new THREE.Color('#ffffff'), cDeep = new THREE.Color('#e8f0fa'), tc = new THREE.Color();
  let k = 0;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
    const x = bbox[0] + i * STEP, z = bbox[1] + j * STEP, y = H(x, z), off = D(x, z) - W / 2;
    pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
    tc.copy(cPiste).lerp(cOff, smooth(-0.4, 1.6, off)).lerp(cDeep, smooth(20, 90, off));
    col[k * 3] = tc.r; col[k * 3 + 1] = tc.g; col[k * 3 + 2] = tc.b;
    uv[k * 2] = x / 3; uv[k * 2 + 1] = z / 3;
  }
  const idx = [];
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c2 = a + nx, d = c2 + 1; idx.push(a, c2, b, b, c2, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, GROUND_MAT);
  m.receiveShadow = true; world.add(m);
  // endless snowfield beyond the mapped area
  const far = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ color: '#d3e2f3', roughness: 1 }));
  far.rotation.x = -Math.PI / 2; let minY = 0; for (let i = 0; i < C.N; i++) minY = Math.min(minY, C.E[i]); far.position.y = minY - 3; world.add(far); // below the lowest dip of the track
  // the racing surface: groomed lane with dashed centre line at the start like a real stage
}

function buildRamps() {
  const { H, X, Z, TX, TZ } = C, pos = [], col = [];
  const white = [1, 1, 1], blue = [0.11, 0.37, 0.82], navy = [0.04, 0.12, 0.24];
  const P = (r, a, b, y) => { const i = r.i, x = X[i] + TX[i] * a + TZ[i] * b, z = Z[i] + TZ[i] * a - TX[i] * b; return [x, (y == null ? H(x, z) + r.h * Math.pow(a / r.L, 1.4) : y(x, z)) + 0.02, z]; };
  const quad = (a, b, c, d, cl) => { for (const v of [a, b, c, a, c, d]) pos.push(...v); for (let k = 0; k < 6; k++) col.push(...cl); };
  for (const r of C.ramps) {
    const b0 = r.bc - r.w / 2, b1 = r.bc + r.w / 2, n = 14, ground = (x, z) => H(x, z) - 0.05;
    for (let k = 0; k < n; k++) {
      const a0 = r.L * k / n, a1 = r.L * (k + 1) / n, cl = k >= n - 1 ? navy : (k % 3 === 1 ? blue : white);
      quad(P(r, a0, b0), P(r, a1, b0), P(r, a1, b1), P(r, a0, b1), cl);
      quad(P(r, a0, b0, ground), P(r, a1, b0, ground), P(r, a1, b0), P(r, a0, b0), blue);   // side walls
      quad(P(r, a0, b1), P(r, a1, b1), P(r, a1, b1, ground), P(r, a0, b1, ground), blue);
    }
    quad(P(r, r.L, b0), P(r, r.L, b1), P(r, r.L, b1, ground), P(r, r.L, b0, ground), navy); // the lip face
    // little flags on the lip so you can see the kicker from far away
    for (const b of [b0, b1]) { const q = P(r, r.L, b), f = flagMesh('#1d5fd1'); f.position.set(q[0], q[1], q[2]); f.rotation.y = Math.atan2(TX[r.i], TZ[r.i]) + Math.PI / 2; world.add(f); }
    // coins in the air over every jump
    for (let k = 1; k <= 3; k++) { const q = P(r, r.L + 4 + k * 4, r.bc), m = coinMesh(); m.position.set(q[0], H(q[0], q[2]) + 1.2 + [0, 1.6, 1.9, 1.2][k], q[2]); world.add(m); (C.airCoins ||= []).push(m); }
  }
  if (!pos.length) return;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 }));
  m.castShadow = m.receiveShadow = true; world.add(m);
}
function buildFences() {
  const { H, N, FW, X, Z, TX, TZ } = C;
  const red = new THREE.Color('#1d5fd1'), white = new THREE.Color('#ffffff');
  for (const side of [-1, 1]) {
    const pos = [], col = [], idx = []; let n = 0;
    for (let i = 0; i <= N; i += 2) {
      const ii = i % N, x = X[ii] + TZ[ii] * FW * side, z = Z[ii] - TX[ii] * FW * side, y = H(x, z);
      const c = (Math.floor(i / 6) % 2) ? red : white;
      pos.push(x, y + 0.05, z, x, y + 0.95, z); col.push(c.r, c.g, c.b, c.r, c.g, c.b);
      if (n > 0) { const a = (n - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      n++;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .8 }));
    m.castShadow = true; world.add(m);
  }
  const postG = new THREE.CylinderGeometry(0.05, 0.05, 1.2, 5);
  const cnt = Math.ceil(N / 6) * 2 + 2, im = new THREE.InstancedMesh(postG, new THREE.MeshStandardMaterial({ color: '#2b2b2e' }), cnt);
  const mm = new THREE.Matrix4(); let k = 0;
  for (let i = 0; i < N && k < cnt - 1; i += 6) for (const side of [-1, 1]) { const x = X[i] + TZ[i] * FW * side, z = Z[i] - TX[i] * FW * side; mm.makeTranslation(x, H(x, z) + 0.6, z); im.setMatrixAt(k++, mm); }
  im.count = k; im.castShadow = true; world.add(im);
  // dashed start/finish line
  const dash = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  for (let u = -C.W / 2 + 0.6; u < C.W / 2; u += 1.4) {
    const p = trackPt(0, u), m = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.35), dash);
    m.rotation.set(-Math.PI / 2, 0, Math.atan2(C.TX[0], C.TZ[0]) + Math.PI / 2); m.position.set(p.x, H(p.x, p.z) + 0.03, p.z); world.add(m);
  }
}

const gkey = (x, z) => (Math.floor(x / 10) + 5000) * 10007 + Math.floor(z / 10) + 5000;
function addObstacle(x, z, r, kind, data) {
  const o = { x, z, r, kind, ...data }; C.obstacles.push(o);
  for (const dx of [-10, 0, 10]) for (const dz of [-10, 0, 10]) { const k = gkey(x + dx, z + dz); if (!C.grid.has(k)) C.grid.set(k, []); const l = C.grid.get(k); if (!l.includes(o)) l.push(o); }
  return o;
}

const _pp = new THREE.Vector3();
// trees and rocks: full models close by, lighter ones further off (the difference is under a pixel or two), nothing behind the camera except what can throw a shadow
const CHUNKS = [], LOD = { x: 1e9, z: 1e9, a: 9 };
const LOD_NEAR = PHONE ? 26 : 42, LOD_MID = PHONE ? 70 : 105;
// the same model with its corners pulled onto a grid: triangles that shrink to nothing are dropped
function lighter(geo, cells) {
  const key = '_l' + cells; if (geo.userData[key]) return geo.userData[key];
  geo.computeBoundingBox(); const s = geo.boundingBox.getSize(new THREE.Vector3()), q = Math.max(s.x, s.y, s.z) / cells;
  const g0 = geo.index ? geo.toNonIndexed() : geo, p = g0.attributes.position, n = p.count, keep = [], id = new Array(n), sum = new Map();
  for (let i = 0; i < n; i++) { const k = id[i] = Math.round(p.getX(i) / q) + '|' + Math.round(p.getY(i) / q) + '|' + Math.round(p.getZ(i) / q); let e = sum.get(k); if (!e) sum.set(k, e = [0, 0, 0, 0]); e[0] += p.getX(i); e[1] += p.getY(i); e[2] += p.getZ(i); e[3]++; }
  const seen = new Set();
  for (let i = 0; i < n; i += 3) { const a = id[i], b = id[i + 1], c = id[i + 2]; if (a === b || b === c || a === c) continue; const t = [a, b, c].sort().join('/'); if (seen.has(t)) continue; seen.add(t); keep.push(i, i + 1, i + 2); }
  const g = new THREE.BufferGeometry();
  for (const [name, at0] of Object.entries(g0.attributes)) {
    const z = at0.itemSize, out = new Float32Array(keep.length * z);
    keep.forEach((i, j) => { if (name === 'position') { const e = sum.get(id[i]); for (let k = 0; k < 3; k++) out[j * 3 + k] = e[k] / e[3]; } else for (let k = 0; k < z; k++) out[j * z + k] = at0.getComponent(i, k); });
    g.setAttribute(name, new THREE.BufferAttribute(out, z));
  }
  for (const r of g0.groups) { let from = -1, cnt = 0; keep.forEach((i, j) => { if (i >= r.start && i < r.start + r.count) { if (from < 0) from = j; cnt++; } }); if (cnt) g.addGroup(from, cnt, r.materialIndex); } // several materials on one model
  g.computeVertexNormals(); return geo.userData[key] = g;
}
function instanceSet(asset, transforms, shadow = true) {
  if (!asset || !transforms.length) return;
  const n = transforms.length, set = { n, m: new Float32Array(n * 16), parts: [] }; transforms.forEach((m, i) => m.toArray(set.m, i * 16));
  for (const p of asset.parts) set.parts.push((p.lods || [p.geo, lighter(p.geo, 36), lighter(p.geo, 20)]).map((g, k) => {
    const im = new THREE.InstancedMesh(g, p.mats ? p.mats[k] : p.mat, n); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.count = 0; im.frustumCulled = false; im.castShadow = shadow && !k; im.receiveShadow = k < 2; im.userData.shared = true; world.add(im); return im;
  }));
  CHUNKS.push(set); LOD.x = 1e9;
}
const CULL = PHONE ? 165 : 255;
function cullChunks(x, z) {
  camera.getWorldDirection(_pp); const flat = Math.hypot(_pp.x, _pp.z), a = Math.atan2(_pp.x, _pp.z); let da = Math.abs(a - LOD.a); if (da > Math.PI) da = 2 * Math.PI - da;
  if (Math.hypot(x - LOD.x, z - LOD.z) < 3 && da < 0.06 && CHUNKS.length === LOD.n) return;
  LOD.x = x; LOD.z = z; LOD.a = a; LOD.n = CHUNKS.length;
  const dx = _pp.x / (flat || 1), dz = _pp.z / (flat || 1), half = Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect) + 0.12, cs = Math.cos(Math.min(half, 1.5)), all = flat < 0.75;
  for (const s of CHUNKS) {
    const c = [0, 0, 0];
    for (let i = 0; i < s.n; i++) {
      const o = i * 16, ex = s.m[o + 12] - x, ez = s.m[o + 14] - z, d = Math.hypot(ex, ez); if (d > CULL) continue;
      const k = d < LOD_NEAR ? 0 : d < LOD_MID ? 1 : 2;
      if (k && !all && ((ex + dx * 12) * dx + (ez + dz * 12) * dz) < cs * Math.hypot(ex + dx * 12, ez + dz * 12)) continue; // out of view
      const j = c[k]++ * 16; for (const p of s.parts) { const b = p[k].instanceMatrix.array; for (let q = 0; q < 16; q++) b[j + q] = s.m[o + q]; }
    }
    for (const p of s.parts) p.forEach((im, k) => { im.count = c[k]; im.visible = c[k] > 0; const t = im.instanceMatrix; t.clearUpdateRanges(); t.addUpdateRange(0, c[k] * 16); t.needsUpdate = true; });
  }
}

function populate() {
  const { H, D, W, FW, N, K, rnd, bbox } = C;
  const trees = {}, rocks = {};
  const treeNames = ['Fir_1', 'Fir_2', 'Fir_3', 'Fir_4', 'Fir_2'].filter((n) => NAT[n]);
  const rockNames = ['Rock_Snow_1', 'Rock_Snow_2', 'Rock_Snow_3', 'Rock_Snow_4', 'Rock_Snow_5', 'Rock_Snow_6', 'Rock_Snow_7'].filter((n) => NAT[n]);
  const push = (bag, name, m) => { (bag[name] ||= []).push(m); };
  const m4 = (x, y, z, s, ry) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(Y, ry), new THREE.Vector3(s, s, s));
  const start = trackPt(0, 0);
  const keepClear = (x, z) => liftDist(x, z) < 9 || Math.hypot(x - start.x, z - start.z) < 22;
  // forest all around (and inside) the loop: hides the far side of the track like a real stage
  for (let z = bbox[1] + 4; z < bbox[3] - 4; z += 5.5) for (let x = bbox[0] + 4; x < bbox[2] - 4; x += 5.5) {
    const xx = x + (rnd() - .5) * 4.5, zz = z + (rnd() - .5) * 4.5, d = D(xx, zz);
    if (d < FW + 3.5 || d > C.M - 12) continue;
    const pr = (d < 25 ? 0.42 : d < 60 ? 0.17 : 0.06) * (PHONE ? 0.6 : 1);
    if (rnd() > pr || keepClear(xx, zz)) continue;
    const name = treeNames[rnd() * treeNames.length | 0], a = NAT[name];
    const hTarget = 6 + rnd() * 7, s = hTarget / (a.box.max.y - a.box.min.y);
    push(trees, name, m4(xx, H(xx, zz) - 0.3, zz, s, rnd() * 6.28));
  }
  // rocks on the racing line edges: mostly on the apex / exit of corners
  for (let i = 45; C.P.rocks && i < N - 25; i += 14 + (rnd() * 26 | 0)) {
    if (C.ramps.some((r) => { const d = (i - r.i + N) % N; return d < 55 || d > N - 15; })) continue;
    const k = K[i], corner = Math.abs(k) > 1 / 40;
    if (!corner && rnd() < 0.55) continue;
    const inside = corner ? -Math.sign(k) : (rnd() < .5 ? -1 : 1);
    const side = rnd() < 0.65 ? inside : -inside;
    const u = side * (W / 2 - 0.5 - rnd() * 1.0), p = trackPt(i + (rnd() * 6 | 0), u);
    const name = rockNames[rnd() * rockNames.length | 0], a = NAT[name];
    const w = Math.max(a.box.max.x - a.box.min.x, a.box.max.z - a.box.min.z), target = 0.7 + rnd() * 0.7;
    push(rocks, name, m4(p.x, H(p.x, p.z) - 0.15, p.z, target / w, rnd() * 6.28));
    addObstacle(p.x, p.z, target * 0.42, 'rock');
  }
  // decoration behind the barriers
  for (let n = 0; n < 220; n++) {
    const x = bbox[0] + rnd() * (bbox[2] - bbox[0]), z = bbox[1] + rnd() * (bbox[3] - bbox[1]), d = D(x, z);
    if (d < FW + 2 || d > 70 || keepClear(x, z)) continue;
    const name = rockNames[rnd() * rockNames.length | 0], a = NAT[name]; if (!a) continue;
    const w = Math.max(a.box.max.x - a.box.min.x, a.box.max.z - a.box.min.z), t = 1 + rnd() * 3;
    push(rocks, name, m4(x, H(x, z) - 0.2, z, t / w, rnd() * 6.28));
  }
  for (const n in trees) instanceSet(NAT[n], trees[n]);
  for (const n in rocks) instanceSet(NAT[n], rocks[n]);
}

function flagMesh(color) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.9, 6), new THREE.MeshStandardMaterial({ color }));
  pole.position.y = 0.95; g.add(pole);
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.55), new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: .6 }));
  fl.position.set(0.36, 1.55, 0); g.add(fl);
  g.traverse((o) => o.castShadow = true); return g;
}
function banner(x, z, width, text, colorA = '#1d5fd1', yaw = 0) {
  const { H } = C; const y = H(x, z);
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = yaw;
  const mat = new THREE.MeshStandardMaterial({ color: '#333', metalness: .4, roughness: .5 });
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 5.2, 8), mat); p.position.set(s * width / 2, 2.6, 0); p.castShadow = true; g.add(p); }
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const x2 = c.getContext('2d');
  x2.fillStyle = colorA; x2.fillRect(0, 0, 1024, 128); x2.fillStyle = '#fff'; x2.font = '900 84px system-ui'; x2.textAlign = 'center'; x2.textBaseline = 'middle';
  for (let i = 0; i < 16; i++) { x2.fillStyle = i % 2 ? '#111' : '#fff'; x2.fillRect(i * 64, 0, 64, 14); x2.fillRect(i * 64 + (i % 2 ? -64 : 0) + 64, 114, 64, 14); }
  x2.fillStyle = '#fff'; x2.fillText(text, 512, 66);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const b = new THREE.Mesh(new THREE.PlaneGeometry(width, width / 8), new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide }));
  b.position.y = 5.2 - width / 16; b.rotation.y = Math.PI; g.add(b);
  world.add(g); return g;
}

function buildGates() {
  C.gates = [];
  const yaw = (i) => Math.atan2(C.TX[at(i)], C.TZ[at(i)]);
  for (let k = 0; k < 2; k++) { const i = C.sectors[k], p = trackPt(i, 0); banner(p.x, p.z, C.FW * 2 + 0.6, 'SECTOR ' + (k + 1), 'rgba(20,40,80,1)', yaw(i)); }
  if (!PROPS.arch) { const p = trackPt(0, 0); banner(p.x, p.z, C.FW * 2 + 0.6, 'START  ·  FINISH', '#1d5fd1', yaw(0)); }
}

// ---------------------------------------------------------------- log cabin: every log, board and stone is built here
let _cabin = null;
function makeCabin() {
  const W = 9, D = 6.4, R = .215, ST = .385, ROWS = 9, FY = .55, WT = FY + ROWS * ST, SL = .577, FR = D / 2 + 1.75, BK = D / 2 + .7, SX = W / 2 + .85, RIDGE = WT + D / 2 * SL + .2;
  const seg = PHONE ? 8 : 12, r = mulberry(4242), wood = [], stone = [], glass = [], snow = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = (x, y, z) => new THREE.Vector3(x, y, z);
  // kind: 0 board, 1 wall log (dark where it meets the next one), 2 loose log. The shader reads the place inside each piece
  const put = (list, g, x, y, z, rx, ry, rz, kind = 0, tone = 1) => {
    if (g.index) g = g.toNonIndexed(); const p = g.attributes.position, n = g.attributes.normal, L = new Float32Array(p.count * 4), K = new Float32Array(p.count * 2), sd = r() * 60;
    for (let i = 0; i < p.count; i++) { L.set([p.getX(i), p.getY(i), p.getZ(i), sd], i * 4); K.set([kind + (Math.abs(n.getX(i)) > .9 && kind ? .5 : 0), tone * (.86 + (sd % 1) * .28)], i * 2); }
    g.setAttribute('aL', new THREE.BufferAttribute(L, 4)); g.setAttribute('aK', new THREE.BufferAttribute(K, 2)); g.deleteAttribute('uv');
    g.applyMatrix4(M.compose(V(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), V(1, 1, 1))); list.push(g);
  };
  const log = (len, rad, x, y, z, ry, kind = 1, tone = 1, rz = 0) => { if (len > .05) put(wood, new THREE.CylinderGeometry(rad * (.96 + r() * .08), rad * (.96 + r() * .08), len, seg).rotateZ(Math.PI / 2), x, y, z, 0, ry, rz, kind, tone); };
  const board = (w, h, d, x, y, z, tone = 1, rx = 0, ry = 0, rz = 0) => put(wood, w >= h ? new THREE.BoxGeometry(w, h, d) : new THREE.BoxGeometry(h, w, d).rotateY(0), x, y, z, rx, ry, w >= h ? rz : rz + Math.PI / 2, 0, tone);
  const roofY = (z) => RIDGE - Math.abs(z) * SL;
  // openings: wall, centre, width, from, to
  const OPEN = [['f', -1.9, 1.1, FY - .1, FY + 2.15], ['f', 1.45, 1.9, FY + .95, FY + 2.25], ['b', -1.6, 1.3, FY + .95, FY + 2.2], ['l', 0, 1.7, FY + .95, FY + 2.25], ['r', .35, 1.7, FY + .95, FY + 2.25]];
  const row = (wall, y, a, b) => { // one log, cut where there is a door or a window
    let parts = [[a, b]];
    for (const [w, c, wd, y0, y1] of OPEN) if (w === wall && y > y0 - .05 && y < y1 + .05) parts = parts.flatMap(([p, q]) => [[p, Math.min(q, c - wd / 2)], [Math.max(p, c + wd / 2), q]].filter(([m, n]) => n - m > .05));
    for (const [p, q] of parts) { const m = (p + q) / 2, l = q - p; if (wall === 'f' || wall === 'b') log(l, R, m, y, wall === 'f' ? D / 2 : -D / 2, 0); else log(l, R, wall === 'r' ? W / 2 : -W / 2, y, m, Math.PI / 2 * -1); }
  };
  for (let i = 0; i < ROWS; i++) { const y = FY + ST * (i + .5), e = .42 + r() * .08; row('f', y, -W / 2 - e, W / 2 + e); row('b', y, -W / 2 - e, W / 2 + e); if (i < ROWS - 1) for (const w of ['l', 'r']) row(w, y + ST / 2, -D / 2 - e, D / 2 + e); }
  for (let y = WT; y < RIDGE - .3; y += ST) { const h = (RIDGE - .22 - y) / SL - .1; for (const w of ['l', 'r']) row(w, y, -h, h); } // gables
  log(SX * 2 - .1, .17, 0, RIDGE - .32, 0, 0, 2, .8); for (const z of [-D / 2, D / 2, FR - .35]) log(SX * 2 - .1, .15, 0, roofY(z) - .34, z, 0, 2, .8); // beams under the roof
  const ang = Math.atan(SL), slab = (z0, z1) => { const s = z1 > 0 ? 1 : -1, n = PHONE ? 6 : 9, len = Math.abs(z1) / Math.cos(ang); for (let i = 0; i < n; i++) { const w = SX * 2 / n; board(w - .015, .07, len, -SX + w * (i + .5), roofY(z1 / 2) - .1, z1 / 2, .72, s * ang); } };
  slab(0, FR); slab(0, -BK);
  for (const x of [-SX, SX]) for (const z of [FR, -BK]) { const s = z > 0 ? 1 : -1, len = Math.abs(z) / Math.cos(ang) + .05; put(wood, new THREE.BoxGeometry(len, .24, .07), x, roofY(z / 2) - .15, z / 2, 0, -Math.PI / 2 * s, -ang, 0, .62); }
  for (const z of [FR, -BK]) board(SX * 2, .2, .06, 0, roofY(z) - .15, z, .62);
  // porch: deck, posts with braces, rail and steps
  const PZ = FR - .35; for (let i = 0; i < 9; i++) board(W + .3, .07, .2, 0, FY - .1, D / 2 + .1 + i * .215, .8 + r() * .15);
  board(W + .3, .3, .07, 0, FY - .28, PZ + .25, .6);
  const posts = [-W / 2 + .05, -2.75, -1.05, W / 2 - .05]; for (const x of posts) { const h = roofY(PZ) - .45 - FY; put(wood, new THREE.CylinderGeometry(.115, .125, h, seg).rotateZ(Math.PI / 2), x, FY + h / 2, PZ, 0, 0, Math.PI / 2, 2, .85); for (const s of [-1, 1]) if (Math.abs(x + s * .3) < W / 2) log(.7, .055, x + s * .24, roofY(PZ) - .7, PZ, 0, 2, .8, s * .8); }
  for (const [a, b] of [[posts[0], posts[1]], [posts[2], posts[3]]]) { log(b - a, .06, (a + b) / 2, FY + .92, PZ, 0, 2, .9); log(b - a, .05, (a + b) / 2, FY + .22, PZ, 0, 2, .9); const n = Math.round((b - a) / .3); for (let i = 1; i < n; i++) put(wood, new THREE.CylinderGeometry(.032, .036, .7, 6).rotateZ(Math.PI / 2), a + (b - a) * i / n, FY + .57, PZ, 0, 0, Math.PI / 2, 2, .9); }
  for (let i = 0; i < 3; i++) board(1.6, .08, .34, -1.9, FY - .28 - i * .19, PZ + .42 + i * .3, .8);
  // windows and door
  const side = { f: [0, D / 2], b: [Math.PI, D / 2], l: [-Math.PI / 2, W / 2], r: [Math.PI / 2, W / 2] };
  OPEN.forEach(([w, c, wd, y0, y1], k) => {
    const [ry, off] = side[w], cs = Math.cos(ry), sn = Math.sin(ry), cc = w === 'b' ? -c : w === 'r' ? -c : c;
    const at = (list, g, x, y, z, kind, tone, rz = 0) => put(list, g, (cc + x) * cs + (off + z) * sn, y, -(cc + x) * sn + (off + z) * cs, 0, ry, rz, kind, tone);
    const h = y1 - y0, m = (y0 + y1) / 2, bar = (a, b, d, x, y, z, t = .6) => a >= b ? at(wood, new THREE.BoxGeometry(a, b, d), x, y, z, 0, t) : at(wood, new THREE.BoxGeometry(b, a, d), x, y, z, 0, t, Math.PI / 2);
    bar(wd + .34, .17, .14, 0, y1 + .05, .2); for (const s of [-1, 1]) bar(.16, h + .1, .14, s * (wd / 2 + .06), m, .2);
    if (!k) { for (let i = 0; i < 5; i++) bar(wd / 5 - .012, h - .06, .07, (i - 2) * wd / 5, m, .06, .5 + r() * .12); for (const y of [y0 + .45, y1 - .45]) bar(wd - .06, .15, .04, 0, y, .11, .42); at(glass, new THREE.BoxGeometry(.05, .2, .05), wd / 2 - .16, m - .05, .16, 0, .02); return; }
    at(glass, new THREE.BoxGeometry(wd, h, .02), 0, m, .02, 0, 1); bar(wd + .4, .1, .3, 0, y0 - .05, .24);
    bar(.055, h, .06, 0, m, .07, .5); bar(wd, .05, .06, 0, m + h * .12, .07, .5); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) bar(.17, h + .06, .05, s * (wd / 2 + .24 + i * .185), m, .24, .45 + r() * .08); // shutters
    const sg = new THREE.SphereGeometry(.5, 14, 6, 0, 6.283, 0, 1.571); sg.scale(wd + .3, .2, .3); at(snow, sg, 0, y0 - .005, .25, 0, 1);
  });
  // firewood under the front window
  for (let k = 0, y = FY + .03; k < 4; k++) for (let i = 0; i < 9 - (k % 2); i++) log(.42, .085, .45 + (i + (k % 2) / 2) * .175, y + k * .152, D / 2 + .48, Math.PI / 2, 2, 1.15);
  // stone footing and chimney
  const rough = (g, a) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, x + a * Math.sin(y * 7 + z * 5), y, z + a * Math.sin(y * 6 + x * 5)); } g.computeVertexNormals(); return g; };
  put(stone, new THREE.BoxGeometry(W + .35, 2.6, D + .35), 0, FY - 1.32, 0, 0, 0, 0); put(stone, new THREE.BoxGeometry(W + .1, 2, 1.6), 0, FY - 1.32, D / 2 + .85, 0, 0, 0);
  const CX = 2.5, CZ = -1.15, ct = RIDGE + 1.15; put(stone, rough(new THREE.BoxGeometry(1.05, ct - 2, .95, 5, 14, 5), .025), CX, 1 + ct / 2, CZ, 0, 0, 0); put(stone, new THREE.BoxGeometry(1.25, .16, 1.15), CX, ct + .05, CZ, 0, 0, 0);
  // thick snow on the roof: one soft sheet over both sides, rounded and hanging at the edges
  const bump = (x, z) => Math.sin(x * 1.7 + z * .6) * .35 + Math.sin(x * .8 - z * 1.9 + 2) * .4 + Math.sin(x * 3.1 + z * 2.7) * .15;
  { const nx = PHONE ? 34 : 60, nz = PHONE ? 30 : 48, P = [], I = [], ex = SX + .1, z0 = -BK - .13, z1 = FR + .13;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const ease = (t) => .5 - .5 * Math.cos(Math.PI * (t * .5 + .5 * t * t * (3 - 2 * t))), u = ease(i / nx), v = ease(j / nz); let x = -ex + 2 * ex * u, z = z0 + (z1 - z0) * v; const dx = Math.min(x + ex, ex - x), dz = Math.min(z - z0, z1 - z), d = Math.min(dx, dz), k = Math.sqrt(1 - (1 - clamp(d / .34, 0, 1)) ** 2);
      const ry = RIDGE - Math.sqrt(z * z + .12) * SL + .1; P.push(x, ry - .13 + k * (.46 + .09 * bump(x, z)) - (1 - k) * .07 * (1 + bump(x * 2, z)), z); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); put(snow, g, 0, 0, 0, 0, 0, 0); }
  const heap = (x, y, z, a, h, b) => { const g = new THREE.SphereGeometry(1, 16, 7, 0, 6.283, 0, 1.571); g.scale(a, h, b); put(snow, g, x, y, z, 0, 0, 0); };
  heap(CX, ct + .12, CZ, .62, .24, .57); heap(1.15, FY + .6, D / 2 + .5, .85, .13, .26); for (const [a, b] of [[posts[0], posts[1]], [posts[2], posts[3]]]) heap((a + b) / 2, FY + .95, PZ, (b - a) / 2 - .1, .09, .09);
  for (let i = 0; i < 3; i++) heap(-1.9, FY - .24 - i * .19, PZ + .46 + i * .3, .78, .06, .15);
  for (const z of [FR + .04, -BK - .04]) for (let i = 0; i < (PHONE ? 16 : 30); i++) { const l = .1 + r() * r() * .5; put(snow, new THREE.ConeGeometry(.026 + l * .035, l, 6).rotateX(Math.PI), (r() * 2 - 1) * (SX - .1), roofY(z) - .1 - l / 2, z, 0, 0, 0, 0, .5); } // icicles
  const mat = (o, body, extra = '') => { const m = new THREE.MeshStandardMaterial(o); m.customProgramCacheKey = () => 'cabin' + body.length; m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aL; attribute vec2 aK; varying vec4 vL; varying vec2 vK; varying vec3 vO; varying vec3 vN2;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = aL; vK = aK; vO = position; vN2 = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vL; varying vec2 vK; varying vec3 vO; varying vec3 vN2;' + NOISE).replace('#include <color_fragment>', '#include <color_fragment>\n' + body).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + extra); }; return m; };
  const woodM = mat({ roughness: .86 }, `
    float kd = floor(vK.x + .01), en = step(.3, fract(vK.x + .01)), rr = length(vL.yz);
    vec3 q = vec3(vL.x * .9 + vL.w, vL.y * 11., vL.z * 11.);
    float gr = fb(q), fine = vn(q * vec3(3., 4., 4.)), crk = smoothstep(.0, .05, abs(vn(vec3(vL.x * .7 + vL.w * 3., vL.yz * 8.)) - .5));
    vec3 col = mix(vec3(.17, .085, .04), vec3(.46, .27, .14), gr * .8 + fine * .25) * (.62 + .38 * crk);
    float kn = vn(vec3(vL.x * 2.2 + vL.w, vL.yz * 3.)); col *= 1. - .5 * smoothstep(.83, .92, kn);
    vec3 ends = mix(vec3(.34, .2, .1), vec3(.62, .44, .26), .5 + .5 * sin(rr * 150. + fb(vec3(vL.yz * 9., vL.w)) * 7.)) * (.75 + .25 * smoothstep(.2, .0, abs(rr - .09)));
    col = mix(col, ends, en);
    if (kd == 1. && en < .5) col *= mix(1., .3, smoothstep(.62, .97, abs(vL.y) / max(rr, .001)));
    float dust = smoothstep(.55, .9, normalize(vN2).y + (fb(vO * 6.) - .5) * .8) * (kd == 1. ? .55 * (1. - smoothstep(4.25, 4.5, abs(vO.x)) * -.6) * step(4.3, abs(vO.x)) : 0.);
    diffuseColor.rgb = mix(col * vK.y, vec3(.88, .92, .98), clamp(dust, 0., 1.));`);
  const stoneM = mat({ roughness: .95 }, `
    vec3 an = abs(normalize(vN2)); vec2 g = an.x > an.z && an.x > an.y ? vO.zy : an.y > an.z ? vO.xz : vO.xy; g *= vec2(2.3, 3.4); g += .25 * vec2(vn(vec3(g, 1.)), vn(vec3(g, 5.)));
    vec2 ip = floor(g), f = fract(g); float d1 = 9., d2 = 9., id = 0.;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)); vec2 h = .15 + .7 * vec2(nh(vec3(ip + o, 2.7)), nh(vec3(ip + o, 9.1))); float d = length(o + h - f); if (d < d1) { d2 = d1; d1 = d; id = nh(vec3(ip + o, 4.4)); } else d2 = min(d2, d); }
    float jt = smoothstep(.03, .14, d2 - d1);
    vec3 st = mix(vec3(.2, .19, .185), vec3(.45, .42, .38), id) * (.6 + .7 * fb(vO * 7.));
    diffuseColor.rgb = mix(vec3(.13, .125, .12), st, jt);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.88, .92, .98), smoothstep(.6, .9, normalize(vN2).y));`);
  const snowM = mat({ roughness: .9 }, `diffuseColor.rgb = mix(vec3(.62, .78, .92), vec3(.9, .935, .985), smoothstep(.45, .95, vK.y)) * (.95 + .08 * vn(vO * 9.));`);
  const glassM = mat({ roughness: .12, metalness: 0, envMapIntensity: 1.2 }, 'diffuseColor.rgb = vec3(.05, .045, .04);', `
    if (vK.y > .5) { float cur = smoothstep(.45, .8, abs(vL.x)) , fo = .5 + .5 * sin(vL.x * 42.); totalEmissiveRadiance += mix(vec3(1., .62, .27) * (.75 - .35 * abs(vL.y) + .25 * vn(vL.xyz * 3. + vL.w)), vec3(.62, .3, .16) * (.55 + .3 * fo), cur) * .85; }`);
  _cabin = [[wood, woodM], [stone, stoneM], [snow, snowM], [glass, glassM]].map(([l, m]) => { const g = mergeGeometries(l); g.computeBoundingSphere(); return { geo: g, mat: m }; });
  return _cabin;
}

// starting hut + top lift station + bottom station
function boxM(w, h, d, color, x, y, z, parent) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: .8 })); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; }
function station(x, z, flip, yaw = 0, cableY = null) {
  let y = 1e9; for (const [dx, dz] of [[-5, -6], [5, -6], [-5, 6], [5, 6], [0, 0]]) y = Math.min(y, C.H(x + dx, z + dz));
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = yaw;
  if (PROPS.shack) { // the cabin from the folder as the station house
    const cab = new THREE.Group(); for (const pt of PROPS.shack) cab.add(propMesh(pt.geo, pt.mat)); cab.scale.setScalar(0.6); cab.position.y = -0.2; cab.rotation.y = flip > 0 ? 0 : Math.PI; g.add(cab);
  } else {
    const cab = new THREE.Group(); for (const pt of _cabin || makeCabin()) cab.add(propMesh(pt.geo, pt.mat)); cab.scale.setScalar(1.05); { const hs = [[-4, -4], [4, -4], [-4, 4], [4, 4], [0, 0]].map(([dx, dz]) => C.H(x + dx, z + dz) - y); cab.position.set(0, (hs.reduce((a, b) => a + b) / 5 + Math.max(...hs)) / 2 - .05, flip * 2.3); } cab.rotation.y = flip > 0 ? Math.PI : 0; g.add(cab); // porch towards the track
  }
  const top = cableY != null ? cableY - y : 9;
  boxM(1.6, top, 1.6, '#555c66', 0, top / 2, flip * 7.5, g);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.2, 6, 20), new THREE.MeshStandardMaterial({ color: '#444', metalness: .6 })); wheel.rotation.x = Math.PI / 2; wheel.position.set(0, top, flip * 7.5); g.add(wheel);
  world.add(g);
}

// ---------------------------------------------------------------- chairlift
const LIFT_T = 5.4; // length of the track preview fly-over before each run
const LIFT = { chairs: null, n: 0, len: 0, a: null, b: null, speed: 5, phase: 0, h: 9.5, rot: 0, right: new THREE.Vector3(1, 0, 0), A: null, B: null };
function liftDist(x, z) {
  if (!LIFT.A) return 1e9;
  const ax = LIFT.A.x, az = LIFT.A.z, bx = LIFT.B.x, bz = LIFT.B.z, vx = bx - ax, vz = bz - az;
  const t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz), 0, 1);
  return Math.hypot(x - (ax + vx * t), z - (az + vz * t));
}
function planLift() {
  // top station just outside the barrier next to the start, line heading out of the loop
  const { D, FW } = C;
  const s0 = trackPt(0, 0);
  let side = 1; { const a = trackPt(0, FW + 12), b = trackPt(0, -(FW + 12)); side = Math.hypot(a.x, a.z) > Math.hypot(b.x, b.z) ? 1 : -1; }
  const top = trackPt(3, side * (FW + 11));
  const base = Math.atan2(top.x - s0.x * 0.0, top.z - s0.z * 0.0);
  let bestA = base, bestScore = -1;
  for (const off of [0, .25, -.25, .5, -.5, .8, -.8, 1.1, -1.1, 1.4, -1.4]) {
    const a = base + off; let ok = 1e9;
    for (let t = 14; t <= 170; t += 4) ok = Math.min(ok, D(top.x + Math.sin(a) * t, top.z + Math.cos(a) * t));
    if (ok > FW + 8) { bestA = a; bestScore = ok; break; }
    if (ok > bestScore) { bestScore = ok; bestA = a; }
  }
  LIFT.B = { x: top.x, z: top.z }; LIFT.A = { x: top.x + Math.sin(bestA) * 170, z: top.z + Math.cos(bestA) * 170 };
}
function buildLift() {
  const { H } = C;
  const A = LIFT.A, B = LIFT.B;
  let yTop = H(B.x, B.z) + LIFT.h, yBot = Math.max(H(A.x, A.z), 0) + LIFT.h;
  { let need = 0; for (let f = 0; f <= 1; f += 0.01) { const x = lerp(A.x, B.x, f), z = lerp(A.z, B.z, f); let gy = -1e9; for (const s2 of [-2.4, 2.4]) gy = Math.max(gy, H(x + Math.cos(LIFT.rot || 0) * s2, z) ); need = Math.max(need, gy + 7 - lerp(yBot, yTop, f)); } yTop += need; yBot += need; } // chairs hang ~3 m below: keep them clear of hills
  LIFT.a = new THREE.Vector3(A.x, yBot, A.z); LIFT.b = new THREE.Vector3(B.x, yTop, B.z);
  LIFT.len = LIFT.a.distanceTo(LIFT.b);
  const dx = (B.x - A.x) / Math.hypot(B.x - A.x, B.z - A.z), dz = (B.z - A.z) / Math.hypot(B.x - A.x, B.z - A.z);
  LIFT.rot = Math.atan2(-dx, -dz); LIFT.right = new THREE.Vector3(Math.cos(LIFT.rot), 0, -Math.sin(LIFT.rot));
  station(B.x + dx * 6, B.z + dz * 6, 1, LIFT.rot, yTop); station(A.x - dx * 6, A.z - dz * 6, -1, LIFT.rot, yBot);
  // towers
  const tmat = new THREE.MeshStandardMaterial({ color: '#6b7380', metalness: .5, roughness: .5 });
  for (let t = 30; t < LIFT.len - 15; t += 45) {
    const f = t / LIFT.len, x = lerp(A.x, B.x, f), z = lerp(A.z, B.z, f), ly = lerp(yBot, yTop, f), gy = H(x, z);
    const tw = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, ly - gy + 0.8, 8), tmat); tw.position.set(x, (ly + gy) / 2 - 0.4, z); tw.castShadow = true; world.add(tw);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.35, 0.5), tmat); arm.position.set(x, ly + 0.3, z); arm.rotation.y = LIFT.rot; arm.castShadow = true; world.add(arm);
  }
  // cables
  const cmat = new THREE.LineBasicMaterial({ color: '#2b2b2b' });
  for (const s of [-2.4, 2.4]) {
    const o = LIFT.right.clone().multiplyScalar(s);
    const g = new THREE.BufferGeometry().setFromPoints([LIFT.a.clone().add(o), LIFT.b.clone().add(o)]);
    world.add(new THREE.Line(g, cmat));
  }
  // chairs: one merged chair model, instanced
  const spacing = 20; LIFT.n = Math.floor(LIFT.len * 2 / spacing);
  const cm = new THREE.MeshStandardMaterial({ color: '#1d5fd1', roughness: .5 });
  LIFT.parts = [new THREE.InstancedMesh(CHAIR.seat, cm, LIFT.n), new THREE.InstancedMesh(CHAIR.metal, tmat, LIFT.n)];
  LIFT.parts.forEach((p) => { p.castShadow = false; p.frustumCulled = false; world.add(p); });
}
// chair model (cable at y=0, rider faces -z): padded bench, backrest, armrests, footrest, safety bar, hanger + grip
const CHAIR = (() => {
  const box = (w, h, d, x, y, z, rx = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); g.translate(x, y, z); return g; };
  const cyl = (r, h, x, y, z, rz = 0, rx = 0) => { const g = new THREE.CylinderGeometry(r, r, h, 8); if (rz) g.rotateZ(rz); if (rx) g.rotateX(rx); g.translate(x, y, z); return g; };
  const seat = mergeGeometries([
    box(2.2, 0.1, 0.55, 0, -2.2, 0.02),            // bench
    box(2.2, 0.6, 0.08, 0, -1.84, 0.3, -0.18),     // backrest
  ]);
  const metal = mergeGeometries([
    cyl(0.045, 2.0, 0, -1.0, 0.32),                // hanger
    box(0.25, 0.22, 0.3, 0, 0.05, 0.32),           // cable grip
    cyl(0.03, 2.3, 0, -2.28, 0.05, Math.PI / 2),   // seat frame
    cyl(0.03, 0.62, -1.12, -1.95, 0.3, 0, -0.18),  // side frames
    cyl(0.03, 0.62, 1.12, -1.95, 0.3, 0, -0.18),
    cyl(0.025, 0.55, -1.12, -2.0, -0.05, 0, Math.PI / 2), // armrests
    cyl(0.025, 0.55, 1.12, -2.0, -0.05, 0, Math.PI / 2),
    cyl(0.025, 2.3, 0, -1.72, -0.38, Math.PI / 2), // safety bar (down)
    cyl(0.025, 0.5, -1.12, -1.86, -0.12, 0, 0.9),
    cyl(0.025, 0.5, 1.12, -1.86, -0.12, 0, 0.9),
    cyl(0.025, 2.0, 0, -2.75, -0.55, Math.PI / 2), // footrest
    cyl(0.02, 0.75, -0.9, -2.33, -0.45, 0, 0.75),
    cyl(0.02, 0.75, 0.9, -2.33, -0.45, 0, 0.75),
  ]);
  return { seat, metal };
})();
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1);
function liftPos(u, out) { // u in [0,2): 0..1 going up (side +), 1..2 coming down (side -)
  u = ((u % 2) + 2) % 2;
  if (u < 1) { out.lerpVectors(LIFT.a, LIFT.b, u); out.addScaledVector(LIFT.right, 2.4); return LIFT.rot; }
  out.lerpVectors(LIFT.b, LIFT.a, u - 1); out.addScaledVector(LIFT.right, -2.4); return LIFT.rot + Math.PI;
}
function updateLift(dt) {
  if (!LIFT.parts) return;
  LIFT.phase += dt * LIFT.speed / LIFT.len;
  for (let i = 0; i < LIFT.n; i++) {
    const u = LIFT.phase + i * 2 / LIFT.n;
    const rot = liftPos(u, _p); _q.setFromAxisAngle(Y, rot); _m.compose(_p, _q, _s);
    for (const p of LIFT.parts) p.setMatrixAt(i, _m);
  }
  for (const p of LIFT.parts) p.instanceMatrix.needsUpdate = true;
}

function eggSpot(i, u) { // a spot behind the barrier that is not near another part of the loop
  for (let k = 0; k < 40; k++) { const p = trackPt(i + k * 7, u); if (C.D(p.x, p.z) > Math.abs(u) - 1 && liftDist(p.x, p.z) > 12) return p; }
  return trackPt(i, u);
}
function buildEggs() {
  const { H, W, FW, L, N, rnd } = C;
  C.eggs = [];
  // gold coin bonus line on red+ (risky line near rocks)
  C.coins = [];

  for (let k = 0; k < 6; k++) {
    const i0 = 60 + rnd() * (N - 120), off = (rnd() - .5) * (W - 4);
    for (let i = 0; i < 5; i++) {
      const p = trackPt(i0 + i * 5, off + Math.sin(i) * 1.2), z = p.z, x = p.x;
      if (C.obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 1.5)) continue;
      const m = coinMesh(); m.position.set(x, H(x, z) + 1.1, z); world.add(m); C.coins.push(m);
    }
  }
  if (C.airCoins) C.coins.push(...C.airCoins);
}

// distant mountains: one ring of ridges with snow on the gentle sides and bare stone on the steep ones
function buildMountains() {
  const A = PHONE ? 420 : 640, Q = PHONE ? 30 : 44, rnd = mulberry(7), per = Array.from({ length: 512 }, rnd);
  const h2 = (i, j, w) => per[(((i % w) + w) % w * 57 + j * 131) & 511];
  const vn = (x, y, w) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); return lerp(lerp(h2(i, j, w), h2(i + 1, j, w), f), lerp(h2(i, j + 1, w), h2(i + 1, j + 1, w), f), g); };
  const P = [], I = [];
  for (let a = 0; a <= A; a++) for (let q = 0; q <= Q; q++) {
    const u = a / A, v = q / Q, r = 520 + v * 430; let h = 0, amp = 1, fr = 11, w = 1;
    for (let o = 0; o < 6; o++) { const n = 1 - Math.abs(vn(u * fr, v * fr * .16 + o * 17, fr) * 2 - 1); const s = n * n * w; h += s * amp; w = clamp(s * 1.9, 0, 1); amp *= .5; fr *= 2; }
    const big = .72 + .42 * vn(u * 9, 40, 9), env = smooth(0, .62, v);
    P.push(Math.cos(u * 6.28318) * r, -175 + env * (40 + h * 270 * big) , Math.sin(u * 6.28318) * r);
  }
  for (let a = 0; a < A; a++) for (let q = 0; q < Q; q++) { const b = a * (Q + 1) + q; I.push(b, b + Q + 1, b + 1, b + 1, b + Q + 1, b + Q + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  const n = g.attributes.normal; for (let q = 0; q <= Q; q++) { const e = A * (Q + 1) + q, x = n.getX(q) + n.getX(e), y = n.getY(q) + n.getY(e), z = n.getZ(q) + n.getZ(e), l = Math.hypot(x, y, z); n.setXYZ(q, x / l, y / l, z / l); n.setXYZ(e, x / l, y / l, z / l); }
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, metalness: 0, fog: false, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    oneSide(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; varying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position; vW = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; varying vec3 vW;' + NOISE).replace('#include <color_fragment>', `#include <color_fragment>
      float nn = fb(vO * .06), st = fb(vO * vec3(.05, .16, .05) + 4.);
      vec3 stone = mix(vec3(.13, .15, .19), vec3(.33, .35, .40), st);
      float sn = smoothstep(.50, .66, normalize(vW).y + (nn - .5) * .62 + clamp((vO.y - 60.) * .0007, -.08, .1));
      diffuseColor.rgb = mix(stone, vec3(.90, .94, 1.), sn);`).replace('#include <opaque_fragment>', `outgoingLight = mix(outgoingLight, vec3(.60, .72, .88), .12 + .38 * smoothstep(70., -120., vO.y)); // air between us and them
      #include <opaque_fragment>`);
  };
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; return m;
}
const mountains = buildMountains(); scene.add(mountains);

// ---------------------------------------------------------------- ski trails + snow spray
const TRAIL_N = 600;
const trail = { geo: new THREE.BufferGeometry(), pts: [], mesh: null };
{
  trail.pos = new Float32Array(TRAIL_N * 2 * 2 * 3); // 2 skis * 2 verts
  trail.geo.setAttribute('position', new THREE.BufferAttribute(trail.pos, 3));
  const idx = []; for (let s = 0; s < 2; s++) for (let i = 0; i < TRAIL_N - 1; i++) { const b = s * TRAIL_N * 2 + i * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
  trail.geo.setIndex(idx);
  trail.mesh = new THREE.Mesh(trail.geo, new THREE.MeshBasicMaterial({ color: '#a9c4e8', transparent: true, opacity: .35, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
  trail.mesh.frustumCulled = false; scene.add(trail.mesh);
}
function resetTrail() { trail.pts = []; trail.pos.fill(0); trail.geo.attributes.position.needsUpdate = true; }
function pushTrail(x, z, th, w) {
  const lastP = trail.pts[0];
  if (lastP && Math.hypot(x - lastP.x, z - lastP.z) < 0.35) return;
  const first = !lastP; trail.pts[0] = { x, z };
  const BL = TRAIL_N * 6, cx = Math.cos(th), sx = -Math.sin(th);
  for (let s = 0; s < 2; s++) {
    const off = 0, b0 = s * BL, ox = x + cx * off, oz = z + sx * off;
    const ax = ox - cx * w, az = oz - sx * w, bx = ox + cx * w, bz = oz + sx * w;
    const ay = C.G(ax, az) + 0.03, by = C.G(bx, bz) + 0.03;
    if (first) { for (let i = 0; i < TRAIL_N; i++) { const b = b0 + i * 6; trail.pos.set([ax, ay, az, bx, by, bz], b); } }
    else { trail.pos.copyWithin(b0, b0 + 6, b0 + BL); trail.pos.set([ax, ay, az, bx, by, bz], b0 + BL - 6); }
  }
  trail.geo.attributes.position.needsUpdate = true;
}

const SPRAY_N = 700;
const spray = { pos: new Float32Array(SPRAY_N * 3), vel: new Float32Array(SPRAY_N * 3), life: new Float32Array(SPRAY_N), i: 0 };
{
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(spray.pos, 3));
  const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
  spray.mesh = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.35, map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, color: '#ffffff' }));
  spray.mesh.frustumCulled = false; scene.add(spray.mesh);
}
function emitSpray(x, y, z, vx, vy, vz, n) {
  for (let k = 0; k < n; k++) {
    const i = spray.i = (spray.i + 1) % SPRAY_N;
    spray.pos[i * 3] = x + (Math.random() - .5) * .4; spray.pos[i * 3 + 1] = y + Math.random() * .2; spray.pos[i * 3 + 2] = z + (Math.random() - .5) * .4;
    spray.vel[i * 3] = vx + (Math.random() - .5) * 3; spray.vel[i * 3 + 1] = vy + Math.random() * 2.5; spray.vel[i * 3 + 2] = vz + (Math.random() - .5) * 3;
    spray.life[i] = 0.5 + Math.random() * 0.5;
  }
}
function updateSpray(dt) {
  for (let i = 0; i < SPRAY_N; i++) {
    if (spray.life[i] <= 0) { spray.pos[i * 3 + 1] = -9999; continue; }
    spray.life[i] -= dt; spray.vel[i * 3 + 1] -= 6 * dt;
    spray.vel[i * 3] *= 1 - 2 * dt; spray.vel[i * 3 + 2] *= 1 - 2 * dt;
    spray.pos[i * 3] += spray.vel[i * 3] * dt; spray.pos[i * 3 + 1] += spray.vel[i * 3 + 1] * dt; spray.pos[i * 3 + 2] += spray.vel[i * 3 + 2] * dt;
  }
  spray.mesh.geometry.attributes.position.needsUpdate = true;
}

const SMOKE_N = PHONE ? 160 : 260;
const smoke = (() => {
  const geo = new THREE.IcosahedronGeometry(1, PHONE ? 1 : 2);
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#6f8fc0', emissiveIntensity: 0.26, transparent: true, opacity: 0.92, depthWrite: false });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; varying float vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp = normalize(mat3(instanceMatrix) * normal).y; vO = position + instanceMatrix[3].xyz * .37;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; varying float vUp;' + NOISE).replace('#include <opaque_fragment>', `float fr = abs(dot(normalize(vNormal), normalize(vViewPosition))), nz = fb(vO * 4.5);
      diffuseColor.a *= smoothstep(.04, .8, fr + (nz - .5) * .8); outgoingLight *= (.84 + nz * .3) * mix(vec3(.60, .70, .87), vec3(1.06), smoothstep(-.55, .6, vUp)); // blue shade underneath so it stands out on the snow\n#include <opaque_fragment>`);
  };
  const m = new THREE.InstancedMesh(geo, mat, SMOKE_N); m.frustumCulled = false; m.castShadow = false; m.count = SMOKE_N;
  const z = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < SMOKE_N; i++) { m.setMatrixAt(i, z); m.setColorAt(i, new THREE.Color('#fff')); }
  scene.add(m);
  return { m, i: 0, p: new Float32Array(SMOKE_N * 3), v: new Float32Array(SMOKE_N * 3), life: new Float32Array(SMOKE_N), max: new Float32Array(SMOKE_N), size: new Float32Array(SMOKE_N), rot: new Float32Array(SMOKE_N) };
})();
const _rb = new THREE.Color();
const SMOKE_COLS = [new THREE.Color('#ffffff'), new THREE.Color('#eaf2ff'), new THREE.Color('#d6e6fb')], CRASH_COLS = [new THREE.Color('#1d5fd1'), new THREE.Color('#5aa8ff'), new THREE.Color('#ffffff')];
// kind 0 = snow smoke (drift / shifts), 1 = crash burst
function puff(x, y, z, n, size, kind, vx = 0, vz = 0, custom = null) {
  const S2 = smoke;
  for (let k = 0; k < n; k++) {
    const i = S2.i = (S2.i + 1) % SMOKE_N;
    S2.p[i * 3] = x + (Math.random() - .5) * .5; S2.p[i * 3 + 1] = y + Math.random() * .3; S2.p[i * 3 + 2] = z + (Math.random() - .5) * .5;
    if (kind === 2) { // firework: a sphere of sparks
      const u = Math.random() * 2 - 1, a = Math.random() * 6.283, r = Math.sqrt(1 - u * u), v = 6 + Math.random() * 2;
      S2.v[i * 3] = r * Math.cos(a) * v; S2.v[i * 3 + 1] = u * v; S2.v[i * 3 + 2] = r * Math.sin(a) * v;
      S2.life[i] = S2.max[i] = 1.1 + Math.random() * 0.5;
    } else if (kind === 3) { // gold rain: drifts down
      S2.v[i * 3] = (Math.random() - .5) * 1.5; S2.v[i * 3 + 1] = -2.5 - Math.random() * 2; S2.v[i * 3 + 2] = (Math.random() - .5) * 1.5;
      S2.life[i] = S2.max[i] = 1.6 + Math.random() * 0.8;
    } else {
      const sp = kind ? 5 : 1.2;
      S2.v[i * 3] = vx * (kind ? 0.25 : -0.05) + (Math.random() - .5) * sp; S2.v[i * 3 + 1] = (kind ? 2.5 : 0.9) + Math.random() * (kind ? 3 : 0.8); S2.v[i * 3 + 2] = vz * (kind ? 0.25 : -0.05) + (Math.random() - .5) * sp;
      S2.life[i] = S2.max[i] = (kind ? 1.1 : 0.55) + Math.random() * (kind ? 0.6 : 0.35);
    }
    S2.size[i] = size * (0.7 + Math.random() * 0.6); S2.rot[i] = Math.random() * 6;
    if (custom) S2.m.setColorAt(i, custom[Math.random() * custom.length | 0]);
    else if (!kind && smokeRainbow) S2.m.setColorAt(i, _rb.setHSL(Math.random(), 0.85, 0.72));
    else { const cols = kind ? CRASH_COLS : SMOKE_COLS; S2.m.setColorAt(i, cols[Math.random() * cols.length | 0]); }
  }
  S2.m.instanceColor.needsUpdate = true;
}
const _sm = new THREE.Matrix4(), _sq = new THREE.Quaternion(), _sv = new THREE.Vector3(), _ss = new THREE.Vector3(), _se = new THREE.Euler();
function updateSmoke(dt) {
  const S2 = smoke;
  for (let i = 0; i < SMOKE_N; i++) {
    if (S2.life[i] <= 0) { if (S2.life[i] > -1) { S2.life[i] = -2; _sm.makeScale(0, 0, 0); S2.m.setMatrixAt(i, _sm); } continue; }
    S2.life[i] -= dt; const a = 1 - S2.life[i] / S2.max[i]; // 0 -> 1 over its life
    S2.v[i * 3] *= 1 - 1.8 * dt; S2.v[i * 3 + 2] *= 1 - 1.8 * dt; S2.v[i * 3 + 1] *= 1 - 1.2 * dt;
    S2.p[i * 3] += S2.v[i * 3] * dt; S2.p[i * 3 + 1] += S2.v[i * 3 + 1] * dt; S2.p[i * 3 + 2] += S2.v[i * 3 + 2] * dt;
    const sc = S2.size[i] * (a < 0.25 ? 0.4 + a * 2.4 : 1 + (a - 0.25) * 0.5) * (a > 0.6 ? 1 - (a - 0.6) / 0.4 : 1); // grow fast, then shrink away
    S2.rot[i] += dt * 0.8; _se.set(S2.rot[i], S2.rot[i] * 0.7, 0); _sq.setFromEuler(_se);
    _sm.compose(_sv.set(S2.p[i * 3], S2.p[i * 3 + 1], S2.p[i * 3 + 2]), _sq, _ss.set(sc, sc * 0.85, sc)); S2.m.setMatrixAt(i, _sm);
  }
  S2.m.instanceMatrix.needsUpdate = true;
}

// falling snow around the camera
const flakes = (() => {
  const n = 1500, p = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) p[i] = (Math.random() - .5) * 80;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.12, color: '#ffffff', transparent: true, opacity: .8, depthWrite: false })); m.frustumCulled = false; scene.add(m); return m;
})();

// ---------------------------------------------------------------- ghost
const ghostMat = new THREE.MeshBasicMaterial({ color: '#7fd4ff', transparent: true, opacity: .4, depthWrite: false });
const ghost = new THREE.Group();
{ const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.8, 4, 8), ghostMat); b.position.y = 0.95; b.rotation.x = 0.35; ghost.add(b); const h = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), ghostMat); h.position.set(0, 1.6, 0.25); ghost.add(h); { const k = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.03, 1.55), ghostMat); k.position.y = 0.02; ghost.add(k); } ghost.children[0].rotation.set(0, 0, 0.2); ghost.children[1].position.set(0, 1.6, 0); scene.add(ghost); ghost.visible = false; }
let ghostOn = store.get('ghost', true);

// ---------------------------------------------------------------- game state
const S = {
  mode: 'loading', // menu | lift | countdown | run | crash | finish | results
  gear: 1, rpm: 0, shiftT: 0, shifted: 0, diff: TRACKS[0], practice: false, seed: dayKey, air: false, vy: 0, vyG: 0, airT: 0,
  x: 0, z: 0, y: 0, vx: 0, vz: 0, th: 0, steer: 0, t: 0, countT: 0,
  drift: false, driftAngle: 0, chain: 0, chainT: 0, calmT: 0, mult: 1, points: 0, bank: 0,
  crashT: 0, spinT: 0, splits: [], sectorIdx: 0, gatesOK: 0, gatesMiss: 0, penalty: 0, rec: [], recT: 0,
  eggsFound: new Set(), coins: 0, cam: 0, liftT: 0, golden: store.get('golden', false),
};
const keys = {};
let touchL = false, touchR = false, touchB = false, touchK = false, touchG = false;
const isTouch = matchMedia('(pointer:coarse)').matches; // phones: auto-gas, tap sides to steer, middle button = drift

const LAYOUT = '.h3'; // changes with the track designs, so times and ghosts of the old layouts are not mixed in
function bestKey() { return (S.practice ? 'practice' : dayKey) + '.' + S.diff + LAYOUT; }
function getBest() { return store.get('best.' + bestKey(), null); }

// ---------------------------------------------------------------- shop, coins, ranks
const SHOP = {
  board: { tab: 'BOARDS', items: [
    { id: 'b_classic', name: 'Classic', price: 0, sw: '#f4f7fb', c: '#ffffff', met: .1, r: .45 },
    { id: 'b_midnight', name: 'Midnight', price: 150, sw: '#2a2f3a', c: '#2f3850', met: .25, r: .4 },
    { id: 'b_ice', name: 'Ice Blue', price: 200, sw: '#7cc0ff', c: '#3f9dff', met: .15, r: .4 },
    { id: 'b_cherry', name: 'Cherry', price: 250, sw: '#e0414f', c: '#dc2038', met: .15, r: .4 },
    { id: 'b_lime', name: 'Neon Lime', price: 300, sw: '#b6ff3b', c: '#9bee12', met: .1, r: .4 },
    { id: 'b_chrome', name: 'Chrome', price: 650, sw: 'linear-gradient(135deg,#f4f7fb,#8d98a8 50%,#f4f7fb)', c: '#e6ecf4', met: .95, r: .18 },
    { id: 'b_gold', name: 'Gold', price: 1200, sw: 'linear-gradient(135deg,#ffe58a,#c99a1e 50%,#ffe58a)', c: '#ffb515', met: .85, r: .28 },
    ...[['topo', 'Contour', 250], ['wave', 'Big Wave', 300], ['glacier', 'Glacier', 350], ['blaze', 'Blaze', 450], ['tiger', 'Tiger', 500], ['aurora', 'Aurora', 650]].map(([a, name, price]) => ({ id: 'b_' + a, name, price, art: a, c: '#ffffff', met: .1, r: .38 })),
    ...[['moon', 'Full Moon'], ['lava', 'Magma'], ['shards', 'Icebreaker'], ['candy', 'Candy Stripe']].map(([a, name]) => ({ id: 'b_' + a, name, price: 700, art: a, pack: 1, c: '#ffffff', met: .1, r: .38 })),
  ] },
  outfit: { tab: 'OUTFITS', items: [
    { id: 'o_race', name: 'Classic Racer', price: 0, orig: 1, j: '#2b45c8', m: '#1f9bea' },
    { id: 'o_black', sw: 'linear-gradient(135deg,#1a1c22 0 62%,#3d414c 62%)', name: 'Black Ops', price: 0, j: '#1a1c22', m: '#ffffff' },
    { id: 'o_navy', name: 'Navy', price: 150, j: '#1b2f5c', m: '#3f6fe0' },
    { id: 'o_arctic', name: 'Arctic', price: 250, j: '#e9eef5', m: '#8ec4f2' },
    { id: 'o_red', name: 'Rescue Red', price: 300, j: '#c62828', m: '#e01f2b' },
    { id: 'o_hivis', name: 'Hi-Vis', price: 350, j: '#ff8f00', m: '#ffb000' },
    { id: 'o_forest', name: 'Forest', price: 350, j: '#2e5d3a', m: '#3fa35a' },
    { id: 'o_royal', name: 'Royal', price: 500, j: '#5b2a86', m: '#8a45e0' },
    { id: 'o_night', name: 'Midnight Rider', price: 400, pack: 1, j: '#2a2166', m: '#ffe9a8' },
    { id: 'o_lava', name: 'Ember', price: 400, pack: 1, j: '#3a1712', m: '#ff5414' },
    { id: 'o_frost', name: 'Frostbite', price: 400, pack: 1, j: '#5cb8f0', m: '#ffffff' },
    { id: 'o_candy', name: 'Bubble Pop', price: 400, pack: 1, j: '#ff6fa8', m: '#7fe0d2' },
    { id: 'o_dino', name: 'Dino Racer', price: 1500, j: '#3f6b2a', m: '#e9d9a6', dino: ['#477a2c', '#ead9a4', '#ff7a1a'] },
    { id: 'o_dino_ice', name: 'Ice Raptor', price: 1500, pack: 1, pass: 1, j: '#2f6f9e', m: '#e8f4fb', dino: ['#2c7fb8', '#e6f3fb', '#7ff0ff'] },
    { id: 'o_dino_sand', name: 'Desert Raptor', price: 900, j: '#b98a4a', m: '#f3e6c8', dino: ['#b07f3c', '#f1e2bd', '#7a3b1c'] },
    { id: 'o_dino_lava', name: 'Magma Rex', price: 1200, j: '#8e2018', m: '#ffb347', dino: ['#a3261a', '#e8b98a', '#ffb01f'] },
    { id: 'o_dino_night', name: 'Night Fang', price: 1200, j: '#2b2740', m: '#b7a6ff', dino: ['#383350', '#a59fc4', '#b04cff'] },
    { id: 'o_dino_gold', name: 'Golden Rex', price: 2500, j: '#c9941e', m: '#fff0c0', dino: ['#d79a1a', '#fff1cc', '#fffaf0'] },
  ] },
  goggle: { tab: 'GOGGLES', items: [
    { id: 'g_none', name: 'Team Teal', price: 0, orig: 1, l: '#45dfd0', l2: '#2a5bd8', f: '#f1f6fc', s: '#26345c' },
    { id: 'g_amber', name: 'Amber', price: 0, l: '#ff9b2f', l2: '#d8420c', f: '#14161b', s: '#2f7bff' },
    { id: 'g_ice', name: 'Ice', price: 120, l: '#7fd4ff', l2: '#2470c4', f: '#f1f6fc', s: '#ffffff' },
    { id: 'g_rose', name: 'Rose', price: 180, l: '#ff8fbf', l2: '#c22a78', f: '#2a1420', s: '#ff4f93' },
    { id: 'g_emerald', name: 'Emerald', price: 240, l: '#4be08f', l2: '#0c7a4c', f: '#10231a', s: '#1fae6a' },
    { id: 'g_violet', name: 'Ultraviolet', price: 350, l: '#a06bff', l2: '#3b1fb0', f: '#17102e', s: '#7b46ff' },
    { id: 'g_mirror', name: 'Mirror', price: 450, l: '#e8eef6', l2: '#6f7d90', f: '#0f1115', s: '#c9d3e0', mir: 1 },
    { id: 'g_gold', name: 'Champion Gold', price: 700, l: '#ffd45e', l2: '#b97a08', f: '#1a1408', s: '#ffc531', mir: 1 },
  ] },
  smoke: { tab: 'SMOKE', items: [
    { id: 's_snow', name: 'Snow', price: 0, cols: ['#ffffff', '#eaf2ff', '#d6e6fb'] },
    { id: 's_ice', name: 'Ice', price: 120, cols: ['#bfe3ff', '#8fc8ff', '#e2f2ff'] },
    { id: 's_pink', name: 'Bubblegum', price: 200, cols: ['#ffb3d6', '#ff7fb8', '#ffe0ef'] },
    { id: 's_mint', name: 'Mint', price: 200, cols: ['#b8ffe0', '#7cf0c0', '#e3fff3'] },
    { id: 's_violet', name: 'Violet', price: 350, cols: ['#c9a8ff', '#9d6bff', '#e9dcff'] },
    { id: 's_gold', name: 'Gold Dust', price: 400, cols: ['#ffe08a', '#ffc531', '#fff2c4'] },
    { id: 's_rainbow', name: 'Rainbow', price: 750, rainbow: true },
    { id: 's_night', name: 'Moon Dust', price: 300, pack: 1, cols: ['#b9aaff', '#6a56d8', '#ffe9a8'] },
    { id: 's_lava', name: 'Ember', price: 300, pack: 1, cols: ['#ff7a2e', '#ffc12e', '#d2331a'] },
    { id: 's_frost', name: 'Ice Shards', price: 300, pack: 1, cols: ['#5cc8ff', '#ffffff', '#1f86ff'] },
    { id: 's_candy', name: 'Cotton Candy', price: 300, pack: 1, cols: ['#ff8fc0', '#9deee2', '#fff4f8'] },
  ] },
  trail: { tab: 'TRAIL', items: [
    { id: 't_soft', name: 'Soft Blue', price: 0, c: '#a9c4e8', o: .35 },
    { id: 't_deep', name: 'Deep Blue', price: 100, c: '#1d5fd1', o: .5 },
    { id: 't_ink', name: 'Ink', price: 150, c: '#20242c', o: .45 },
    { id: 't_pink', name: 'Hot Pink', price: 200, c: '#ff4f9a', o: .5 },
    { id: 't_neon', name: 'Neon', price: 250, c: '#25f2a0', o: .55 },
    { id: 't_gold', name: 'Gold', price: 300, c: '#ffbf1f', o: .55 },
  ] },
  finish: { tab: 'FINISH', items: [
    { id: 'f_none', name: 'Classic', price: 0, sw: '#0e2a52' },
    { id: 'f_confetti', name: 'Confetti', price: 250, sw: 'radial-gradient(circle at 25% 30%,#ff4f9a 0 9%,transparent 10%),radial-gradient(circle at 70% 25%,#ffc531 0 9%,transparent 10%),radial-gradient(circle at 45% 70%,#25f2a0 0 9%,transparent 10%),radial-gradient(circle at 80% 75%,#5aa8ff 0 9%,transparent 10%),#0e2a52' },
    { id: 'f_fireworks', name: 'Fireworks', price: 450, sw: 'radial-gradient(circle at 50% 50%,#fff 0 6%,#ffc531 7% 18%,#ff4f9a 19% 32%,transparent 33%),#0a1f3d' },
    { id: 'f_gold', name: 'Gold Rain', price: 700, sw: 'linear-gradient(180deg,#0a1f3d,#c99a1e 70%,#ffe58a)' },
  ] },
};
// shop calendar: deals change at midnight, packs on Sunday
const shopDay = () => { const d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };
const dayEnd = (n = 1) => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime(); };
const PACKS = [
  { id: 'p_night', name: 'Night Session', line: 'Ride under a full moon', price: 900, items: { board: 'b_moon', outfit: 'o_night', smoke: 's_night' }, tint: '#8a7bff', bg: 'linear-gradient(120deg,#120d38,#4b3aa8)' },
  { id: 'p_frost', name: 'Glacier Pack', line: 'Carve the peak', price: 900, items: { board: 'b_shards', outfit: 'o_frost', smoke: 's_frost' }, tint: '#5cc8ff', bg: 'linear-gradient(120deg,#0a3f9c,#5cc8ff)' },
  { id: 'p_lava', name: 'Lava Run', line: 'Too hot for the snow', price: 900, items: { board: 'b_lava', outfit: 'o_lava', smoke: 's_lava' }, tint: '#ff8a4a', bg: 'linear-gradient(120deg,#2b0f0a,#d23c10)' },
  { id: 'p_candy', name: 'Candy Slope', line: 'Sweet lines only', price: 900, items: { board: 'b_candy', outfit: 'o_candy', smoke: 's_candy' }, tint: '#ff8fc0', bg: 'linear-gradient(120deg,#b3205f,#ff7fb8)' },
];
const weekPack = () => PACKS[Math.floor((shopDay() + 4) / 7) % PACKS.length];
const weekEnd = () => dayEnd(7 - (shopDay() + 4) % 7);
let _deals = null;
function dailyDeals() { // six picks a day: one at half price, the rest 20% off
  const day = shopDay(); if (_deals && _deals.day === day) return _deals.list;
  const rnd = mulberry(hashStr('shop|' + day)), all = Object.entries(SHOP).flatMap(([c, v]) => v.items.filter((i) => i.price > 0 && !i.pack && !i.flag).map((it) => ({ c, it })));
  for (let i = all.length - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0; [all[i], all[j]] = [all[j], all[i]]; }
  const star = all.find((d) => d.it.price >= 400 && (d.c === 'board' || d.c === 'outfit' || d.c === 'goggle')), list = [star], n = { [star.c]: 1 };
  for (const d of all) { if (list.length >= 6) break; if (d === star || (n[d.c] || 0) >= 2) continue; n[d.c] = (n[d.c] || 0) + 1; list.push(d); }
  list.forEach((d, i) => { d.off = i ? 20 : 50; d.price = Math.round(d.it.price * (100 - d.off) / 500) * 5; });
  _deals = { day, list }; return list;
}
const dealFor = (it) => dailyDeals().find((d) => d.it === it);
const priceNow = (it) => { const d = dealFor(it); return d ? d.price : it.price; };
const RANKS = [[0, 'ROOKIE'], [5000, 'CARVER'], [15000, 'DRIFTER'], [40000, 'SHREDDER'], [80000, 'PRO'], [150000, 'LEGEND'], [300000, 'SNOW KING']];
const career = () => store.get('career', { pts: 0, runs: 0, bestPts: 0, earned: 0, coins: 0 });
const rankOf = (pts) => { let i = 0; while (i + 1 < RANKS.length && pts >= RANKS[i + 1][0]) i++; return { i, name: RANKS[i][1], at: RANKS[i][0], next: RANKS[i + 1] || null }; };
const wallet = () => store.get('wallet', 0);
const owned = () => new Set(store.get('owned', []));
// the new racer arrives in the team suit: whoever still wore the free black suit is changed once
if (!store.get('racer1', 0)) { store.set('racer1', 1); const q = store.get('equip', null); if (q && (!q.outfit || q.outfit === 'o_black')) { q.outfit = 'o_race'; q.goggle = 'g_none'; store.set('equip', q); } }
const equipped = () => Object.assign({ board: 'b_classic', outfit: 'o_race', goggle: 'g_none', smoke: 's_snow', trail: 't_soft', finish: 'f_none' }, store.get('equip', {}));
const shopItem = (cat, id) => SHOP[cat].items.find((x) => x.id === id) || SHOP[cat].items[0];
let smokeRainbow = false;
// a bright grey copy of a texture (its drawing kept), so an item's colour shows as that colour and not mixed with the original's
const _grey = new Map();
function greyMap(tex, lo = 0.55) {
  if (!tex || !tex.image) return tex; if (_grey.has(tex)) return _grey.get(tex);
  const im = tex.image, c = document.createElement('canvas'); c.width = Math.min(1024, im.width); c.height = Math.min(1024, im.height);
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, c.width, c.height);
  const d = x.getImageData(0, 0, c.width, c.height), a = d.data, n = a.length / 4, L = new Uint8Array(n), hist = new Uint32Array(256);
  for (let i = 0; i < n; i++) hist[L[i] = 0.3 * a[i * 4] + 0.59 * a[i * 4 + 1] + 0.11 * a[i * 4 + 2]]++;
  let p0 = 0, p1 = 255, k = 0; while (p0 < 255 && (k += hist[p0]) < n * 0.03) p0++; k = 0; while (p1 > 0 && (k += hist[p1]) < n * 0.03) p1--;
  for (let i = 0; i < n; i++) a[i * 4] = a[i * 4 + 1] = a[i * 4 + 2] = 255 * (lo + (1 - lo) * clamp((L[i] - p0) / Math.max(12, p1 - p0), 0, 1));
  x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.flipY = tex.flipY; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; t.anisotropy = 16; t.colorSpace = THREE.SRGBColorSpace;
  _grey.set(tex, t); return t;
}
// board graphics, all drawn here. The picture lies flat along the board: x across it, y from tail to nose. "up" turns the paper so the nose is at the top.
const boardWord = (x, c, y = 578, size = 92, edge) => { x.save(); x.translate(128, y); x.rotate(-Math.PI / 2); x.font = `400 ${size}px Anton, Impact, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; if (edge) { x.lineJoin = 'round'; x.lineWidth = size * .16; x.strokeStyle = edge; x.strokeText('SKIRUN', 0, 6); } x.fillStyle = c; x.fillText('SKIRUN', 0, 6); x.restore(); };
const artUp = (x) => { x.translate(256, 1024); x.rotate(Math.PI); }, artFill = (x, ...stops) => { const g = x.createLinearGradient(0, 0, 0, 1024); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); x.fillStyle = g; x.fillRect(0, 0, 256, 1024); };
const artPoly = (x, c, P) => { x.fillStyle = c; x.beginPath(); P.forEach((p) => x.lineTo(p[0], p[1])); x.closePath(); x.fill(); };
const artGlow = (x, cx, cy, r, c, a = 1) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, c); g.addColorStop(1, c + '00'); x.save(); x.globalAlpha = a; x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2); x.restore(); };
function artPixels(x, fn) { const c = document.createElement('canvas'), w = c.width = 256, h = c.height = 1024, q = c.getContext('2d'), d = q.createImageData(w, h), o = [0, 0, 0]; for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k += 4) { fn(i, j, o); d.data[k] = o[0]; d.data[k + 1] = o[1]; d.data[k + 2] = o[2]; d.data[k + 3] = 255; } q.putImageData(d, 0, 0); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, w, h); }
const artHex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), artRamp = (...cs) => { const C = cs.map(artHex), n = C.length - 1; return (t, o) => { t = clamp(t, 0, 1) * n; const i = Math.min(n - 1, t | 0), f = t - i; for (let k = 0; k < 3; k++) o[k] = C[i][k] + (C[i + 1][k] - C[i][k]) * f; }; };
// a peak with a lit side, a shaded side and a jagged snow cap
function artPeak(x, cx, top, w, h, lit, dark, snow, shade) {
  const b = top + h, L = [cx - w, b], R = [cx + w, b], T = [cx, top], k = .36, m = [cx + w * .1, b]; artPoly(x, dark, [L, T, R]); artPoly(x, lit, [T, R, m, [cx - w * .06, top + h * .5], [cx + w * .07, top + h * .28]]);
  const y = top + h * k; artPoly(x, shade, [T, [cx - w * k, y], [cx - w * .24, y - h * .07], [cx - w * .14, y + h * .07], [cx - w * .02, y - h * .05], [cx + w * .07, top + h * .28]]); artPoly(x, snow, [T, [cx + w * .07, top + h * .28], [cx - w * .02, y - h * .05], [cx + w * .1, y + h * .09], [cx + w * .2, y - h * .04], [cx + w * .3, y + h * .05], [cx + w * k, y]]);
}
const artPine = (x, cx, base, h, c, c2) => { for (let i = 0; i < 4; i++) { const y = base - h + i * h * .2, w = h * (.13 + i * .065), b = y + h * .36; artPoly(x, c, [[cx, y], [cx + w, b], [cx, b - h * .05], [cx - w, b]]); if (c2) artPoly(x, c2, [[cx, y], [cx + w, b], [cx + w * .35, b - h * .06]]); } };
const artDots = (x, c, y0, y1, step, big) => { x.fillStyle = c; for (let j = 0, y = Math.min(y0, y1); y <= Math.max(y0, y1); y += step, j++) for (let a = (j % 2) * step / 2; a <= 256; a += step) { const t = (y - y0) / (y1 - y0); x.beginPath(); x.arc(a, y, big * (1 - t), 0, 7); x.fill(); } };
// stickers: cut-out shapes with a white border and a small shadow
function artSticker(x, cx, cy, turn, path, fill, inside) { x.save(); x.translate(cx, cy); x.rotate(turn); x.lineJoin = 'round'; x.save(); x.shadowColor = 'rgba(4,12,32,.5)'; x.shadowBlur = 10; x.shadowOffsetY = 4; x.beginPath(); path(x); x.lineWidth = 11; x.strokeStyle = '#fff'; x.stroke(); x.restore(); x.beginPath(); path(x); x.fillStyle = fill; x.fill(); if (inside) { x.save(); x.clip(); inside(x); x.restore(); } x.restore(); }
const artBadge = (x, cx, cy, r, turn, sky, low, ink) => artSticker(x, cx, cy, turn, (q) => q.arc(0, 0, r, 0, 7), sky, (q) => { q.fillStyle = low; q.fillRect(-r, r * .3, r * 2, r); artPeak(q, -r * .3, -r * .35, r * .75, r * .72, ink, ink, '#fff', '#dbe9fb'); artPeak(q, r * .35, -r * .62, r * .8, r * .98, ink, ink, '#fff', '#dbe9fb'); q.fillStyle = low; q.fillRect(-r, r * .32, r * 2, r); q.fillStyle = '#fff'; q.font = `400 ${r * .46}px Anton, Impact, sans-serif`; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('SKIRUN', 0, r * .62); });
const artFlake = (x, cx, cy, r, c, w) => { x.save(); x.translate(cx, cy); x.strokeStyle = c; x.lineWidth = w; x.lineCap = 'round'; for (let i = 0; i < 6; i++) { x.rotate(Math.PI / 3); x.beginPath(); x.moveTo(0, 0); x.lineTo(0, r); for (const [a, b] of [[.45, .28], [.72, .2]]) { x.moveTo(-r * b, r * (a + b * .75)); x.lineTo(0, r * a); x.lineTo(r * b, r * (a + b * .75)); } x.stroke(); } x.restore(); };
const BOARD_ART = {
  // the two house graphics: "plain" is drawn in greys and takes the colour of each one-colour board
  plain(x) { artFill(x, '#ffffff', '#cfcfcf', '#f4f4f4'); artDots(x, 'rgba(0,0,0,.2)', 0, 330, 15, 6.5); artDots(x, 'rgba(0,0,0,.2)', 1024, 760, 15, 6.5);
    for (const [y, h, c] of [[392, 34, 'rgba(0,0,0,.62)'], [438, 12, 'rgba(0,0,0,.35)'], [462, 5, 'rgba(0,0,0,.35)'], [742, 5, 'rgba(0,0,0,.35)'], [760, 12, 'rgba(0,0,0,.35)'], [786, 34, 'rgba(0,0,0,.62)']]) artPoly(x, c, [[0, y], [256, y - 120], [256, y - 120 + h], [0, y + h]]);
    boardWord(x, 'rgba(0,0,0,.55)', 548, 84); x.save(); artUp(x); for (const cy of [150, 900]) { x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = 9; x.lineJoin = 'round'; x.beginPath(); for (const p of [[62, cy + 46], [112, cy - 34], [134, cy - 4], [156, cy - 52], [206, cy + 46]]) x.lineTo(...p); x.closePath(); x.stroke(); } x.restore(); },
  classic(x, r) { x.save(); artUp(x); artFill(x, '#0a2a86', '#1d6fe8', '#7fd3ff', '#eaf7ff'); artGlow(x, 178, 150, 190, '#8fe0ff', .75); artDots(x, 'rgba(255,255,255,.5)', 0, 210, 13, 4.6);
    artPeak(x, 60, 190, 150, 330, '#4d9bf0', '#1b56bd', '#f7fcff', '#b9dcfb'); artPeak(x, 196, 120, 170, 420, '#3f8df0', '#123f9c', '#ffffff', '#a9d3fa'); artPeak(x, 96, 330, 170, 330, '#2f7be2', '#0d2f7d', '#ffffff', '#9ecbf8');
    artPoly(x, '#eef8ff', [[0, 560], [90, 520], [170, 560], [256, 505], [256, 1024], [0, 1024]]); artPoly(x, '#bfe0fb', [[0, 640], [120, 590], [256, 660], [256, 1024], [0, 1024]]); for (const [cx, b, h] of [[24, 640, 84], [70, 660, 106], [206, 650, 96], [240, 672, 118], [160, 690, 80]]) artPine(x, cx, b, h, '#0f2f73', '#2a62c4');
    for (const [y, h, c] of [[742, 300, '#0c2a78'], [716, 14, '#ffffff'], [690, 8, '#2f86ff'], [900, 14, '#2f86ff'], [928, 34, '#ffffff'], [976, 100, '#2f86ff']]) artPoly(x, c, [[0, y + 46], [256, y - 46], [256, y - 46 + h], [0, y + 46 + h]]); x.restore();
    boardWord(x, '#ffffff', 520, 86, '#0a2468'); x.save(); artUp(x); artBadge(x, 128, 838, 58, -.14, '#54bdff', '#0a2468', '#1b56bd'); x.restore(); },
  topo(x, r) { const a = r() * 9, b = r() * 9, R = artRamp('#0a2540', '#0e4a5f', '#12806f', '#6cc58c', '#f4e7a1'); artPixels(x, (i, j, o) => { const u = i / 62, v = j / 78, h = .5 + .25 * Math.sin(u * 1.1 + a + Math.sin(v * .9 + b) * 1.3) + .25 * Math.sin(v * 1.05 + b + Math.sin(u * 1.4 + a) * 1.1) + .05 * Math.sin(u * 3 + v * 2.3), k = h * 15, f = k - Math.floor(k), e = Math.min(f, 1 - f), major = Math.round(k) % 4 === 0; R(Math.floor(k) / 15 + .03, o); const w = clamp(1 - e / (major ? .17 : .08), 0, 1) * (major ? .95 : .55); for (let q = 0; q < 3; q++) o[q] += (250 - o[q]) * w; });
    x.save(); artUp(x); x.setLineDash([16, 12]); x.lineCap = 'round'; x.lineWidth = 7; x.strokeStyle = '#ff5a36'; x.beginPath(); x.moveTo(60, 960); x.bezierCurveTo(230, 860, 20, 620, 150, 512); x.bezierCurveTo(250, 420, 60, 330, 128, 190); x.stroke(); x.setLineDash([]); artSticker(x, 128, 150, 0, (q) => { q.arc(0, 0, 38, Math.PI * .8, Math.PI * 2.2); q.lineTo(0, 74); q.closePath(); }, '#ff5a36', (q) => { q.fillStyle = '#fff'; q.beginPath(); q.arc(0, 0, 15, 0, 7); q.fill(); }); artSticker(x, 64, 950, .1, (q) => q.arc(0, 0, 20, 0, 7), '#ff5a36'); x.restore(); },
  wave(x) { x.save(); artUp(x); artFill(x, '#ff9a62', '#ffd9a0', '#fdf1d6', '#fdf1d6'); x.save(); x.translate(128, 250); for (let i = 0; i < 24; i++) { x.rotate(Math.PI / 12); artPoly(x, 'rgba(255,96,60,.28)', [[0, 0], [-32, -330], [32, -330]]); } x.restore(); x.fillStyle = '#f2452f'; x.beginPath(); x.arc(128, 250, 84, 0, 7); x.fill();
    const curl = (cx, cy, s, flip, c, c2) => { x.save(); x.translate(cx, cy); x.scale(flip * s, s); x.lineWidth = 7; x.strokeStyle = '#082a4f'; x.fillStyle = c; x.beginPath(); x.moveTo(-150, 420); x.bezierCurveTo(-140, 120, -90, -40, 40, -50); x.bezierCurveTo(130, -52, 150, 30, 96, 62); x.bezierCurveTo(104, 20, 60, 10, 36, 44); x.bezierCurveTo(-6, 110, 60, 220, 330, 230); x.lineTo(330, 420); x.closePath(); x.fill(); x.stroke(); x.strokeStyle = c2; x.lineWidth = 9; x.lineCap = 'round'; for (let k = 0; k < 4; k++) { x.beginPath(); x.moveTo(-112 + k * 26, 380); x.bezierCurveTo(-104 + k * 26, 150 + k * 16, -64 + k * 22, 10 + k * 14, 18 + k * 6, -14 + k * 13); x.stroke(); } x.fillStyle = '#fff'; x.strokeStyle = '#082a4f'; x.lineWidth = 4; for (const [a, b, q] of [[36, -48, 17], [66, -48, 19], [96, -36, 20], [120, -12, 20], [128, 18, 18], [116, 44, 16], [98, 62, 13], [8, -44, 13]]) { x.beginPath(); x.arc(a, b, q, 0, 7); x.stroke(); x.fill(); } for (const [a, b, q] of [[150, 58, 7], [138, 82, 5], [160, 28, 5], [112, 92, 6]]) { x.beginPath(); x.arc(a, b, q, 0, 7); x.fill(); } x.restore(); };
    curl(100, 400, 1, 1, '#2f8fc4', '#9fe0ee'); curl(176, 590, 1.02, -1, '#1b6aa6', '#7fd0ea'); curl(84, 790, 1.05, 1, '#12487f', '#62b8e0'); x.restore(); },
  glacier(x, r) { const P = [], R = artRamp('#0b3c8c', '#2f86dc', '#86ccf8', '#e2f5ff', '#ffffff'), o = [0, 0, 0], W = 4, H = 16; for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) P.push([i * 64 + (i % W ? (r() - .5) * 50 : 0), j * 64 + (j % H ? (r() - .5) * 50 : 0), r()]);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = P[j * 5 + i], b = P[j * 5 + i + 1], c = P[j * 5 + i + 5], d = P[j * 5 + i + 6]; for (const t of (i + j) % 2 ? [[a, b, c], [b, d, c]] : [[a, b, d], [a, d, c]]) { const my = (t[0][1] + t[1][1] + t[2][1]) / 3072, l = .12 + my * .62 + (t[1][2] - t[0][2]) * .42 + .1; R(l, o); const g = x.createLinearGradient(t[0][0], t[0][1], t[2][0], t[2][1]), rgb = (m) => `rgb(${o.map((v) => Math.min(255, v * m) | 0)})`; g.addColorStop(0, rgb(1.12)); g.addColorStop(1, rgb(.86)); x.fillStyle = g; x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 1.6; x.beginPath(); t.forEach((p) => x.lineTo(p[0], p[1])); x.closePath(); x.fill(); x.stroke(); } }
    artGlow(x, 70, 900, 170, '#ffffff', .7); artFlake(x, 128, 868, 78, '#ffffff', 9); artFlake(x, 128, 868, 78, '#2f86dc', 3.5); artFlake(x, 128, 140, 56, 'rgba(255,255,255,.9)', 6); },
  blaze(x) { x.save(); artUp(x); artFill(x, '#0b0a10', '#16101a', '#2a0f14'); const flame = (h, g0, g1, sh, edge) => { const g = x.createLinearGradient(0, 1024, 0, 1024 - h); g.addColorStop(0, g0); g.addColorStop(1, g1); x.fillStyle = g; x.beginPath(); x.moveTo(-20, 1040); let px = -20; [[.72, 34], [1, 78], [.62, 118], [.9, 164], [.7, 206], [.96, 250], [.6, 290]].forEach(([k, a], i) => { const top = 1024 - h * k, m = (px + a) / 2 + sh; x.bezierCurveTo(px - 26, 1024 - h * .42, a + 34, top + h * .34, a + sh - 6, top); x.bezierCurveTo(a + sh + 12, top + h * .2, a - 26, 1024 - h * .4, a + 20, 1024 - h * .26); px = a + 20; }); x.lineTo(280, 1040); x.closePath(); x.fill(); if (edge) { x.strokeStyle = edge; x.lineWidth = 4; x.stroke(); } };
    artGlow(x, 128, 900, 420, '#ff3a12', .55); flame(860, '#e01a12', '#a80d1c', 0, '#ff6a3a'); flame(660, '#ff7a14', '#ff3d12', -14); flame(470, '#ffc02a', '#ff8a14', 8); flame(280, '#fffbe0', '#ffd84a', -6); x.fillStyle = '#ffb347'; for (let i = 0; i < 46; i++) { const a = (i * 97) % 256, b = 20 + (i * 61) % 560, s = 1.2 + (i % 5) * .8; x.globalAlpha = .35 + (i % 4) * .2; x.beginPath(); x.arc(a, b, s, 0, 7); x.fill(); } x.globalAlpha = 1; x.restore(); boardWord(x, '#ffffff', 850, 74, '#c4161c'); },
  tiger(x, r) { x.save(); artUp(x); artFill(x, '#ffb03a', '#ff7a12', '#e8560a', '#ff9a2a'); for (const s of [0, 256]) artGlow(x, 128, 128 + s * 2.6, 150, '#ffe9c2', .85); x.strokeStyle = 'rgba(120,40,0,.22)'; x.lineWidth = 1.6; for (let i = 0; i < 900; i++) { const a = r() * 256, b = r() * 1024, d = (a - 128) / 128; x.beginPath(); x.moveTo(a, b); x.lineTo(a + d * 9, b + 13); x.stroke(); }
    const stripe = (y, l, t, s) => { const e = s ? 256 : 0, d = s ? -1 : 1; x.fillStyle = '#140d0b'; x.beginPath(); x.moveTo(e, y - t); x.bezierCurveTo(e + d * l * .4, y - t * .9, e + d * l * .7, y + t * .1, e + d * l, y + 34); x.bezierCurveTo(e + d * l * .72, y + t * .9, e + d * l * .55, y + t * .5, e + d * l * .4, y + t * .75); x.bezierCurveTo(e + d * l * .3, y + t * 1.7, e + d * l * .2, y + t * .7, e, y + t); x.fill(); };
    for (let y = 392, i = 0; y < 1024; y += 58, i++) for (const s of [0, 1]) stripe(y + s * 12, 84 + ((i * 37 + s * 23) % 44), 17, s);
    // the face looks out from the nose
    for (const s of [0, 1]) for (const [y, l] of [[70, 74], [118, 64], [262, 62], [306, 70]]) stripe(y, l, 13, s); x.fillStyle = '#140d0b'; for (const [y, w, h] of [[52, 12, 60], [96, 30, 16], [122, 22, 14]]) { x.beginPath(); x.ellipse(128, y, w, h / 2, 0, 0, 7); x.fill(); }
    for (const s of [-1, 1]) { x.save(); x.translate(128 + s * 50, 196); x.scale(s, 1); x.fillStyle = '#fff3dc'; x.beginPath(); x.ellipse(2, -22, 36, 17, -.35, 0, 7); x.fill(); x.fillStyle = '#140d0b'; x.beginPath(); x.moveTo(-34, 14); x.quadraticCurveTo(0, -30, 40, -18); x.quadraticCurveTo(18, 22, -34, 14); x.fill(); x.fillStyle = '#d9ff4a'; x.beginPath(); x.moveTo(-22, 9); x.quadraticCurveTo(2, -20, 30, -13); x.quadraticCurveTo(12, 14, -22, 9); x.fill(); x.fillStyle = '#140d0b'; x.beginPath(); x.ellipse(5, -3, 6, 10, 0, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(8, -7, 3, 0, 7); x.fill(); x.restore(); }
    x.fillStyle = '#fff3dc'; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(128 + s * 26, 300, 32, 25, s * .2, 0, 7); x.fill(); } artPoly(x, '#e0526a', [[104, 262], [152, 262], [136, 286], [120, 286]]); x.strokeStyle = '#140d0b'; x.lineWidth = 5; x.lineCap = 'round'; x.beginPath(); x.moveTo(128, 286); x.lineTo(128, 304); x.quadraticCurveTo(108, 324, 88, 310); x.moveTo(128, 304); x.quadraticCurveTo(148, 324, 168, 310); x.stroke(); x.restore(); },
  aurora(x, r) { x.save(); artUp(x); const a = r() * 9, R = artRamp('#050a24', '#0b1c4a', '#16356f'), G = [[25, 240, 150], [30, 200, 235], [175, 80, 255]]; artPixels(x, (i, j, o) => { R(j / 1024, o); for (let k = 0; k < 3; k++) { const base = 330 + k * 150 + Math.sin(i / 38 + k * 2 + a) * 70 + Math.sin(i / 15 + k) * 16, up = base - j, len = 330 - k * 30; if (up < -14 || up > len) continue; const s = (up < 0 ? 1 + up / 14 : Math.pow(1 - up / len, 1.7)) * (.62 + .38 * Math.sin(i / 3.2 + Math.sin(i / 11 + k) * 4)); for (let q = 0; q < 3; q++) o[q] += (G[k][q] * (1 - up / len) + G[(k + 1) % 3][q] * Math.max(0, up / len)) * s * .85; } for (let q = 0; q < 3; q++) o[q] = Math.min(255, o[q]); });
    x.fillStyle = '#fff'; for (let i = 0; i < 120; i++) { x.globalAlpha = .3 + r() * .7; x.beginPath(); x.arc(r() * 256, r() * 640, .8 + r() * 1.5, 0, 7); x.fill(); } x.globalAlpha = 1; artPeak(x, 60, 690, 130, 240, '#3b63a8', '#1a3266', '#dff4ff', '#8fb4e4'); artPeak(x, 190, 650, 150, 290, '#3b63a8', '#152a59', '#e8f8ff', '#8fb4e4'); artPoly(x, '#cfe6fb', [[0, 880], [120, 850], [256, 890], [256, 1024], [0, 1024]]); for (let i = 0; i < 11; i++) artPine(x, 6 + i * 25, 905 + (i * 37) % 40, 96 + (i * 53) % 60, '#040a1e', '#0e2350'); artPoly(x, '#040a1e', [[0, 925], [256, 935], [256, 1024], [0, 1024]]); x.restore(); },
  // weekly packs
  moon(x, r) { x.save(); artUp(x); artFill(x, '#0d0a33', '#2a1d6e', '#5b3fae', '#c28bd8'); x.fillStyle = '#fff'; for (let i = 0; i < 130; i++) { x.globalAlpha = .25 + r() * .75; x.beginPath(); x.arc(r() * 256, r() * 700, .7 + r() * 1.7, 0, 7); x.fill(); } x.globalAlpha = 1; artGlow(x, 128, 210, 230, '#ffe9b0', .75); const g = x.createRadialGradient(98, 176, 10, 128, 210, 104); g.addColorStop(0, '#fffbe6'); g.addColorStop(.7, '#ffe7a3'); g.addColorStop(1, '#e9b95c'); x.fillStyle = g; x.beginPath(); x.arc(128, 210, 98, 0, 7); x.fill(); for (const [a, b, c] of [[94, 180, 21], [166, 232, 26], [118, 256, 13], [160, 160, 12], [74, 230, 10], [128, 212, 8]]) { x.fillStyle = 'rgba(196,146,66,.45)'; x.beginPath(); x.arc(a, b, c, 0, 7); x.fill(); x.fillStyle = 'rgba(255,240,190,.55)'; x.beginPath(); x.arc(a + c * .22, b + c * .22, c * .74, 0, 7); x.fill(); }
    x.fillStyle = 'rgba(214,190,255,.5)'; for (const [a, b, s] of [[40, 290, 1], [206, 140, .8], [190, 390, 1.1]]) for (const [u, v, q] of [[-44, 4, 13], [-22, -4, 19], [4, -8, 23], [30, 0, 17], [50, 6, 11]]) { x.beginPath(); x.ellipse(a + u * s, b + v * s, q * s * 1.3, q * s * .62, 0, 0, 7); x.fill(); }
    artPeak(x, 70, 440, 170, 330, '#8a6cd4', '#43318e', '#fff4d6', '#b9a2ee'); artPeak(x, 206, 500, 160, 300, '#7457c2', '#372779', '#fff4d6', '#a88ee4'); artPoly(x, '#e6d8ff', [[0, 720], [130, 680], [256, 740], [256, 1024], [0, 1024]]); artPoly(x, '#b79ae8', [[0, 800], [150, 750], [256, 820], [256, 1024], [0, 1024]]); for (let i = 0; i < 10; i++) artPine(x, 4 + i * 28, 850 + (i * 41) % 70, 110 + (i * 53) % 70, '#1a1150', '#4a37a0'); artPoly(x, '#1a1150', [[0, 890], [256, 910], [256, 1024], [0, 1024]]); x.restore(); },
  lava(x, r) { const Q = [], G = 44; for (let j = -1; j < 25; j++) for (let i = -1; i < 7; i++) Q.push([i * G + r() * G, j * G + r() * G, r()]); const at = (i, j) => Q[(clamp(j, -1, 24) + 1) * 8 + clamp(i, -1, 6) + 1], R = artRamp('#fff6c0', '#ffd23a', '#ff7a12', '#d0220c', '#4a0d0a', '#1c1213'); artPixels(x, (i, j, o) => { const u = i + Math.sin(j / 17) * 5, v = j + Math.sin(i / 13) * 5, a = Math.floor(u / G), b = Math.floor(v / G); let d1 = 1e9, d2 = 1e9, id = 0; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const c = at(a + p, b + q), d = Math.hypot(c[0] - u, c[1] - v); if (d < d1) { d2 = d1; d1 = d; id = c[2]; } else if (d < d2) d2 = d; } const heat = .72 + .5 * Math.sin(j / 150 + 1), e = (d2 - d1) / (15 * heat); R(e, o); if (e > .8) { const n = (id * 34 + ((i * 13 + j * 7) % 5) * 2 - d1 * .35) * Math.min(1, (e - .8) * 5); for (let q = 0; q < 3; q++) o[q] = Math.max(8, o[q] + n * (q ? .75 : 1)); } });
    for (const [a, b, s] of [[60, 180, 150], [200, 520, 170], [90, 860, 160]]) artGlow(x, a, b, s, '#ff5a14', .4); boardWord(x, '#1c1213', 860, 74, '#ffd23a'); },
  shards(x, r) { x.save(); artUp(x); artFill(x, '#06235e', '#0f5fc4', '#8adcff', '#f2fbff'); artGlow(x, 128, 520, 330, '#d9f6ff', .8); const spike = (bx, by, a, l, w) => { x.save(); x.translate(bx, by); x.rotate(a); const g = (c, d) => { const q = x.createLinearGradient(0, 0, 0, -l); q.addColorStop(0, c); q.addColorStop(1, d); return q; }; artPoly(x, g('#0d56b8', '#7fd4ff'), [[-w, 0], [-w * .75, -l * .8], [0, -l], [0, 0]]); artPoly(x, g('#3fa4f0', '#f4fdff'), [[0, 0], [0, -l], [w * .3, -l * .86], [w * .34, 0]]); artPoly(x, g('#1b73d4', '#b6ecff'), [[w * .34, 0], [w * .3, -l * .86], [w * .8, -l * .72], [w, 0]]); x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -l); x.lineTo(w * .8, -l * .72); x.moveTo(0, -l); x.lineTo(-w * .75, -l * .8); x.stroke(); x.restore(); };
    for (const [a, b, c, l, w] of [[20, 1060, -.42, 420, 34], [236, 1060, .4, 460, 36], [64, 1060, -.2, 610, 40], [196, 1060, .19, 580, 40], [128, 1070, 0, 760, 50], [40, 1070, -.5, 270, 34], [222, 1070, .5, 290, 34], [92, 1080, -.12, 330, 36], [166, 1080, .14, 350, 36], [128, 1080, .02, 230, 38]]) spike(a, b, c, l, w);
    for (const [a, b, c, l, w] of [[30, -40, 2.75, 230, 28], [226, -40, 3.55, 250, 28], [128, -50, 3.14, 210, 34], [76, -40, 2.98, 150, 24], [184, -40, 3.3, 160, 24]]) spike(a, b, c, l, w); x.fillStyle = '#fff'; for (let i = 0; i < 50; i++) { x.globalAlpha = .4 + r() * .6; x.beginPath(); x.arc(r() * 256, 150 + r() * 500, 1 + r() * 2.2, 0, 7); x.fill(); } x.globalAlpha = 1; x.restore(); },
  candy(x, r) { artFill(x, '#ffd3e6', '#ffb6d6', '#ffe6f1'); x.save(); x.beginPath(); x.rect(0, 0, 256, 1024); x.clip(); x.translate(128, 512); x.rotate(-.62); const C = ['#ff4f93', '#fff7fb', '#63dccb', '#fff7fb', '#ffc94a', '#fff7fb']; for (let i = -14; i < 14; i++) { const w = i % 2 ? 26 : 62, c = C[(i + 18) % 6], y = i * 46; const g = x.createLinearGradient(0, y - w / 2, 0, y + w / 2); g.addColorStop(0, '#ffffff'); g.addColorStop(.28, c); g.addColorStop(1, c); x.fillStyle = g; x.fillRect(-700, y - w / 2, 1400, w); x.fillStyle = 'rgba(160,20,90,.12)'; x.fillRect(-700, y + w * .28, 1400, w * .22); } x.restore();
    const S = ['#ff4f93', '#7a5cff', '#2fc7b4', '#ffb020']; for (let i = 0; i < 46; i++) { x.save(); x.translate(r() * 256, r() * 1024); x.rotate(r() * 6); x.strokeStyle = S[i % 4]; x.lineWidth = 6; x.lineCap = 'round'; x.beginPath(); x.moveTo(-6, 0); x.lineTo(6, 0); x.stroke(); x.restore(); }
    x.save(); artUp(x); const lolly = (cx, cy, s, a, c) => { x.save(); x.translate(cx, cy); x.rotate(a); x.lineCap = 'round'; x.strokeStyle = '#fff'; x.lineWidth = 20 * s; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, 120 * s); x.stroke(); x.strokeStyle = '#e8d3ff'; x.lineWidth = 9 * s; x.stroke(); x.restore(); artSticker(x, cx, cy, a, (q) => q.arc(0, 0, 50 * s, 0, 7), '#fff', (q) => { for (let k = 0; k < 8; k++) { q.fillStyle = k % 2 ? '#fff' : c; q.beginPath(); q.moveTo(0, 0); const b = k * Math.PI / 4, R = 52 * s; q.quadraticCurveTo(Math.cos(b + .7) * R * .6, Math.sin(b + .7) * R * .6, Math.cos(b) * R, Math.sin(b) * R); q.arc(0, 0, R, b, b + Math.PI / 4); q.quadraticCurveTo(Math.cos(b + 1.48) * R * .6, Math.sin(b + 1.48) * R * .6, 0, 0); q.fill(); } q.fillStyle = 'rgba(255,255,255,.55)'; q.beginPath(); q.ellipse(-16 * s, -24 * s, 17 * s, 8 * s, -.6, 0, 7); q.fill(); }); }; lolly(128, 150, 1.25, .2, '#ff4f93'); lolly(112, 860, 1.05, -.3, '#7a5cff');
    const heart = (q, s) => { q.moveTo(0, 26 * s); q.bezierCurveTo(-46 * s, -6 * s, -26 * s, -40 * s, 0, -16 * s); q.bezierCurveTo(26 * s, -40 * s, 46 * s, -6 * s, 0, 26 * s); }; artSticker(x, 70, 510, -.25, (q) => heart(q, 1.3), '#ff3d86', (q) => { q.fillStyle = 'rgba(255,255,255,.6)'; q.beginPath(); q.ellipse(-16, -12, 9, 5, -.6, 0, 7); q.fill(); }); artSticker(x, 186, 530, .25, (q) => heart(q, 1), '#2fc7b4'); x.restore(); },
};
// flags painted along the board. Each one is drawn lying down: 1024 long, 256 high.
const FLAGS = { il: 'Israel', us: 'USA', gb: 'Britain', fr: 'France', it: 'Italy', de: 'Germany', at: 'Austria', ch: 'Switzerland', no: 'Norway', se: 'Sweden', fi: 'Finland', jp: 'Japan' };
{ const rect = (x, c, a, b, w, h) => { x.fillStyle = c; x.fillRect(a, b, w, h); }, bands = (...c) => (x) => c.forEach((k, i) => rect(x, k, 0, i * 256 / c.length, 1024, 256 / c.length + 1)), poles = (...c) => (x) => c.forEach((k, i) => rect(x, k, i * 1024 / 3, 0, 342, 256));
  const cross = (bg, c, c2) => (x) => { rect(x, bg, 0, 0, 1024, 256); rect(x, c, 330, 0, 92, 256); rect(x, c, 0, 82, 1024, 92); if (c2) { rect(x, c2, 354, 0, 44, 256); rect(x, c2, 0, 106, 1024, 44); } };
  const star = (x, cx, cy, r, n, k) => { x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n - Math.PI / 2, q = i % 2 ? r * k : r; x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } x.closePath(); };
  const D = {
    il(x) { rect(x, '#fff', 0, 0, 1024, 256); rect(x, '#0038b8', 0, 26, 1024, 38); rect(x, '#0038b8', 0, 192, 1024, 38); x.strokeStyle = '#0038b8'; x.lineWidth = 9; for (const s of [1, -1]) { x.beginPath(); for (let i = 0; i < 3; i++) { const a = i * 2.0944 - s * Math.PI / 2; x.lineTo(512 + Math.cos(a) * 52, 128 + Math.sin(a) * 52); } x.closePath(); x.stroke(); } },
    us(x) { for (let i = 0; i < 13; i++) rect(x, i % 2 ? '#fff' : '#b22234', 0, i * 19.7, 1024, 20); rect(x, '#3c3b6e', 0, 0, 430, 138); x.fillStyle = '#fff'; for (let j = 0; j < 5; j++) for (let i = 0; i < 11 - j % 2; i++) { star(x, 24 + i * 38 + (j % 2) * 19, 16 + j * 26, 9, 5, .4); x.fill(); } },
    gb(x) { rect(x, '#012169', 0, 0, 1024, 256); for (const [c, w] of [['#fff', 52], ['#c8102e', 20]]) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.moveTo(0, 0); x.lineTo(1024, 256); x.moveTo(1024, 0); x.lineTo(0, 256); x.stroke(); } rect(x, '#fff', 462, 0, 100, 256); rect(x, '#fff', 0, 86, 1024, 84); rect(x, '#c8102e', 482, 0, 60, 256); rect(x, '#c8102e', 0, 103, 1024, 50); },
    fr: poles('#0055a4', '#fff', '#ef4135'), it: poles('#009246', '#fff', '#ce2b37'), de: bands('#111', '#dd0000', '#ffce00'), at: bands('#ed2939', '#fff', '#ed2939'),
    ch(x) { rect(x, '#da291c', 0, 0, 1024, 256); rect(x, '#fff', 488, 48, 48, 160); rect(x, '#fff', 432, 104, 160, 48); },
    no: cross('#ba0c2f', '#fff', '#00205b'), se: cross('#006aa7', '#fecc02'), fi: cross('#fff', '#003580'),
    jp(x) { rect(x, '#fff', 0, 0, 1024, 256); x.fillStyle = '#bc002d'; x.beginPath(); x.arc(512, 128, 78, 0, 7); x.fill(); },
  };
  const base = SHOP.board.items.find((i) => i.id === 'b_tiger');
  for (const k in D) { BOARD_ART['fl_' + k] = (x) => { x.save(); x.translate(256, 0); x.rotate(Math.PI / 2); D[k](x); for (let i = 0; i < 9; i++) { const g = x.createLinearGradient(i * 120 - 30, 0, i * 120 + 90, 34); g.addColorStop(0, 'rgba(0,10,40,0)'); g.addColorStop(.35, 'rgba(0,10,40,.17)'); g.addColorStop(.6, 'rgba(255,255,255,.2)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(i * 120 - 60, 0, 200, 256); } x.restore(); }; SHOP.board.items.push({ ...base, id: 'b_fl_' + k, name: FLAGS[k], price: 250, flag: 1 }); } }
const _art = {};
function artTex(id) {
  if (_art[id]) return _art[id];
  const c = document.createElement('canvas'); c.width = 512; c.height = 2048; { const q = c.getContext('2d'); q.scale(2, 2); BOARD_ART[id](q, mulberry(hashStr(id))); }
  const t = new THREE.CanvasTexture(c); t.channel = 1; t.anisotropy = 16; t.colorSpace = THREE.SRGBColorSpace; return _art[id] = t;
}
const boardMapFor = (id) => artTex(BOARD_ART[id.slice(2)] ? id.slice(2) : 'plain');
function applyLook(e = equipped(), preview = false) {
  const b = shopItem('board', e.board), o = shopItem('outfit', e.outfit), sm = shopItem('smoke', e.smoke), tr = shopItem('trail', e.trail);
  if (S.golden && !preview) { boardMat.color.set('#ffb515'); boardMat.metalness = .85; boardMat.roughness = .3; }
  else { boardMat.color.set(b.c); boardMat.metalness = b.met; boardMat.roughness = b.met > .5 ? b.r : .86; }
  boardMat.userData.orig ||= boardMat.map; if (boardMat.map) { const ch = boardMat.map.channel; boardMat.map = boardMapFor(S.golden && !preview ? 'b_gold' : b.id); if (boardMat.map.channel !== ch) boardMat.needsUpdate = true; }
  if (SK.hero) heroLook(o, shopItem('goggle', e.goggle));
  jacketMat.color.set(o.j);
  if (SK.gog) { const q = shopItem('goggle', e.goggle), G = SK.gog; for (const m of G.parts) m.visible = !q.none; if (!q.none) { G.lens.color.set(q.l); G.lens.metalness = q.mir ? .95 : .6; G.lens.emissive.set(q.l2); G.lens.emissiveIntensity = q.mir ? .12 : .35; G.frame.color.set(q.f); G.strap.color.set(q.s); } }
  if (SK.mask) { const mm = SK.mask.material; mm.userData.orig ||= mm.map; mm.map = o.id === 'o_black' ? mm.userData.orig : greyMap(mm.userData.orig, 0.6); mm.color.set(o.m); }
  smokeRainbow = !!sm.rainbow; if (sm.cols) sm.cols.forEach((c, i) => SMOKE_COLS[i].set(c));
  trail.mesh.material.color.set(tr.c); trail.mesh.material.opacity = tr.o;
}
// coins for a finished run: a bonus for finishing, a share of the drift points, and the coins picked up on the course
function payRun(win) {
  const earned = Math.round((20 + Math.round(S.points / 40) + (S.coins || 0) * 5) * UPG.coins), gem = Math.floor(S.points / 50) + (win ? 15 : 0), xp = XP.finish + Math.floor(S.points / XP.per) + (win ? XP.win : 0);
  addGems(gem); const tiers = addXp(xp);
  const cr = career(), before = rankOf(cr.pts);
  cr.pts += Math.round(S.points); cr.runs++; cr.bestPts = Math.max(cr.bestPts, Math.round(S.points)); cr.earned += earned; cr.coins += S.coins || 0;
  store.set('career', cr); store.set('wallet', wallet() + earned);
  const after = rankOf(cr.pts);
  return { earned, gems: gem, xp, tiers, rankUp: after.i > before.i ? after.name : null };
}
// finish-line celebrations from the shop
const CELEB = { f_confetti: ['#ff4f9a', '#ffc531', '#25f2a0', '#5aa8ff', '#ffffff'], f_fireworks: ['#ffc531', '#ff4f9a', '#5aa8ff', '#ffffff', '#b98cff'], f_gold: ['#ffe08a', '#ffc531', '#fff2c4', '#e0a92a'] };
function celebrate() {
  const id = equipped().finish, cols = CELEB[id]; if (!cols) return;
  const c3 = cols.map((c) => new THREE.Color(c)), x = S.x, y = S.y, z = S.z;
  const burst = (bx, by, bz, n, size, kind) => puff(bx, by, bz, n, size, kind, 0, 0, c3);
  if (id === 'f_confetti') for (let k = 0; k < 3; k++) setTimeout(() => burst(S.x, S.y + 1.6, S.z, 36, 0.16, 1), k * 260);
  if (id === 'f_fireworks') for (let k = 0; k < 5; k++) setTimeout(() => { const a = Math.random() * 6.28; burst(x + Math.sin(a) * 6, y + 9 + Math.random() * 4, z + Math.cos(a) * 6, 40, 0.22, 2); audio.beep(90 + Math.random() * 40, 0.25, 'triangle', 0.35); }, 200 + k * 380);
  if (id === 'f_gold') for (let k = 0; k < 10; k++) setTimeout(() => burst(S.x + (Math.random() - .5) * 6, S.y + 7, S.z + (Math.random() - .5) * 6, 14, 0.14, 3), k * 140);
}

function startCourse(practice) {
  S.practice = practice; S.seed = practice ? 'p' + Math.floor(Math.random() * 1e9) : dayKey;
  clearWorld(); resetTrail();
  C = makeCourse(S.diff, S.seed);
  planLift(); buildTerrain(); buildGates(); populate(); buildFences(); buildRamps(); buildProps(); buildLift(); buildEggs();
  $('pbName').textContent = (practice ? 'Practice' : today.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })) + ' · ' + DIFFS[S.diff].name;
  applyLook(); audio.music('race');
  startLift();
}

function resetRun() {
  const s0 = trackPt(-7, 0);
  Object.assign(S, { gear: 1, rpm: 0, shiftT: 0, x: s0.x, z: s0.z, y: C.G(s0.x, s0.z), air: false, vy: 0, vyG: 0, airT: 0, ti: s0.i, s: -7, vx: 0, vz: 0, th: Math.atan2(C.TX[s0.i], C.TZ[s0.i]), t: 0, points: 0, bank: 0, chain: 0, chainT: 0, calmT: 0, mult: 1, crashT: 0, spinT: 0, splits: [], sectorIdx: 0, gatesOK: 0, gatesMiss: 0, penalty: 0, rec: [], recT: 0, coins: 0 });
  S.eggsFound = new Set();
  for (const g of C.gates) g.passed = null;
  for (const c of C.coins) c.visible = true;
  resetTrail();
  document.querySelectorAll('#sectors .sec').forEach((e) => { e.className = 'sec'; e.firstElementChild.style.width = '0'; });
  $('splitMsg').className = ''; $('chain').textContent = ''; $('mult').classList.add('hidden'); $('driftTotal').textContent = '0';
  pose.sit = 0; pose.crash = 0;
  const best = getBest(); S.ghost = ghostOn && best && best.rec ? best.rec : null; ghost.visible = !!S.ghost;
}

function startLift() {
  resetRun();
  S.mode = 'lift'; S.liftT = 0; S.leaving = false; pose.sit = 0; SK.root.visible = false; planTour();
  showScreen(null); $('hud').classList.remove('hidden'); $('hud').classList.add('lifting'); $('liftHint').classList.remove('hidden');
}
// track preview: three quick shots of the best spots (two tightest hairpins + a jump), ~1.8 s each
const TOUR = [];
function planTour() {
  // the three spots that matter most today: the biggest jump, the twistiest stretch, the steepest drop
  TOUR.length = 0; const { N, K, E } = C, far = (i, l) => l.every((t) => Math.min(Math.abs(t.i - i), N - Math.abs(t.i - i)) > 200), shots = [];
  if (C.ramps.length) { let b = C.ramps[0], bs = -1e9; for (const r of C.ramps) { const sc = r.h * 3 + (E[at(r.i - 40)] - E[at(r.i)]); if (sc > bs) { bs = sc; b = r; } } shots.push({ kind: 'jump', i: b.i, label: 'Big jump' }); }
  const tw = [], dr = [];
  for (let i = 40; i < N - 40; i += 4) { let t = 0, flips = 0; for (let k = -35; k <= 35; k++) { t += Math.abs(K[at(i + k)]); if (k > -35 && Math.sign(K[at(i + k)]) !== Math.sign(K[at(i + k - 1)]) && Math.abs(K[at(i + k)]) > 1 / 60) flips++; } tw.push([t, i, flips]); dr.push([E[at(i)] - E[at(i + 70)], i]); }
  tw.sort((a, b) => b[0] - a[0]); dr.sort((a, b) => b[0] - a[0]);
  const d = dr.find(([h, i]) => h > 4 && far(i, shots)); if (d) shots.push({ kind: 'drop', i: d[1], label: 'Steep drop -' + Math.round(d[0]) + ' m' });
  for (const [t, i, flips] of tw) { if (shots.length >= 3) break; if (far(i, shots)) shots.push({ kind: 'corner', i, label: flips >= 2 ? 'S-bends' : 'Hairpin', deg: Math.round(t * 180 / Math.PI) }); }
  while (shots.length < 3) shots.push({ kind: 'corner', i: (shots.length * 400 + 150) % N, label: 'Corner' });
  shots.sort((a, b) => a.i - b.i); TOUR.push(...shots.slice(0, 3)); TOUR.forEach((t) => { t.a0 = Math.random() * 6.28; t.side = Math.random() < .5 ? -1 : 1; });
}
function beginCountdown() {
  $('liftHint').classList.add('hidden'); setTimeout(() => { SK.root.visible = true; }, 330);
  fade(() => { resetRun(); $('hud').classList.remove('lifting'); S.mode = 'countdown'; S.countT = 3.2; });
}
function fade(mid) { const f = $('fade'); f.style.opacity = 1; setTimeout(() => { mid(); f.style.opacity = 0; }, 320); }

function toast(text, cls = '') {
  const d = document.createElement('div'); d.className = 'toast ' + cls; d.textContent = text; $('toasts').appendChild(d); setTimeout(() => d.remove(), 1400);
}

// ---------------------------------------------------------------- physics
const DRIFT_MIN_SPEED = 7;
const DRIFT_POWER = 0.5; // how hard a drift pulls you round the bend
const AUTO_POWER = 0.62; // the same for the drift that starts by itself off the gas
const DRIFT_SWING = 0.36, TURN_SWING = 0.17, SWING_FADE = 0.22; // the angle (rad) where a drift stops swinging the board further out
const DRIFT_IN = 1.2, DRIFT_OUT = 1; // seconds to ease into a full drift, and back out of it
const DRIFT_TURN = 0.85; // how fast the board swings round in a drift (rad/s)
const DRIFT_SPEED = 11; let DRIFT_DRAG = 1.3; // a drift scrubs speed off, down toward this (m/s)
const HILL_PULL = 1.7; // extra pull along the track on slopes: climbs cost speed, drops give it back
let OVER_AT = 0.7, OVER_FULL = 1.9; const OVER_SWING = 0.95; // leaning on a drift: after this long (s) the tail starts to come round, and how far (rad) it may go
const SPIN_ANGLE = 1.0; // past this angle (rad) the board is gone
const BEND_PULL = 3.2, BEND_MAX = 1.6; // turning the way the track goes: how firmly he follows the bend, and the most it may turn him (rad/s)
const VMAX = 40; let TOP = 25; // VMAX shapes the pull; TOP is the hard limit, downhill too: 80 km/h, and 90 with every speed upgrade
// five gears: each one pulls hard low down and fades toward the top of its band; shifting cuts the power for a moment
const GEARS = [0, 7.5, 12.5, 17, 21, 99]; // band edges in m/s
const GEAR_PULL = [19, 18, 18, 20, 22];
function physics(dt) {
  const running = S.mode === 'run' || S.mode === 'finish';
  const live = running && S.crashT <= 0 && S.mode === 'run';
  let steer = 0;
  if (live) {
    if (keys.ArrowLeft || keys.KeyA || touchL) steer += 1;
    if (keys.ArrowRight || keys.KeyD || touchR) steer -= 1;
  }
  const gas = live && (keys.ArrowUp || keys.KeyW || touchG);
  const brake = live && (keys.ArrowDown || keys.KeyS || touchK);
  // off the gas and turning: the board swings into a drift by itself, and holds it until he is straight again
  S.auto = live && !gas && !brake && !S.air && Math.hypot(S.vx, S.vz) > DRIFT_MIN_SPEED && (steer !== 0 || (S.auto && S.driftAngle > 0.25));
  const hand = live && (keys.Space || touchB || S.auto);
  // everything about a drift fades in and out with this, so it never snaps
  S.dk = clamp((S.dk || 0) + (hand ? dt / DRIFT_IN : -dt / DRIFT_OUT), 0, 1);
  const dk = S.dk * S.dk * (3 - 2 * S.dk);
  S.steer = lerp(S.steer, steer, 1 - Math.exp(-dt * lerp(12, 5, dk)));
  const finishing = S.mode === 'finish';
  const crashing = S.crashT > 0;

  const dx = Math.sin(S.th), dz = Math.cos(S.th), nx = Math.cos(S.th), nz = -Math.sin(S.th);
  let f = S.vx * dx + S.vz * dz, l = S.vx * nx + S.vz * nz;
  const sp0 = Math.hypot(f, l);

  // steering: needs a bit of speed, quicker with the handbrake pulled
  // the faster you go, the harder the drift bites: it keeps pulling you round the bend instead of letting you fly off
  const bite = smooth(9, 25, sp0);
  const rate = lerp(2.3 * UPG.grip, DRIFT_TURN, dk) * (0.3 + 0.7 * smooth(0, 7, sp0)) / (1 + sp0 * 0.004);
  // slip angle between board and travel direction (signed); limit how far a drift can swing,
  // and let the board straighten itself toward the travel direction when you ease off
  let slip = 0;
  if (sp0 > 2) { const vh = Math.atan2(S.vx, S.vz); slip = S.th - vh; while (slip > Math.PI) slip -= 2 * Math.PI; while (slip < -Math.PI) slip += 2 * Math.PI; }
  // hold the turn too long and the tail keeps coming round: ease off or steer against it, or it spins
  const same = steer && Math.sign(steer) === Math.sign(slip); S.over = clamp((S.over || 0) + (hand && same && Math.abs(slip) > 0.15 ? dt : steer && !same ? -4 * dt : -2.2 * dt), 0, OVER_FULL);
  if (S.over > OVER_AT + 0.25 && !S.warned && live) { S.warned = true; toast('Ease off!', 'small'); audio.beep(520, .09, 'square', .12); } else if (S.over < 0.1) S.warned = false;
  let steerRate = S.steer * rate * (1 + 1.1 * smooth(OVER_AT, OVER_FULL, S.over)); const swing = lerp(TURN_SWING, DRIFT_SWING + OVER_SWING * smooth(OVER_AT, OVER_FULL, S.over), dk);
  if (Math.sign(steerRate) === Math.sign(slip) && Math.abs(slip) > swing) steerRate *= Math.max(0, 1 - (Math.abs(slip) - swing) / SWING_FADE);
  if (!crashing) {
    S.th += steerRate * dt * (f < -0.5 ? -1 : 1);
    if (sp0 > 2 && f > 0) S.th -= slip * dt * lerp(3.8, 0.6, dk) * (1 - 0.6 * Math.abs(S.steer));
  }

  // engine + brakes along the board
  // gearbox: up-shift at the top of the band, down-shift with some hysteresis
  const gi = S.gear - 1;
  if (S.gear < 5 && f > GEARS[S.gear]) { S.gear++; S.shiftT = 0.16; S.shifted = 1; }
  else if (S.gear > 1 && f < GEARS[gi] - 1.2) { S.gear--; S.shifted = -1; }
  S.rpm = clamp((f - GEARS[S.gear - 1]) / (GEARS[S.gear] - GEARS[S.gear - 1]), 0, 1);
  if (S.gear === 5) S.rpm = clamp((f - GEARS[4]) / (TOP - GEARS[4]), 0, 1);
  if (S.shiftT > 0) S.shiftT -= dt;
  if (gas && !S.air && S.shiftT <= 0) f += UPG.acc * (1 - 0.5 * dk) * GEAR_PULL[S.gear - 1] * (1 - 0.35 * S.rpm) * Math.max(0, 1 - f / VMAX) * dt;
  if (brake) { f -= Math.sign(f) * Math.min(Math.abs(f), 18 * dt); l -= Math.sign(l) * Math.min(Math.abs(l), 18 * dt); } // stops sideways sliding too
  if (brake && f < 0.5 && !gas) f = Math.max(f - 4 * dt, -5); // creep backwards

  // grip: carving holds the line, handbrake / power-over lets the tail swing out
  if (hand) S.dPow = S.auto ? AUTO_POWER : DRIFT_POWER;
  const drift = S.dPow || DRIFT_POWER;
  const kGrip = S.air ? 0 : crashing ? 2 : finishing ? 3 : lerp(8 * UPG.grip, drift * (2.1 + 1.2 * bite), dk);
  const maxLat = crashing ? 8 : lerp(gas && Math.abs(S.steer) > 0.5 ? 16 : 19, drift * (11 + 29 * bite), dk);
  const sBefore = Math.hypot(f, l);
  const dl = Math.min(Math.abs(l), Math.min(Math.abs(l) * kGrip, maxLat) * dt);
  l -= Math.sign(l) * dl;
  const s2 = Math.hypot(f, l);
  if (s2 > 1e-4) {
    const keep = (crashing || finishing) ? 0.35 : hand ? 0.94 : 0.93;
    const target = Math.sqrt(Math.max(0, s2 * s2 + keep * (sBefore * sBefore - s2 * s2)));
    const sc = target / s2; f *= sc; l *= sc;
  }
  S.vx = f * dx + l * nx; S.vz = f * dz + l * nz;
  // turning the way the track goes: he follows the bend ahead instead of flying straight on. Never turns by itself, and never past the line of the track.
  if (steer && !S.air && sp0 > 5) {
    const j = at(S.ti + Math.round(6 + sp0 * 0.45)); let need = Math.atan2(C.X[j] - S.x, C.Z[j] - S.z) - Math.atan2(S.vx, S.vz); while (need > Math.PI) need -= 2 * Math.PI; while (need < -Math.PI) need += 2 * Math.PI;
    if (need * steer > 0 && Math.abs(need) < 1.7) { const r = clamp(need * BEND_PULL, -BEND_MAX, BEND_MAX) * (hand ? 0.45 : 1) * Math.abs(S.steer) * dt, c = Math.cos(r), n = Math.sin(r), x = S.vx; S.vx = x * c + S.vz * n; S.vz = S.vz * c - x * n; S.th += r; }
  }

  // the little rolls in the snow still nudge you
  // hills: uphill slows you down, downhill speeds you up
  if (!S.air) {
    const e = 0.35, hx = (C.G(S.x + e, S.z) - C.G(S.x - e, S.z)) / (2 * e), hz = (C.G(S.x, S.z + e) - C.G(S.x, S.z - e)) / (2 * e);
    S.vx += -hx * G * dt * 0.9; S.vz += -hz * G * dt * 0.9;
    const i = at(S.ti), up = (hx * C.TX[i] + hz * C.TZ[i]) * G * dt * HILL_PULL * smooth(3, 12, sp0); S.vx -= up * C.TX[i]; S.vz -= up * C.TZ[i];
  }

  // rolling resistance + air
  let sp = Math.hypot(S.vx, S.vz);
  let dec = 0.35 + 0.003 * sp * sp;
  if (S.air) dec = 0.002 * sp * sp;
  else if (!gas && S.mode === 'run') dec += S.auto ? 1 : 3.2; // off the gas: the board slows down and stops by itself
  if (!S.air) dec += dk * (0.8 * Math.abs(l) / Math.max(sp, 1) + DRIFT_DRAG * Math.max(0, sp - DRIFT_SPEED));
  if (finishing) dec += 7;
  if (crashing) dec += 9;
  const ns = Math.min(TOP, Math.max(0, sp - dec * dt));
  if (sp > 1e-4) { S.vx *= ns / sp; S.vz *= ns / sp; }
  sp = ns;

  S.x += S.vx * dt; S.z += S.vz * dt;
  const gy = C.G(S.x, S.z);
  if (S.air) {
    S.vy -= G * dt; S.y += S.vy * dt; S.airT += dt;
    if (S.y <= gy) land(gy);
  } else {
    const vyG = (gy - S.y) / dt;
    // the ground drops away faster than you can fall (a ramp lip / a crest at speed): take off
    if (vyG < S.vyG - G * dt - 3 && S.vyG > 0.5 && S.mode !== 'countdown') { S.air = true; S.vy = S.vyG; S.airT = 0; S.y += S.vy * dt; }
    else { S.y = gy; S.vyG = clamp(vyG, -15, 15); }
  }

  // drift state
  const ang = sp > 0.5 ? Math.acos(clamp((S.vx * dx + S.vz * dz) / sp, -1, 1)) : 0;
  S.driftAngle = ang;
  S.isDrifting = S.mode === 'run' && !S.air && sp > DRIFT_MIN_SPEED && ang > 0.24 && ang < 1.75 && !crashing;
  S.gas = gas; S.brake = brake;
  pose.tuck = lerp(pose.tuck, gas ? smooth(14, 28, sp) : 0, 1 - Math.exp(-dt * 4));
  pose.crouch = lerp(pose.crouch, hand || brake ? 1 : 0.35 + 0.35 * Math.abs(S.steer), 1 - Math.exp(-dt * 4));
  pose.drift = lerp(pose.drift, S.mode === 'run' && !S.air && !crashing && sp > 3 ? clamp(-Math.sign(l) * ang / 0.4, -1, 1) * dk : 0, 1 - Math.exp(-dt * 3.5));
  const latAcc = S.steer * sp * rate;
  pose.lean = lerp(pose.lean, clamp(-latAcc / 22, -0.6, 0.6), 1 - Math.exp(-dt * lerp(6, 3, dk)));
  return { sp, l, driftKey: hand, tuck: gas };
}

function land(gy) {
  S.air = false; S.y = gy; S.vyG = 0;
  const hard = -S.vy; S.vy = 0;
  if (S.mode !== 'run') return;
  const sp = Math.hypot(S.vx, S.vz), vh = Math.atan2(S.vx, S.vz); let slip = S.th - vh; while (slip > Math.PI) slip -= 2 * Math.PI; while (slip < -Math.PI) slip += 2 * Math.PI;
  emitSpray(S.x, S.y + 0.1, S.z, S.vx * .3, 2.5, S.vz * .3, 40);
  puff(S.x, S.y + 0.1, S.z, 5, 0.35, 0, S.vx, S.vz);
  if (sp > 8 && Math.abs(slip) > 1.35) { crash('Bad landing!'); return; }
  if (S.airT > 0.35) {
    const pts = Math.round(S.airT * 260 * UPG.pts * (Math.abs(slip) > 0.4 ? 1.5 : 1));
    S.points += pts; toast((Math.abs(slip) > 0.4 ? 'Style air  +' : 'Big air  +') + pts, S.airT > 1.1 ? 'gold' : 'small');
    if (!audio.play('fall', 1.4, 0.35)) audio.beep(120, .12, 'triangle', .3);
  }
  if (hard > 9) { const k = 0.85; S.vx *= k; S.vz *= k; }
}
function scoreDrift(dt, sp) {
  if (S.mode !== 'run') return;
  if (S.isDrifting) {
    S.calmT = 0; S.chainT += dt;
    S.mult = Math.min(5, 1 + Math.floor(S.chainT / 2) * 0.5);
    S.chain += sp * Math.sin(Math.min(S.driftAngle, 1.3)) * dt * 23 * UPG.pts * S.mult;
  } else if (S.chain > 0) {
    S.calmT += dt;
    if (S.calmT > 0.7) bankDrift();
  }
  // spin out
  if (sp > 6 && !S.air && S.driftAngle > (S.over > OVER_AT ? SPIN_ANGLE : 1.9)) { S.spinT += dt; if (S.spinT > 0.25) crash('Spin out!'); } else S.spinT = 0;
}
function bankDrift() {
  const pts = Math.round(S.chain);
  if (pts > 15) {
    const grade = pts >= 1500 ? 'LEGENDARY' : pts >= 800 ? 'PERFECT' : pts >= 400 ? 'SMOOTH' : pts >= 150 ? 'CLEAN' : 'SKETCHY';
    S.points += pts; driftTag(grade, pts, S.chainT);
    if (pts >= 1500) toast(grade + '  +' + pts, 'gold');
    audio.beep(660 + Math.min(pts, 2000) / 4, 0.12);
  }
  S.chain = 0; S.chainT = 0; S.calmT = 0; S.mult = 1;
}
let STUCK_T = 2, SETBACK = 20; // a wipeout: stuck in the snow this long (s), then sent back this far (m) to a standing start
function crash(msg) {
  if (S.crashT > 0) return;
  if (S.chain > 0) toast('Drift lost  -' + Math.round(S.chain), 'small');
  S.chain = 0; S.chainT = 0; S.mult = 1;
  S.crashT = STUCK_T; S.air = false; S.vy = 0; toast((msg || 'Wipeout!') + '  -' + SETBACK + ' m'); audio.thud();
  emitSpray(S.x, S.y, S.z, S.vx * .3, 2, S.vz * .3, 80);
  puff(S.x, S.y + 0.1, S.z, 5, 0.2, 0); // small, so the fall itself is seen
}

function fenceCollide() {
  const q = C.trackAt(S.x, S.z, S.ti), lim = C.fenceW - 0.45;
  if (Math.abs(q.u) > lim) {
    const side = Math.sign(q.u), i = q.i, nx = C.TZ[i] * side, nz = -C.TX[i] * side; // outward normal
    const over = Math.abs(q.u) - lim; S.x -= nx * over; S.z -= nz * over;
    const vn = -(S.vx * nx + S.vz * nz); // >0 means moving inward already
    if (vn < 0) {
      // barriers bounce you back and cost speed; only a really hard hit is a wipeout
      if (-vn > (S.isDrifting ? 13 : 9.5) && S.mode === 'run') crash('Fence!');
      else if (-vn > 1.5) { audio.beep(160, .06, 'triangle', .25); if (-vn > 6 && S.chain > 0) { toast('Drift lost  -' + Math.round(S.chain), 'small'); S.chain = 0; S.chainT = 0; S.mult = 1; } }
      S.vx += vn * nx * 1.3; S.vz += vn * nz * 1.3; const loss = 1 - Math.min(0.35, -vn * 0.025); S.vx *= loss; S.vz *= loss;
    }
  }
}
// progress along the loop (unwrapped metres since the start line)
function trackProgress() {
  const q = C.trackAt(S.x, S.z, S.ti); let d = q.i - S.ti;
  if (d > C.N / 2) d -= C.N; if (d < -C.N / 2) d += C.N;
  S.ti = q.i; S.s += d;
}
function collisions(sp) {
  fenceCollide();
  const list = C.grid.get(gkey(S.x, S.z)); if (!list) return;
  for (const o of list) {
    if (o.h && S.y > C.H(o.x, o.z) + o.h) continue; // jumped over it
    const dx = S.x - o.x, dz = S.z - o.z, d = Math.hypot(dx, dz), r = o.r + 0.35;
    if (d < r && d > 1e-4) {
      const nx = dx / d, nz = dz / d, vn = S.vx * nx + S.vz * nz;
      S.x = o.x + nx * r; S.z = o.z + nz * r;
      if (vn < 0) {
        if (-vn > 5 && S.mode === 'run' && S.crashT <= 0) { crash({ fence: 'Fence!', tree: 'Tree!', }[o.kind] || 'Rock!'); S.vx -= vn * nx * 1.2; S.vz -= vn * nz * 1.2; S.vx *= .3; S.vz *= .3; }
        else { S.vx -= vn * nx * 1.5; S.vz -= vn * nz * 1.5; S.vx *= .7; S.vz *= .7; audio.beep(140, .08, 'triangle', .3); }
      }
    }
  }
}

function checkpoints(prevZ) {
  // gates
  for (const g of C.gates) {
    if (g.passed === null && prevZ < g.z && S.z >= g.z) {
      if (Math.abs(S.x - g.x) <= g.w / 2) { g.passed = true; S.gatesOK++; audio.beep(1200, .07); }
      else { g.passed = false; S.gatesMiss++; S.penalty += C.P.pen; toast('Missed gate +' + C.P.pen + '.0s', 'small'); audio.beep(220, .2, 'square', .15); }
    }
  }
  // sectors
  const best = getBest();
  while (S.sectorIdx < 3 && S.s >= C.sectors[S.sectorIdx]) {
    const t = S.t + S.penalty; S.splits.push(t);
    const ref = best && best.splits && best.splits[S.sectorIdx];
    const bar = document.querySelectorAll('#sectors .sec')[S.sectorIdx], msg = $('splitMsg');
    if (ref != null) { const d = t - ref; const good = d <= 0; bar.classList.add(good ? 'good' : 'bad'); msg.className = good ? 'good' : 'bad'; msg.textContent = (good ? '-' : '+') + Math.abs(d).toFixed(3); }
    else { bar.classList.add('good'); msg.className = 'neutral'; msg.textContent = 'S' + (S.sectorIdx + 1) + '  ' + fmt(t); }
    clearTimeout(S.msgT); S.msgT = setTimeout(() => { msg.className = ''; }, 2600);
    S.sectorIdx++;
    if (S.sectorIdx === 3) VS.on ? vsFinish() : finish(); else audio.beep(990, .1);
  }
  // easter eggs
  for (const e of C.eggs) {
    if (!S.eggsFound.has(e.id) && Math.hypot(S.x - e.x, S.z - e.z) < e.r) {
      S.eggsFound.add(e.id); S.points += e.pts; toast(e.msg); audio.beep(1400, .1); setTimeout(() => audio.beep(1800, .12), 110);
      const found = store.get('eggs', []); if (!found.includes(e.id)) { found.push(e.id); store.set('eggs', found); }
    }
  }
  // coins
  for (const c of C.coins) {
    if (c.visible && Math.hypot(S.x - c.position.x, S.z - c.position.z) < 1.3 && Math.abs(S.y + 0.9 - c.position.y) < 1.6) { c.visible = false; S.coins++; S.points += 50; audio.beep(1600 + S.coins * 20, .06); }
  }
}

function finish() {
  bankDrift();
  S.mode = 'finish'; S.finishT = 0;
  S.total = S.t + S.penalty;
  audio.beep(784, .15); setTimeout(() => audio.beep(1047, .3), 160);
  audio.play('crowd', 1, 0.8); celebrate();
  const best = getBest();
  const run = { time: S.total, points: S.points, splits: S.splits, gates: S.gatesOK + '/' + C.gates.length, rec: S.rec, date: Date.now() };
  let pb = '';
  if (!best || S.total < best.time) { store.set('best.' + bestKey(), run); pb = best ? 'New personal best  ' + (S.total - best.time).toFixed(3) : 'First time on the board'; }
  const pbPts = store.get('bestpts.' + bestKey(), 0); if (S.points > pbPts) { store.set('bestpts.' + bestKey(), S.points); if (pbPts) pb += (pb ? ' · ' : '') + 'Drift record'; }
  const runs = store.get('runs.' + bestKey(), []); runs.push({ time: S.total, points: S.points, date: run.date }); runs.sort((a, b) => a.time - b.time); store.set('runs.' + bestKey(), runs.slice(0, 10));
  const streak = store.get('streak', { last: '', n: 0 }); if (!S.practice && streak.last !== dayKey) { const y = new Date(Date.now() - 864e5); const yk = y.getFullYear() + '-' + String(y.getMonth() + 1).padStart(2, '0') + '-' + String(y.getDate()).padStart(2, '0'); streak.n = streak.last === yk ? streak.n + 1 : 1; streak.last = dayKey; store.set('streak', streak); }
  S.result = { run, best, pb, pay: payRun() };
}

function showResults() {
  const { run, best, pb } = S.result;
  $('resSub').textContent = 'RUN TIME · ' + (S.practice ? 'PRACTICE' : dayKey);
  $('resPB').textContent = pb; $('resPB').classList.toggle('hidden', !pb);
  $('resTime').textContent = fmt(run.time); $('resDrift').textContent = run.points.toLocaleString('en-US'); $('resGates').textContent = S.coins || 0;
  const runs = store.get('runs.' + bestKey(), []); const rank = runs.findIndex((r) => r.date === run.date) + 1;
  $('resRank').textContent = rank ? '#' + rank : '-';
  let h = '';
  run.splits.forEach((t, i) => {
    const st = i ? t - run.splits[i - 1] : t;
    const prev = best && best.splits && best.splits[i] != null ? (i ? best.splits[i] - best.splits[i - 1] : best.splits[i]) : null;
    const d = prev != null ? st - prev : null;
    h += `<tr><td class="ant" style="font-size:20px">S${i + 1}</td><td class="t">${fmt(st)}</td><td class="t" style="color:${d == null ? '#999' : d <= 0 ? '#25b350' : '#1d5fd1'}">${d == null ? '' : (d <= 0 ? '-' : '+') + Math.abs(d).toFixed(3)}</td></tr>`;
  });
  if (S.penalty) h += `<tr><td>Gate penalties</td><td class="t">+${S.penalty.toFixed(3)}</td><td></td></tr>`;
  if (S.coins) h += `<tr><td>Coins</td><td class="t">${S.coins}</td><td></td></tr>`;
  $('resSplits').innerHTML = h;
  const pay = S.result.pay; $('resEarn').innerHTML = earnTxt(pay);
  $('resRankUp').textContent = pay.rankUp ? 'NEW RANK · ' + pay.rankUp : ''; $('resRankUp').classList.toggle('hidden', !pay.rankUp);
  if (pay.rankUp) [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => audio.beep(f, .18, 'triangle', .3), 300 + i * 120));
  showScreen('results'); audio.music('menu');
}

// the chair the player rides up on
const playerChair = (() => {
  const g = new THREE.Group();
  const a = new THREE.Mesh(CHAIR.seat, new THREE.MeshStandardMaterial({ color: '#1d5fd1', roughness: .5 }));
  const b = new THREE.Mesh(CHAIR.metal, new THREE.MeshStandardMaterial({ color: '#6b7380', metalness: .5, roughness: .5 }));
  g.add(a, b); g.traverse((o) => o.castShadow = true); g.visible = false; scene.add(g); return g;
})();

// ---------------------------------------------------------------- camera
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), tmpV = new THREE.Vector3();
let camDir = 0;
function updateCamera(dt) {
  if (S.mode === 'lift') {
    // fly-over: each shot drifts slowly around a cool spot on the track
    playerChair.visible = false;
    const n = Math.max(1, TOUR.length), per = LIFT_T / n, k = Math.min(n - 1, Math.floor(S.liftT / per)), f = clamp((S.liftT - k * per) / per, 0, 1), sh = TOUR[k];
    if (sh) {
      const lbl = sh.label + ' · ' + ($('liftHint').dataset.skip || 'Space to skip'); if ($('liftHint').textContent !== lbl) $('liftHint').textContent = lbl;
      if (sh.kind === 'drop') { // from the top of the drop, looking down the slope
        const c = trackPt(sh.i - 12 + f * 30, sh.side * 2.5), l = trackPt(sh.i + 50 + f * 10, 0);
        camera.position.set(c.x, C.G(c.x, c.z) + 4.5, c.z); camera.lookAt(l.x, C.G(l.x, l.z), l.z); SK.root.position.set(c.x, C.G(c.x, c.z), c.z);
      } else if (sh.kind === 'jump') { // low and fast along the run-in, past the lip
        const c = trackPt(sh.i - 26 + f * 26, sh.side * (C.FW + 2.5)), l = trackPt(sh.i + 6, 0);
        camera.position.set(c.x, C.G(c.x, c.z) + 2.4, c.z); camera.lookAt(l.x, C.G(l.x, l.z) + 1.2, l.z); SK.root.position.set(l.x, C.G(l.x, l.z), l.z); // shadows follow the shot
      } else { // slow orbit high above the hairpin
        const c = trackPt(sh.i, 0), a = sh.a0 + sh.side * f * 0.9, r = 36 - f * 6, x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r;
        camera.position.set(x, Math.max(C.H(x, z) + 3, C.H(c.x, c.z) + 22 - f * 5), z); camera.lookAt(c.x, C.H(c.x, c.z) + 0.5, c.z); SK.root.position.set(c.x, C.H(c.x, c.z), c.z);
      }
      camera.fov = 58; camera.updateProjectionMatrix();
      if (k !== S.tourK) { S.tourK = k; camera.position.copy(camera.position); }
    }
    return;
  }
  playerChair.visible = false;
  const sp = Math.hypot(S.vx, S.vz);
  const target = sp > 2 ? Math.atan2(S.vx, S.vz) : S.th;
  let d = target - camDir; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
  if (S.crashT > 0) d = 0; // hold the view while he falls
  camDir += d * (1 - Math.exp(-dt * (S.mode === 'finish' ? 0.8 : 3.2)));
  const modes = [[6.2, 2.7, 5], [3.8, 1.8, 6], [13, 7, 4]];
  const [back, up, ahead] = modes[S.cam];
  const fx = Math.sin(camDir), fz = Math.cos(camDir);
  let cx = S.x - fx * back, cz = S.z - fz * back;
  if (S.mode === 'finish') { const a = S.finishT * 0.5; cx = S.x - Math.sin(camDir + a) * 9; cz = S.z - Math.cos(camDir + a) * 9; }
  const cy = Math.max(C.G(cx, cz) + 1.2, S.y + up - (S.air ? Math.min(1.5, S.airT) : 0));
  camPos.set(cx, cy, cz);
  camera.position.lerp(camPos, S.camSnap ? 1 : 1 - Math.exp(-dt * 12)); S.camSnap = false;
  camLook.set(S.x + fx * ahead, S.y + 1.0, S.z + fz * ahead);
  camera.lookAt(camLook);
  const fovT = (camera.aspect < 1 ? 80 : 62) + clamp((sp - 12) * 0.6, 0, 17);
  camera.fov = lerp(camera.fov, fovT, 1 - Math.exp(-dt * 3)); camera.updateProjectionMatrix();
}

// orient the skier with the snow surface
const mBasis = new THREE.Matrix4(), vF = new THREE.Vector3(), vU = new THREE.Vector3(), vR = new THREE.Vector3();
// the fall: thrown the way he was going, tumbles, lies in the snow, then gets back up. Lasts exactly STUCK_T.
function fallBody() {
  const t = STUCK_T - S.crashT; let F = S.fall;
  if (!F) {
    const sn = Math.sin(S.th), cs = Math.cos(S.th), f = S.vx * sn + S.vz * cs, l = S.vx * cs - S.vz * sn, v = Math.hypot(f, l);
    const front = v > 1 ? Math.atan2(f, -l) : 0, back = v > 1 ? Math.atan2(-f, l) : 9, onFace = Math.abs(front) <= Math.abs(back); // over the toes or over the heels, whichever is the shorter turn
    F = S.fall = { yaw: onFace ? front : back, dir: onFace ? 1 : -1, turns: v > 13 ? 2 : v > 5 ? 1 : 0, pow: clamp(v / 14, 0.35, 1), hits: 0 };
  }
  const x = clamp(t / 1.05, 0, 1), roll = 1 - (1 - x) * (1 - x), up = smooth(1.4, 1.95, t);
  F.t = t; F.up = up; F.loose = smooth(0, 0.15, t) * (1 - up); F.lying = smooth(0.8, 1.1, t) * (1 - up);
  F.hop = F.pow * (t < 0.5 ? 0.85 * Math.sin(Math.PI * t / 0.5) : t < 0.85 ? 0.3 * Math.sin(Math.PI * (t - 0.5) / 0.35) : 0);
  SK.body.rotation.set(0, F.yaw * smooth(0, 0.3, t) * (1 - up), F.dir * (roll * (F.turns * 2 * Math.PI + Math.PI / 2) - up * Math.PI / 2));
  vA.set(0, 0.85, 0).applyEuler(SK.body.rotation); SK.body.position.set(-vA.x * (1 - up), 0.85 - vA.y, -vA.z * (1 - up)); // turn around the hips, not the feet
  if (F.hits < 2 && t > [0.5, 0.85][F.hits]) { F.hits++; puff(S.x, S.y + 0.05, S.z, F.hits === 1 ? 4 : 2, 0.16, 0, S.vx, S.vz); emitSpray(S.x, S.y + 0.1, S.z, S.vx * 0.4, 2.2, S.vz * 0.4, F.hits === 1 ? 50 : 25); }
}
// keep the lowest part of him on the snow while he rolls
const FALL_PTS = [['head', 0.15], ['spine_03', 0.18], ['spine_01', 0.17], ['hip', 0.16], ['lowerleg_l', 0.09], ['lowerleg_r', 0.09], ['lowerarm_l', 0.07], ['lowerarm_r', 0.07], ['hand_l', 0.05], ['hand_r', 0.05]];
function fallGround() {
  SK.body.updateMatrixWorld(true); let lo = 1e9;
  for (const [n, r] of FALL_PTS) { const b = SK.bones && SK.bones[n]; if (b) lo = Math.min(lo, SK.root.worldToLocal(b.getWorldPosition(vA)).y - r); }
  for (const px of [-0.14, 0.14]) for (const pz of [-0.78, 0.78]) lo = Math.min(lo, SK.root.worldToLocal(SK.body.localToWorld(vA.set(px, 0.02, pz))).y);
  SK.body.position.y += S.fall.hop - lo; SK.body.updateMatrixWorld(true);
}
function placeSkier(dt) {
  if (S.mode === 'lift') return;
  const e = 0.5; let hx = (C.G(S.x + e, S.z) - C.G(S.x - e, S.z)) / (2 * e), hz = (C.G(S.x, S.z + e) - C.G(S.x, S.z - e)) / (2 * e);
  if (S.air) { const sp = Math.max(4, Math.hypot(S.vx, S.vz)), pitch = clamp(S.vy / sp, -0.5, 0.5) * 0.6; hx = -Math.sin(S.th) * pitch; hz = -Math.cos(S.th) * pitch; }
  vU.set(-hx, 1, -hz).normalize();
  vF.set(Math.sin(S.th), 0, Math.cos(S.th)); vF.y = -(vF.x * -hx + vF.z * -hz) * -1; // follow slope
  vF.y = hx * vF.x + hz * vF.z; vF.normalize();
  vR.crossVectors(vU, vF).normalize(); vF.crossVectors(vR, vU).normalize();
  mBasis.makeBasis(vR, vU, vF);
  SK.root.quaternion.setFromRotationMatrix(mBasis);
  SK.root.position.set(S.x, S.y + .025, S.z); // the drawn snow is a little bumpier than the ground used for riding
  // body lean / crash tumble
  if (S.crashT > 0) fallBody();
  else { SK.body.rotation.set(0, pose.drift * 0.35, pose.lean); SK.body.position.set(0, 0, 0); S.fall = null; }
}

// ---------------------------------------------------------------- HUD
const SPD_MAX = 100;
// round map of the track on the left: turns with you (forward is up), shows the road ahead
const MM = { cv: null, ctx: null, size: 0, R: 140 };
function minimap() {
  const cv = $('minimap'); if (!cv || !C) return;
  const css = cv.clientWidth || 150, dpr = Math.min(2, window.devicePixelRatio || 1), px = Math.round(css * dpr);
  if (cv.width !== px) { cv.width = cv.height = px; }
  const x = cv.getContext('2d'), h = px / 2, sc = h / MM.R, a = camDir, ca = Math.cos(a), sa = Math.sin(a);
  const P = (i, out) => { const dx = C.X[i] - S.x, dz = C.Z[i] - S.z; out[0] = h + (-dx * ca + dz * sa) * sc; out[1] = h - (dx * sa + dz * ca) * sc; return out; };
  const q = [0, 0];
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, px, px);
  x.save(); x.beginPath(); x.arc(h, h, h - 2 * dpr, 0, Math.PI * 2); x.fillStyle = 'rgba(10,31,61,.78)'; x.fill(); x.clip();
  x.lineCap = x.lineJoin = 'round';
  const path = (from, n, step) => { x.beginPath(); for (let k = 0; k <= n; k += step) { P(at(from + k), q); k ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]); } };
  path(0, C.N, 4); x.closePath(); x.strokeStyle = '#0a1f3d'; x.lineWidth = 11 * dpr; x.stroke();
  x.strokeStyle = '#6f9bd6'; x.lineWidth = 7 * dpr; x.stroke();
  path(S.ti, 160, 2); x.strokeStyle = '#ffffff'; x.lineWidth = 7 * dpr; x.stroke(); // the next 160 m
  // jumps and the start line
  x.fillStyle = '#ffcc33'; for (const r of C.ramps) { P(at(r.i + 3), q); x.beginPath(); x.arc(q[0], q[1], 3.2 * dpr, 0, 7); x.fill(); }
  { const i = 0, nx = C.TZ[i], nz = -C.TX[i], w = C.W / 2; const s0 = [0, 0], s1 = [0, 0];
    const pt = (u, o) => { const dx = C.X[i] + nx * u - S.x, dz = C.Z[i] + nz * u - S.z; o[0] = h + (-dx * ca + dz * sa) * sc; o[1] = h - (dx * sa + dz * ca) * sc; };
    pt(-w, s0); pt(w, s1); x.beginPath(); x.moveTo(s0[0], s0[1]); x.lineTo(s1[0], s1[1]); x.setLineDash([3 * dpr, 3 * dpr]); x.strokeStyle = '#0a1f3d'; x.lineWidth = 4 * dpr; x.stroke(); x.setLineDash([]); }
  if (VS.on && VS.r && !VS.gone) { const dx = VS.r.x - S.x, dz = VS.r.z - S.z; x.fillStyle = '#ff5a4f'; x.beginPath(); x.arc(h + (-dx * ca + dz * sa) * sc, h - (dx * sa + dz * ca) * sc, 5 * dpr, 0, 7); x.fill(); x.lineWidth = 1.5 * dpr; x.strokeStyle = '#fff'; x.stroke(); }
  // ghost
  if (typeof ghost !== 'undefined' && ghost && ghost.visible) { const dx = ghost.position.x - S.x, dz = ghost.position.z - S.z; x.fillStyle = 'rgba(255,255,255,.75)'; x.beginPath(); x.arc(h + (-dx * ca + dz * sa) * sc, h - (dx * sa + dz * ca) * sc, 3.5 * dpr, 0, 7); x.fill(); }
  x.restore();
  // you: arrow in the middle, pointing the way you're moving
  const mv = Math.hypot(S.vx, S.vz) > 1 ? Math.atan2(S.vx, S.vz) : S.th, rel = mv - a;
  x.save(); x.translate(h, h); x.rotate(-rel); x.beginPath(); x.moveTo(0, -9 * dpr); x.lineTo(6.5 * dpr, 7 * dpr); x.lineTo(0, 3.5 * dpr); x.lineTo(-6.5 * dpr, 7 * dpr); x.closePath();
  x.fillStyle = '#1d5fd1'; x.fill(); x.lineWidth = 2.2 * dpr; x.strokeStyle = '#fff'; x.stroke(); x.restore();
  x.beginPath(); x.arc(h, h, h - 2 * dpr, 0, Math.PI * 2); x.lineWidth = 3 * dpr; x.strokeStyle = '#ffffff'; x.stroke();
}
const _turnPts = [];
function turnArrow(sp) {
  const el = $('turnPath'); if (!el) return;
  const i0 = S.ti, a0 = Math.atan2(C.TX[at(i0)], C.TZ[at(i0)]), ca = Math.cos(a0), sa = Math.sin(a0);
  const start = Math.round(8 + sp * 0.9), len = 70, x0 = C.X[at(i0 + start)], z0 = C.Z[at(i0 + start)];
  _turnPts.length = 0; let maxK = 0;
  for (let k = 0; k <= len; k += 3) {
    const i = at(i0 + start + k), dx = C.X[i] - x0, dz = C.Z[i] - z0;
    _turnPts.push([-(dx * ca - dz * sa), dx * sa + dz * ca]); maxK = Math.max(maxK, Math.abs(C.K[i]));
  }
  const sc = 1.35;
  let d = ''; for (let n = 0; n < _turnPts.length; n++) { const [x, y] = _turnPts[n]; d += (n ? 'L' : 'M') + (60 + x * sc).toFixed(1) + ' ' + (108 - y * sc).toFixed(1); }
  el.setAttribute('d', d); $('turnPathBg').setAttribute('d', d);
  const [ex, ey] = _turnPts[_turnPts.length - 1], [px, py] = _turnPts[_turnPts.length - 2];
  const ang = Math.atan2(-(ey - py), ex - px) * 180 / Math.PI;
  $('turnHead').setAttribute('transform', `translate(${(60 + ex * sc).toFixed(1)} ${(108 - ey * sc).toFixed(1)}) rotate(${ang.toFixed(1)})`);
  $('turn').classList.toggle('sharp', maxK > 1 / 22);
}
// riding against the course: warn after a moment, clear as soon as the rider points the right way again
function wrongWay(dt) {
  const i = S.ti, face = Math.sin(S.th) * C.TX[i] + Math.cos(S.th) * C.TZ[i], go = S.vx * C.TX[i] + S.vz * C.TZ[i];
  const bad = S.mode === 'run' && S.crashT <= 0 && !S.air && face < -0.2 && go < 0.5; // a wide drift still moves forward, so it never counts
  S.wrongT = bad ? (S.wrongT || 0) + dt : 0;
  const on = S.wrongT > 0.6; if (on === !!S.wrongOn) return;
  S.wrongOn = on; $('wrongWay').classList.toggle('on', on); $('wrongWay').setAttribute('aria-hidden', String(!on));
  if (on) { audio.beep(330, .16, 'square', .16); setTimeout(() => audio.beep(247, .22, 'square', .16), 170); }
}
function hud(sp) {
  minimap(); driftMeter();
  $('timer').textContent = fmt(S.mode === 'finish' || S.mode === 'results' ? S.total : S.t + S.penalty);
  const kmh = sp * 3.6;
  $('spd').textContent = Math.round(kmh);
  if (S.gear !== S.gearShown) { S.gearShown = S.gear; const g = $('gear'); g.textContent = S.gear; g.classList.remove('pop'); void g.offsetWidth; g.classList.add('pop'); }
  $('rpm').style.width = (8 + S.rpm * 92).toFixed(0) + '%'; $('rpm').classList.toggle('hot', S.rpm > 0.85);
  const a = -135 + clamp(kmh / SPD_MAX, 0, 1) * 270;
  $('needle').setAttribute('transform', 'rotate(' + a.toFixed(1) + ' 75 75)');
  $('driftTotal').textContent = Math.round(S.points).toLocaleString('en-US');
  $('chain').textContent = S.chain > 1 ? '+' + Math.round(S.chain) : '';
  $('mult').textContent = 'x' + S.mult; $('mult').classList.toggle('hidden', !(S.chain > 1 && S.mult > 1));
  // sector bars fill as you ski through them
  const secs = document.querySelectorAll('#sectors .sec i');
  for (let i = 0; i < 3; i++) {
    const z0 = i ? C.sectors[i - 1] : 0, z1 = C.sectors[i];
    secs[i].style.width = (i < S.sectorIdx ? 100 : clamp((S.s - z0) / (z1 - z0), 0, 1) * 100) + '%';
  }
}
// drift meter that rides next to the snowboarder: multiplier ring, live grade, chain points
const _dv = new THREE.Vector3();
const DRIFT_GRADES = [[1500, 'LEGENDARY'], [800, 'PERFECT'], [400, 'SMOOTH'], [150, 'CLEAN'], [0, 'SKETCHY']];
const gradeOf = (p) => DRIFT_GRADES.find((g) => p >= g[0])[1];
function riderScreen(h) {
  _dv.set(S.x, S.y + h, S.z).project(camera);
  return [(_dv.x * 0.5 + 0.5) * innerWidth, (-_dv.y * 0.5 + 0.5) * innerHeight, _dv.z < 1];
}
function driftMeter() {
  const m = $('dMeter'), on = S.mode === 'run' && S.chain > 1;
  if (!on) { if (!m.classList.contains('hidden')) m.classList.add('hidden'); return; }
  const [x, y, vis] = riderScreen(2.1);
  if (!vis) { m.classList.add('hidden'); return; }
  m.classList.remove('hidden'); m.classList.toggle('calm', !S.isDrifting);
  const side = x > innerWidth * 0.62 ? -1 : 1; // keep it beside the rider, away from the screen edge
  const px = clamp(x - side * 70, 50, innerWidth - 50), py = clamp(y, 110, innerHeight - 40);
  m.style.transform = `translate(${px.toFixed(0)}px,${py.toFixed(0)}px) translate(-50%,-100%)`;
  const prog = S.mult >= 5 ? 1 : (S.chainT % 1.5) / 1.5;
  $('dArc').style.strokeDashoffset = (157.08 * (1 - prog)).toFixed(1);
  const mt = 'x' + S.mult.toFixed(1); if ($('dMult').textContent !== mt) { $('dMult').textContent = mt; const r = $('dRing'); r.classList.remove('pop'); void r.offsetWidth; r.classList.add('pop'); }
  $('dGrade').textContent = gradeOf(S.chain);
  $('dPts').textContent = '+' + Math.round(S.chain);
}
function driftTag(grade, pts, secs) {
  const [x, y, vis] = riderScreen(2.4);
  const d = document.createElement('div'); d.className = 'dtag' + (pts >= 800 ? ' big' : '');
  d.innerHTML = `<b>${grade} DRIFT</b><span>+${pts} · ${secs.toFixed(1)}s</span>`;
  d.style.left = (vis ? clamp(x, 90, innerWidth - 90) : innerWidth / 2) + 'px'; d.style.top = (vis ? clamp(y, 120, innerHeight - 60) : innerHeight * 0.4) + 'px';
  $('dTags').appendChild(d); setTimeout(() => d.remove(), 1400);
}
function buildGauge() {
  let t = '';
  for (let i = 0; i <= 12; i++) {
    const a = (-135 + i * 22.5) * Math.PI / 180, r1 = i % 2 ? 60 : 55, r2 = 66;
    t += `<line x1="${75 + Math.sin(a) * r1}" y1="${75 - Math.cos(a) * r1}" x2="${75 + Math.sin(a) * r2}" y2="${75 - Math.cos(a) * r2}" stroke="#fff" stroke-width="${i % 2 ? 1.5 : 3}"/>`;
  }
  $('ticks').innerHTML = t;
  const arc = (d0, d1, r) => { const p = (d) => [75 + Math.sin(d * Math.PI / 180) * r, 75 - Math.cos(d * Math.PI / 180) * r]; const [x0, y0] = p(d0), [x1, y1] = p(d1); return `M${x0} ${y0} A${r} ${r} 0 0 1 ${x1} ${y1}`; };
  $('redzone').setAttribute('d', arc(90, 135, 62));
}
buildGauge();

// physics in equal sub-steps of the frame (no leftover-step judder)
function stepPhysics(dt) {
  const nSub = Math.max(1, Math.ceil(dt * 120)), h = dt / nSub;
  for (let i = 0; i < nSub; i++) {
    const prevZ = S.z;
    const out = physics(h); trackProgress();
    if (S.mode === 'run') { S.t += h; collisions(Math.hypot(S.vx, S.vz)); checkpoints(prevZ); scoreDrift(h, out.sp); if (S.crashT > 0) { S.crashT -= h; if (S.crashT <= 0) recoverAfterCrash(); } }
  }
}
// after a wipeout: face down the course again, nudged toward the middle and clear of whatever we hit
function recoverAfterCrash() {
  const q = C.trackAt(S.x, S.z, S.ti), back = clamp(Math.floor(S.s + 7), 0, SETBACK), i = at(q.i - back);
  S.ti = i; S.s -= back; S.steer = 0; S.spinT = 0; S.dk = 0; S.over = 0;
  S.th = Math.atan2(C.TX[i], C.TZ[i]);
  let u = clamp(q.u * 0.4, -C.W / 2 + 1.5, C.W / 2 - 1.5);
  for (let tries = 0; tries < 8; tries++) {
    const p = trackPt(i, u), list = C.grid.get(gkey(p.x, p.z)) || []; let hit = null;
    for (const o of list) if (Math.hypot(p.x - o.x, p.z - o.z) < o.r + 1.2) hit = o;
    if (!hit) break;
    u += u > 0 ? -1.3 : 1.3;
  }
  const p = trackPt(i, u); S.x = p.x; S.z = p.z; S.air = false; S.vy = 0; S.vyG = 0; S.y = C.G(p.x, p.z);
  S.vx = S.vz = 0; S.gear = 1; camDir = S.th; S.camSnap = true;
}

// ---------------------------------------------------------------- main loop
let last = performance.now(), acc = 0; const QA = { t: 0, n: 0, slow: 0, good: 0, cap: 99, from: 0, fps: 0, rest: 0 };
// two slow stretches in a row: fewer pixels. If that did not make it faster, pixels are not what is slow, so the sharp picture comes back. Power to spare: more pixels, a step at a time.
function tuneQuality(fps) {
  if (S.mode !== 'run' || S.paused || document.hidden) { QA.slow = QA.good = QA.from = 0; return; }
  const set = (v) => { PR = clamp(v, 0.7, PR_TOP); renderer.setPixelRatio(PR); };
  if (QA.from) { // the stretch right after a drop
    if (fps < QA.fps * 1.15 && fps < 48) { set(Math.min(QA.from, PR_START)); QA.rest = 15; }
    else { QA.cap = QA.from * 0.93; store.set('pr', PR); }
    QA.from = 0; return;
  }
  if (QA.rest > 0) { QA.rest--; return; }
  if (fps < 48) { QA.good = 0; if (++QA.slow > 1 && PR > 0.7) { QA.slow = 0; QA.from = PR; QA.fps = fps; set(PR * (fps < 30 ? 0.7 : 0.84)); } return; }
  QA.slow = 0;
  if (fps > 56 && PR < Math.min(PR_TOP, QA.cap) && ++QA.good > 2) { QA.good = 0; set(Math.min(QA.cap, PR * 1.15)); store.set('pr', PR); }
}
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000); last = now;
  // auto quality: if frames are slow for a couple of seconds, render fewer pixels
  QA.t += dt; QA.n++;
  if (QA.t > 2) { const fps = QA.n / QA.t; QA.t = 0; QA.n = 0; tuneQuality(fps); }
  if (S.mode === 'loading' || !C) { renderer.render(scene, camera); return; }
  if (S.paused) { renderer.render(scene, camera); return; }
  if (shopStage(dt)) return;
  if (S.mode === 'menu' && !$('parks').classList.contains('hidden')) return; // the map covers everything
  updateLift(dt);
  let sp = 0;
  if (S.mode === 'lift') {
    S.liftT += dt; pose.sit = 0; pose.tuck = 0; pose.lean = 0; pose.drift = 0;
    SK.body.rotation.set(0, 0, 0);
    if (S.liftT > LIFT_T && !S.leaving) { S.leaving = true; beginCountdown(); }
    audio.set(0, 0, false);
  } else if (S.mode === 'countdown') {
    pose.sit = lerp(pose.sit, 0, 1 - Math.exp(-dt * 8));
    const before = Math.ceil(S.countT); S.countT = VS.on ? (VS.t0 - performance.now()) / 1000 : S.countT - dt; const after = Math.ceil(S.countT);
    $('count').textContent = S.countT > 3 ? '' : S.countT > 0 ? after : 'GO!';
    if (after !== before && after > 0 && after < 4 && !audio.play('beep', 1, 0.7)) audio.beep(660, 0.15);
    if (S.countT <= 0) { S.mode = 'run'; if (!audio.play('beep', 1.6, 0.8)) audio.beep(1320, 0.3); setTimeout(() => { if (S.mode !== 'countdown') $('count').textContent = ''; }, 600); }
  } else if (S.mode === 'run' || S.mode === 'finish' || S.mode === 'results') {
    stepPhysics(dt);
    sp = Math.hypot(S.vx, S.vz);
    if (S.mode === 'run') {
      S.recT += dt; if (S.recT > 0.05) { S.recT = 0; S.rec.push([+S.t.toFixed(2), +S.x.toFixed(2), +S.z.toFixed(2), +S.th.toFixed(3), +S.y.toFixed(2)]); }
    }
    if (S.mode === 'finish') { S.finishT += dt; if (S.finishT > 2.6 && S.mode === 'finish') { S.mode = 'results'; VS.on ? vsShow() : showResults(); } }
    // trails + spray
    const latSlip = Math.sin(S.driftAngle);
    if (sp > 1 && !S.air) pushTrail(S.x - Math.sin(S.th + pose.drift * .35) * .66, S.z - Math.cos(S.th + pose.drift * .35) * .66, S.th, 0.13 + latSlip * 0.4); // the groove starts behind the tail, not over the board
    S.puffT = (S.puffT || 0) - dt;
    if ((S.isDrifting || (S.mode === 'finish' && sp > 3)) && sp > 4 && S.puffT <= 0) {
      S.puffT = PHONE ? 0.06 : 0.04;
      const bx = S.x - Math.sin(S.th) * 0.9 - S.vx * 0.04, bz = S.z - Math.cos(S.th) * 0.9 - S.vz * 0.04;
      puff(bx, S.y + 0.05, bz, 1, 0.22 + Math.min(1, S.driftAngle) * 0.3, 0, S.vx, S.vz);
    } else if (S.gas && S.mode === 'run' && sp < 9 && S.gear === 1 && S.puffT <= 0) { // launch: snow kicked up when you get going
      S.puffT = 0.08; puff(S.x - Math.sin(S.th) * 0.9, S.y + 0.05, S.z - Math.cos(S.th) * 0.9, 1, 0.22, 0);
    }
    if ((S.isDrifting || (S.mode === 'finish' && sp > 3)) && sp > 4) {
      const nx = Math.cos(S.th), nz = -Math.sin(S.th), sgn = Math.sign(S.vx * nx + S.vz * nz);
      emitSpray(S.x, S.y + 0.1, S.z, S.vx * 0.5 + nx * sgn * 4, 1.5, S.vz * 0.5 + nz * sgn * 4, Math.ceil(sp * 0.3));
    }
    if (S.shifted) { if (S.shifted > 0 && S.mode === 'run') { audio.beep(180, 0.05, 'square', 0.1); puff(S.x - Math.sin(S.th) * 0.9, S.y + 0.1, S.z - Math.cos(S.th) * 0.9, 3, 0.25, 0); } S.shifted = 0; }
    audio.set(S.air ? 0 : sp, S.isDrifting ? Math.min(1, S.driftAngle * 2) : 0, S.mode !== 'results');
  }
  if (S.mode !== 'lift' && !STAGE.on) placeSkier(dt);
  if (!STAGE.on) { applyPose(dt); if (S.crashT > 0 && S.fall) fallGround(); }
  if (VS.on && VS.r) vsTick(performance.now(), dt);
  updateSpray(dt); updateSmoke(dt);
  // ghost playback
  if (S.ghost && S.ghost.length > 1 && (S.mode === 'run' || S.mode === 'countdown')) {
    const r = S.ghost; let i = 0; const t = S.mode === 'run' ? S.t : 0;
    let lo = 0, hi = r.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (r[m][0] <= t) lo = m; else hi = m - 1; } i = lo;
    const a = r[i], b = r[Math.min(i + 1, r.length - 1)], f = b[0] > a[0] ? clamp((t - a[0]) / (b[0] - a[0]), 0, 1) : 0;
    const gx = lerp(a[1], b[1], f), gz = lerp(a[2], b[2], f);
    ghost.position.set(gx, a[4] != null ? lerp(a[4], b[4] != null ? b[4] : a[4], f) : C.G(gx, gz), gz); ghost.rotation.y = lerp(a[3], b[3], f); ghost.visible = ghostOn;
  } else ghost.visible = false;
  for (const c of C.coins) if (c.visible) c.rotation.y += dt * 3;
  if (S.mode === 'menu') menuScene(dt); else { if (S.mode !== 'debug') updateCamera(dt); scene.fog.near = 110; scene.fog.far = PHONE ? 300 : 420; }
  cullChunks(camera.position.x, camera.position.z);
  const racing = S.mode === 'run' || S.mode === 'countdown'; if (racing !== S.racingCls) { S.racingCls = racing; document.body.classList.toggle('racing', racing); if (!racing) { touchL = touchR = touchB = touchK = touchG = false; document.querySelectorAll('.tpad.on').forEach((e) => e.classList.remove('on')); } }
  // sun & shadows follow the player
  const fp = S.mode === 'lift' ? SK.root.position : tmpV.set(S.x, S.y, S.z);
  sun.position.copy(fp).addScaledVector(SUNDIR, 100); sun.target.position.copy(fp);
  mountains.position.set(camera.position.x, 0, camera.position.z);
  mountains.position.y = (S.mode === 'lift' ? SK.root.position.y : S.y) - 40;
  flakes.position.copy(camera.position); flakes.rotation.y += dt * 0.05;
  const fpos = flakes.geometry.attributes.position; for (let i = 0; i < fpos.count; i++) { let y = fpos.getY(i) - dt * 2.5; if (y < -40) y += 80; fpos.setY(i, y); } fpos.needsUpdate = true;
  if (S.mode !== 'lift' && S.mode !== 'menu' && C) { hud(sp); wrongWay(dt); }
  parkView(dt);
}

// ---------------------------------------------------------------- UI
function showScreen(id) { if (STAGE.on && id !== 'shop') stageLeave(); for (const s of ['menu', 'results', 'board', 'shop', 'profile', 'vs', 'vsRes', 'modes', 'parks']) $(s).classList.toggle('hidden', s !== id); if (id) $('hud').classList.add('hidden'); const tabs = id === 'menu' || id === 'profile'; $('mainTabs').classList.toggle('hidden', !tabs); if (tabs) for (const b of $('mainTabs').children) { const on = b.dataset.t === id; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); } }
function buildMenu() {
  const runs = store.get('runs.' + dayKey + '.' + S.diff + LAYOUT, []).slice().sort((a, b) => a.time - b.time);
  $('trackPick').innerHTML = TRACKS.map((k, n) => { const b = store.get('best.' + dayKey + '.' + k + LAYOUT, null); return `<button class="trk${k === S.diff ? ' sel' : ''}" data-k="${k}"><b class="ant">${n + 1} · ${DIFFS[k].name}</b><span>${DIFFS[k].tag}</span><span class="t">${b ? fmt(b.time) : 'no time yet'}</span></button>`; }).join('');
  $('trackPick').querySelectorAll('.trk').forEach((e) => e.onclick = () => pickTrack(e.dataset.k));
  $('lbTag').textContent = today.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }).toUpperCase();
  $('lbBody').innerHTML = runs.length
    ? runs.slice(0, 5).map((r, i) => `<tr><td class="ant" style="font-size:20px;width:30px">${i + 1}</td><td>You <span class="rk">${rankOf(career().pts).name}</span></td><td class="t" style="color:#bbb">${r.points.toLocaleString('en-US')} pts</td><td class="t">${fmt(r.time)}</td></tr>`).join('')
    : '<tr><td class="empty">No time on today\'s course yet. Be the first.</td></tr>';
  const st = store.get('streak', { n: 0, last: '' });
  $('stStreak').textContent = st.n || 0;
  homePass(); $('walletMenu').textContent = wallet().toLocaleString('en-US'); $('chipRank').textContent = rankOf(career().pts).name;
  $('stRuns').textContent = runs.length;
  $('stEggs').textContent = Math.round(store.get('bestpts.' + bestKey(), 0)).toLocaleString('en');
}
function tickNewTrack() {
  document.querySelectorAll('#mPack .tleft').forEach((e) => { e.textContent = leftTxt(+e.dataset.end); });
  const n = new Date(), m = new Date(n); m.setHours(24, 0, 0, 0);
  const d = Math.max(0, Math.floor((m - n) / 1000)), pad = (x) => String(x).padStart(2, '0');
  $('newTrack').textContent = pad(Math.floor(d / 3600)) + ':' + pad(Math.floor(d / 60) % 60) + ':' + pad(d % 60);
}
setInterval(tickNewTrack, 1000); tickNewTrack();
function pickTrack(k) {
  if (k === S.diff) return;
  S.diff = k; store.set('track', k);
  clearWorld(); resetTrail(); C = null; openMenu();
}
// the main screen always shows everything at once, with no scrolling. Sideways: column, rider, pack. Upright: one column above the tabs.
function fitMenu() {
  const m = $('menu'), w = m.querySelector('.wrap'); if (m.classList.contains('hidden')) return;
  const wide = innerWidth >= 560 && innerWidth / innerHeight > 1.15; m.classList.toggle('wide', wide);
  const top = $('mTop'); if (wide && top.parentNode !== m) m.append(top); else if (!wide && top.parentNode === m) w.firstElementChild.after(top);
  if (wide) {
    let z = clamp(Math.min(innerHeight / 430, innerWidth / 900), 0.5, innerHeight > 900 ? 1.6 : 1.2);
    m.classList.toggle('tall', !PHONE && innerHeight / z > 480);
    for (let i = 0; i < 4; i++) { w.style.zoom = z; const h = w.getBoundingClientRect().height; if (h <= innerHeight - 20) break; z *= (innerHeight - 20) / h * 0.985; }
    $('mPack').style.zoom = top.style.zoom = z;
  } else {
    m.classList.remove('tall'); top.style.zoom = 1; const room = innerHeight - $('mainTabs').offsetHeight - 24; let z = innerWidth < 560 ? 0.86 : 0.74;
    for (let i = 0; i < 4; i++) { w.style.zoom = z; const h = w.getBoundingClientRect().height; if (h <= room) break; z *= room / h * 0.985; }
  }
}
addEventListener('resize', fitMenu); document.fonts?.ready.then(fitMenu);
function menuPack() {
  const p = weekPack(), b = BOARD_PICS[p.items.board];
  $('mPack').innerHTML = `<span class="art2" style="background:${p.bg}">${PEAKS}${b ? `<img src="${b}" alt="">` : ''}<span class="tg">WEEKLY PACK</span><span class="nm">${p.name}</span></span><span class="it">${Object.entries(p.items).map(([c, id]) => shopItem(c, id).name + ' ' + CAT_NAME[c].toLowerCase()).join(' · ')}</span><span class="ft"><span>ENDS IN<br>${tick(weekEnd())}</span><b>${hasPack(p) ? 'OWNED' : 'SHOP NOW'}</b></span>`;
}
// behind the main screen. Sideways: the rider stands at the start, close up. Upright: a slow circle high above the whole track.
let menuT = 0;
function menuScene(dt) {
  menuT += dt; const wide = $('menu').classList.contains('wide'), i = 5, p = trackPt(i, 0), ty = Math.atan2(C.TX[i], C.TZ[i]);
  Object.assign(S, { x: p.x, z: p.z, th: ty, vx: 0, vz: 0, vy: 0, vyG: 0, air: false, crashT: 0, steer: 0 }); S.y = C.G(p.x, p.z);
  Object.assign(pose, { sit: 0, tuck: 0, drift: 0, lean: 0, crouch: 0.14 + Math.sin(menuT * 1.8) * 0.05 });
  SK.root.visible = true; SK.body.rotation.set(0, 0, 0); SK.root.position.set(p.x, S.y, p.z); SK.root.rotation.set(0, ty + 0.75 + Math.sin(menuT * 0.35) * 0.3, 0); applyPose(dt);
  if (wide) {
    scene.fog.near = 110; scene.fog.far = PHONE ? 300 : 420;
    const a = ty + 0.28 + Math.sin(menuT * 0.12) * 0.1, d = 4.6, x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d; // in front of him, looking back at the start
    camera.position.set(x, Math.max(C.G(x, z) + 0.5, S.y + 1.25), z);
    const side = 0.32; camera.lookAt(p.x + Math.cos(a) * -side, S.y + 0.95, p.z + Math.sin(a) * side); if (camera.fov !== 38) { camera.fov = 38; camera.updateProjectionMatrix(); }
  } else {
    let r = 0; for (let k = 0; k < C.N; k += 20) r = Math.max(r, Math.hypot(C.X[k], C.Z[k]));
    r *= camera.aspect < 1 ? 1.9 : 1.35; scene.fog.near = r * 1.2; scene.fog.far = r * 3.2; if (camera.fov !== 58) { camera.fov = 58; camera.updateProjectionMatrix(); }
    const t = menuT / 20; camera.position.set(Math.sin(t) * r, r * 0.8, Math.cos(t) * r); camera.lookAt(0, 0, 0);
  }
}
function openMenu() {
  if (PK.busy) return;
  vsLeave();
  S.mode = 'menu'; buildMenu(); showScreen('menu'); audio.music('menu');
  if (!C || C.key !== S.diff || C.seed !== dayKey) { if (C) { clearWorld(); resetTrail(); } C = makeCourse(S.diff, dayKey); planLift(); buildTerrain(); buildGates(); populate(); buildFences(); buildRamps(); buildProps(); buildLift(); buildEggs(); }
  menuPack(); fitMenu();
  if (!BOARD_PICS[SHOP.board.items[0].id]) boardPics().then(menuPack);
}
$('playBtn').onclick = () => { audio.init(); openModes(); };
$('practiceBtn').onclick = () => { audio.init(); startCourse(true); };
$('againBtn').onclick = () => restart();
$('menuBtn').onclick = () => openMenu();
$('boardBtn').onclick = () => {
  const runs = store.get('runs.' + dayKey + '.' + S.diff + LAYOUT, []);
  $('boardBody').innerHTML = runs.length
    ? '<div class="card"><table class="lb">' + runs.map((r, i) => `<tr><td class="ant" style="font-size:18px">${i + 1}</td><td class="t">${fmt(r.time)}</td><td class="t" style="color:#bbb">${r.points.toLocaleString('en-US')} pts</td><td>${new Date(r.date).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</td></tr>`).join('') + '</table></div>'
    : '<div class="card"><p style="text-align:center;opacity:.7;margin:20px">No runs yet today.</p></div>';
  showScreen('board');
};
$('boardClose').onclick = () => showScreen('menu');

// ---------------------------------------------------------------- online: one against one. The two browsers talk directly to each other (WebRTC);
// the free PeerJS broker only introduces them, by a room code. No names, no chat, no accounts: just where the rider is.
const VS = { on: false, state: 'off', host: false, peer: null, conn: null, code: '', t0: 0, buf: [], off: null, r: null, look: null, mine: null, theirs: null, wins: [0, 0], again: [false, false], last: 0, sendT: 0, tries: 0, pack: null };
const VS_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', VS_ID = 'skirun-duel-', VS_PUBLIC = 'https://alongdev26-glitch.github.io/skirun-public/', VS_VER = 'v1' + LAYOUT;
const vsIn = (id) => { for (const k of ['vsPick', 'vsWait', 'vsOff', 'vsFindBox']) $(k).classList.toggle('hidden', k !== id); };
const vsMsg = (t, bad) => { $('vsMsg').textContent = t || ''; $('vsMsg').classList.toggle('bad', !!bad); $('vsMsg').classList.toggle('hidden', !t); };
const vsSend = (m) => { try { if (VS.conn && VS.conn.open) VS.conn.send(m); } catch (e) { /* the close handler deals with it */ } };
let vsLibP = null;
function vsLib() {
  return vsLibP ||= new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js'; s.integrity = 'sha384-nlUQ8ZqCbvStErob+biJNzSgltf6urV3VGqhfIfzhmg9RXmpeRm76ELw0pYnKlTR'; s.crossOrigin = 'anonymous';
    s.onload = ok; s.onerror = () => { vsLibP = null; no(new Error('lib')); }; document.head.append(s);
  });
}
function vsAway(code, friend) {
  const u = VS_PUBLIC + '?vs=' + (code || (friend ? 'friend' : 'find')); vsIn('vsFindBox'); $('vsOff').classList.remove('hidden'); $('vsLink').href = u;
  $('findMsg').className = 'ant'; $('findMsg').textContent = code ? 'YOUR FRIEND IS WAITING' : 'FIND A RIVAL'; $('findSub').textContent = 'The search opens in a new tab, on the public page of the game.'; $('vsFriend').classList.add('hidden');
  reelStart(); REEL.demo = true; if (REEL.v > 90) REEL.v = 260; $('reel').className = ''; $('vsLink').click();
}
function vsOpen(code, friend) {
  audio.init(); vsLeave(); showScreen('vs'); vsMsg('');
  if (window.claude || typeof RTCPeerConnection === 'undefined') { vsAway(code, friend); return; } // the page inside Claude may not connect to other players
  if (!code && !friend) return vsFind();
  vsIn('vsPick'); $('vsCode').value = code || ''; if (code) vsJoin();
}
const VS_ERR = { 'peer-unavailable': 'No room with this code. Check it with your friend.', 'browser-incompatible': 'This browser cannot race online.' };
// back to the online screen with a message (and today's track behind it)
function vsLobby(msg) { vsLeave(); if (!C || S.mode !== 'menu') openMenu(); showScreen('vs'); vsIn('vsPick'); vsMsg(msg, true); }
function vsFail(type) {
  if (FQ.on) return findNext(0, 1500); if (VS.state === 'race' || VS.state === 'load') vsGone(); else vsLobby(VS_ERR[type] || 'Could not connect. Check the internet and try again.'); }
function vsPeer(id, open) {
  const mine = VS.peer = id ? new Peer(id) : new Peer();
  mine.on('open', () => { if (VS.peer === mine) open(mine); });
  mine.on('error', (e) => { if (VS.peer !== mine) return; if (e.type === 'unavailable-id') { VS.peer = null; mine.destroy(); vsHost(); return; } if (VS.conn && VS.conn.open) return; vsFail(e.type); }); // once the riders are connected the broker is not needed any more
}
async function vsHost() {
  audio.init(); vsLeave(); vsIn('vsWait'); $('vsRoom').textContent = '·····'; $('vsShare').classList.add('hidden'); vsMsg('Opening a room...');
  const run = VS.run = {}; VS.state = 'open'; try { await vsLib(); } catch { return vsFail('lib'); } if (VS.run !== run) return;
  VS.host = true; const rnd = crypto.getRandomValues(new Uint8Array(5)); VS.code = [...rnd].map((v) => VS_ABC[v % VS_ABC.length]).join('');
  vsPeer(VS_ID + VS.code, (p) => {
    $('vsRoom').textContent = VS.code; $('vsShare').classList.remove('hidden'); vsMsg('Waiting for your friend...');
    p.on('connection', (c) => { if (VS.conn) { c.on('open', () => { c.send({ t: 'full' }); setTimeout(() => c.close(), 500); }); return; } vsWire(c); });
  });
}
async function vsJoin() {
  const code = $('vsCode').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (code.length !== 5) { vsMsg('The code has 5 letters or numbers.', true); $('vsCode').focus(); return; }
  audio.init(); vsLeave(); vsMsg('Connecting...'); const run = VS.run = {}; VS.state = 'open'; $('vsJoin').disabled = true;
  try { await vsLib(); } catch { return vsFail('lib'); } if (VS.run !== run) return;
  VS.host = false; VS.code = code; vsPeer(null, (p) => { const c = p.connect(VS_ID + code, { reliable: true, serialization: 'json' }); vsWire(c); setTimeout(() => { if (VS.conn === c && !c.open) vsFail('slow'); }, 20000); });
}
function vsWire(c) {
  VS.conn = c;
  c.on('open', () => { if (VS.conn !== c) return; VS.last = performance.now(); const e = equipped(), o = shopItem('outfit', e.outfit), b = shopItem('board', e.board); vsSend({ t: 'hi', v: VS_VER, look: { j: o.j, m: o.m, b: b.c, o: o.id } }); });
  c.on('data', (m) => { if (VS.conn === c && m && typeof m === 'object') { VS.last = performance.now(); try { vsHear(m); } catch (e) { console.warn('online', e); } } });
  c.on('close', () => { if (VS.conn === c) vsGone(); }); c.on('error', () => { if (VS.conn === c && !c.open) vsFail('net'); });
}
const vsCol = (c, d) => /^#[0-9a-f]{6}$/i.test(c) ? c : d;
function vsHear(m) {
  if (m.t === 'full') { if (FQ.on) return findNext((FQ.k + 1) % FIND_N, 300); vsLobby('This room already has two riders.'); }
  else if (m.t === 'bye') vsGone();
  else if (m.t === 'hi') {
    if (m.v !== VS_VER) { vsLobby('You and your friend have different versions. Both reload the page.'); return; }
    const q = m.look || {}; VS.look = { j: vsCol(q.j, '#c8202c'), m: vsCol(q.m, '#ffffff'), b: vsCol(q.b, '#ffffff') }; if (FQ.on) { if (FQ.on !== 'got') findGot(q); return; } vsMsg('Connected! Getting the track ready...'); if (VS.host) vsNewRace(S.diff);
  }
  else if (m.t === 'race' && !VS.host && ALL_TRACKS.includes(m.diff) && /^[a-z0-9]{1,24}$/.test(m.seed)) { if (FQ.on) FQ.race = [m.diff, m.seed]; else vsLoad(m.diff, m.seed); }
  else if (m.t === 'ready' && VS.host && VS.state === 'load') { VS.theirSum = String(m.sum); vsTryGo(); }
  else if (m.t === 'go' && !VS.host && VS.state === 'load') vsGo(3300);
  else if (m.t === 'p' && Array.isArray(m.d) && m.d.length === 9 && m.d.every(Number.isFinite)) {
    const now = performance.now() / 1000, gap = now - m.d[0]; VS.off = VS.off == null ? gap : Math.min(VS.off + .002, gap); VS.buf.push(m.d); if (VS.buf.length > 30) VS.buf.shift(); VS.theirT = m.d[0];
  }
  else if (m.t === 'fin' && Number.isFinite(m.time) && m.time > 0 && VS.theirs == null && (VS.state === 'race')) { VS.theirs = m.time; if (VS.mine == null) toast('Rival finished', 'small'); vsJudge(); if (S.mode === 'results') vsShow(); }
  else if (m.t === 'again') { VS.again[1] = true; vsAgain(); }
}
// ---- looking for a rival. Meeting places with fixed names on the broker: the first rider to come waits there, the next one finds the name taken and rides to them.
const FIND_ID = 'skirun-find-' + VS_VER.replace(/[^a-z0-9]/gi, '') + '-', FIND_N = 4, REEL = { x: 0, v: 0, w: 130, on: false, last: 0, stop: null, tick: 0 };
const FQ = { on: false, k: 0, t: 0, timer: 0, since: 0, dead: [] }; // dead: places whose rider closed the page without a word; the broker keeps such a name for about a minute
const findFree = () => { const t = performance.now(); for (let i = 0; i < FIND_N; i++) if (!(FQ.dead[i] > t)) return i; return 0; };
function vsFind() {
  audio.init(); vsLeave(); showScreen('vs'); vsIn('vsFindBox'); vsMsg('');
  $('findMsg').className = 'ant'; $('findMsg').textContent = 'LOOKING FOR A RIVAL'; $('findSub').textContent = ''; $('vsFriend').classList.remove('hidden');
  Object.assign(FQ, { on: true, k: findFree(), since: performance.now() }); VS.wins = [0, 0]; reelStart(); findTry();
}
function findDrop() { clearTimeout(FQ.timer); const p = VS.peer; VS.peer = VS.conn = null; if (p) try { p.destroy(); } catch { /* already closed */ } }
function findNext(k, ms) { findDrop(); if (!FQ.on) return; FQ.k = k; VS.state = 'find'; FQ.timer = setTimeout(findTry, ms); }
async function findTry() {
  const run = VS.run = {}, k = FQ.k, live = () => FQ.on && VS.run === run; VS.state = 'find'; clearTimeout(FQ.timer);
  try { await vsLib(); } catch { if (live()) { $('findSub').textContent = 'No connection. Trying again...'; findNext(0, 4000); } return; }
  if (!live()) return;
  const p = VS.peer = new Peer(FIND_ID + k), mine = () => live() && VS.peer === p;
  FQ.timer = setTimeout(() => { if (mine() && !p.open) findNext(k, 0); }, 12000);
  p.on('open', () => { // nobody here yet: wait. Further places are only for when the first is busy, so go back and look again now and then
    if (!mine()) return; clearTimeout(FQ.timer); VS.host = true; if (k) { const look = () => { if (!mine() || VS.conn) return; const f = findFree(); if (f < k) findNext(f, 0); else FQ.timer = setTimeout(look, 3000); }; FQ.timer = setTimeout(look, 5000 + Math.random() * 4000); }
  });
  p.on('connection', (c) => {
    if (!mine() || VS.conn) { c.on('open', () => { c.send({ t: 'full' }); setTimeout(() => c.close(), 500); }); return; }
    clearTimeout(FQ.timer); vsWire(c); FQ.timer = setTimeout(() => { if (mine() && FQ.on !== 'got') findNext(0, 0); }, 12000); // came and never spoke
  });
  p.on('disconnected', () => { if (mine() && !VS.conn) findNext(0, 1500); });
  p.on('error', (e) => { if (!mine() || (VS.conn && VS.conn.open)) return; if (e.type === 'unavailable-id') { findDrop(); findJoin(k); } else { $('findSub').textContent = 'No connection. Trying again...'; findNext(0, 3000); } });
}
function findJoin(k) { // somebody is waiting at this place
  const run = VS.run = {}, p = VS.peer = new Peer(), mine = () => FQ.on && VS.run === run && VS.peer === p, on = (type) => {
    if (!mine() || FQ.on === 'got') return; if (type === 'peer-unavailable') return findNext(k, 100 + Math.random() * 400); // just left: take the place
    if (!type) FQ.dead[k] = performance.now() + 45000; findNext(type ? 0 : findFree(), 100 + Math.random() * 400);
  };
  FQ.timer = setTimeout(on, 7000);
  p.on('open', () => { if (mine()) { VS.host = false; vsWire(p.connect(FIND_ID + k, { reliable: true, serialization: 'json' })); } });
  p.on('error', (e) => { if (mine() && !(VS.conn && VS.conn.open)) on(e.type); });
}
// both have said hello: the reel stops on the rival's suit, then the race loads
function findGot(q) {
  clearTimeout(FQ.timer); FQ.on = 'got'; const run = VS.run, items = SHOP.outfit.items; let i = items.findIndex((o) => o.id === q.o);
  if (VS.host && VS.peer) { const p = VS.peer; setTimeout(() => { if (VS.peer === p && VS.conn) p.disconnect(); }, 2500); } // free the place for the next two; the riders are already talking directly
  if (i < 0) i = 0; $('vsFriend').classList.add('hidden'); $('findSub').textContent = '';
  reelStop(i, () => { if (VS.run !== run) return; $('findMsg').textContent = 'RIVAL FOUND!'; $('findMsg').className = 'ant got'; $('findSub').textContent = 'Getting the track ready...'; audio.beep(784, .12); setTimeout(() => audio.beep(1175, .25), 130); });
  setTimeout(() => { if (VS.run !== run || !FQ.on) return; FQ.on = false; REEL.on = false; if (VS.host) vsNewRace(S.diff); else if (FQ.race) vsLoad(...FQ.race); FQ.race = null; }, 4300);
}
function findStop() { clearTimeout(FQ.timer); FQ.on = false; FQ.race = null; REEL.on = false; document.querySelector('#vs .vsw').classList.remove('finding'); }
function reelStart() {
  document.querySelector('#vs .vsw').classList.add('finding'); const row = $('reelRow'), items = SHOP.outfit.items;
  if (!row.children.length) row.innerHTML = items.map((o) => `<div style="--c:${o.j}"><img src="assets/shop/${o.id}.webp" alt=""></div>`).join('');
  for (const e of row.children) e.className = ''; $('reel').className = 'blur';
  const go = !REEL.on; Object.assign(REEL, { on: true, demo: false, v: matchMedia('(prefers-reduced-motion:reduce)').matches ? 90 : 620, stop: null, last: performance.now() }); if (go) requestAnimationFrame(reelFrame);
}
function reelStop(i, done) { // exactly two seconds and a half, whatever the frame rate
  const n = SHOP.outfit.items.length, L = n * REEL.w, to0 = i * REEL.w; let d = ((to0 - REEL.x) % L + L) % L; while (d < REEL.v * .9) d += L;
  REEL.stop = { t: performance.now(), from: REEL.x, d, T: 2600, i, done }; $('reel').className = '';
}
function reelFrame(now) {
  if (!REEL.on || $('vs').classList.contains('hidden')) { REEL.on = false; return; } requestAnimationFrame(reelFrame);
  const R = REEL, box = $('reel'), W = box.clientWidth, H = box.clientHeight, row = $('reelRow').children, n = row.length, w = Math.round(H * .56), dt = Math.min(.05, (now - R.last) / 1000); R.last = now;
  if (Math.abs(w - R.w) > 1) { const f = w / R.w; R.x *= f; if (R.stop) { R.stop.from *= f; R.stop.d *= f; } R.w = w; }
  if (R.stop) { const s = R.stop, k = clamp((now - s.t) / s.T, 0, 1); R.x = s.from + s.d * (1 - Math.pow(1 - k, 3)); if (k === 1 && s.done) { const f = s.done; s.done = null; row[s.i].className = 'hit'; box.className = 'off'; f(); } }
  else {
    R.x += R.v * dt; if (!R.demo) { const sec = Math.floor((now - FQ.since) / 1000), tx = sec < 20 ? '' : 'Nobody else is looking yet. Keep waiting, or send a friend a link.';
    if (!/No connection/.test($('findSub').textContent) || VS.peer?.open) if ($('findSub').textContent !== tx) $('findSub').textContent = tx;
    const dots = 'LOOKING FOR A RIVAL ' + Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); if ($('findMsg').textContent !== dots) $('findMsg').textContent = dots; }
  }
  const L = n * w, tick = Math.floor(R.x / w + .5); if (tick !== R.tick) { R.tick = tick; if (R.stop) audio.beep(520, .03, 'square', .05); }
  for (let i = 0; i < n; i++) { let x = ((i * w - R.x) % L + L * 1.5) % L - L / 2; const e = row[i], near = Math.max(0, 1 - Math.abs(x) / w); e.style.height = w - 12 + 'px'; e.style.transform = `translate3d(0,${(H / 2 - x - w / 2 + 6).toFixed(1)}px,0) scale(${(1 + near * .07).toFixed(3)})`; }
}
// ---- one race
function vsNewRace(diff) { VS.tries = 0; vsPropose(diff); }
function vsPropose(diff) { const seed = 'vs' + Math.floor(Math.random() * 1e9).toString(36); vsSend({ t: 'race', diff, seed }); vsLoad(diff, seed); }
function vsLoad(diff, seed) {
  if (VS.state !== 'load') VS.home ||= S.diff; Object.assign(VS, { on: true, state: 'load', buf: [], off: null, r: null, mine: null, theirs: null, theirT: 0, again: [false, false], sum: null, theirSum: null, judged: false, paid: false });
  const run = VS.run; S.mode = 'countdown'; S.countT = 99; VS.t0 = performance.now() + 99e3; document.body.classList.add('vs'); $('vsLeaveBox').classList.add('hidden');
  fade(() => {
    if (VS.run !== run || !VS.on) return;
    S.diff = diff; S.practice = true; S.seed = seed; clearWorld(); resetTrail(); C = makeCourse(diff, seed);
    planLift(); buildTerrain(); buildGates(); populate(); buildFences(); buildRamps(); buildProps(); buildLift(); buildEggs();
    $('pbName').textContent = '1 VS 1 · ' + DIFFS[diff].name; applyLook(); audio.music('race'); vsPack(); vsColours();
    showScreen(null); $('hud').classList.remove('hidden', 'lifting'); $('liftHint').classList.add('hidden'); resetRun(); S.ghost = null; ghost.visible = false; SK.root.visible = true;
    // side by side on the line
    const u = VS.host ? 1.3 : -1.3, me = trackPt(-7, u), him = trackPt(-7, -u); S.x = me.x; S.z = me.z; S.y = C.G(me.x, me.z); VS.r = { x: him.x, z: him.z, y: C.G(him.x, him.z), th: S.th, s: -7, v: 0, fall: 0, dk: 0, lean: 0, tuck: 0, turn: 0 }; camDir = S.th; S.camSnap = true;
    S.mode = 'countdown'; $('count').textContent = ''; let sum = C.N; for (let i = 0; i < C.N; i += 40) sum += Math.round(C.X[i]) * (i + 1) + Math.round(C.Z[i]) * (i + 7); VS.sum = String(sum); // do both have the same track?
    if (VS.host) vsTryGo(); else vsSend({ t: 'ready', sum: VS.sum });
  });
}
function vsTryGo() {
  if (VS.sum == null || VS.theirSum == null) return;
  if (VS.sum !== VS.theirSum) { if (++VS.tries < 6) vsPropose(ALL_TRACKS[Math.random() * ALL_TRACKS.length | 0]); else { vsLobby('The two devices could not agree on a track. Try again.'); } return; }
  vsSend({ t: 'go' }); vsGo(3340);
}
function vsGo(ms) { VS.state = 'race'; VS.t0 = performance.now() + ms; }
function vsTick(now, dt) {
  if (S.mode === 'run') S.t = Math.max(0, (now - VS.t0) / 1000); // real time, so nobody can stop the clock
  if ((VS.sendT -= dt) <= 0 && VS.state === 'race') { VS.sendT = 1 / 15; vsSend({ t: 'p', d: [(now - VS.t0) / 1000, S.x, S.z, S.y, S.th, S.s, S.crashT > 0 ? 1 : 0, S.dk || 0, S.air ? 1 : 0].map((v) => +v.toFixed(3)) }); }
  if (VS.mine != null && !VS.judged) vsJudge();
  const r = VS.r, B = VS.buf; if (!r) return;
  if (B.length > 1 && VS.off != null) {
    const t = now / 1000 - VS.off - .1; let k = B.length - 2; while (k > 0 && B[k][0] > t) k--;
    const a = B[k], b = B[k + 1], f = clamp((t - a[0]) / Math.max(.001, b[0] - a[0]), 0, 4), g = 1 - Math.exp(-dt * 18), tx = lerp(a[1], b[1], f), tz = lerp(a[2], b[2], f);
    const ox = r.x, oz = r.z; if (Math.hypot(tx - r.x, tz - r.z) > 12) { r.x = tx; r.z = tz; } else { r.x = lerp(r.x, tx, g); r.z = lerp(r.z, tz, g); }
    if (dt) r.v = lerp(r.v, Math.min(40, Math.hypot(r.x - ox, r.z - oz) / dt), .15);
    let dth = Math.atan2(Math.sin(b[4] - a[4]), Math.cos(b[4] - a[4])), th = a[4] + dth * Math.min(f, 1); dth = Math.atan2(Math.sin(th - r.th), Math.cos(th - r.th)); r.th += dth * g; r.lean = lerp(r.lean, clamp(dth * -2.5, -.4, .4), 1 - Math.exp(-dt * 5));
    const gy = C.G(r.x, r.z); r.air = b[8] > 0; r.y = r.air ? Math.max(gy, lerp(a[3], b[3], Math.min(f, 1))) : gy; r.s = lerp(a[5], b[5], Math.min(f, 1)); r.dk = lerp(r.dk, b[7], g); r.fall = lerp(r.fall, b[6], 1 - Math.exp(-dt * 7));
  }
  vsDraw(dt); vsHud();
}
function vsFinish() {
  bankDrift(); VS.mine = +((performance.now() - VS.t0) / 1000).toFixed(3); vsSend({ t: 'fin', time: VS.mine }); VS.endAt = performance.now(); S.mode = 'finish'; S.finishT = 0; S.total = VS.mine; S.t = VS.mine;
  audio.beep(784, .15); setTimeout(() => audio.beep(1047, .3), 160); vsJudge();
}
function vsJudge() {
  if (VS.judged) return; let win = null;
  if (VS.mine != null && VS.theirs != null) win = VS.mine === VS.theirs ? 0 : VS.mine < VS.theirs ? 1 : -1;
  else if (VS.mine != null && (VS.theirT > VS.mine + .3 || performance.now() - VS.endAt > 9e4)) win = 1; // his clock is past my time: he can no longer beat it
  if (win == null) return; VS.judged = true; VS.win = win; if (win) VS.wins[win > 0 ? 0 : 1]++;
  if (win > 0) { audio.play('crowd', 1, .8); celebrate(); }
  if (S.mode === 'results') vsShow();
}
function vsShow() {
  const w = VS.judged ? VS.win : null; if (w != null && !VS.paid) { VS.paid = true; const p = payRun(w > 0), bonus = w > 0 ? 50 : 0; if (bonus) { store.set('wallet', wallet() + bonus); const cr = career(); cr.earned += bonus; store.set('career', cr); } $('vsEarn').innerHTML = earnTxt(p, bonus); }
  $('vsRes').className = 'screen ' + (w == null ? '' : w > 0 ? 'win' : w < 0 ? 'lose' : ''); $('vsTitle').textContent = w == null ? 'FINISHED' : w > 0 ? 'YOU WIN' : w < 0 ? 'YOU LOSE' : 'DEAD HEAT';
  $('vsMine').textContent = fmt(VS.mine); $('vsTheirs').textContent = VS.theirs != null ? fmt(VS.theirs) : VS.gone ? 'left' : 'riding...'; $('vsScore').textContent = VS.wins[0] + ' : ' + VS.wins[1]; $('vsEarn').classList.toggle('hidden', w == null);
  $('vsAgain').disabled = !!VS.gone || w == null || VS.again[0]; $('vsAgain').firstElementChild.textContent = VS.again[0] ? 'WAITING...' : 'REMATCH'; $('vsNote').textContent = VS.gone ? 'Your rival left.' : VS.again[1] && !VS.again[0] ? 'Your rival wants a rematch!' : w == null ? 'Waiting for your rival to finish' : '';
  if ($('vsRes').classList.contains('hidden') || S.vsShown !== VS.run) { S.vsShown = VS.run; } showScreen('vsRes'); audio.music('menu');
}
function vsAgain() { if (S.mode === 'results') vsShow(); if (VS.again[0] && VS.again[1]) { VS.paid = false; VS.again = [false, false]; if (VS.host) vsNewRace(ALL_TRACKS[Math.random() * ALL_TRACKS.length | 0]); } }
// the other side is gone
function vsGone() {
  if (FQ.on) { if (FQ.on === 'got') { FQ.race = null; FQ.on = true; $('findMsg').className = 'ant'; $('vsFriend').classList.remove('hidden'); reelStart(); return findNext(0, 200 + Math.random() * 500); } return findNext((FQ.k + 1) % FIND_N, 500); } // lost before the race: keep looking
  if (VS.gone) return; const st = VS.state; VS.gone = true; if (VS.peer) { const p = VS.peer; VS.peer = VS.conn = null; try { p.destroy(); } catch { /* already closed */ } }
  if (S.mode === 'results' && VS.on) { if (!VS.judged) { VS.judged = true; VS.win = 1; VS.wins[0]++; } vsShow(); return; }
  if (S.mode === 'finish' && VS.on) { if (!VS.judged) { VS.judged = true; VS.win = 1; VS.wins[0]++; } return; }
  if (st === 'race' && VS.on) { toast('Rival left. Ride on!'); $('vsGap').textContent = 'RIVAL LEFT'; VS.theirT = 1e9; return; } // finish the lap: it counts as a win
  vsLobby('Your rival left.');
}
function vsLeave() {
  vsSend({ t: 'bye' }); findStop();
  const p = VS.peer, was = VS.on; Object.assign(VS, { on: false, state: 'off', peer: null, conn: null, run: null, gone: false, buf: [], r: null, wins: [0, 0], again: [false, false], paid: false, mine: null, theirs: null, judged: false });
  if (p) setTimeout(() => { try { p.destroy(); } catch { /* already closed */ } }, 60);
  $('vsJoin').disabled = false; $('vsLeaveBox').classList.add('hidden'); $('vsTag').style.display = 'none'; document.body.classList.remove('vs'); if (VS.pack) for (const im of VS.pack.parts) im.count = 0;
  if (was && VS.home) S.diff = VS.home; VS.home = null;
  if (was && S.mode !== 'menu') S.mode = 'menu', C = null; // the shared track goes away; the menu builds today's again
}
setInterval(() => { if (!VS.conn || !VS.conn.open) return; vsSend({ t: 'ping' }); if (performance.now() - VS.last > 15000) vsGone(); }, 1500);
// ---- drawing
// the rival is drawn from three poses of the racer baked once and mixed in the shader
function vsPack() {
  if (VS.pack) return VS.pack;
  const MAX = 1, grp = new THREE.Group(), saved = { ...pose }, crash0 = S.crashT, P = VS.pack = { grp, MAX, parts: [] };
  const vis = SK.root.visible, br = SK.body.rotation.clone(), bp = SK.body.position.clone(); S.crashT = 0; SK.body.rotation.set(0, 0, 0); SK.body.position.set(0, 0, 0);
  const inv = new THREE.Matrix4(), col = (n, k = 3) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
  if (SK.hero) {
    const h = SK.hero, g0 = h.geometry, n = g0.attributes.position.count, si = g0.attributes.skinIndex, sw = g0.attributes.skinWeight, bm = new THREE.Matrix4(), m = new THREE.Matrix4(), v = new THREE.Vector3(), q = new THREE.Vector3(), acc = new THREE.Vector3(), nac = new THREE.Vector3();
    const bake = (p) => {
      Object.assign(pose, { sit: 0, crouch: .5, tuck: 0, drift: 0, lean: 0 }, p); applyPose(0); SK.root.updateMatrixWorld(true); h.skeleton.update(); inv.copy(SK.body.matrixWorld).invert().multiply(h.matrixWorld);
      const A = new Float32Array(n * 3), N = new Float32Array(n * 3), w4 = [0, 0, 0, 0], i4 = [0, 0, 0, 0];
      const mats = h.skeleton.bones.map((b, k) => new THREE.Matrix4().multiplyMatrices(SK.body.matrixWorld.clone().invert(), new THREE.Matrix4().multiplyMatrices(b.matrixWorld, h.skeleton.boneInverses[k])));
      for (let i = 0; i < n; i++) {
        i4[0] = si.getX(i); i4[1] = si.getY(i); i4[2] = si.getZ(i); i4[3] = si.getW(i); w4[0] = sw.getX(i); w4[1] = sw.getY(i); w4[2] = sw.getZ(i); w4[3] = sw.getW(i); acc.set(0, 0, 0); nac.set(0, 0, 0);
        for (let k = 0; k < 4; k++) if (w4[k]) { const M = mats[i4[k]]; acc.addScaledVector(v.fromBufferAttribute(g0.attributes.position, i).applyMatrix4(M), w4[k]); nac.addScaledVector(q.fromBufferAttribute(g0.attributes.normal, i).transformDirection(M), w4[k]); }
        nac.normalize(); acc.toArray(A, i * 3); nac.toArray(N, i * 3);
      }
      return [new THREE.BufferAttribute(A, 3), new THREE.BufferAttribute(N, 3)];
    };
    const a = bake({}), b = bake({ crouch: 1, tuck: 1 }), c = bake({ crouch: .8, drift: 1 }), g = new THREE.BufferGeometry();
    g.setAttribute('position', a[0]); g.setAttribute('normal', a[1]); g.setAttribute('uv', g0.attributes.uv); g.setAttribute('bc', g0.attributes.bc); g.setIndex(g0.index); g.setAttribute('pB', b[0]); g.setAttribute('nB', b[1]); g.setAttribute('pC', c[0]); g.setAttribute('nC', c[1]);
    P.mix = col(0, 2); P.j = col(0); P.m = col(0); P.d = col(0); g.setAttribute('aMix', P.mix); g.setAttribute('iJ', P.j); g.setAttribute('iM', P.m); g.setAttribute('iD', P.d);
    const mat = new THREE.MeshStandardMaterial({ map: h.material.map, roughness: .62, metalness: .02 });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.hMask = heroU.hMask; bootShade(sh); sh.fragmentShader = sh.fragmentShader.replace('vBc.rgb, step', 'hD * (.9 + 1.6 * min(dot(vBc.rgb, vec3(.33)), .5)), step');
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 pB, nB, pC, nC, iJ, iM, iD; attribute vec2 aMix; varying vec3 hJ, hM, hD;')
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(normal * (1. - aMix.x - aMix.y) + nB * aMix.x + nC * aMix.y); hJ = iJ; hM = iM; hD = iD;')
        .replace('#include <begin_vertex>', 'vec3 transformed = position * (1. - aMix.x - aMix.y) + pB * aMix.x + pC * aMix.y;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D hMask; varying vec3 hJ, hM, hD;')
        .replace('#include <map_fragment>', `#include <map_fragment>
        { vec3 c = diffuseColor.rgb, k = texture2D(hMask, vMapUv * vec2(.5, 1.)).rgb; float l = dot(c, vec3(.2126, .7152, .0722));
          diffuseColor.rgb = c * max(0., 1. - k.r - k.g - k.b) + min(vec3(1.), hJ * (.3 + .7 * l / .1)) * k.r + min(vec3(1.), hM * (.3 + .7 * l / .24)) * k.g + hD * (.3 + .7 * l / .026) * k.b; }`);
    };
    P.body = new THREE.InstancedMesh(g, mat, MAX); P.parts.push(P.body);
  } else { P.body = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.24, 1.1, 4, 8).translate(0, .85, 0), new THREE.MeshStandardMaterial({ roughness: .7 }), MAX); P.plain = true; P.parts.push(P.body); }
  // their boards: the same board and bindings, one colour each
  SK.root.updateMatrixWorld(true); inv.copy(SK.body.matrixWorld).invert();
  SK.board.traverse((o) => { if (!o.isMesh) return; const top = o.material === boardMat || !!BOARD_MODEL && (() => { let q = o; while (q) { if (q === BOARD_MODEL) return true; q = q.parent; } return false; })();
    const g = o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)), im = new THREE.InstancedMesh(g, top ? new THREE.MeshStandardMaterial({ map: artTex('plain'), vertexColors: true, side: THREE.DoubleSide, roughness: .86, metalness: .1 }) : o.material, MAX); im.userData.top = top; P.parts.push(im); });
  for (const im of P.parts) { im.frustumCulled = false; im.castShadow = !PHONE && (im === P.body || im.userData.top); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.count = 0; grp.add(im); }
  scene.add(grp); Object.assign(pose, saved); S.crashT = crash0; SK.body.rotation.copy(br); SK.body.position.copy(bp); SK.root.visible = vis; applyPose(0);
  return P;
}
function vsColours() {
  const P = VS.pack, c = new THREE.Color(), L = VS.look; if (P.plain) P.body.setColorAt(0, c.set(L.j)); else { c.set(L.j).toArray(P.j.array, 0); c.set(L.m).toArray(P.m.array, 0); c.set(L.j).lerp(new THREE.Color('#0b0c10'), .78).toArray(P.d.array, 0); P.j.needsUpdate = P.m.needsUpdate = P.d.needsUpdate = true; }
  for (const im of P.parts) { if (im.userData.top) { im.setColorAt(0, c.set(L.b)); im.material.map = artTex(L.b === '#ffffff' ? 'classic' : 'plain'); } if (im.instanceColor) im.instanceColor.needsUpdate = true; }
}
const _vm = new THREE.Matrix4(), _vq = new THREE.Matrix4(), _vr = new THREE.Vector3(), _vu = new THREE.Vector3(), _vf = new THREE.Vector3();
function vsDraw(dt) {
  const P = VS.pack, r = VS.r, e = .5, hx = r.air ? 0 : (C.G(r.x + e, r.z) - C.G(r.x - e, r.z)) / (2 * e), hz = r.air ? 0 : (C.G(r.x, r.z + e) - C.G(r.x, r.z - e)) / (2 * e);
  _vu.set(-hx, 1, -hz).normalize(); _vf.set(Math.sin(r.th), 0, Math.cos(r.th)); _vf.y = hx * _vf.x + hz * _vf.z; _vf.normalize(); _vr.crossVectors(_vu, _vf).normalize(); _vf.crossVectors(_vr, _vu);
  _vm.makeBasis(_vr, _vu, _vf).setPosition(r.x, r.y + .025 + .22 * r.fall, r.z).multiply(_vq.makeRotationZ(lerp(r.lean, 1.45, r.fall)));
  const hide = VS.gone && S.mode === 'run'; for (const im of P.parts) { im.count = hide ? 0 : 1; im.setMatrixAt(0, _vm); im.instanceMatrix.needsUpdate = true; }
  if (P.mix) { const tk = r.v > 19 && r.dk < .2 ? .55 : .1, d = clamp(r.dk, 0, 1); P.mix.array[0] = r.tuck = lerp(r.tuck, tk * (1 - d), 1 - Math.exp(-dt * 4)); P.mix.array[1] = d; P.mix.needsUpdate = true; }
  if (r.dk > .3 && r.v > 5 && !r.air && !hide && (r.puff = (r.puff || 0) - dt) < 0) { r.puff = PHONE ? .1 : .06; puff(r.x - Math.sin(r.th) * .8, r.y + .05, r.z - Math.cos(r.th) * .8, 1, .3, 0, Math.sin(r.th) * r.v, Math.cos(r.th) * r.v); }
  const t = $('vsTag'); _dv.set(r.x, r.y + 2.2, r.z).project(camera); const show = !hide && (S.mode === 'run' || S.mode === 'countdown') && _dv.z < 1 && Math.abs(_dv.x) < .97 && Math.abs(_dv.y) < .92; t.style.display = show ? '' : 'none'; if (show) t.style.transform = `translate(${((_dv.x * .5 + .5) * innerWidth).toFixed(1)}px,${((-_dv.y * .5 + .5) * innerHeight).toFixed(1)}px) translate(-50%,-100%)`;
}
function vsHud() {
  if (S.mode !== 'run' && S.mode !== 'countdown') return; const g = $('vsGap'); if (VS.gone) return;
  if (VS.state === 'load') { g.textContent = 'WAITING FOR RIVAL'; g.className = 'ant'; return; }
  const d = Math.round(S.s - VS.r.s), tx = VS.theirs != null ? 'RIVAL FINISHED' : Math.abs(d) < 2 ? 'NECK AND NECK' : d > 0 ? '1ST · +' + d + ' M' : '2ND · ' + d + ' M'; if (g.textContent !== tx) { g.textContent = tx; g.className = 'ant ' + (VS.theirs != null || d <= -2 ? 'behind' : d >= 2 ? 'ahead' : ''); }
}
// ---- buttons
function openModes() { // PLAY NOW: pick how to ride
  showScreen('modes'); $('soloBtn').focus({ focusVisible: false });
}
$('soloBtn').onclick = () => { audio.init(); openParks(); }; $('modesBack').onclick = () => openMenu();
$('vsBtn').onclick = () => vsOpen(); $('vsFriend').onclick = () => vsOpen(null, true); $('vsHost').onclick = vsHost; $('vsJoin').onclick = vsJoin; $('vsBack').onclick = () => { openMenu(); openModes(); };
$('vsCode').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.code === 'Enter' || e.key === 'Enter') vsJoin(); }); $('vsCode').addEventListener('keyup', (e) => e.stopPropagation());
$('vsShare').onclick = async () => { const url = location.origin + location.pathname + '?vs=' + VS.code; try { if (isTouch && navigator.share) await navigator.share({ title: 'SkiRun 1 vs 1', text: 'Race me! Room ' + VS.code, url }); else { await navigator.clipboard.writeText(url); vsMsg('Link copied. Send it to your friend.'); } } catch (e) { if (e.name !== 'AbortError') vsMsg('Tell your friend the code above.'); } };
$('vsAgain').onclick = () => { if (VS.again[0] || VS.gone) return; VS.again[0] = true; vsSend({ t: 'again' }); vsAgain(); }; $('vsQuit').onclick = () => openMenu();
$('vsStay').onclick = () => $('vsLeaveBox').classList.add('hidden'); $('vsGo').onclick = () => openMenu();

// ---- snowfall inside the PLAY NOW button: soft flakes at different depths in a light wind, over a drift of snow along the bottom
(() => {
  const btn = $('playBtn'), cv = $('playSnow'), x = cv.getContext('2d'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, F = [];
  let W = 0, H = 0, dpr = 1, hot = 0, gust = 0, t0 = 0, T = 0, bank = null;
  // one soft flake, sharp in the middle distance and blurred up close
  const sprite = (core) => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(core, 'rgba(250,253,255,.92)'); q.addColorStop(core + (1 - core) * .45, 'rgba(235,245,255,.32)'); q.addColorStop(1, 'rgba(225,240,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return c; };
  const SHARP = sprite(.42), SOFT = sprite(.08);
  const spawn = (f, any) => { const z = Math.random() ** 1.7; return Object.assign(f, { z, x: Math.random() * (W + 40) - 20, y: any ? Math.random() * H : -8 - Math.random() * 14, r: .9 + z * 3.4 + (z > .86 ? 3.5 : 0), v: 9 + z * 27, p: Math.random() * 6.28, w: .6 + Math.random() * 1.5, a: z > .86 ? .4 : .5 + z * .45, kx: 0, ky: 0 }); };
  // height of the lying snow, 0..1 along the button: thin under the words, a dune in the empty middle, low again under the arrow
  const hill = (u) => H * (.05 + .20 * Math.exp(-(((u - .68) / .15) ** 2)) + .05 * Math.exp(-(((u - .97) / .07) ** 2)) + .014 * Math.sin(u * 23 + 1) + .008 * Math.sin(u * 51)), floor = (u) => H * (1 - .08 * u), top = (u) => floor(u) - Math.max(2, hill(u));
  const paintBank = () => {
    bank = document.createElement('canvas'); bank.width = cv.width; bank.height = cv.height; const g = bank.getContext('2d'), r = mulberry(11); g.scale(dpr, dpr);
    const line = (d) => { g.beginPath(); g.moveTo(-4, H + 4); for (let i = 0; i <= W + 4; i += 3) g.lineTo(i, top(i / W) + d); g.lineTo(W + 4, H + 4); g.closePath(); };
    g.shadowColor = 'rgba(6,28,90,.45)'; g.shadowBlur = 7 * dpr; g.shadowOffsetY = -1; line(0); const q = g.createLinearGradient(0, H * .7, 0, H); q.addColorStop(0, '#ffffff'); q.addColorStop(.45, '#eef6ff'); q.addColorStop(1, '#a9c8ee'); g.fillStyle = q; g.fill(); g.shadowColor = 'transparent';
    g.save(); line(0); g.clip(); // shade on the side away from the light, and grain
    for (let i = 0; i < W; i += 2) { const u = i / W, s = (top(u + .012) - top(u - .012)) / 6; if (s > 0) { g.fillStyle = `rgba(92,140,205,${Math.min(.34, s * .42)})`; g.fillRect(i, top(u) + 1, 2.5, H); } }
    for (let i = 0; i < W * 1.3; i++) { const px = r() * W, py = top(px / W) + r() * r() * H * .3; g.fillStyle = r() < .5 ? 'rgba(255,255,255,.9)' : 'rgba(120,160,215,.28)'; g.fillRect(px, py, .8 + r() * .6, .8 + r() * .6); }
    g.restore();
    for (let i = 0; i < W * .8; i++) { const px = r() * W; g.fillStyle = `rgba(255,255,255,${.35 + r() * .5})`; g.beginPath(); g.arc(px, top(px / W) - r() * r() * 3, .4 + r() * .8, 0, 6.28); g.fill(); } // loose crumbs, so the edge is not a clean line
  };
  const size = () => { const w = btn.offsetWidth, h = btn.offsetHeight; if (!w) return false; const d = Math.min(2, (devicePixelRatio || 1) * 1.25); if (w === W && h === H && d === dpr) return true; W = w; H = h; dpr = d; cv.width = Math.round(W * d); cv.height = Math.round(H * d); F.length = 0; const n = Math.round(clamp(W * H / (PHONE ? 330 : 230), 60, PHONE ? 110 : 260)); for (let i = 0; i < n; i++) F.push(spawn({}, true)); paintBank(); return true; };
  const draw = (now) => {
    requestAnimationFrame(draw); if ($('menu').classList.contains('hidden') || S.paused || !size()) { t0 = now; return; }
    const dt = calm ? 0 : Math.min(.05, (now - t0) / 1000); t0 = now; T += dt; gust = lerp(gust, hot, 1 - Math.exp(-dt * 2.5));
    const wind = 7 * Math.sin(T * .43) + 5 * Math.sin(T * 1.07 + 2) + gust * 34;
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
    const one = (f) => {
      f.p += dt * f.w; f.kx *= Math.exp(-dt * 2.2); f.ky *= Math.exp(-dt * 2.2);
      f.x += (wind * (.35 + f.z) + Math.sin(f.p) * (4 + f.z * 7) + f.kx) * dt; f.y += (f.v * (1 + gust * .5) + Math.cos(f.p * 1.3) * 3 + f.ky) * dt;
      if (f.x > W + 22) f.x = -20; else if (f.x < -22) f.x = W + 20; const g = top(clamp(f.x / W, 0, 1)); if (f.y > g + (f.z > .86 ? 12 : 1)) spawn(f);
      x.globalAlpha = f.a; x.drawImage(f.z > .86 ? SOFT : SHARP, f.x - f.r * 1.6, f.y - f.r * 1.6, f.r * 3.2, f.r * 3.2);
    };
    for (const f of F) if (f.z < .5) one(f); x.globalAlpha = 1; x.drawImage(bank, 0, 0, W, H); for (const f of F) if (f.z >= .5) one(f); x.globalAlpha = 1;
  };
  btn.addEventListener('pointerenter', () => { hot = 1; }); btn.addEventListener('pointerleave', () => { hot = 0; });
  btn.addEventListener('pointerdown', () => { for (const f of F) { const u = clamp(f.x / W, 0, 1); if (Math.random() < .6) f.y = top(u) - Math.random() * 5; f.kx = (Math.random() - .3) * 260; f.ky = -90 - Math.random() * 190; } }); // powder thrown up by a press
  requestAnimationFrame(draw);
})();
// ---- the winter park: a map with eight sites. Pick one and get pulled into it
const PARKS = [
  { k: 'trk1', x: 19.9, y: 13.5, r: 1, stars: 4, tags: 'BIG HILLS · LONG CLIMBS · RIDGE', icon: 'mountain' },
  { k: 'trk3', x: 10.8, y: 33.6, r: 1, stars: 3, tags: 'PINE FOREST · ENDLESS S-BENDS · SLALOM', icon: 'slalom' },
  { k: 'trk5', x: 15.8, y: 67.6, r: 1, stars: 4, tags: 'TIGHT CORNERS · HAIRPINS · SLOW DRIFTS', icon: 'village' },
  { k: 'trk2', x: 38, y: 54.7, r: 1, stars: 5, tags: 'SEVEN JUMPS · CANYON GAP · DRIFT', icon: 'canyon' },
  { k: 'trk4', x: 68.6, y: 19, r: 0, stars: 5, tags: 'STEEPEST DROP · FAST · PRO LINE', icon: 'jumps' },
  { k: 'trk6', x: 91.5, y: 13, r: 0, stars: 5, tags: 'HIGH HILLS · FIVE JUMPS · POWDER', icon: 'mountain' },
  { k: 'trk8', x: 65, y: 47.7, r: 0, stars: 3, tags: 'FAST SWEEPERS · WIDE TURNS · SPEED', icon: 'trees' },
  { k: 'trk7', x: 95, y: 31.3, r: 0, stars: 4, tags: 'NARROW · TWISTY · LAKESIDE', icon: 'stadium' },
];
const PARK_ICON = {
  mountain: '<path d="M3 19L9.500 6l4.500 7 3-4 4 10H3z" fill="currentColor"/>', slalom: '<path d="M6 4c6 2 8 6 2 9s-4 5 6 7" stroke="currentColor" stroke-width="2.400" fill="none" stroke-linecap="round"/>',
  canyon: '<path d="M4 6l6 6-6 6M12 6l6 6-6 6" stroke="currentColor" stroke-width="2.400" fill="none" stroke-linecap="round" stroke-linejoin="round"/>', jumps: '<path d="M3 18c5 0 8-3 11-9l7 9H3z" fill="currentColor"/>',
  trees: '<path d="M12 3l-5 7h3l-4 6h12l-4-6h3l-5-7z" fill="currentColor"/>', village: '<path d="M3 12l9-7 9 7v8H3v-8z" stroke="currentColor" stroke-width="2" fill="none"/><path d="M9 14h6v6H9z" fill="currentColor"/>',
  stadium: '<path d="M4 15h16l-1.500 4h-13L4 15zm2-6l3 3 3-4 3 4 3-3v6H6V9z" fill="currentColor"/>',
};
const PK = { sel: null, busy: false, dive: 9, frames: 0 }, PARK_AR = 781 / 539;
const parkBest = (k) => store.get('best.' + dayKey + '.' + k + LAYOUT, null);
function openParks() {
  if (PK.busy) return; if (S.mode !== 'menu') openMenu();
  showScreen('parks'); if (!PARKS.some((p) => p.k === PK.sel)) PK.sel = PARKS.some((p) => p.k === S.diff) ? S.diff : TRACKS[0];
  $('pkPins').innerHTML = PARKS.map((p) => { const b = parkBest(p.k), pin = '<svg class="pkm" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2C8.130 2 5 5.130 5 9c0 5.250 7 13 7 13s7-7.750 7-13c0-3.870-3.130-7-7-7zm0 9.500A2.500 2.500 0 1 1 12 6.500a2.500 2.500 0 0 1 0 5z"/></svg>';
    const card = `<span class="pkc"><i><svg viewBox="0 0 24 24" aria-hidden="true">${PARK_ICON[p.icon]}</svg></i><span><b>${DIFFS[p.k].name}</b><small>${b ? fmt(b.time) : (DIFFS[p.k].len / 1000).toFixed(1) + ' KM'}</small></span></span>`;
    return `<button type="button" data-k="${p.k}" class="${p.r ? 'r' : 'l'}" aria-label="${DIFFS[p.k].name}" style="left:${p.x}%;top:${p.y}%">${p.r ? pin + card : card + pin}</button>`; }).join('');
  $('pkList').innerHTML = PARKS.map((p) => { const b = parkBest(p.k); return `<button type="button" data-k="${p.k}"><svg viewBox="0 0 24 24" aria-hidden="true">${PARK_ICON[p.icon]}</svg><b>${DIFFS[p.k].name}</b><small>${b ? fmt(b.time) : (DIFFS[p.k].len / 1000).toFixed(1) + ' KM'}</small></button>`; }).join('');
  for (const e of [...$('pkPins').children, ...$('pkList').children]) e.onclick = () => { if (PK.sel === e.dataset.k) parkGo(); else { audio.init(); audio.beep(760, .06); parkPick(e.dataset.k); } };
  parkFit(); parkPick(PK.sel); $('pkSound').setAttribute('aria-pressed', audio.on);
}
function parkFit() { // the map reaches every edge; the card is docked beside it or below it, whichever fits the picture's shape better
  const P = $('parks'), W = P.clientWidth, H = P.clientHeight; if (!W) return;
  const tall = W < 900 && H > W * 1.1; P.classList.remove('pkside', 'pkbar', 'pktall'); P.classList.add(tall ? 'pktall' : 'pkside');
  const off = (w, h) => { const q = w / h / PARK_AR; return Math.max(q, 1 / q); }, v = $('pkScroll'), st = $('pkStage'); let x = 0, y = 0, w = W, h;
  if (tall) { y = P.querySelector('header').offsetHeight; h = Math.min(W / PARK_AR, (H - y) * .52); } else {
    w = W - P.querySelector('aside').offsetWidth; h = H; if (W >= 760 && H >= 560 && off(W, H - 132) < off(w, H)) { P.classList.replace('pkside', 'pkbar'); w = W; h = H - 132; }
  }
  const few = w < 760, ar = PARK_AR * clamp(w / h / PARK_AR, 1 / 1.13, 1.13), iw = Math.max(w, h * ar), ih = iw / ar; // a small stretch first, only then a trim where there are no sites: the bottom and the left
  Object.assign(v.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' }); Object.assign(st.style, { width: iw + 'px', height: ih + 'px', left: (w - iw) * .6 + 'px', top: 0 }); P.style.setProperty('--mb', y + h + 'px');
  P.classList.toggle('pkfew', few); st.style.setProperty('--k', few ? .8 : clamp(w / 1050, .74, 1.35));
}
function parkPick(k) {
  const p = PARKS.find((q) => q.k === k), b = parkBest(k); PK.sel = k;
  for (const e of [...$('pkPins').children, ...$('pkList').children]) { const on = e.dataset.k === k; e.classList.toggle('on', on); e.setAttribute('aria-pressed', on); }
  $('pkName').textContent = DIFFS[k].name; $('pkStars').textContent = '★'.repeat(p.stars) + '☆'.repeat(5 - p.stars); $('pkStars').setAttribute('aria-label', 'Difficulty ' + p.stars + ' of 5');
  $('pkLen').textContent = (DIFFS[k].len / 1000).toFixed(1) + ' KM'; $('pkTags').textContent = p.tags; $('pkPic').src = 'assets/map/' + k + '.webp?v=2';
  $('pkFoot').textContent = b ? 'YOUR BEST TODAY ' + fmt(b.time) : 'NO TIME HERE YET TODAY';
}
function parkWhoosh() {
  const c = audio.ctx; if (!c || !audio.on) return; const n = c.createBuffer(1, c.sampleRate * 1.6, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = n; f.type = 'bandpass'; f.Q.value = 1.1; f.frequency.setValueAtTime(180, t); f.frequency.exponentialRampToValueAtTime(2600, t + 1.05); f.frequency.exponentialRampToValueAtTime(300, t + 1.6);
  g.gain.setValueAtTime(.001, t); g.gain.exponentialRampToValueAtTime(.55, t + 1.0); g.gain.exponentialRampToValueAtTime(.001, t + 1.6); s.connect(f).connect(g).connect(audio.master); s.start();
}
async function parkGo() {
  if (PK.busy) return; PK.busy = true; audio.init(); parkWhoosh();
  const p = PARKS.find((q) => q.k === PK.sel), r = $('pkStage').getBoundingClientRect(), z = $('pkZoom'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches, white = $('pkWhite'), T = calm ? 350 : 1150;
  $('parks').classList.add('pkdive'); z.classList.remove('hidden'); white.classList.remove('hidden'); white.style.opacity = 0;
  const box = $('pkScroll').getBoundingClientRect(), px = clamp(r.left + r.width * p.x / 100, box.left, box.right), py = clamp(r.top + r.height * p.y / 100, box.top, box.bottom);
  white.style.background = `radial-gradient(circle at ${px}px ${py}px,#fff 0,#eef5ff 45%,#dbe9fb 100%)`;
  if (!calm) { // several copies, each a little ahead of the other, make the pull look blurred outward from the pin
    z.innerHTML = '<img src="assets/map/park_map.webp?v=2" alt="" decoding="sync">'.repeat(4);
    [...z.children].forEach((e, i) => { Object.assign(e.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', transformOrigin: `${px - r.left}px ${py - r.top}px`, opacity: [1, .5, .34, .25][i] });
      e.animate([{ transform: 'scale(1) rotate(0)' }, { transform: `scale(${1.5 + i * .09}) rotate(${1.5 + i * .4}deg)`, offset: .45 }, { transform: `scale(${11 + i * 2.6}) rotate(${13 + i * 2}deg)` }], { duration: T, easing: 'cubic-bezier(.55,.02,.9,.5)', fill: 'forwards' }); });
  }
  const a = white.animate([{ opacity: 0 }, { opacity: 0, offset: calm ? 0 : .5 }, { opacity: 1 }], { duration: T, fill: 'forwards' });
  await Promise.race([a.finished.catch(() => {}), new Promise((ok) => setTimeout(ok, T + 400))]); white.style.opacity = 1; a.cancel();
  z.innerHTML = ''; z.style.background = '#eef5ff'; // two drawn frames, so the white is really on the screen before the site is built (that takes a moment)
  await Promise.race([new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(ok, 20)))), new Promise((ok) => setTimeout(ok, 600))]);
  try {
    S.diff = PK.sel; startCourse(false); // straight in: no preview, a fall from the sky down to the rider
    resetRun(); $('hud').classList.remove('hidden', 'lifting'); $('liftHint').classList.add('hidden'); SK.root.visible = true; camDir = S.th; S.camSnap = true; S.mode = 'countdown'; S.countT = calm ? 3.2 : 4.6; $('count').textContent = '';
    PK.dive = calm ? 9 : 0; PK.frames = 0;
  } finally { z.classList.add('hidden'); z.style.background = ''; $('parks').classList.remove('pkdive'); PK.busy = false; setTimeout(parkClear, 2500); }
}
function parkClear() { const w = $('pkWhite'); if (w.classList.contains('hidden') || w.dataset.off) return; w.dataset.off = 1; w.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 650, easing: 'ease-out' }).onfinish = () => { w.classList.add('hidden'); delete w.dataset.off; }; w.style.opacity = 0; }
const _pkP = new THREE.Vector3(), _pkQ = new THREE.Quaternion(), _pkA = new THREE.Vector3(), _pkO = new THREE.Object3D();
function parkView(dt) { // draws the picture; while falling into a site the camera comes down from high above
  if (PK.frames < 3 && ++PK.frames === 3) parkClear();
  if (PK.dive >= 1.5 || S.mode !== 'countdown') { PK.dive = 9; renderer.render(scene, camera); return; }
  if (PK.frames >= 3) PK.dive += dt; const u = clamp(PK.dive / 1.5, 0, 1), e = 1 - (1 - u) ** 3;
  _pkP.copy(camera.position); _pkQ.copy(camera.quaternion); _pkA.set(S.x - Math.sin(S.th) * 26, S.y + 74, S.z - Math.cos(S.th) * 26);
  camera.position.lerpVectors(_pkA, _pkP, e); _pkO.position.copy(camera.position); const at = _pkA.set(S.x, S.y, S.z), up = camera.up; camera.up = up; camera.lookAt(at); camera.quaternion.slerp(_pkQ, smooth(.35, 1, u));
  renderer.render(scene, camera); camera.position.copy(_pkP); camera.quaternion.copy(_pkQ);
}
addEventListener('resize', () => { if (!$('parks').classList.contains('hidden') && !PK.busy) { parkFit(); parkPick(PK.sel); } });
$('pkGo').onclick = parkGo; $('pkBack').onclick = () => { if (!PK.busy) openModes(); }; $('resMap').onclick = openParks;
$('pkSound').onclick = () => { audio.init(); audio.toggle(); $('pkSound').setAttribute('aria-pressed', audio.on); };
// ---- shop screen
let shopCat = 'board';
// pictures of the real snowboard in every shop colour, rendered once with a small offscreen renderer
const BOARD_PICS = {};
let boardPicsBusy = null;
function boardPics() {
  if (boardPicsBusy) return boardPicsBusy;
  boardPicsBusy = (async () => {
    if (!BOARD_MODEL) return;
    const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
    const W = 420, H = 150, r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setPixelRatio(1); r.setSize(W, H, false); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.85;
    const sc = new THREE.Scene(), pm = new THREE.PMREMGenerator(r); sc.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
    sc.add(new THREE.HemisphereLight('#ffffff', '#8aa4c8', 0.35)); const dl = new THREE.DirectionalLight('#ffffff', 1.3); dl.position.set(-2, 5, 3); sc.add(dl);
    const b = BOARD_MODEL.clone(true), box = new THREE.Box3().setFromObject(b), size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
    // board lies flat, turned lengthwise across the card, then tipped toward the camera so its top graphic shows
    const tilt = new THREE.Group(), spin = new THREE.Group();
    b.position.sub(ctr); spin.add(b); spin.rotation.y = -Math.PI / 2; tilt.add(spin); tilt.rotation.x = 1.05; tilt.rotation.z = -0.06; sc.add(tilt);
    const len = Math.max(size.x, size.z), cam = new THREE.PerspectiveCamera(18, W / H, 0.1, 50);
    cam.position.set(0, 0, len * 1.32); cam.lookAt(0, 0, 0);
    for (const it of SHOP.board.items) {
      const m = new THREE.MeshStandardMaterial({ map: boardMapFor(it.id), color: it.c, metalness: it.met, roughness: it.r });
      b.traverse((o) => { if (o.isMesh) o.material = m; });
      r.render(sc, cam); BOARD_PICS[it.id] = r.domElement.toDataURL('image/png'); m.dispose();
    }
    sc.environment.dispose(); r.dispose(); r.forceContextLoss();
  })().catch((e) => console.warn('board pictures', e));
  return boardPicsBusy;
}
const RARITY = (price) => price === 0 ? ['STANDARD', '#8fb3e0'] : price < 200 ? ['RARE', '#4aa3ff'] : price < 300 ? ['EPIC', '#a96bff'] : price < 400 ? ['EXOTIC', '#38d0f5'] : price < 700 ? ['LEGENDARY', '#ffb52e'] : ['MYTHIC', '#ff5a6a'];
const SHOP_ICONS = {
  board: '<svg viewBox="0 0 24 24"><rect x="2" y="9" width="20" height="6" rx="3" fill="none" stroke="currentColor" stroke-width="2" transform="rotate(-20 12 12)"/><circle cx="8.5" cy="13.2" r="1.1" fill="currentColor"/><circle cx="15.5" cy="10.8" r="1.1" fill="currentColor"/></svg>',
  outfit: '<svg viewBox="0 0 24 24"><path d="M8 3l4 2 4-2 5 4-3 4-2-1v11H8V10l-2 1-3-4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  smoke: '<svg viewBox="0 0 24 24"><path d="M6 18a4 4 0 010-8 5 5 0 019.6-1.5A3.5 3.5 0 1118 18z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  trail: '<svg viewBox="0 0 24 24"><path d="M3 18c4 0 4-5 8-5s4-6 10-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M3 21c4 0 5-4 9-4s5-5 9-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity=".5"/></svg>',
  goggle: '<svg viewBox="0 0 24 24"><path d="M5 7h14a3 3 0 013 3v3a4 4 0 01-4 4h-2l-2.5-3h-3L8 17H6a4 4 0 01-4-4v-3a3 3 0 013-3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  finish: '<svg viewBox="0 0 24 24"><path d="M5 21V4m0 0h13l-2 4 2 4H5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
};
const SHOP_BLURB = {
  board: 'A fresh finish for your snowboard. You see it on every run, right under your boots.',
  outfit: 'Jacket and ski mask colours for your rider. Stand out on the slope.',
  goggle: 'Lens, frame and strap for your rider. Try them on and drag to turn.',
  smoke: 'The snow cloud you throw up while drifting turns this colour.',
  trail: 'The line your board carves into the snow, in your colour.',
  finish: 'How the finish line celebrates when you cross it.',
};
const ICON_OK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function itemSwatch(it) {
  return it.sw || (it.j ? `linear-gradient(135deg,${it.j} 0 62%,${it.m} 62%)` : it.rainbow ? 'conic-gradient(#ff5f6d,#ffc531,#25f2a0,#5aa8ff,#b98cff,#ff5f6d)' : it.cols ? `radial-gradient(circle at 35% 40%,${it.cols[0]} 0 30%,${it.cols[1]} 31% 55%,${it.cols[2]} 56%)` : it.c);
}
const gogglePic = (it) => `<img class="opic gog" src="assets/goggles/${it.id}.webp" alt="" draggable="false">`; // the goggles he really wears, in this colour
const smokePic = (it) => { const c = it.rainbow ? ['#ff8a95', '#ffd45e', '#6be8b4', '#7cb8ff', '#c9a3ff'] : [it.cols[0], it.cols[1], it.cols[2] || it.cols[0]], P = [[24, 46, 15], [96, 47, 14], [42, 34, 18], [78, 33, 19], [60, 24, 17], [60, 46, 20], [106, 26, 5], [14, 25, 4]];
  return `<svg class="gpic" viewBox="0 0 120 70"><defs>${c.map((k, i) => `<radialGradient id="k${it.id}${i}" cx=".36" cy=".28" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="${k}"/><stop offset="1" stop-color="${k}"/></radialGradient>`).join('')}</defs><ellipse cx="60" cy="63" rx="46" ry="4" fill="#000" opacity=".22"/>${P.map(([x, y, r], i) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#k${it.id}${i % c.length})" stroke="rgba(10,30,66,.14)"/>`).join('')}</svg>`; };
const trailPic = (it) => `<svg class="gpic" viewBox="0 0 120 70"><defs><linearGradient id="q${it.id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dcebfb"/><stop offset="1" stop-color="#fff"/></linearGradient><clipPath id="r${it.id}"><rect x="3" y="3" width="114" height="64" rx="10"/></clipPath></defs><g clip-path="url(#r${it.id})"><path d="M0 0h120v70H0z" fill="url(#q${it.id})"/><path d="M14 78C16 44 92 52 84 26 80 12 62 10 58-4" fill="none" stroke="#a9c3e2" stroke-width="17"/><path d="M14 78C16 44 92 52 84 26 80 12 62 10 58-4" fill="none" stroke="${it.c}" stroke-width="13"/><path d="M14 78C16 44 92 52 84 26 80 12 62 10 58-4" fill="none" stroke="#fff" stroke-width="2.500" opacity=".55"/></g></svg>`;
const outfitPic = (it) => `<img class="opic" src="assets/shop/${it.id}.webp?v=2" alt="" draggable="false">`; // photo of the jacket itself in this suit's colour
function itemPic(it, big, cat = shopCat) {
  if (cat === 'board') return BOARD_PICS[it.id] ? `<img class="${big ? '' : 'bpic'}" src="${BOARD_PICS[it.id]}" alt="">` : `<span class="bpic wait"></span>`;
  if (cat === 'goggle') return gogglePic(it);
  if (cat === 'smoke') return smokePic(it);
  if (cat === 'trail') return trailPic(it);
  if (cat === 'outfit') return outfitPic(it);
  return `<span class="sw" style="background:${itemSwatch(it)}"></span>`;
}
// ---- diamonds, board upgrades and the battle pass. All of it is won by riding; nothing here costs real money.
const gems = () => store.get('gems', 0), addGems = (n) => store.set('gems', gems() + n), gemsTxt = (n) => `<i class="gm"></i>${num(n)}`;
if (!store.get('gems0', 0)) { store.set('gems0', 1); addGems(100); } // a first hundred, enough to open the smallest crate
const UP_COST = [100, 200, 350, 550, 800], UP_MAX = UP_COST.length;
const UPGRADES = [ // k: key, v: what a level gives (0-5), t: how it is written
  { k: 'speed', name: 'TOP SPEED', say: 'A faster base under your feet', v: (l) => 80 + 2 * l, t: (v) => v + ' KM/H', i: '<path d="M4 17a8 8 0 1116 0M12 17l4-6"/>' },
  { k: 'accel', name: 'ACCELERATION', say: 'Gets back up to speed sooner', v: (l) => 100 + 4 * l, t: (v) => v + '%', i: '<path d="M13 2L5 14h6l-1 8 8-12h-6z"/>' },
  { k: 'drift', name: 'DRIFT CONTROL', say: 'Hold drifts longer, lose less speed', v: (l) => +(1 + .12 * l).toFixed(2), t: (v) => 'x' + v.toFixed(2), i: '<path d="M4 20C6 10 18 14 20 4M4 14c2-5 8-4 11-8M9 21c3-4 8-3 11-8"/>' },
  { k: 'grip', name: 'EDGE GRIP', say: 'Sharper edges, tighter turns', v: (l) => 100 + 4 * l, t: (v) => v + '%', i: '<path d="M12 3v18M12 3c-6 3-7 13-7 18M12 3c6 3 7 13 7 18"/>' },
  { k: 'style', name: 'STYLE POINTS', say: 'More points for drifts and jumps', v: (l) => 100 + 5 * l, t: (v) => v + '%', i: '<path d="M12 3l2.700 5.800 6.300.800-4.600 4.300 1.200 6.200L12 17l-5.600 3.100 1.200-6.200L3 9.600l6.300-.800z"/>' },
  { k: 'fall', name: 'RECOVERY', say: 'Back on the board faster after a fall', v: (l) => +(2 - .15 * l).toFixed(2), t: (v) => v.toFixed(2) + ' S', i: '<path d="M4 12a8 8 0 108-8M12 4L8 1M12 4L8 7"/>' },
  { k: 'coins', name: 'COIN BONUS', say: 'More coins for every finished run', v: (l) => 100 + 10 * l, t: (v) => v + '%', i: '<circle cx="12" cy="12" r="9"/><path d="M12 7v10M9 9h4.500a2 2 0 010 4H10a2 2 0 000 4h5"/>' },
];
const upLv = (k) => clamp(store.get('upg', {})[k] || 0, 0, UP_MAX), upNow = (k) => UPGRADES.find((u) => u.k === k).v(upLv(k));
const UPG = { acc: 1, grip: 1, pts: 1, coins: 1, hold: 1 };
function applyUpgrades() {
  TOP = upNow('speed') / 3.6; UPG.acc = upNow('accel') / 100; UPG.hold = upNow('drift'); UPG.grip = upNow('grip') / 100; UPG.pts = upNow('style') / 100; UPG.coins = upNow('coins') / 100;
  OVER_AT = .7 * UPG.hold; OVER_FULL = 1.9 * UPG.hold; DRIFT_DRAG = 1.3 / UPG.hold; STUCK_T = upNow('fall'); SETBACK = 20 - 2 * upLv('fall');
}
function buyUpgrade(k) {
  const l = upLv(k); if (l >= UP_MAX) return; if (!pay(UP_COST[l], [])) { openView('coins'); return; }
  store.set('upg', { ...store.get('upg', {}), [k]: l + 1 }); applyUpgrades(); const g = $('shopGrid'), y = g.scrollTop; buildShop(); g.scrollTop = y;
  const r = g.querySelector(`[data-up="${k}"]`); if (r) { r.closest('.upr').classList.add('bump'); r.focus(); }
}
const icon = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${p}</svg>`;
function upgradesBody() {
  const n = UPGRADES.reduce((a, u) => a + upLv(u.k), 0), all = UPGRADES.length * UP_MAX;
  return head('BOARD UPGRADES', `${n} / ${all}`) + '<p class="upsay">They work on every board you own, in practice and in 1 VS 1.</p><div class="rows">' + UPGRADES.map((u) => {
    const l = upLv(u.k), max = l >= UP_MAX, c = UP_COST[l], can = wallet() >= c;
    return `<div class="upr"><span class="pic">${icon(u.i)}</span><span class="ptx"><b>${u.name}</b><small>${u.say}</small><span class="pips" role="img" aria-label="Level ${l} of ${UP_MAX}">${UP_COST.map((_, i) => `<i class="${i < l ? 'full' : ''}"></i>`).join('')}</span><span class="val mono">${u.t(u.v(l))}${max ? '' : `<em>→ ${u.t(u.v(l + 1))}</em>`}</span></span>${max ? '<span class="cprice maxed">MAX</span>' : `<button class="cprice${can ? '' : ' poor'}" data-up="${u.k}" aria-label="Upgrade ${u.name.toLowerCase()} for ${c} coins">${coinsTxt(c)}</button>`}</div>`; }).join('') + '</div>';
}
// ---- the pass: experience for points, for finishing and for winning
const XP = { finish: 50, win: 150, per: 10 }, passNeed = (t) => 260 + 40 * t; // t: the tier he is working on, 1 to 20
const PASS = [['coins', 100], ['gems', 30], ['coins', 150], ['gems', 40], ['smoke', 's_violet'], ['coins', 200], ['gems', 50], ['coins', 200], ['gems', 60], ['trail', 't_gold'], ['coins', 250], ['gems', 70], ['coins', 300], ['gems', 80], ['board', 'b_tiger'], ['coins', 350], ['gems', 100], ['coins', 400], ['gems', 150], ['outfit', 'o_dino_ice']];
const passAt = (xp = store.get('xp', 0)) => { let t = 0; while (t < PASS.length && xp >= passNeed(t + 1)) xp -= passNeed(++t); return { tier: t, xp: t < PASS.length ? xp : 0, need: t < PASS.length ? passNeed(t + 1) : 0 }; };
const passTaken = () => store.get('passGot', []), passReady = () => { const g = passTaken(), t = passAt().tier; return PASS.map((_, i) => i + 1).filter((i) => i <= t && !g.includes(i)); };
const passName = ([k, v]) => k === 'coins' ? `${v} COINS` : k === 'gems' ? `${v} DIAMONDS` : shopItem(k, v).name;
function addXp(n) { const a = passAt().tier; store.set('xp', store.get('xp', 0) + n); return passAt().tier - a; }
function claimPass(list) {
  audio.init(); const got = passTaken(); let coins = 0, gem = 0; const items = [];
  for (const t of list) { if (got.includes(t) || t > passAt().tier) continue; got.push(t); const [k, v] = PASS[t - 1]; if (k === 'coins') coins += v; else if (k === 'gems') gem += v; else { const own = owned(), it = shopItem(k, v); if (own.has(v)) coins += Math.round(it.price / 2); else { store.set('owned', [...own, v]); items.push([k, it]); } } }
  store.set('passGot', got); if (coins) store.set('wallet', wallet() + coins); if (gem) addGems(gem); [660, 880, 1175, 1568].forEach((f, i) => setTimeout(() => audio.beep(f, .1, 'triangle', .25), i * 70));
  const g = $('shopGrid'), y = g.scrollTop; buildShop(); g.scrollTop = y;
  const box = (h, a, b, c) => `<div class="item" style="--r:${c}"><span class="pic">${h}</span><span class="slb">${a}</span><b>${b}</b></div>`;
  const close = crateBox(`<div class="sh"><h2 id="crateTitle">CLAIMED</h2><span class="slb">BATTLE PASS</span></div>` + grid((coins ? box('<i class="cn bigi"></i>', 'COINS', '+' + num(coins), '#ffb52e') : '') + (gem ? box('<i class="gm bigi"></i>', 'DIAMONDS', '+' + num(gem), '#38bdf8') : '') + items.map(([k, it]) => box(itemPic(it, false, k), CAT_NAME[k], it.name, RARITY(it.price)[1])).join('')) + `<div class="infoot"><button class="sbuy alt half" id="crateDone">DONE</button>${items.length ? '<button class="sbuy half" id="crateWear">EQUIP</button>' : ''}</div>`);
  if ($('crateWear')) $('crateWear').onclick = () => { close(); wearItems(Object.fromEntries(items.map(([k, it]) => [k, it.id]))); };
}
const passBar = (p = passAt()) => `<span class="xpb"><i style="width:${p.need ? (100 * p.xp / p.need).toFixed(1) : 100}%"></i></span>`;
function passBody() {
  const p = passAt(), got = passTaken();
  return `<div class="pshead"><span class="ptn"><small>TIER</small>${p.tier}</span><span class="ptx"><b>SEASON 1 · FREE PASS</b>${passBar(p)}<small>${p.need ? `${num(p.xp)} / ${num(p.need)} XP to tier ${p.tier + 1}` : 'Every tier is open'}</small></span></div>`
    + `<p class="upsay"><b>+${XP.finish} XP</b> for a finished run · <b>+${XP.win} XP</b> for a 1 VS 1 win · <b>+1 XP</b> for every ${XP.per} points</p><div class="ptrack">`
    + PASS.map(([k, v], i) => { const t = i + 1, open = t <= p.tier, done = got.includes(t), it = k !== 'coins' && k !== 'gems' && shopItem(k, v);
      return `<div class="ptier${open ? ' open' : ''}${done ? ' done' : ''}${it ? ' big' : ''}"${it ? ` style="--r:${RARITY(it.price)[1]}"` : ''}><span class="num">${t}</span><span class="pic">${it ? itemPic(it, false, k) : `<i class="${k === 'gems' ? 'gm' : 'cn'}"></i>`}</span><span class="ptx"><b>${passName([k, v])}</b><small>${it ? CAT_NAME[k] + (it.pass ? ' · only in the pass' : '') : open ? 'Reward' : 'Locked'}</small></span>${done ? `<span class="got">${ICON_OK}</span>` : open ? `<button class="cprice" data-claim="${t}">CLAIM</button>` : `<span class="lock" role="img" aria-label="Locked">${icon('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/>')}</span>`}</div>`; }).join('') + '</div>';
}
// what a run paid, written on the results pages
const earnTxt = (p, bonus = 0) => `<span><i class="cn"></i>+${num(p.earned + bonus)}</span><span><i class="gm"></i>+${num(p.gems)}</span><span class="xp">+${num(p.xp)} XP</span><button class="xprow" data-pass>${p.tiers ? `<b>TIER ${passAt().tier} REACHED · CLAIM</b>` : `<b>BATTLE PASS · TIER ${passAt().tier}</b>`}${passBar()}</button>`;
function homePass() {
  const p = passAt(), n = passReady().length; $('gemMenu').textContent = num(gems()); $('mPass').innerHTML = `<span class="pt">${p.tier}</span><span class="px"><b>BATTLE PASS</b>${passBar(p)}<small>${p.need ? `${num(p.xp)} / ${num(p.need)} XP` : 'COMPLETE'}</small></span>${n ? `<em>${n} TO CLAIM</em>` : CHEV}`;
}
applyUpgrades();
// the shop, the locker and the crates: rider on stage, a white sheet under him, and a dock at the bottom
let shopView = 'week', shopPick = null, shopPack = null, gearCat = null, crateSel = 0;
const SECTIONS = [['week', 'WEEKLY'], ['today', 'TODAY'], ['packs', 'BUNDLES'], ['flags', 'FLAGS'], ['coins', 'EARN']];
const DOCK = [['week', 'SHOP', '<svg viewBox="0 0 24 24"><path d="M4 11v9h16v-9M3 9l2-5h14l2 5a3 3 0 01-6 0 3 3 0 01-6 0 3 3 0 01-6 0zM10 20v-5h4v5" fill="none" stroke="currentColor" stroke-width="2"/></svg>'],
  ['gear', 'LOCKER', '<svg viewBox="0 0 24 24"><circle cx="14" cy="4.500" r="2" fill="currentColor"/><path d="M13 8l-4 3 4 3-1 4M13 8l3 3 3 1M3 17l15 4.500c1.500.4 2.500 0 3-1" fill="none" stroke="currentColor" stroke-width="2"/></svg>'],
  ['up', 'UPGRADES', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M12 21V9M6 14l6-6 6 6M5 4h14"/></svg>'], ['pass', 'PASS', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16v4a2 2 0 000 4v4H4v-4a2 2 0 000-4zM12 9l1 2.200 2.300.200-1.700 1.600.500 2.300-2.100-1.200-2.100 1.200.500-2.300-1.700-1.600 2.300-.200z"/></svg>'],
  ['crates', 'CRATES', '<svg viewBox="0 0 24 24"><path d="M4 8v12h16V8M3 4h18v4H3zM9 12h6" fill="none" stroke="currentColor" stroke-width="2"/></svg>']];
const CAT_NAME = { board: 'Board', outfit: 'Suit', goggle: 'Goggles', smoke: 'Drift smoke', trail: 'Snow trail', finish: 'Finish' };
const CHEV = '<svg class="go" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>';
const num = (n) => n.toLocaleString('en-US');
const hasItem = (it, own = owned()) => it.price === 0 || own.has(it.id);
const coinsTxt = (n) => `<i class="cn"></i>${num(n)}`;
const leftTxt = (end) => { let s = Math.max(0, Math.floor((end - Date.now()) / 1000)); const d = Math.floor(s / 86400), p = (v) => String(v).padStart(2, '0'); s %= 86400; return (d ? d + 'd ' : '') + p(Math.floor(s / 3600)) + ':' + p(Math.floor(s / 60) % 60) + ':' + p(s % 60); };
const tick = (end) => `<i class="tleft" data-end="${end}">${leftTxt(end)}</i>`;
const packIn = (p) => (PACKS.indexOf(p) - PACKS.indexOf(weekPack()) + PACKS.length) % PACKS.length; // weeks until this pack is on sale
const packStart = (p) => { const d = new Date(weekEnd()); d.setDate(d.getDate() + (packIn(p) - 1) * 7); return d.getTime(); };
const hasPack = (p, own = owned()) => Object.values(p.items).every((id) => own.has(id));
const packWorth = (p) => Object.entries(p.items).reduce((a, [c, id]) => a + shopItem(c, id).price, 0);
const byPrice = (l) => l.sort((a, b) => a.price - b.price);
let charSel = null; // the locker asks for the character first, then shows every style of that character
const CHARS = [['ski', 'SKI RACER', 'Race suits in every colour', (i) => !i.dino, 'o_race'], ['dino', 'DINOSAUR', 'Scales, teeth and a tail', (i) => !!i.dino, 'o_dino']];
function charsBody(own, eq) {
  const c = CHARS.find((x) => x[0] === charSel), all = SHOP.outfit.items, now = shopItem('outfit', eq.outfit), show = (i) => hasItem(i, own) || i.pass || !(i.pack || i.flag);
  if (!c) return `<div class="sh" style="align-items:center"><h2>CHARACTERS</h2><button class="sback" data-go="gear">BUILD SHEET</button></div><div class="chars">` + CHARS.map(([k, n, say, is, pic]) => { const l = all.filter((i) => is(i) && show(i)), on = is(now);
    return `<button class="char ${k}${on ? ' on' : ''}" data-char="${k}"><span class="pic">${itemPic(on ? now : shopItem('outfit', pic), false, 'outfit')}</span><b>${n}</b><small>${say}</small><span class="st${on ? ' on' : ''}">${l.length} STYLES</span></button>`; }).join('') + '</div>';
  return `<div class="sh" style="align-items:center"><h2>${c[1]}</h2><button class="sback" data-char="">CHARACTERS</button></div>` + '<div class="styles">' + grid(byPrice(all.filter((i) => c[3](i) && show(i))).map((i) => itemCard('outfit', i, false, false)).join('')) + '</div>';
}
function pickChar(k) {
  charSel = k || null; const c = CHARS.find((x) => x[0] === k), e = equipped().outfit; shopPick = c && !c[3](shopItem('outfit', e)) ? c[4] : e; buildShop(); $('shopGrid').scrollTop = 0;
}
function openView(v, cat) {
  charSel = null;
  shopView = v; gearCat = cat || null; shopPick = shopPack = null; shopCat = cat || 'outfit';
  if (cat) shopPick = equipped()[cat];
  if (v === 'week' || v === 'packs') { shopPack = weekPack(); shopCat = 'smoke'; }
  if (v === 'up') shopCat = 'board'; if (v === 'pass') shopPick = 'o_dino_ice';
  if (v === 'today') { const d = dailyDeals()[0]; shopCat = d.c; shopPick = d.it.id; }
  if (v === 'flags') { shopCat = 'board'; shopPick = SHOP.board.items.find((i) => i.flag).id; }
  buildShop(); $('shopGrid').scrollTop = 0; const on = $('shopGrid').querySelector('.pill.on'); if (on) on.scrollIntoView({ block: 'nearest', inline: 'center' });
}
function itemState(c, it, own, eq) {
  const price = priceNow(it);
  return eq[c] === it.id ? '<span class="st on">EQUIPPED</span>' : hasItem(it, own) ? '<span class="st">OWNED</span>' : it.pass ? '<span class="st">IN THE PASS</span>' : it.pack ? '<span class="st">IN THE PACK</span>'
    : `<span class="st buy">${coinsTxt(price)}${price < it.price ? `<s>${num(it.price)}</s>` : ''}</span>`;
}
function itemCard(c, it, feat, mixed = true) {
  const own = owned(), [rn, rc] = RARITY(it.price), deal = !hasItem(it, own) && dealFor(it), st = itemState(c, it, own, equipped());
  const off = deal ? `<span class="off slb">${deal.off}% OFF</span>` : '', attrs = `style="--r:${rc}" data-c="${c}" data-id="${it.id}"`;
  if (feat) return `<button class="item feat" ${attrs}><span class="pic">${itemPic(it, false, c)}</span><span class="fx"><span class="slb">${CAT_NAME[c]} · ${rn}</span><b>${it.name}</b>${off}${st}</span></button>`;
  return `<button class="item" ${attrs}><span class="pic">${itemPic(it, false, c)}</span>${off}<span class="slb">${mixed ? CAT_NAME[c] : rn}</span><b>${it.name}</b>${st}</button>`;
}
const PEAKS = '<svg viewBox="0 0 400 224" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path d="M0 170l70-62 52 40 82-96 74 84 46-36 76 66v58H0z" fill="#fff" opacity=".16"/><path d="M204 52l32 37-20 10-14-12-20 14-12-8z" fill="#fff" opacity=".55"/><path d="M0 200q110-46 210-18t190-14v56H0z" fill="#fff" opacity=".9"/></svg>';
function packCard(p, small) {
  const wk = packIn(p) === 0, b = BOARD_PICS[p.items.board], end = wk ? 'ENDS IN ' + tick(weekEnd()) : 'STARTS IN ' + tick(packStart(p));
  return `<button class="pack${small ? ' sm' : ''}" data-pack="${p.id}"><span class="ban" style="background:${p.bg}">${PEAKS}${small ? '' : `<span class="hs" style="background:${itemSwatch(shopItem('smoke', p.items.smoke))}"></span>`}${b ? `<img src="${b}" alt="">` : ''}
    <span class="prow"><span><span class="chip2 slb">${wk ? 'WEEKLY PACK' : 'COMING UP'}</span><span class="big">${p.name}</span></span>${small ? '' : '<span class="cb slb"><b>3 ITEMS</b>ONLY IN THIS PACK</span>'}</span>${small ? '' : `<span class="say">${p.line}</span>`}</span>
    ${small ? '' : `<span class="inc slb">${Object.entries(p.items).map(([c, id]) => `<span>${shopItem(c, id).name} ${CAT_NAME[c]}</span>`).join('<i>•</i>')}</span>`}
    <span class="pay"><span class="end slb">${end}</span>${small ? '' : `<span class="two"><span class="co">${hasPack(p) ? 'OWNED' : coinsTxt(p.price)}</span><span class="ca"><span class="chip2 slb">COMING SOON</span><span class="slb">REAL MONEY<b>£4.99</b></span></span></span>`}</span></button>`;
}
function weekRow() {
  const p = weekPack(), b = p.items.board;
  return `<button class="wkb" data-go="week" style="background:${p.bg}"><span class="th">${BOARD_PICS[b] ? `<img src="${BOARD_PICS[b]}" alt="">` : ''}</span><span class="tx"><span class="slb">WEEKLY PACK</span><b>${p.name}</b><span class="slb">${hasPack(p) ? 'OWNED' : 'ENDS IN ' + tick(weekEnd())}</span></span>${CHEV}</button>`;
}
const head = (t, r = '') => `<div class="sh"><h2>${t}</h2><span class="slb">${r}</span></div>`;
const grid = (h) => `<div class="igrid">${h}</div>`;
// ---- crates: a board and a bonus item, opened with diamonds. The odds below are the ones really used, and they are shown to the player.
const TIERS = ['RARE', 'EPIC', 'EXOTIC', 'LEGENDARY', 'MYTHIC'];
const CRATES = [[100, 70, 20, 7, 2.5, .5], [160, 0, 75, 17, 6.5, 1.5], [240, 0, 0, 78, 18, 4], [350, 0, 0, 0, 90, 10], [500, 0, 0, 0, 0, 100]].map(([price, ...odds], i) => ({ name: TIERS[i], price, odds, sub: i < 4 ? 'OR BETTER · 2 ITEMS' : '2 ITEMS' }));
const tierOf = (it) => TIERS.indexOf(RARITY(it.price)[0]);
const cratePool = (t, board) => Object.entries(SHOP).filter(([c]) => (c === 'board') === board).flatMap(([c, v]) => v.items.filter((i) => i.price > 0 && !i.pack && !i.flag && tierOf(i) === t).map((it) => [c, it]));
const rollTier = (odds) => { let r = Math.random() * 100; for (let i = 0; i < TIERS.length; i++) if ((r -= odds[i]) < 0) return i; return odds.findLastIndex((o) => o > 0); };
const CRATE_COLS = [['#1565c0', '#0d4b94', '#f5f9ff'], ['#8b45e0', '#5b21a6', '#f3eaff'], ['#38bdf8', '#0284c7', '#f5fdff'], ['#f5a623', '#b86a06', '#fff6e0'], ['#c22536', '#7a0f1e', '#ffe3c2']];
const cratePic = (i) => { const [a, b, w] = CRATE_COLS[i]; return `<svg viewBox="0 0 80 64" aria-hidden="true"><path d="M8 20l30-10 34 8-30 11z" fill="${w}"/><path d="M8 20l34 9v27L8 45z" fill="${a}"/><path d="M42 29l30-11v26L42 56z" fill="${b}"/><path d="M8 28l34 9v7L8 35z" fill="${w}"/><path d="M42 37l30-11v7L42 44z" fill="${w}" opacity=".85"/><path d="M8 20l34 9 30-11M42 29v27" stroke="#0a1628" stroke-width="1.500" fill="none"/><path d="M22 27l4 1v6l-4-1z" fill="#0a1628"/></svg>`; };
function openCrate(i) {
  audio.init(); const c = CRATES[i]; crateSel = i; if (!pay(c.price, [], true)) { openView('coins'); return; }
  let back = 0; const won = [true, false].map((board) => { // something new if there is any left in that tier; otherwise half its price comes back
    const t = rollTier(c.odds), own = owned(), all = cratePool(t, board), fresh = all.filter(([, it]) => !own.has(it.id)), l = fresh.length ? fresh : all, [cat, it] = l[Math.random() * l.length | 0];
    if (fresh.length) store.set('owned', [...own, it.id]); else back += Math.round(it.price / 2);
    return { cat, it, dup: !fresh.length };
  });
  if (back) store.set('wallet', wallet() + back);
  buildShop(); STAGE.shake = 1; crateWon(c, won, back); return won;
}
function crateBox(html) {
  const b = $('crateBox'), from = document.activeElement; b.innerHTML = `<div class="cin">${html}</div>`; b.classList.remove('hidden');
  const close = () => { b.classList.add('hidden'); if (from && from.isConnected) from.focus(); }; b.onclick = (e) => { if (e.target === b) close(); }; b.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  $('crateDone').onclick = close; $('crateDone').focus(); return close;
}
function crateWon(c, won, back) {
  const fresh = won.filter((w) => !w.dup);
  const close = crateBox(`<div class="sh"><h2 id="crateTitle">YOU GOT</h2><span class="slb">${c.name} CRATE</span></div>` + grid(won.map(({ cat, it, dup }) => { const [rn, rc] = RARITY(it.price); return `<div class="item" style="--r:${rc}"><span class="pic">${itemPic(it, false, cat)}</span><span class="slb">${rn} · ${CAT_NAME[cat]}</span><b>${it.name}</b>${dup ? `<span class="st buy">+${coinsTxt(Math.round(it.price / 2))}</span>` : '<span class="st on">NEW</span>'}</div>`; }).join(''))
    + (back ? '<p>You already own every item of that kind, so half its price came back in coins.</p>' : '') + `<div class="infoot"><button class="sbuy alt half" id="crateDone">DONE</button>${fresh.length ? '<button class="sbuy half" id="crateWear">EQUIP</button>' : ''}</div>`);
  if ($('crateWear')) $('crateWear').onclick = () => { close(); wearItems(Object.fromEntries(fresh.map((w) => [w.cat, w.it.id]))); };
}
function crateInside() {
  const names = (t) => [true, false].flatMap((b) => cratePool(t, b)).map(([, it]) => it.name).join(', ');
  crateBox(`<div class="sh"><h2 id="crateTitle">WHAT'S INSIDE?</h2></div><p>Every crate holds 1 board and 1 bonus item. Each one is drawn on its own with these chances:</p><table><tr class="slb"><th>CRATE</th>${TIERS.map((t) => `<th>${t}</th>`).join('')}</tr>${CRATES.map((c) => `<tr><td class="ar">${c.name}</td>${c.odds.map((o) => `<td>${o}%</td>`).join('')}</tr>`).join('')}</table>${TIERS.map((t, i) => `<p><b>${t}:</b> ${names(i)}</p>`).join('')}<p>You get an item you don't own yet whenever there is one left. If not, half its price comes back in coins. Flags and weekly packs are not in crates.</p><button class="sbuy half" id="crateDone">CLOSE</button>`);
}
function cratesBody() {
  const c = CRATES[crateSel], short = c.price - gems();
  return `<div class="odds">${TIERS.map((t, i) => `<div class="t${i}">${t}<b>${c.odds[i]}%</b></div>`).join('')}</div><p style="margin:0;font-weight:700">Guaranteed: 1 board + 1 bonus item</p><div class="rows" style="gap:12px">`
    + CRATES.map((k, i) => `<div class="crate t${i}${i === crateSel ? ' sel' : ''}" data-crate="${i}">${i === 2 ? '<span class="pop slb">POPULAR</span>' : ''}${cratePic(i)}<span class="cx"><h2>${k.name}</h2><span class="slb">${k.sub}</span></span><button class="cprice" data-open="${i}" aria-label="Open the ${k.name.toLowerCase()} crate for ${k.price} diamonds">${gemsTxt(k.price)}</button></div>`).join('')
    + `</div><div class="infoot">${short > 0 ? `<button class="sbuy half" data-go="coins">GET DIAMONDS · NEED ${num(short)}</button>` : `<button class="sbuy half" data-open="${crateSel}">OPEN ${c.name}</button>`}<button class="sbuy alt half" id="crateIn">WHAT'S INSIDE?</button></div>`;
}
function shopBody() {
  const own = owned(), eq = equipped();
  if (shopView === 'crates') return cratesBody(); if (shopView === 'up') return upgradesBody(); if (shopView === 'pass') return passBody();
  if (shopView === 'gear' && gearCat === 'outfit') return charsBody(own, eq);
  if (shopView === 'gear' && gearCat) return `<div class="sh" style="align-items:center"><h2>${CAT_NAME[gearCat]}</h2><button class="sback" data-go="gear">BUILD SHEET</button></div>` + grid(byPrice(SHOP[gearCat].items.filter((i) => hasItem(i, own) || !(i.pack || i.flag))).map((i) => itemCard(gearCat, i, false, false)).join(''));
  if (shopView === 'gear') { const cr = career(), r = rankOf(cr.pts), k = r.next ? Math.floor((cr.pts - r.at) / (r.next[0] - r.at) * 3) : 3;
    return head('BUILD SHEET', 'TAP A PART TO CHANGE IT') + `<button class="part me" id="gearMe"><span class="pic"><svg viewBox="0 0 24 24"><path d="M4 7h16v13H4zM10 7V3h4v4M13.500 12H18M13.500 15.500H17" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="8.500" cy="12.500" r="1.800" fill="currentColor"/><path d="M5.800 17.500c.4-3 5-3 5.400 0z" fill="currentColor"/></svg></span><span class="ptx"><span class="slb">YOUR PROFILE</span><b>${r.name}</b></span><span class="rings" role="img" aria-label="${k} of 3 steps to the next rank">${[0, 1, 2].map((i) => `<i class="${i < k ? 'full' : ''}"></i>`).join('')}</span>${CHEV}</button><div class="rows">`
      + Object.keys(SHOP).map((c) => { const it = shopItem(c, eq[c]); return `<button class="part" data-part="${c}"><span class="pic">${itemPic(it, false, c)}</span><span class="ptx"><span class="slb">${CAT_NAME[c]}</span><b>${it.name}</b></span><span class="tier slb">${it.pack ? 'PACK' : it.flag ? 'FLAG' : RARITY(it.price)[0]}</span>${CHEV}</button>`; }).join('') + '</div>'; }
  const pills = `<div class="pills" role="tablist" aria-label="Shop categories">${SECTIONS.map(([k, n]) => `<button class="pill${k === shopView ? ' on' : ''}" role="tab" aria-selected="${k === shopView}" data-go="${k}">${n}</button>`).join('')}</div>`;
  if (shopView === 'week') return pills + itemCard('outfit', shopItem('outfit', 'o_dino'), true).replace('Suit · MYTHIC', 'NEW SUIT · MYTHIC') + packCard(weekPack()) + '<div class="infoot" id="inFoot"></div>' + head('IN THE PACK', 'TAP TO TRY IT ON') + grid(Object.entries(weekPack().items).map(([c, id]) => itemCard(c, shopItem(c, id))).join(''));
  if (shopView === 'today') { const [f, ...rest] = dailyDeals(); return pills + weekRow() + head("TODAY'S SHOP", 'NEW IN ' + tick(dayEnd())) + itemCard(f.c, f.it, true) + grid(rest.map((d) => itemCard(d.c, d.it)).join('')); }
  if (shopView === 'packs') { const l = [...PACKS].sort((a, b) => packIn(a) - packIn(b)); return pills + packCard(l[0]) + head('COMING UP', 'TAP TO TRY IT ON') + l.slice(1).map((p) => packCard(p, true)).join(''); }
  if (shopView === 'flags') return pills + head('FLAG BOARDS', 'RIDE YOUR COLOURS') + grid(SHOP.board.items.filter((i) => i.flag).map((i) => itemCard('board', i, false, false)).join(''));
  const way = (t, s, n) => `<div class="way"><i class="cn"></i><div><b>${t}</b>${s}</div><strong>${n}</strong></div>`;
  const gway = (t, a, n) => way(t, a, n).replace('"cn"', '"gm"'); return pills + head('WIN DIAMONDS', `${num(gems())} IN YOUR POCKET`) + gway('Score points', 'For every 50 points in a finished run', '+1') + gway('Win 1 VS 1', 'For every race you win online', '+15') + gway('Battle pass', 'Waiting in the tiers', '580') + head('WIN COINS', `${num(career().earned)} WON SO FAR`) + way('Finish a run', 'Every time you cross the finish line', '+20') + way('Pick up coins', 'For each coin you ride through', '+5') + way('Drift', 'For every 40 drift points in a finished run', '+1');
}
function buildShop() {
  const gear = shopView === 'gear', crates = shopView === 'crates', page = gear || crates || shopView === 'up' || shopView === 'pass', click = () => audio.beep(900, .04, 'sine', .12), g = $('shopGrid');
  $('shopTitle').textContent = gear ? 'LOCKER' : crates ? 'CRATES' : shopView === 'up' ? 'UPGRADES' : shopView === 'pass' ? 'BATTLE PASS' : 'SHOP'; $('shopNew').classList.toggle('hidden', page); $('gemShop').textContent = num(gems()); $('walletBox').classList.toggle('hidden', gear && !gearCat); $('toCrates').classList.toggle('hidden', !gear || !!gearCat); $('walletShop').textContent = num(wallet());
  document.querySelector('.shopbox').classList.toggle('lk', gear);
  $('shopMain').innerHTML = DOCK.map(([k, n, i]) => { const on = k === (page ? shopView : 'week'); return `<button class="dtab${k === 'gear' ? ' lk' : ''}${on ? ' on' : ''}"${on ? ' aria-current="page"' : ''} data-go="${k}">${i}${n}${k === 'pass' && passReady().length ? `<span class="dot">${passReady().length}</span>` : ''}</button>`; }).join('');
  g.innerHTML = shopBody();
  $('shop').querySelectorAll('[data-go]').forEach((b) => b.onclick = () => { click(); openView(b.dataset.go); });
  $('toCrates').onclick = () => { click(); openView('crates'); };
  g.querySelectorAll('[data-part]').forEach((b) => b.onclick = () => { click(); openView('gear', b.dataset.part); });
  if ($('gearMe')) $('gearMe').onclick = () => $('profileBtn').click();
  g.querySelectorAll('[data-char]').forEach((b) => b.onclick = () => { click(); pickChar(b.dataset.char); });
  g.querySelectorAll('[data-up]').forEach((b) => b.onclick = () => { audio.init(); buyUpgrade(b.dataset.up); }); g.querySelectorAll('[data-claim]').forEach((b) => b.onclick = () => claimPass([+b.dataset.claim]));
  if ($('crateIn')) $('crateIn').onclick = () => { click(); crateInside(); };
  g.querySelectorAll('[data-crate]').forEach((b) => b.onclick = () => { click(); crateSel = +b.dataset.crate; const y = g.scrollTop; buildShop(); g.scrollTop = y; });
  g.querySelectorAll('[data-open]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); openCrate(+b.dataset.open); });
  g.querySelectorAll('[data-pack]').forEach((b) => b.onclick = () => { click(); shopPack = PACKS.find((p) => p.id === b.dataset.pack); shopPick = null; shopCat = 'smoke'; buildSpot(); });
  g.querySelectorAll('.item[data-id]').forEach((b) => b.onclick = () => { click(); shopPack = null; shopCat = b.dataset.c; shopPick = b.dataset.id; buildSpot(); });
  buildSpot(); shopClock();
  if (!BOARD_PICS[SHOP.board.items[0].id]) boardPics().then(() => { if (BOARD_PICS[SHOP.board.items[0].id] && !$('shop').classList.contains('hidden')) { const y = g.scrollTop; buildShop(); g.scrollTop = y; } });
}
// the stage and the button at the bottom follow what is selected: a pack, an item, or everything the rider has on
function buildSpot() {
  const own = owned(), eq = equipped(), money = wallet(), pk = shopPack, it = shopPick && shopItem(shopCat, shopPick), g = $('shopGrid');
  let title = '', col, btn = '', act = null, look = eq;
  const done = `<button class="sbuy done" disabled>${ICON_OK}EQUIPPED</button>`;
  const buy = (n, was) => money >= n ? `<button class="sbuy" id="spotBtn">BUY · ${coinsTxt(n)}${was > n ? `<s>${num(was)}</s>` : ''}</button>` : `<button class="sbuy" id="spotCoins">GET COINS · NEED ${num(n - money)}</button>`;
  if (pk) {
    title = pk === weekPack() ? '' : pk.name; col = pk.tint; look = { ...eq, ...pk.items }; act = () => packClick(pk);
    btn = Object.entries(pk.items).every(([c, id]) => eq[c] === id) ? done : hasPack(pk, own) ? '<button class="sbuy" id="spotBtn">EQUIP ALL</button>' : packIn(pk) ? `<button class="sbuy done" disabled>STARTS IN ${tick(packStart(pk))}</button>` : buy(pk.price);
  } else if (shopView === 'pass') { const r = passReady(); title = it.name; col = '#38bdf8'; look = { ...eq, outfit: it.id }; btn = `<button class="sbuy" id="spotBtn">${r.length ? `CLAIM ${r.length > 1 ? 'ALL ' + r.length : 'REWARD'}` : 'RIDE FOR XP'}</button>`; act = () => r.length ? claimPass(r) : $('playBtn').click();
  } else if (it) {
    title = it.name; col = RARITY(it.price)[1]; look = { ...eq, [shopCat]: it.id }; act = () => shopClick(it.id);
    if (eq[shopCat] === it.id) btn = done; else if (hasItem(it, own)) btn = '<button class="sbuy" id="spotBtn">EQUIP</button>';
    else if (it.pass) { btn = '<button class="sbuy" id="spotBtn">IN THE BATTLE PASS</button>'; act = () => openView('pass'); }
    else if (it.pack) { btn = buy(weekPack().price); act = () => packClick(weekPack()); }
    else btn = buy(priceNow(it), it.price);
  } else { title = shopView === 'gear' ? 'RIDER' : ''; col = shopView === 'crates' ? ['#4aa3ff', '#a96bff', '#38d0f5', '#ffb52e', '#ff5a6a'][crateSel] : '#4aa3ff'; if (shopView === 'coins') { btn = '<button class="sbuy" id="spotBtn">RIDE FOR COINS</button>'; act = () => $('playBtn').click(); } }
  g.querySelectorAll('.item[data-id]').forEach((b) => b.classList.toggle('sel', !pk && b.dataset.id === shopPick)); g.querySelectorAll('[data-pack]').forEach((b) => b.classList.toggle('sel', shopView === 'packs' && !!pk && b.dataset.pack === pk.id));
  const sp = $('shopSpot'), inline = pk && $('inFoot'); if (!pk && $('inFoot')) $('inFoot').innerHTML = ''; sp.style.setProperty('--sr', col);
  sp.innerHTML = `<div class="stage">${STAGE.ready ? '' : itemPic(it || shopItem('board', look.board), true, it ? shopCat : 'board')}</div>${title ? `<div class="stag"><span>${title}</span></div>` : ''}${shopView === 'gear' && shopCat !== 'smoke' && shopCat !== 'trail' && shopCat !== 'finish' ? lockerInfo(look) : ''}`;
  sp.querySelectorAll('[data-attr]').forEach((b) => b.onclick = () => { audio.beep(900, .04, 'sine', .12); openView('gear', b.dataset.attr); });
  $('shopFoot').innerHTML = inline ? '' : btn; if (inline) inline.innerHTML = btn; if ($('spotBtn')) $('spotBtn').onclick = act; if ($('spotCoins')) $('spotCoins').onclick = () => openView('coins');
  if (STAGE.on) { const el = STAGE.r.domElement; sp.querySelector('.stage').append(el); if (el.dataset.seen) el.style.animation = 'none'; else setTimeout(() => { el.dataset.seen = 1; }, 600); applyLook(look, true); } // he tries it on, bought or not
}
function pay(price, ids, gem) { // takes the coins and hands the items over; false when there are not enough
  const have = gem ? gems() : wallet(); if (have < price) { audio.beep(150, .15, 'square', .15); toast('Win ' + num(price - have) + (gem ? ' more diamonds' : ' more coins') + ' on the slopes', 'small'); return false; }
  store.set(gem ? 'gems' : 'wallet', have - price); store.set('owned', [...new Set([...owned(), ...ids])]);
  [880, 1175, 1568].forEach((f, i) => setTimeout(() => audio.beep(f, .1, 'triangle', .25), i * 70));
  const w = $('walletBox'); w.classList.remove('bump'); void w.offsetWidth; w.classList.add('bump'); return true;
}
function wearItems(o) { store.set('equip', { ...equipped(), ...o }); applyLook(); const g = $('shopGrid'), y = g.scrollTop; buildShop(); g.scrollTop = y; }
function shopClick(id) {
  audio.init(); const it = shopItem(shopCat, id);
  if (!hasItem(it)) { if (it.pack || it.pass || !pay(priceNow(it), [id])) return; } else audio.beep(1200, .05, 'sine', .2);
  wearItems({ [shopCat]: id });
}
function packClick(pk) {
  audio.init();
  if (!hasPack(pk)) { if (packIn(pk) || !pay(pk.price, Object.values(pk.items))) return; } else audio.beep(1200, .05, 'sine', .2);
  shopPack = pk; shopPick = null; shopCat = 'smoke'; wearItems(pk.items);
}
let shopDayShown = shopDay();
function shopClock() {
  document.querySelectorAll('#shop .tleft').forEach((e) => { e.textContent = leftTxt(+e.dataset.end); }); $('shopTimer').textContent = leftTxt(dayEnd());
  if (shopDay() !== shopDayShown) { shopDayShown = shopDay(); if (shopView !== 'gear' && shopView !== 'crates') openView(shopView); }
}
setInterval(() => { if (!$('shop').classList.contains('hidden')) shopClock(); }, 1000);
$('shopBtn').onclick = () => { audio.init(); showScreen('shop'); openView('week'); };
$('shopClose').onclick = () => openMenu();

// ---- shop stage: the live rider on the podium from the folder, in the snow. Own small renderer, so the panel stays see-through.
// The rider himself is borrowed from the game scene while the shop is open and handed back when it closes.
const STAGE = { on: false, ready: false, failed: false, loading: null, yaw: 0, spin: 0, t: 0, a: 0, idle: 9, puffT: 0 };
const CALM = matchMedia('(prefers-reduced-motion:reduce)').matches;
const stageMode = () => shopView === 'crates' ? 'crate' : shopView === 'gear' && shopCat !== 'smoke' && shopCat !== 'trail' ? (shopCat === 'goggle' ? 'lface' : 'locker') : shopCat === 'smoke' || shopCat === 'trail' ? 'drift' : shopCat === 'board' ? 'board' : shopCat === 'goggle' ? 'face' : 'dance';
// ---- the locker room: where the rider stands when his gear is open. A steel turntable in blown-in snow, lockers, a bench and a window on the forest.
function buildRoom(T) {
  const R = T.room = new THREE.Group(), rnd = mulberry(21); T.sc.add(R);
  const tex = (w, h, f, rx, ry) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; if (rx) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); } return t; };
  const mat = (o) => new THREE.MeshStandardMaterial({ roughness: .8, ...o }), box = (w, h, d, m, x, y, z, p = R) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; p.add(b); return b; };
  const speck = (x, w, h, n, a, cols) => { for (let i = 0; i < n; i++) { x.globalAlpha = a * rnd(); x.fillStyle = cols[rnd() * cols.length | 0]; const s = 1 + rnd() * 3; x.fillRect(rnd() * w, rnd() * h, s, s); } x.globalAlpha = 1; };
  const woodTex = (rx, ry) => tex(512, 512, (x) => { for (let i = 0; i < 5; i++) { const y = i * 102.4; x.fillStyle = ['#6d4a30', '#7a5436', '#644228', '#74502f', '#6a472c'][i]; x.fillRect(0, y, 512, 103); for (let k = 0; k < 26; k++) { x.strokeStyle = rnd() < .5 ? 'rgba(40,22,10,.28)' : 'rgba(190,140,95,.16)'; x.lineWidth = .6 + rnd() * 1.6; const q = y + rnd() * 100; x.beginPath(); x.moveTo(0, q); x.bezierCurveTo(170, q + rnd() * 10 - 5, 340, q + rnd() * 10 - 5, 512, q); x.stroke(); } x.fillStyle = 'rgba(20,10,4,.75)'; x.fillRect(0, y, 512, 3); } }, rx, ry);
  const wood = mat({ map: woodTex(1, .5), roughness: .7 }), ceil = mat({ map: woodTex(4, 4), roughness: .85, color: '#a89a90' });
  const wall = mat({ map: tex(512, 512, (x) => { x.fillStyle = '#5b6b80'; x.fillRect(0, 0, 512, 512); speck(x, 512, 512, 5000, .16, ['#8fa1b8', '#33425a']); }, 3, 1), roughness: .95 });
  const floor = mat({ map: tex(512, 512, (x) => { x.fillStyle = '#59636f'; x.fillRect(0, 0, 512, 512); speck(x, 512, 512, 9000, .3, ['#8b97a5', '#343d48', '#6f7c8b']); x.strokeStyle = 'rgba(20,28,38,.6)'; x.lineWidth = 3; x.strokeRect(0, 0, 512, 512); }, 7, 7), roughness: .7 });
  // shell
  { const f = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), floor); f.rotation.x = -Math.PI / 2; f.position.z = 3.4; f.receiveShadow = true; R.add(f); const c = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), ceil); c.rotation.x = Math.PI / 2; c.position.set(0, 3.35, 3.4); R.add(c); }
  box(14, 3.4, .1, wall, 0, 1.7, -3.55); for (const x of [-4.2, -2.1, 0, 2.1, 4.2]) box(.2, .22, 9, wood, x, 3.25, .8); box(14, .24, .22, wood, 0, 3.2, -3.35); box(.24, 3.3, .24, wood, -.72, 1.65, -3.35); box(14, .16, .06, wood, 0, .08, -3.47);
  // window: the forest at dusk behind a deep wooden frame
  { const view = tex(512, 512, (x) => { const g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#3f6290'); g.addColorStop(.55, '#a9c6e4'); g.addColorStop(1, '#e8f2fc'); x.fillStyle = g; x.fillRect(0, 0, 512, 512); x.fillStyle = 'rgba(214,230,246,.8)'; x.beginPath(); x.moveTo(0, 300); x.lineTo(120, 170); x.lineTo(210, 260); x.lineTo(330, 130); x.lineTo(512, 290); x.lineTo(512, 512); x.lineTo(0, 512); x.fill();
      const fir = (cx, b, h, c) => { for (let k = 0; k < 6; k++) { const t = k / 6, w = h * .27 * (t * .85 + .2), y = b - h + h * t * .86; x.fillStyle = c; x.beginPath(); x.moveTo(cx, y); x.lineTo(cx + w, y + h * .24); x.lineTo(cx - w, y + h * .24); x.fill(); x.fillStyle = 'rgba(240,248,255,.85)'; x.beginPath(); x.moveTo(cx, y); x.lineTo(cx + w * .55, y + h * .12); x.lineTo(cx + w * .1, y + h * .09); x.lineTo(cx - w * .55, y + h * .13); x.fill(); } };
      for (let i = 0; i < 16; i++) fir(rnd() * 512, 385 + rnd() * 20, 90 + rnd() * 60, '#54789c'); for (const [a, b, h] of [[60, 450, 270], [150, 430, 190], [440, 455, 290], [345, 425, 170]]) fir(a, b, h, '#24425f');
      x.fillStyle = '#8e3226'; x.fillRect(222, 372, 74, 44); x.fillStyle = '#ffd98a'; x.fillRect(240, 385, 14, 14); x.fillRect(266, 385, 14, 14); x.fillStyle = '#f4f9ff'; x.beginPath(); x.moveTo(208, 376); x.lineTo(259, 340); x.lineTo(310, 376); x.fill(); x.beginPath(); x.moveTo(0, 430); x.quadraticCurveTo(150, 385, 300, 425); x.quadraticCurveTo(420, 450, 512, 415); x.lineTo(512, 512); x.lineTo(0, 512); x.fill(); });
    const v = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.85), new THREE.MeshBasicMaterial({ map: view })); v.position.set(-2.25, 1.72, -3.48); R.add(v); for (const [w, h, x, y] of [[2.6, .15, -2.25, 2.68], [2.7, .16, -2.25, .77], [.15, 1.95, -3.46, 1.72], [.15, 1.95, -1.04, 1.72], [.07, 1.85, -2.25, 1.72]]) box(w, h, .3, wood, x, y, -3.36); }
  const snow = mat({ color: '#f1f6fd', roughness: 1 }), ball = new THREE.SphereGeometry(1, 18, 10), heap = (x, y, z, a, b, c) => { const m = new THREE.Mesh(ball, snow); m.scale.set(a, b, c); m.position.set(x, y, z); m.receiveShadow = true; R.add(m); }; heap(-2.6, .84, -3.24, .75, .07, .1); heap(-1.6, .84, -3.24, .45, .05, .09);
  // lockers
  const steel = mat({ color: '#33475f', roughness: .5, metalness: .35 }), dark = mat({ color: '#1a2534', roughness: .8 }), door = mat({ roughness: .5, metalness: .3, map: tex(256, 900, (x) => { x.fillStyle = '#3d5570'; x.fillRect(0, 0, 256, 900); speck(x, 256, 900, 1800, .12, ['#6f8cab', '#1f2f44']); x.strokeStyle = '#1a2738'; x.lineWidth = 9; x.strokeRect(4, 4, 248, 892); x.strokeStyle = 'rgba(150,180,212,.35)'; x.lineWidth = 3; x.strokeRect(14, 14, 228, 872); for (const y0 of [70, 740]) for (let k = 0; k < 5; k++) { x.fillStyle = '#17222f'; x.fillRect(64, y0 + k * 20, 128, 8); x.fillStyle = 'rgba(160,190,220,.4)'; x.fillRect(64, y0 + k * 20 + 8, 128, 3); } x.fillStyle = '#d9e2ec'; x.fillRect(92, 210, 72, 34); x.fillStyle = '#6c7a8a'; x.fillRect(100, 224, 50, 5); x.fillStyle = '#111a26'; x.fillRect(196, 420, 34, 96); x.fillStyle = '#c4ced9'; x.fillRect(204, 430, 18, 76); x.fillStyle = '#55657a'; x.fillRect(209, 452, 8, 34); }) });
  const W = .66, H = 2.2, D = .55, Y = .42, Z = -3.2;
  const stand = (x, y, z, m, lean = 0, turn = 0) => { if (!BOARD_MODEL) return; const b = BOARD_MODEL.clone(true), g = new THREE.Group(), q = new THREE.Group(); b.traverse((o) => { if (o.isMesh) o.material = m; }); b.position.y = -.03; q.add(b); q.rotation.x = -Math.PI / 2; q.rotation.y = 0; g.add(q); g.position.set(x, y + .775, z); g.rotation.set(-lean, Math.PI + turn, 0); R.add(g); };
  for (let i = 0; i < 7; i++) { const x = -.2 + W / 2 + i * W; if (i === 2 || i === 3) { box(W, H, .04, dark, x, Y + H / 2, Z - D / 2); box(.03, H, D, steel, x - W / 2, Y + H / 2, Z); if (i === 3) box(.03, H, D, steel, x + W / 2, Y + H / 2, Z); box(W, .04, D, steel, x, Y + H, Z); box(W, .03, D, steel, x, Y + 1.78, Z); continue; } box(W - .012, H, D, [steel, steel, steel, steel, door, steel], x, Y + H / 2, Z); }
  box(W * 7, .06, .62, wood, -.2 + W * 3.5, Y - .03, Z + .04); for (let i = 0; i <= 7; i++) box(.05, Y - .06, .5, steel, -.2 + i * W, (Y - .06) / 2, Z); box(W * 7, .06, D, steel, -.2 + W * 3.5, Y + H + .03, Z);
  const art = (id) => new THREE.MeshStandardMaterial({ map: artTex(id), vertexColors: true, side: THREE.DoubleSide, roughness: .6 }); stand(-.2 + W * 2.5, Y, Z + .06, art('classic'), .04); stand(-.2 + W * 3.5, Y, Z + .06, art('glacier'), .04); stand(-.98, .02, -3.12, art('wave'), .12, .1);
  // bench under the window
  box(2.1, .07, .42, wood, -2.45, .5, -2.55); for (const x of [-3.35, -1.55]) { box(.08, .47, .36, steel, x, .235, -2.55); } box(1.8, .05, .05, steel, -2.45, .2, -2.55); heap(-2.8, .535, -2.55, .5, .035, .17); heap(-1.9, .535, -2.58, .3, .025, .13);
  // warm strip lights
  const glow = new THREE.MeshBasicMaterial({ color: '#ffdca8' }); for (const [w, x] of [[2.2, .95], [2.2, 3.4]]) box(w, .035, .05, glow, x, 2.9, -3.42).castShadow = false; for (const [x, z] of [[-1.05, -.6], [1.05, -.6], [-1.05, -2.2], [1.05, -2.2]]) { const m = new THREE.Mesh(new THREE.CircleGeometry(.09, 20), glow); m.rotation.x = Math.PI / 2; m.position.set(x, 3.34, z); R.add(m); }
  // the turntable
  const top = mat({ metalness: .55, roughness: .5, map: tex(1024, 1024, (x) => { x.fillStyle = '#77818d'; x.fillRect(0, 0, 1024, 1024); speck(x, 1024, 1024, 16000, .22, ['#aab4c0', '#4a535e', '#8f9aa7']); x.translate(512, 512); for (let i = 0; i < 260; i++) { x.strokeStyle = rnd() < .5 ? 'rgba(210,220,232,.09)' : 'rgba(30,38,48,.12)'; x.lineWidth = 1 + rnd() * 2; const a = rnd() * 6.3; x.beginPath(); x.arc(0, 0, rnd() * 500, a, a + .4 + rnd() * 2); x.stroke(); } x.strokeStyle = 'rgba(28,36,46,.75)'; x.lineWidth = 7; x.beginPath(); x.arc(0, 0, 440, 0, 7); x.stroke(); }) });
  const rim = mat({ color: '#98a4b2', metalness: .8, roughness: .32 }), prof = [[1.24, .2], [1.27, .215], [1.37, .215], [1.43, .19], [1.46, .13], [1.46, .05], [1.5, .03], [1.5, 0]].map(([a, b]) => new THREE.Vector2(a, b)), ring = new THREE.Mesh(new THREE.LatheGeometry(prof, 72), rim); rim.side = THREE.DoubleSide; ring.castShadow = ring.receiveShadow = true; R.add(ring);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.26, 72), top); disc.rotation.x = -Math.PI / 2; disc.position.y = .2; disc.receiveShadow = true; R.add(disc);
  // snow blown in round it, thinning out over the floor, and a dusting on the steel
  const wob = (a, s) => .5 + .5 * (Math.sin(a * 3 + s) * .5 + Math.sin(a * 7 + s * 2.3) * .3 + Math.sin(a * 13 + s * 5) * .2), drift = (r0, r1, y, hgt, seed, a0 = 0, a1 = 6.28319) => { const n = 110, m = 16, P = [], C4 = [], U = [], I = []; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const t = j / m, a = a0 + (a1 - a0) * i / n, r = r0 + (r1 - r0) * t, q = wob(a, seed), e = 1 - smooth01(.25 + q * .35, .5 + q * .5, t), f = a1 - a0 > 6 ? 1 : smooth01(0, .12, i / n) * smooth01(0, .12, 1 - i / n), px = Math.sin(a) * r, pz = Math.cos(a) * r; P.push(px, y + hgt * e * f * (.45 + .55 * wob(a * 2.1 + t * 4, seed + 3)) * (r0 < 1 ? smooth01(0, .25, t) : 1), pz); C4.push(1, 1, 1, e * f * (r0 < 1 ? smooth01(0, .2, t) : 1)); U.push(px / 2.4, pz / 2.4); if (j < m && i < n) { const k = j * (n + 1) + i; I.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C4, 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); const d = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, map: GROUND_MAT.map, normalMap: GROUND_MAT.normalMap, roughness: .95 })); d.receiveShadow = true; R.add(d); };
  drift(1.47, 3.1, .012, .15, 1.7); drift(.75, 1.25, .203, .02, 4.1, .35, 1.35); drift(.8, 1.25, .203, .022, 2.2, -1.5, -.55);
  T.warm = new THREE.PointLight('#ffcf9a', 0, 9, 1.4); T.warm.position.set(1.8, 2.7, -1.6); T.cold = new THREE.PointLight('#9cc8ff', 0, 8, 1.4); T.cold.position.set(-2.2, 1.9, -2.2); T.sc.add(T.warm, T.cold);
  // the close-up in the round frame: a second camera, shown on a disc laid over the picture
  T.rt = new THREE.WebGLRenderTarget(PHONE ? 384 : 640, PHONE ? 384 : 640, { type: THREE.HalfFloatType, samples: 4 }); T.pcam = new THREE.PerspectiveCamera(24, 1, .1, 20); T.hud = new THREE.Scene(); T.hcam = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
  T.disc = new THREE.Group(); T.disc.add(new THREE.Mesh(new THREE.CircleGeometry(1.045, 72), new THREE.MeshBasicMaterial({ color: '#a9d4ff', toneMapped: false, depthTest: false })), new THREE.Mesh(new THREE.CircleGeometry(1, 72), new THREE.MeshBasicMaterial({ map: T.rt.texture, depthTest: false }))); T.disc.children[1].renderOrder = 1; T.hud.add(T.disc); T.navy = new THREE.Color('#17406f');
}
// standing at ease on the board, chest and face to the front
function applyStand(t, k) {
  Object.assign(pose, { sit: 0, crouch: 0, tuck: 0, drift: 0, lean: 0 }); applyPose(0); const br = Math.sin(t * 1.7) * k, lk = Math.sin(t * .45) * .16 * k;
  setBone('spine_01', X, .02); setBone('spine_02', X, -.02 + br * .006); setBone('spine_03', X, -.03 + br * .012, Y, lk * .3); setBone('neck', X, .03, Y, lk * .5); setBone('head', X, .02, Y, lk);
  for (const [s, g] of [['l', 1], ['r', -1]]) { setBone('upperarm_' + s, X, .04 + br * .01, Z, -g * (.36 + br * .012)); setBone('lowerarm_' + s, X, -.34, Z, -g * .06); }
  SK.model.updateMatrixWorld(true);
}
const SUIT_SAY = { o_dino_sand: 'Sun baked scales, far from home and faster for it.', o_dino_lava: 'Straight out of the volcano. The snow steams where it lands.', o_dino_night: 'You hear the board first. The teeth come after.', o_dino_gold: 'The king of the mountain, in solid gold scales.', o_dino: 'Scales, spikes and a tail that swings through every turn. The mountain just got older.', o_dino_ice: 'A cold blooded racer from the last ice age. Only the battle pass has it.', o_race: 'Classic racing suit worn by the team. Built for speed and downhill precision.', o_black: 'All black, no logos. For riders who let the clock do the talking.', o_navy: 'Deep navy with bright side panels. Quiet, sharp and quick.', o_arctic: 'White as fresh powder with ice blue panels.', o_red: 'Mountain rescue red. Nobody will miss you on the hill.', o_hivis: 'Bright orange that cuts through any snowstorm.', o_forest: 'Pine green for runs between the trees.', o_royal: 'Royal purple for riders at the top of the board.', o_night: 'Midnight purple with moonlight panels.', o_lava: 'Black rock and glowing ember.', o_frost: 'Frozen blue with white frost panels.', o_candy: 'Pink and mint. Sweet to look at, hard to catch.' };
// name, tier and gear buttons written over the room
function lockerInfo(look) {
  const c = gearCat || 'outfit', it = shopItem(c, shopPick && shopCat === c ? shopPick : look[c]), eq = equipped()[c] === it.id;
  const A = [['outfit', 'SUIT', '<path d="M12 5l4 3 4-3 7 4-2 6-3-1v5l1 8h-5l-2-7-2 7H9l1-8v-5l-3 1-2-6z"/><path d="M16 8v8"/>'], ['goggle', 'GOGGLES', '<path d="M5 17C5 8 10 5 16 5s11 4 11 12v4l-3 5h-4"/><path d="M8 14h17v5q-4 3-6 0h-4q-3 3-7 0z"/>'], ['board', 'BOARD', '<rect x="12" y="1" width="8" height="30" rx="4" transform="rotate(38 16 16)"/><path d="M10 14l7 5M15 9l7 5"/>']];
  return `<div class="lkinfo"><span class="k">${it.price === 0 && c === 'outfit' && it.orig ? 'DEFAULT SKIN' : CAT_NAME[c].toUpperCase()}</span><h2>${it.name}</h2><span class="tags"><i class="on">${it.pack ? 'PACK' : it.flag ? 'FLAG' : RARITY(it.price)[0]}</i><i>${eq ? 'EQUIPPED' : 'TRYING ON'}</i></span><span class="sa">SKIN ATTRIBUTES:</span><div class="attr">${A.map(([k, n, p]) => `<button data-attr="${k}" class="${k === c ? 'on' : ''}" aria-pressed="${k === c}"><svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">${p}</svg><span>${n}</span></button>`).join('')}</div>${c === 'outfit' ? `<p>${SUIT_SAY[it.id] || ''}</p>` : ''}</div>`;
}
function loadStage() {
  return STAGE.loading ||= (async () => {
    const [pj, dj, nb, env] = [null, null, null, await import('three/addons/environments/RoomEnvironment.js')];
    const T = STAGE, r = T.r = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    r.setPixelRatio(Math.min(2.5, (PHONE ? 1.25 : 1.5) * Math.min(devicePixelRatio, 1.25) * (PR > PR_BASE ? 1.4 : 1))); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.95;
    r.shadowMap.enabled = !PHONE; r.shadowMap.type = THREE.PCFSoftShadowMap;
    const sc = T.sc = new THREE.Scene(), pm = new THREE.PMREMGenerator(r); sc.environment = pm.fromScene(new env.RoomEnvironment(), 0.04).texture; pm.dispose();
    T.cam = new THREE.PerspectiveCamera(30, 1.4, 0.1, 60);
    const key = new THREE.DirectionalLight('#fff4e2', 1.5); key.position.set(-2.5, 5, 4); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0005; key.shadow.normalBias = 0.02;
    { const f = new THREE.DirectionalLight('#dfeaff', 1.1); f.position.set(2.5, 1.6, 5); sc.add(f); }
    Object.assign(key.shadow.camera, { left: -3.5, right: 3.5, top: 3.5, bottom: -3.5, near: 0.5, far: 14 }); sc.add(key);
    // two spotlights from behind in the rarity colour, with visible beams
    T.tint = []; T.beams = [];
    for (const s of [-1, 1]) {
      const l = new THREE.SpotLight('#fff', 42, 12, 0.5, 0.7, 1.6); l.position.set(s * 2.7, 4.6, -2.2); l.target.position.set(0, 0.8, 0); sc.add(l, l.target); (T.spots ||= []).push(l); T.tint.push(l.color);
      const g = new THREE.CylinderGeometry(0.06, 1.15, 5.2, 28, 1, true); g.translate(0, -2.6, 0);
      const col = new Float32Array(g.attributes.position.count * 4); for (let i = 0; i < col.length / 4; i++) col.set([1, 1, 1, g.attributes.position.getY(i) > -1 ? 0.3 : 0], i * 4); g.setAttribute('color', new THREE.BufferAttribute(col, 4));
      const b = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); b.position.copy(l.position);
      b.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), l.target.position.clone().sub(l.position).normalize()); sc.add(b); T.beams.push(b); T.tint.push(b.material.color);
    }
    // snowy ground that melts into the panel
    const fg = new THREE.RingGeometry(0.001, 6, 56, 12); fg.rotateX(-Math.PI / 2);
    { const p = fg.attributes.position, c = new Float32Array(p.count * 4); for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z); c.set([1, 1, 1, 1 - THREE.MathUtils.smoothstep(d, 2.4, 5.8)], i * 4); fg.attributes.uv.setXY(i, x / 3, z / 3); } fg.setAttribute('color', new THREE.BufferAttribute(c, 4)); }
    const floor = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, map: GROUND_MAT.map, normalMap: GROUND_MAT.normalMap, roughness: .95 })); floor.receiveShadow = true; T.floor = floor; sc.add(floor);
    // podium, in the game's colours
    const pod = T.pod = new THREE.Group();
    for (const [n, x, h, c] of [[1, 0, .6004, '#1d5fd1'], [2, .88, .3, '#5aa8ff'], [3, -.88, .2, '#9cc4f5']]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(.87, h, .84), new THREE.MeshStandardMaterial({ color: c, roughness: .45 })), t = new THREE.Mesh(new THREE.BoxGeometry(.89, .03, .86), new THREE.MeshStandardMaterial({ color: '#f4f8ff', roughness: .45 }));
      b.position.set(x, h / 2 - .01, 0); t.position.set(x, h - .015, 0); b.castShadow = b.receiveShadow = t.receiveShadow = true; pod.add(b, t);
      const cv = document.createElement('canvas'); cv.width = cv.height = 128; const q = cv.getContext('2d'); q.fillStyle = '#fff'; q.font = '110px Anton, Impact, sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(n, 64, 70);
      const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; const z = Math.min(.42, h * .8), m = new THREE.Mesh(new THREE.PlaneGeometry(z, z), new THREE.MeshStandardMaterial({ map: tx, transparent: true, roughness: .5 })); m.position.set(x, h / 2 - .01, .425); pod.add(m);
    }
    pod.scale.setScalar(1.15); sc.add(pod);
    const drift = new THREE.MeshStandardMaterial({ color: '#f3f8ff', roughness: 1 }), ball = new THREE.SphereGeometry(1, 20, 12);
    for (const [x, z, s, h] of [[-1.75, 0.15, .55, .16], [1.7, 0.1, .5, .13], [0.75, 0.62, .5, .09], [-0.8, 0.62, .45, .07], [0, -0.9, 1.6, .3]]) { const m = new THREE.Mesh(ball, drift); m.scale.set(s, h, s * .7); m.position.set(x / 1.15, 0, z / 1.15); m.receiveShadow = true; pod.add(m); }
    // the selected board standing up beside him
    if (BOARD_MODEL) {
      const b = BOARD_MODEL.clone(true), c = new THREE.Box3().setFromObject(b).getCenter(new THREE.Vector3()), tilt = new THREE.Group(); b.position.sub(c); tilt.add(b); tilt.rotation.x = -Math.PI / 2;
      T.show = new THREE.Group(); T.show.add(tilt); T.show.position.set(1.02, 0.30 * 1.15 + 0.77, -0.24); sc.add(T.show);
    }
    // the crate in the crates room: planks and a white band, in the colours of the chosen tier
    { const g = T.crate = new THREE.Group(), box = new THREE.BoxGeometry(2.1, 1.5, 1.5), c = document.createElement('canvas'); c.width = 512; c.height = 366; T.crateTex = new THREE.CanvasTexture(c); T.crateTex.colorSpace = THREE.SRGBColorSpace; T.crateTex.anisotropy = 16;
      const b = new THREE.Mesh(box, new THREE.MeshStandardMaterial({ map: T.crateTex, roughness: .6 })), lid = new THREE.Mesh(new THREE.BoxGeometry(2.2, .16, 1.6), T.crateLid = new THREE.MeshStandardMaterial({ roughness: .5 })); b.position.y = .75; lid.position.y = 1.54; b.castShadow = lid.castShadow = b.receiveShadow = true; g.add(b, lid); g.position.set(0, 0, -.5); sc.add(g); }
    buildRoom(T);
    // falling snow
    { const n = PHONE ? 90 : 170, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) p.set([(Math.random() - .5) * 7, Math.random() * 4.5, (Math.random() - .5) * 5], i * 3); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); T.snow = new THREE.Points(g, new THREE.PointsMaterial({ size: .045, map: spray.mesh.material.map, color: '#fff', transparent: true, opacity: .85, depthWrite: false })); T.snow.frustumCulled = false; sc.add(T.snow); }
    // drift demo: its own smoke and carved line
    { const n = T.smN = 110; T.sm = new THREE.InstancedMesh(smoke.m.geometry, smoke.m.material, n); T.sm.frustumCulled = false; const z = new THREE.Matrix4().makeScale(0, 0, 0), w = new THREE.Color('#fff'); for (let i = 0; i < n; i++) { T.sm.setMatrixAt(i, z); T.sm.setColorAt(i, w); } T.smP = Array.from({ length: n }, () => ({ life: 0, max: 1, s: 0, r: 0, p: new THREE.Vector3(), v: new THREE.Vector3() })); T.smI = 0; sc.add(T.sm); }
    { const n = T.trN = 110, g = new THREE.BufferGeometry(), idx = [], c = new Float32Array(n * 8); for (let i = 0; i < n; i++) { const a = Math.min(1, (1 - i / (n - 1)) * 2.2); c.set([1, 1, 1, a, 1, 1, 1, a], i * 8); if (i < n - 1) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); }
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 4)); g.setIndex(idx);
      T.tr = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide })); T.tr.frustumCulled = false; sc.add(T.tr); }
    const el = r.domElement; el.className = 'live'; el.setAttribute('role', 'img'); el.setAttribute('aria-label', 'Your rider wearing the selected item. Drag to turn.');
    let px = null; el.addEventListener('pointerdown', (e) => { px = e.clientX; el.setPointerCapture(e.pointerId); }); el.addEventListener('pointermove', (e) => { if (px == null) return; T.yaw += (e.clientX - px) * 0.011; px = e.clientX; T.idle = 0; });
    for (const ev of ['pointerup', 'pointercancel']) el.addEventListener(ev, () => { px = null; });
    T.ready = true;
  })().catch((e) => { console.warn('shop stage', e); STAGE.failed = true; if (!$('shop').classList.contains('hidden')) buildShop(); });
}
function stageEnter() {
  const T = STAGE; T.on = true; T.saved = { ...pose, vis: SK.root.visible }; T.yaw = T.spin = 0; T.idle = 9; T.mode = null;
  T.sc.add(SK.root); SK.root.visible = true;
}
function stageLeave() {
  const T = STAGE, { vis, ...p } = T.saved; T.on = false; Object.assign(pose, p);
  for (const n in SK.bones) if (SK.rest[n]) SK.bones[n].quaternion.copy(SK.rest[n].local);
  scene.add(SK.root);
  SK.root.visible = vis; SK.root.rotation.set(0, 0, 0); SK.root.position.set(S.x, S.y, S.z); SK.body.rotation.set(0, 0, 0); SK.board.visible = true; applyLook();
}
// finish celebration: a little dance made from the same bones the ride uses
function applyDance(t) {
  const b = t * 7.4, s = Math.sin(b / 2), h = Math.abs(Math.sin(b / 2));
  Object.assign(pose, { sit: 0, crouch: .1 + .5 * h, tuck: 0, drift: 0, lean: 0 }); applyPose(0);
  setBone('spine_01', Z, .1 * s); setBone('spine_02', Z, .08 * s, Y, .25 * s); setBone('spine_03', Z, .06 * s, Y, .25 * s); setBone('head', X, .12 * h, Y, .5);
  const up = Math.sin(b / 8) > 0;
  for (const [n, k] of [['l', 1], ['r', -1]]) { const w = up ? 1 : (k * s > 0 ? 1 : 0); setBone('upperarm_' + n, Z, k * (w * 1.45 + .15), X, -.3); setBone('lowerarm_' + n, Z, k * (.35 + .5 * h), X, -.5 * (1 - w)); }
}
function paintCrate(i) {
  const [a, b, w] = CRATE_COLS[i], x = STAGE.crateTex.image.getContext('2d'); x.fillStyle = a; x.fillRect(0, 0, 512, 366); x.fillStyle = b; for (let k = 1; k < 6; k++) x.fillRect(0, k * 61 - 3, 512, 6);
  x.fillStyle = w; x.fillRect(0, 118, 512, 130); x.fillStyle = b; x.fillRect(0, 0, 26, 366); x.fillRect(486, 0, 26, 366); x.fillStyle = '#0a1628'; x.textAlign = 'center'; x.font = 'italic 900 78px Archivo, Impact, sans-serif'; x.fillText('SKIRUN', 256, 186); x.font = 'italic 800 42px Archivo, Impact, sans-serif'; x.fillStyle = a === '#38bdf8' ? b : a; x.fillText(CRATES[i].name, 256, 232);
  STAGE.crateTex.needsUpdate = true; STAGE.crateLid.color.set(w);
}
function stageFrame(dt) {
  const T = STAGE, el = T.r.domElement, box = el.parentElement; if (!box) return;
  const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
  if (T.w !== w || T.h !== h) { T.w = w; T.h = h; T.r.setSize(w, h, false); T.cam.aspect = w / h; T.cam.updateProjectionMatrix(); }
  const mode = stageMode(), k = CALM ? 0 : 1;
  if (mode !== T.mode) { // new tab: set the stage
    T.mode = mode; T.t = 0; T.a = 0.6; T.yaw = T.spin = 0; SK.rider.position.set(0, 0, 0);
    const room = T.inRoom = mode === 'locker' || mode === 'lface'; T.room.visible = room; T.floor.visible = !room; T.beams.forEach((b) => { b.visible = !room; }); T.spots.forEach((l) => { l.intensity = room ? 0 : 42; }); T.warm.intensity = room ? 9 : 0; T.cold.intensity = room ? 7 : 0;
    T.pod.visible = !room && mode !== 'drift' && mode !== 'crate'; T.crate.visible = mode === 'crate'; T.sm.visible = T.tr.visible = mode === 'drift'; if (T.show) T.show.visible = mode !== 'drift' && mode !== 'face' && mode !== 'crate' && !room;
    SK.board.visible = mode !== 'dance' || !!SK.fallback; SK.root.visible = mode !== 'crate'; for (const q of T.smP) q.life = 0; T.trInit = false;
  }
  T.t += dt; T.idle += dt; if (T.idle > 1.2) T.spin += dt * 0.55 * k;
  const c = getComputedStyle($('shopSpot')).getPropertyValue('--sr').trim(); if (c !== T.tc) { T.tc = c; for (const q of T.tint) q.set(c || '#fff'); }
  if (mode === 'crate' && T.crateI !== crateSel) paintCrate(T.crateI = crateSel);
  let cx = 0, cy = 1.95, cz = 6.1, ty = 1.32, tx = 0;
  SK.body.position.set(0, 0, 0);
  if (mode === 'drift') {
    // he keeps sliding round a small circle, nose turned in, throwing snow and carving a line
    const R = 1.45, om = (CALM ? 0.5 : 1.55); T.a += om * dt; const a = T.a, x = R * Math.cos(a), z = R * Math.sin(a), th = -a - 0.62;
    SK.root.position.set(x, 0, z); SK.root.rotation.set(0, th, 0); SK.body.rotation.set(0, 0, 0.3 + Math.sin(T.t * 5) * 0.02);
    Object.assign(pose, { sit: 0, crouch: 0.85, tuck: 0.1, drift: 0.5, lean: 0 }); applyPose(dt);
    const fx = Math.sin(th), fz = Math.cos(th), p = T.tr.geometry.attributes.position, A = p.array, ox = Math.cos(a) * 0.13, oz = Math.sin(a) * 0.13, v = [x - ox, 0.02, z - oz, x + ox, 0.02, z + oz];
    if (!T.trInit) { T.trInit = true; for (let i = 0; i < T.trN; i++) A.set(v, i * 6); T.trA = a; }
    if (a - T.trA > 0.045) { T.trA = a; A.copyWithin(6, 0, A.length - 6); } A.set(v, 0); p.needsUpdate = true;
    T.tr.material.color.copy(trail.mesh.material.color); T.tr.material.opacity = Math.min(1, trail.mesh.material.opacity * (shopCat === 'trail' ? 1.4 : 1));
    T.puffT -= dt; if (T.puffT <= 0) {
      const big = shopCat === 'smoke'; T.puffT = big ? 0.035 : 0.13; const q = T.smP[T.smI], i = T.smI; T.smI = (T.smI + 1) % T.smN;
      q.p.set(x - fx * 0.6 + Math.cos(a) * 0.2, 0.08, z - fz * 0.6 + Math.sin(a) * 0.2); q.v.set(Math.cos(a) * 0.9 + (Math.random() - .5) * .6, 0.5 + Math.random() * .5, Math.sin(a) * 0.9 + (Math.random() - .5) * .6);
      q.life = q.max = (big ? 1.1 : 0.6) + Math.random() * 0.4; q.s = (big ? 0.25 : 0.12) * (0.7 + Math.random() * .6); q.r = Math.random() * 6;
      T.sm.setColorAt(i, smokeRainbow ? _rb.setHSL(Math.random(), 0.85, 0.72) : SMOKE_COLS[Math.random() * 3 | 0]); T.sm.instanceColor.needsUpdate = true;
    }
    T.smP.forEach((q, i) => { if (q.life > 0) { q.life -= dt; q.v.multiplyScalar(1 - 1.3 * dt); q.p.addScaledVector(q.v, dt); q.r += dt * .8; } const f = 1 - Math.max(0, q.life) / q.max, s = q.life > 0 ? q.s * (f < .25 ? .4 + f * 2.4 : 1 + (f - .25) * .5) * (f > .6 ? 1 - (f - .6) / .4 : 1) : 0; _sq.setFromEuler(_se.set(q.r, q.r * .7, 0)); _sm.compose(q.p, _sq, _ss.set(s, s * .85, s)); T.sm.setMatrixAt(i, _sm); }); T.sm.instanceMatrix.needsUpdate = true;
    const hi = shopCat === 'trail', d = 6.9, el2 = hi ? 0.62 : 0.3; cx = Math.sin(-T.yaw) * d * Math.cos(el2); cz = Math.cos(T.yaw) * d * Math.cos(el2); cy = 0.6 + d * Math.sin(el2); ty = hi ? 0.45 : 0.75;
  } else if (T.inRoom) {
    const wide = T.cam.aspect > 1.25; SK.root.position.set(0, .2, .1); SK.root.rotation.set(0, Math.PI / 2 - .3 + T.yaw + Math.sin(T.t * .4 * k) * .06, 0); SK.body.rotation.set(0, 0, 0); applyStand(T.t, k); SK.bones.head.getWorldPosition(vA);
    if (T.show) { T.show.visible = shopCat === 'board'; T.show.position.set(.98, .99, .1); }
    if (mode === 'lface') { tx = cx = vA.x - .16; ty = vA.y - .02; cy = ty + .06; cz = 2.9; } else { tx = wide ? -.42 : -.17; cx = tx - .1; ty = 1.12; cy = 1.5; cz = 5.7; }
  } else {
    if (T.show) T.show.position.set(1.02, 0.30 * 1.15 + 0.77, -0.24);
    SK.root.position.set(0, 0.6004 * 1.15, 0); SK.body.rotation.set(0, 0, 0);
    if (mode === 'crate') { T.shake = Math.max(0, (T.shake || 0) - dt * 1.4); T.crate.rotation.set(0, .42 + T.yaw * .4, Math.sin(T.t * 46) * .05 * T.shake * k); T.crate.position.y = Math.abs(Math.sin(T.t * 23)) * .12 * T.shake * k;
      SK.root.visible = false; cy = 1.5; cz = 6; ty = 1.02; }
    else if (mode === 'face') { SK.root.rotation.set(0, 0.75 + T.yaw + Math.sin(T.t * 0.7 * k) * 0.35, 0); Object.assign(pose, { sit: 0, crouch: 0.1 + Math.sin(T.t * 1.8) * 0.03 * k, tuck: 0, drift: 0, lean: 0 }); applyPose(dt); SK.bones.head.getWorldPosition(vA); cx = tx = vA.x; ty = vA.y + 0.09; cy = ty + 0.1; cz = 2.15; }
    else if (mode === 'dance' && !SK.fallback) { SK.root.rotation.set(0, T.yaw + Math.sin(T.spin * 0.8) * 0.45, 0); applyDance(T.t * k); }
    else { SK.root.rotation.set(0, 0.9 + T.yaw + T.spin, 0); Object.assign(pose, { sit: 0, crouch: 0.12 + Math.sin(T.t * 1.8) * 0.05 * k, tuck: 0, drift: 0, lean: 0 }); applyPose(dt); }
    if (T.show) T.show.rotation.y = Math.PI + Math.sin(T.t * 0.9 * k) * 0.55 + (mode === 'board' ? T.yaw : 0);
  }
  // narrow panels step back so nothing is cut off
  if (T.inRoom && T.show) T.show.rotation.y = Math.PI + .25 + Math.sin(T.t * 0.9 * k) * 0.3;
  const back = T.inRoom ? Math.max(1, .86 / T.cam.aspect) : Math.max(1, 1.28 / T.cam.aspect); T.cam.position.set(tx + (cx - tx) * back, ty + (cy - ty) * back, cz * back); T.cam.lookAt(tx, ty, 0);
  const sp = T.snow.geometry.attributes.position; for (let i = 0; i < sp.count; i++) { let y = sp.getY(i) - dt * 0.55; if (y < 0) y += 4.5; sp.setXYZ(i, sp.getX(i) + Math.sin(T.t + i) * dt * 0.1, y, sp.getZ(i)); } sp.needsUpdate = true;
  T.beams.forEach((b, i) => { b.material.opacity = 0.75 + Math.sin(T.t * 1.3 + i * 2) * 0.2 * k; });
  const face = mode === 'locker' && shopCat !== 'board';
  if (face) { // the round close-up
    const d = Math.min(w * (w < 520 ? .25 : .27), h * .3, 210) / 2; T.disc.scale.set(d, d, 1); T.disc.position.set(w - d - 16, h - d - (w < 520 ? 62 : 74), 0); T.hcam.right = w; T.hcam.top = h; T.hcam.updateProjectionMatrix();
    const sh = T.show && T.show.visible; T.pcam.position.set(vA.x - .5, vA.y + .06, vA.z + 1.75); T.pcam.lookAt(vA.x, vA.y - .03, vA.z); T.room.visible = T.snow.visible = false; if (T.show) T.show.visible = false; T.sc.background = T.navy; T.r.setRenderTarget(T.rt); T.r.render(T.sc, T.pcam); T.r.setRenderTarget(null); T.sc.background = null; T.room.visible = T.snow.visible = true; if (T.show) T.show.visible = sh;
  }
  T.r.render(T.sc, T.cam);
  if (face) { T.r.autoClear = false; T.r.render(T.hud, T.hcam); T.r.autoClear = true; }
}
// called from the main loop; true while the shop owns the frame (the mountain behind the glass holds still and costs nothing)
function shopStage(dt) {
  const T = STAGE, open = S.mode === 'menu' && !$('shop').classList.contains('hidden');
  if (open && !T.ready && !T.failed) loadStage();
  if (open && T.ready && !T.on) { stageEnter(); buildSpot(); T.first = true; }
  if (!open && T.on) stageLeave();
  if (!T.on) return false;
  stageFrame(dt);
  if (T.first) { T.first = false; return false; } // one last frame of the mountain
  return true;
}
addEventListener('resize', () => { if (STAGE.on) STAGE.first = true; });

// ---- profile screen: rank, progress, career stats
function buildProfile() {
  const cr = career(), r = rankOf(cr.pts), st = store.get('streak', { n: 0 }), own = owned();
  $('pfLv').textContent = r.i + 1; $('pfRank').textContent = r.name;
  const prog = r.next ? (cr.pts - r.at) / (r.next[0] - r.at) : 1;
  $('pfBar').style.width = (clamp(prog, 0, 1) * 100).toFixed(1) + '%';
  $('pfNext').textContent = r.next ? `${(cr.pts - r.at).toLocaleString('en-US')} / ${(r.next[0] - r.at).toLocaleString('en-US')} drift points to ${r.next[1]}` : 'Top rank reached';
  const stat = (v, l) => `<div class="stat"><b class="ant">${v}</b><span>${l}</span></div>`;
  $('pfStats').innerHTML = stat(cr.pts.toLocaleString('en-US'), 'Total drift') + stat(cr.runs, 'Runs finished') + stat(cr.bestPts.toLocaleString('en-US'), 'Best run drift')
    + stat(cr.earned.toLocaleString('en-US'), 'Coins earned') + stat(st.n || 0, 'Day streak') + stat(own.size, 'Items owned');
  $('pfRanks').innerHTML = RANKS.map(([p, n], i) => `<tr class="${i === r.i ? 'cur' : i < r.i ? 'done' : ''}"><td class="ant" style="width:34px;font-size:20px">${i + 1}</td><td class="ant" style="font-size:20px">${n}</td><td class="t">${p.toLocaleString('en-US')}</td></tr>`).join('');
}
$('profileBtn').onclick = () => { audio.init(); buildProfile(); showScreen('profile'); };
$('chipRank').onclick = () => $('profileBtn').click();
$('homeBtn').onclick = () => { if ($('menu').classList.contains('hidden')) openMenu(); };
const goShop = (v) => { audio.init(); showScreen('shop'); openView(v); };
$('mUp').onclick = () => goShop('up'); $('mPass').onclick = () => goShop('pass'); $('gemChip').onclick = () => goShop('crates'); for (const e of ['resEarn', 'vsEarn']) $(e).onclick = (ev) => { if (ev.target.closest('[data-pass]')) { openMenu(); goShop('pass'); } };
$('mCrates').onclick = () => goShop('crates'); $('mLocker').onclick = () => goShop('gear'); $('mPack').onclick = () => goShop('week'); $('mShop').onclick = () => $('shopBtn').click(); $('mProfile').onclick = () => $('profileBtn').click();
$('coinChip').onclick = () => { audio.init(); showScreen('shop'); openView('coins'); };
$('menuBtnHud').onclick = () => (S.mode === 'run' || S.mode === 'countdown' ? pauseGame() : openMenu());

// ---- pause menu: freezes the run; resume, restart, quit, sound and settings, today's leaderboard
const CAM_NAMES = ['CHASE', 'CLOSE', 'HIGH'];
function pauseLabels() {
  $('pSound').querySelector('b').textContent = audio.on ? 'ON' : 'OFF';
  $('pMusic').querySelector('b').textContent = audio.musicOn ? 'ON' : 'OFF';
  $('pCam').querySelector('b').textContent = CAM_NAMES[S.cam];
  $('pGhost').querySelector('b').textContent = ghostOn ? 'ON' : 'OFF';
}
function pTab(id) {
  document.querySelectorAll('#pause .ptab').forEach((t) => t.classList.toggle('on', t.dataset.t === id));
  document.querySelectorAll('#pause .ppane').forEach((p) => p.classList.toggle('hidden', p.id !== id));
}
function pauseGame() {
  if (VS.on) { if (!document.hidden && (S.mode === 'run' || S.mode === 'countdown')) $('vsLeaveBox').classList.toggle('hidden'); return; } // an online race cannot stop
  if (S.paused || !(S.mode === 'run' || S.mode === 'countdown')) return;
  S.paused = true; for (const k in keys) keys[k] = false;
  touchL = touchR = touchB = touchK = touchG = false; document.querySelectorAll('.tpad.on').forEach((e) => e.classList.remove('on'));
  buildMenu(); $('pLb').innerHTML = $('lbBody').innerHTML; pauseLabels(); pTab('pm');
  audio.set(0, 0, false); audio.musicLevel(true);
  $('pause').classList.remove('hidden'); $('hud').classList.add('hidden'); document.body.classList.add('paused');
}
function closePause() { S.paused = false; audio.musicLevel(false); $('pause').classList.add('hidden'); document.body.classList.remove('paused'); }
function resumeGame() { if (!S.paused) return; closePause(); $('hud').classList.remove('hidden'); last = performance.now(); }
$('pResume').onclick = resumeGame; $('pClose').onclick = resumeGame;
$('pRestart').onclick = () => { closePause(); restart(); };
$('pQuit').onclick = () => { closePause(); openMenu(); };
$('pSound').onclick = () => { audio.init(); audio.toggle(); pauseLabels(); };
$('pMusic').onclick = () => { audio.init(); audio.toggleMusic(); pauseLabels(); };
$('pCam').onclick = () => { S.cam = (S.cam + 1) % 3; pauseLabels(); };
$('pGhost').onclick = () => { ghostOn = !ghostOn; store.set('ghost', ghostOn); if (ghostOn && C) { const b = getBest(); S.ghost = b && b.rec; } pauseLabels(); };
document.querySelectorAll('#pause .ptab').forEach((t) => t.onclick = () => pTab(t.dataset.t));
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });

function restart() {
  if (!C || VS.on) return;
  showScreen(null); $('hud').classList.remove('hidden');
  fade(() => { resetRun(); S.mode = 'countdown'; S.countT = 3.2; camera.position.set(S.x, S.y + 4, S.z - 8); });
}

const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'KeyB', 'KeyA'];
let kIdx = 0;
addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  kIdx = e.code === KONAMI[kIdx] ? kIdx + 1 : (e.code === KONAMI[0] ? 1 : 0);
  if (kIdx === KONAMI.length) { kIdx = 0; S.golden = !S.golden; store.set('golden', S.golden); applyLook(); toast(S.golden ? 'Golden board unlocked' : 'Normal board', 'gold'); if (S.mode === 'menu') buildMenu(); }
  if (e.repeat) return;
  if (S.paused) { if (e.code === 'Escape' || e.code === 'Enter') resumeGame(); return; }
  if (S.mode === 'lift' && !S.leaving && (e.code === 'Space' || e.code === 'Enter')) { S.leaving = true; beginCountdown(); }
  if (e.code === 'KeyR' && ['run', 'finish', 'results', 'countdown'].includes(S.mode)) restart();
  if (e.code === 'KeyC') S.cam = (S.cam + 1) % 3;
  if (e.code === 'KeyG') { ghostOn = !ghostOn; store.set('ghost', ghostOn); toast(ghostOn ? 'Ghost on' : 'Ghost off', 'small'); if (ghostOn && C) { const b = getBest(); S.ghost = b && b.rec; } }
  if (e.code === 'KeyM') audio.toggle();
  if (e.code === 'KeyN') { audio.init(); audio.toggleMusic(); }
  if (e.code === 'Escape' && S.mode !== 'loading') { if (S.mode === 'run' || S.mode === 'countdown') pauseGame(); else openMenu(); }
  if (e.code === 'Enter' && S.mode === 'menu' && !$('menu').classList.contains('hidden')) $('playBtn').click();
  if (e.code === 'Enter' && S.mode === 'results') restart();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
// touch
if (matchMedia('(pointer:coarse)').matches) {
  document.body.classList.add('touch');
  $('liftHint').dataset.skip = 'tap to skip';
  const bind = (id, set) => {
    const el = $(id), on = (v) => { set(v); el.classList.toggle('on', v); };
    el.addEventListener('touchstart', (e) => { e.preventDefault(); on(true); }, { passive: false });
    el.addEventListener('touchend', (e) => { e.preventDefault(); on(false); }, { passive: false }); el.addEventListener('touchcancel', () => on(false));
  };
  bind('tl', (v) => touchL = v); bind('tr', (v) => touchR = v); bind('tb', (v) => touchB = v); bind('tk', (v) => touchK = v); bind('tg', (v) => touchG = v);
  addEventListener('touchstart', () => { if (S.mode === 'lift' && !S.leaving) { S.leaving = true; beginCountdown(); } }, { passive: true });
}

// ---------------------------------------------------------------- boot
(async () => {
  showDL();
  await Promise.all([loadAssets(), loadHero().catch((e) => { console.warn('racer', e); return loadSkier(); }), loadBoard(), loadChair(), loadSfx(), loadSky(), loadProps(), loadSnow(), loadCoin()]);
  window.__gameReady = true; applyLook();
  const firstGesture = () => { audio.init(); audio.music(S.mode === 'menu' || S.mode === 'results' ? 'menu' : 'race'); removeEventListener('pointerdown', firstGesture); removeEventListener('keydown', firstGesture); };
  addEventListener('pointerdown', firstGesture); addEventListener('keydown', firstGesture);
  showDL(true); await new Promise((r) => setTimeout(r, 350)); // let him see it reach the end
  $('loading').classList.add('hidden');
  openMenu();
  { const q = new URLSearchParams(location.search).get('vs'); if (q && /^[A-Za-z0-9]{5}$/.test(q)) { try { history.replaceState(null, '', location.pathname); } catch { /* fine without */ } vsOpen(q.toUpperCase()); } else if (q === 'find' || q === 'friend') { try { history.replaceState(null, '', location.pathname); } catch { /* fine without */ } vsOpen(null, q === 'friend'); } } // came from a friend's link
  requestAnimationFrame(frame);
})();
window.claude?.hot?.snapshot?.(() => ({}));
window.claude?.hot?.ready?.(() => {});
window.__crash = crash; window.__shop = { STAGE, stageFrame, SHOP, RANKS, applyLook, payRun, celebrate, career, wallet, equipped, audio, openView, dailyDeals, weekPack, PACKS, priceNow, packClick, shopClick, CRATES, cratePool, openCrate, rollTier, owned };
window.__game = { pickTrack, TRACKS, ALL_TRACKS, makeCourse, genLoop, mulberry, hashStr, stepPhysics, keys, puff, updateSmoke, get chair() { return playerChair; }, get C() { return C; }, renderer, scene, sun, world, camera, applyPose, placeSkier }; window.__S = S; window.__VS = VS; window.__SK = SK; window.__pose = pose;
