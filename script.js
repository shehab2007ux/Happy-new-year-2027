// @ts-check

/**
 * @typedef {{ x: number, y: number }} Point
 * @typedef {{ x: number, y: number, r: number, phase: number, speed: number }} Star
 * @typedef {{ x: number, y: number, lit: boolean }} BuildingWindow
 * @typedef {{ x: number, width: number, height: number, windows: BuildingWindow[] }} Building
 * @typedef {{
 *   x: number, y: number, vx: number, vy: number,
 *   tx: number, ty: number, hasTarget: boolean,
 *   color: string, size: number, alpha: number,
 *   isLastDigit: boolean
 * }} Particle
 * @typedef {{
 *   x: number, y: number, vx: number, vy: number,
 *   life: number, maxLife: number, color: string, size: number
 * }} Spark
 * @typedef {{ x: number, y: number, radius: number, maxRadius: number, alpha: number }} BangFlash
 */

/**
 * Asserts a value is non-null so TypeScript narrows it permanently across all functions.
 * @template T
 * @param {T | null} value
 * @param {string} label
 * @returns {T}
 */
function requireNonNull(value, label) {
  if (value === null) {
    throw new Error(`Missing required ${label}`);
  }
  return value;
}

const canvas = /** @type {HTMLCanvasElement} */ (
  requireNonNull(document.getElementById("scene"), "#scene")
);
const ctx = requireNonNull(canvas.getContext("2d"), "2D canvas context");

const offscreen = document.createElement("canvas");
const offCtx = requireNonNull(
  offscreen.getContext("2d", { willReadFrequently: true }),
  "offscreen 2D context"
);

const hintEl = /** @type {HTMLParagraphElement} */ (
  requireNonNull(document.getElementById("hint"), "#hint")
);
const soundToggleBtn = /** @type {HTMLButtonElement} */ (
  requireNonNull(document.getElementById("sound-toggle"), "#sound-toggle")
);
const announcerEl = /** @type {HTMLDivElement} */ (
  requireNonNull(document.getElementById("announcer"), "#announcer")
);
const shareCardEl = /** @type {HTMLElement} */ (
  requireNonNull(document.getElementById("share-card"), "#share-card")
);
const shareFormEl = /** @type {HTMLFormElement} */ (
  requireNonNull(document.getElementById("share-form"), "#share-form")
);
const toInputEl = /** @type {HTMLInputElement} */ (
  requireNonNull(document.getElementById("to-input"), "#to-input")
);
const fromInputEl = /** @type {HTMLInputElement} */ (
  requireNonNull(document.getElementById("from-input"), "#from-input")
);
const copyBtnEl = /** @type {HTMLButtonElement} */ (
  requireNonNull(document.getElementById("copy-btn"), "#copy-btn")
);
const copyStatusEl = /** @type {HTMLParagraphElement} */ (
  requireNonNull(document.getElementById("copy-status"), "#copy-status")
);

const PALETTE = ["#fff4d6", "#ffd166", "#f4a261", "#ffbe3b", "#ffe8a3"];
const MARIGOLD_PALETTE = ["#ff9f1c", "#ffbf69", "#fff3d1", "#ffd166"];

/** Procedural Web Audio synthesizer (no external audio files required) */
class SoundEngine {
  constructor() {
    /** @type {AudioContext | null} */
    this.ac = null;
    /** @type {boolean} */
    this.enabled = true;
    /** @type {number} */
    this.lastSizzle = 0;
  }

  /** @returns {AudioContext | null} */
  ensureContext() {
    if (!this.enabled) return null;
    if (!this.ac) {
      const win = /** @type {Window & { webkitAudioContext?: typeof AudioContext }} */ (window);
      const AudioCtx = win.AudioContext || win.webkitAudioContext;
      if (AudioCtx) {
        this.ac = new AudioCtx();
      }
    }
    if (this.ac && this.ac.state === "suspended") {
      this.ac.resume().catch(() => {});
    }
    return this.ac;
  }

  /**
   * @param {AudioContext} ac
   * @param {number} duration
   * @returns {AudioBuffer}
   */
  createNoiseBuffer(ac, duration) {
    const sampleCount = Math.max(1, Math.floor(ac.sampleRate * duration));
    const buffer = ac.createBuffer(1, sampleCount, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /** Match strike scratch + ignition puff */
  strike() {
    const ac = this.ensureContext();
    if (!ac) return;
    const now = ac.currentTime;

    // Abrasive scratch
    const scratch = ac.createBufferSource();
    scratch.buffer = this.createNoiseBuffer(ac, 0.16);
    const scratchFilter = ac.createBiquadFilter();
    scratchFilter.type = "bandpass";
    scratchFilter.frequency.setValueAtTime(2800, now);
    scratchFilter.frequency.exponentialRampToValueAtTime(1100, now + 0.15);
    scratchFilter.Q.value = 1.6;

    const scratchGain = ac.createGain();
    scratchGain.gain.setValueAtTime(0.001, now);
    scratchGain.gain.linearRampToValueAtTime(0.36, now + 0.02);
    scratchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    scratch.connect(scratchFilter).connect(scratchGain).connect(ac.destination);
    scratch.start(now);

    // Warm flame puff
    const puff = ac.createBufferSource();
    puff.buffer = this.createNoiseBuffer(ac, 0.22);
    const puffFilter = ac.createBiquadFilter();
    puffFilter.type = "lowpass";
    puffFilter.frequency.setValueAtTime(900, now + 0.04);
    puffFilter.frequency.exponentialRampToValueAtTime(240, now + 0.24);

    const puffGain = ac.createGain();
    puffGain.gain.setValueAtTime(0.001, now + 0.04);
    puffGain.gain.linearRampToValueAtTime(0.24, now + 0.08);
    puffGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    puff.connect(puffFilter).connect(puffGain).connect(ac.destination);
    puff.start(now + 0.04);
  }

  /**
   * Repeating fuse crackle while burning
   * @param {number} timeMs
   */
  sizzle(timeMs) {
    if (timeMs - this.lastSizzle < 55) return;
    this.lastSizzle = timeMs;
    const ac = this.ensureContext();
    if (!ac) return;
    const now = ac.currentTime;

    const noise = ac.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ac, 0.055);

    const filter = ac.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 3000 + Math.random() * 2000;

    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    noise.connect(filter).connect(gain).connect(ac.destination);
    noise.start(now);
  }

  /** Bottle rocket thrust roar + rising whistle */
  launch() {
    const ac = this.ensureContext();
    if (!ac) return;
    const now = ac.currentTime;

    // Fiery whoosh
    const noise = ac.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ac, 0.95);

    const filter = ac.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(480, now);
    filter.frequency.exponentialRampToValueAtTime(2200, now + 0.78);
    filter.Q.value = 1.1;

    const nGain = ac.createGain();
    nGain.gain.setValueAtTime(0.02, now);
    nGain.gain.linearRampToValueAtTime(0.32, now + 0.1);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);

    noise.connect(filter).connect(nGain).connect(ac.destination);
    noise.start(now);

    // Classic bottle-rocket rising whistle
    const whistle = ac.createOscillator();
    whistle.type = "sine";
    whistle.frequency.setValueAtTime(540, now);
    whistle.frequency.exponentialRampToValueAtTime(1750, now + 0.72);

    const wGain = ac.createGain();
    wGain.gain.setValueAtTime(0.001, now);
    wGain.gain.linearRampToValueAtTime(0.08, now + 0.09);
    wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.78);

    whistle.connect(wGain).connect(ac.destination);
    whistle.start(now);
    whistle.stop(now + 0.8);
  }

  /**
   * Deep firework burst + trailing crackle pops
   * @param {number} [intensity]
   */
  boom(intensity = 1) {
    const ac = this.ensureContext();
    if (!ac) return;
    const now = ac.currentTime;

    // Sub-bass thump
    const osc = ac.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(135 * intensity, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.5);

    const oscGain = ac.createGain();
    oscGain.gain.setValueAtTime(0.45 * intensity, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

    osc.connect(oscGain).connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.58);

    // Main explosion roar
    const noise = ac.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ac, 0.85);

    const filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1800, now);
    filter.frequency.exponentialRampToValueAtTime(200, now + 0.85);

    const nGain = ac.createGain();
    nGain.gain.setValueAtTime(0.32 * intensity, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);

    noise.connect(filter).connect(nGain).connect(ac.destination);
    noise.start(now);

    // Trailing spark crackle pops
    const popCount = intensity > 0.7 ? 6 : 3;
    for (let i = 0; i < popCount; i++) {
      const delay = 0.08 + Math.random() * 0.42;
      const pop = ac.createBufferSource();
      pop.buffer = this.createNoiseBuffer(ac, 0.045);

      const popFilter = ac.createBiquadFilter();
      popFilter.type = "bandpass";
      popFilter.frequency.value = 1800 + Math.random() * 2600;
      popFilter.Q.value = 2.0;

      const popGain = ac.createGain();
      popGain.gain.setValueAtTime(0.14 * intensity, now + delay);
      popGain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.045);

      pop.connect(popFilter).connect(popGain).connect(ac.destination);
      pop.start(now + delay);
    }
  }

  /** Soft celebratory chime for 2027 reveal & sound confirmation */
  shimmer() {
    const ac = this.ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];

    notes.forEach((freq, idx) => {
      const start = now + idx * 0.075;
      const osc = ac.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, start);

      const gain = ac.createGain();
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.09, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);

      osc.connect(gain).connect(ac.destination);
      osc.start(start);
      osc.stop(start + 0.58);
    });
  }
}

const sound = new SoundEngine();

// Unlock Web Audio automatically on the first user gesture
window.addEventListener("pointerdown", () => sound.ensureContext(), { capture: true, passive: true });
window.addEventListener("keydown", () => sound.ensureContext(), { capture: true, passive: true });

/** Scene state */
const state = {
  width: 0,
  height: 0,
  dpr: 1,
  ledgeY: 0,
  /** @type {'idle' | 'fuse' | 'launch' | 'explode' | 'year2026' | 'morph2027' | 'wish'} */
  phase: "idle",
  phaseStart: 0,
  recipient: "",
  sender: "",
  lastBgFirework: 0,
  digitSplitX: 0,
  digitSwapped: false,

  /** @type {Star[]} */
  stars: [],
  /** @type {Building[]} */
  buildings: [],
  /** @type {Particle[]} */
  particles: [],
  /** @type {Spark[]} */
  sparks: [],
  /** @type {BangFlash[]} */
  bangs: [],

  bottle: { x: 0, y: 0, width: 44, height: 112 },
  rocket: { x: 0, y: 0, baseX: 0, baseY: 0, vy: 0, burstY: 0, visible: true },
  fuse: { progress: 0 },
  matchbox: { x: 0, y: 0, width: 92, height: 52 },
  match: {
    x: 0,
    y: 0,
    homeX: 0,
    homeY: 0,
    dragging: false,
    lit: false,
    /** @type {number | null} */
    pointerId: null,
  },
};

function loadParams() {
  const params = new URLSearchParams(window.location.search);
  state.recipient = (params.get("to") || "").trim().slice(0, 24);
  state.sender = (params.get("from") || "").trim().slice(0, 24);
  toInputEl.value = state.recipient;
  fromInputEl.value = state.sender;
}

function buildBackground() {
  state.stars = [];
  const starCount = Math.min(180, Math.floor((state.width * state.height) / 6500));
  for (let i = 0; i < starCount; i++) {
    state.stars.push({
      x: Math.random() * state.width,
      y: Math.random() * (state.ledgeY * 0.82),
      r: 0.6 + Math.random() * 1.5,
      phase: Math.random() * Math.PI * 2,
      speed: 0.001 + Math.random() * 0.0025,
    });
  }

  state.buildings = [];
  let cursorX = -10;
  while (cursorX < state.width + 40) {
    const bWidth = 42 + Math.random() * 58;
    const bHeight = 60 + Math.random() * Math.min(170, state.height * 0.24);
    /** @type {BuildingWindow[]} */
    const windows = [];
    const cols = Math.floor((bWidth - 14) / 14);
    const rows = Math.floor((bHeight - 20) / 18);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        windows.push({
          x: cursorX + 10 + c * 14,
          y: state.ledgeY - bHeight + 12 + r * 18,
          lit: Math.random() < 0.34,
        });
      }
    }
    state.buildings.push({ x: cursorX, width: bWidth, height: bHeight, windows });
    cursorX += bWidth + 4 + Math.random() * 10;
  }
}

function layoutScene() {
  state.dpr = Math.min(window.devicePixelRatio || 1, 2);
  state.width = window.innerWidth;
  state.height = window.innerHeight;

  canvas.width = Math.floor(state.width * state.dpr);
  canvas.height = Math.floor(state.height * state.dpr);
  ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

  offscreen.width = state.width;
  offscreen.height = state.height;

  state.ledgeY = state.height - 54;

  const centerX = state.width * 0.5;
  const bottleOffset = Math.min(90, state.width * 0.16);

  state.bottle.x = centerX - bottleOffset * 0.45;
  state.bottle.y = state.ledgeY;

  state.rocket.baseX = state.bottle.x;
  state.rocket.baseY = state.bottle.y - state.bottle.height - 14;
  state.rocket.burstY = Math.max(120, state.height * 0.34);

  if (state.phase === "idle" || state.phase === "fuse") {
    state.rocket.x = state.rocket.baseX;
    state.rocket.y = state.rocket.baseY;
  }

  state.matchbox.x = Math.min(state.width - 115, centerX + bottleOffset * 0.65);
  state.matchbox.y = state.ledgeY - state.matchbox.height;

  state.match.homeX = state.matchbox.x + state.matchbox.width + 10;
  state.match.homeY = state.matchbox.y + state.matchbox.height * 0.5;
  if (!state.match.dragging) {
    state.match.x = state.match.homeX;
    state.match.y = state.match.homeY;
  }

  buildBackground();
}

/**
 * Evaluate a point along the rocket's curved fuse (t = 0 at rocket base, t = 1 at tip).
 * @param {number} t
 * @returns {Point}
 */
function getFusePoint(t) {
  const p0 = { x: state.rocket.x + 2, y: state.rocket.y + 18 };
  const p1 = { x: state.rocket.x + 36, y: state.rocket.y + 42 };
  const p2 = { x: state.rocket.x + 48, y: state.rocket.y + 72 };
  const inv = 1 - t;
  return {
    x: inv * inv * p0.x + 2 * inv * t * p1.x + t * t * p2.x,
    y: inv * inv * p0.y + 2 * inv * t * p1.y + t * t * p2.y,
  };
}

/**
 * @param {number} x
 * @param {number} y
 * @param {number} count
 * @param {string[]} [colors]
 * @param {number} [speedMin]
 * @param {number} [speedMax]
 */
function burstSparks(x, y, count, colors = PALETTE, speedMin = 1.2, speedMax = 5.5) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = speedMin + Math.random() * (speedMax - speedMin);
    state.sparks.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 1,
      maxLife: 0.45 + Math.random() * 0.55,
      color: colors[Math.floor(Math.random() * colors.length)],
      size: 1.4 + Math.random() * 2.2,
    });
  }
}

/**
 * @param {number} x
 * @param {number} y
 * @param {number} [maxRadius]
 */
function addBang(x, y, maxRadius = 110) {
  state.bangs.push({ x, y, radius: 8, maxRadius, alpha: 0.9 });
}

/**
 * Sample pixel coordinates for centered multi-line text using an offscreen canvas.
 * @param {string[]} lines
 * @param {number} fontSize
 * @param {number} centerY
 * @param {number} [minStep]
 * @returns {{ points: Point[], lastDigitStartX: number }}
 */
function sampleTextPoints(lines, fontSize, centerY, minStep = 4) {
  offCtx.clearRect(0, 0, offscreen.width, offscreen.height);
  offCtx.fillStyle = "#ffffff";
  offCtx.textAlign = "center";
  offCtx.textBaseline = "middle";
  offCtx.font = `800 ${fontSize}px system-ui, -apple-system, "Segoe UI", sans-serif`;

  const lineHeight = fontSize * 1.22;
  const totalHeight = lineHeight * (lines.length - 1);
  const startY = centerY - totalHeight / 2;

  let lastDigitStartX = state.width * 0.5;
  if (lines.length === 1 && lines[0].length === 4) {
    const fullWidth = offCtx.measureText(lines[0]).width;
    const prefixWidth = offCtx.measureText(lines[0].slice(0, 3)).width;
    lastDigitStartX = state.width * 0.5 - fullWidth / 2 + prefixWidth - 2;
  }

  for (let i = 0; i < lines.length; i++) {
    offCtx.fillText(lines[i], state.width * 0.5, startY + i * lineHeight);
  }

  const imageData = offCtx.getImageData(0, 0, offscreen.width, offscreen.height).data;
  const step = Math.max(minStep, Math.round(Math.min(state.width, state.height) / 145));
  /** @type {Point[]} */
  const points = [];

  for (let y = 0; y < offscreen.height; y += step) {
    for (let x = 0; x < offscreen.width; x += step) {
      const alpha = imageData[(y * offscreen.width + x) * 4 + 3];
      if (alpha > 128) {
        points.push({ x, y });
      }
    }
  }

  return { points, lastDigitStartX };
}

/**
 * Assign particles to target points, adding or trimming smoothly.
 * @param {Point[]} targets
 * @param {number} [lastDigitStartX]
 */
function assignTargets(targets, lastDigitStartX = Infinity) {
  const count = targets.length;
  if (count === 0) return;

  for (let i = targets.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = targets[i];
    targets[i] = targets[j];
    targets[j] = tmp;
  }

  while (state.particles.length < count) {
    const angle = Math.random() * Math.PI * 2;
    const r = Math.random() * 40;
    state.particles.push({
      x: state.width * 0.5 + Math.cos(angle) * r,
      y: state.rocket.burstY + Math.sin(angle) * r,
      vx: 0,
      vy: 0,
      tx: 0,
      ty: 0,
      hasTarget: true,
      color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
      size: 1.8 + Math.random() * 1.4,
      alpha: 1,
      isLastDigit: false,
    });
  }

  for (let i = 0; i < state.particles.length; i++) {
    const p = state.particles[i];
    if (i < count) {
      p.tx = targets[i].x;
      p.ty = targets[i].y;
      p.hasTarget = true;
      p.isLastDigit = targets[i].x >= lastDigitStartX;
    } else {
      p.hasTarget = false;
      p.isLastDigit = false;
      p.vx = (Math.random() - 0.5) * 1.8;
      p.vy = -0.5 - Math.random() * 1.2;
    }
  }
}

function triggerExplosion() {
  state.phase = "explode";
  state.phaseStart = performance.now();
  state.rocket.visible = false;

  const cx = state.rocket.x;
  const cy = state.rocket.y;

  sound.boom(1.1);
  addBang(cx, cy, 160);
  burstSparks(cx, cy, 85, PALETTE, 2, 8);

  state.particles = [];
  const particleCount = 1350;
  for (let i = 0; i < particleCount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 1.5 + Math.pow(Math.random(), 0.6) * 9.5;
    state.particles.push({
      x: cx,
      y: cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      tx: cx,
      ty: cy,
      hasTarget: false,
      color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
      size: 1.6 + Math.random() * 1.7,
      alpha: 1,
      isLastDigit: false,
    });
  }
}

function formYear2026() {
  state.phase = "year2026";
  state.phaseStart = performance.now();
  state.digitSwapped = false;

  const fontSize = Math.min(168, Math.max(84, Math.floor(state.width * 0.2)));
  const { points, lastDigitStartX } = sampleTextPoints(["2026"], fontSize, state.height * 0.36, 4);
  state.digitSplitX = lastDigitStartX;

  assignTargets(points, lastDigitStartX);
  announcerEl.textContent = "2026";
}

function changeLastDigit() {
  state.phase = "morph2027";
  state.phaseStart = performance.now();
  state.digitSwapped = false;

  let sumX = 0;
  let sumY = 0;
  let lastCount = 0;

  for (const p of state.particles) {
    if (p.isLastDigit && p.hasTarget) {
      sumX += p.x;
      sumY += p.y;
      lastCount++;
      const angle = Math.random() * Math.PI * 2;
      const speed = 3 + Math.random() * 7.5;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed - 1.2;
      p.hasTarget = false;
      p.color = MARIGOLD_PALETTE[Math.floor(Math.random() * MARIGOLD_PALETTE.length)];
    }
  }

  const cx = lastCount > 0 ? sumX / lastCount : state.digitSplitX + 45;
  const cy = lastCount > 0 ? sumY / lastCount : state.height * 0.36;

  sound.boom(0.85);
  addBang(cx, cy, 115);
  burstSparks(cx, cy, 75, MARIGOLD_PALETTE, 2, 7.5);
}

function reformDigit7() {
  state.digitSwapped = true;
  const fontSize = Math.min(168, Math.max(84, Math.floor(state.width * 0.2)));
  const { points, lastDigitStartX } = sampleTextPoints(["2027"], fontSize, state.height * 0.36, 4);

  const sevenTargets = points.filter((pt) => pt.x >= lastDigitStartX);
  const freeParticles = state.particles.filter((p) => p.isLastDigit);

  while (freeParticles.length < sevenTargets.length) {
    /** @type {Particle} */
    const p = {
      x: lastDigitStartX + 40 + (Math.random() - 0.5) * 60,
      y: state.height * 0.36 + (Math.random() - 0.5) * 60,
      vx: 0,
      vy: 0,
      tx: 0,
      ty: 0,
      hasTarget: true,
      color: MARIGOLD_PALETTE[Math.floor(Math.random() * MARIGOLD_PALETTE.length)],
      size: 1.9 + Math.random() * 1.4,
      alpha: 1,
      isLastDigit: true,
    };
    state.particles.push(p);
    freeParticles.push(p);
  }

  for (let i = 0; i < freeParticles.length; i++) {
    const p = freeParticles[i];
    if (i < sevenTargets.length) {
      p.tx = sevenTargets[i].x;
      p.ty = sevenTargets[i].y;
      p.hasTarget = true;
    } else {
      p.hasTarget = false;
      p.alpha = 0;
    }
  }

  sound.shimmer();
  announcerEl.textContent = "2027";
}

function writeTextWish() {
  state.phase = "wish";
  state.phaseStart = performance.now();
  state.lastBgFirework = performance.now();

  const lines = ["Happy New Year"];
  if (state.recipient) {
    lines.push(state.recipient);
  } else {
    lines[0] = "Happy New Year 2027";
  }
  if (state.sender) {
    lines.push(`from ${state.sender}`);
  }

  const maxLineLen = Math.max(...lines.map((l) => l.length));
  const widthBasedSize = Math.floor((state.width * 0.84) / (maxLineLen * 0.58));
  const fontSize = Math.max(32, Math.min(76, widthBasedSize));
  const centerY = Math.min(state.height * 0.36, state.height - 260);

  const { points } = sampleTextPoints(lines, fontSize, Math.max(120, centerY), 3);
  assignTargets(points);

  for (const p of state.particles) {
    if (p.hasTarget) {
      p.color = PALETTE[Math.floor(Math.random() * PALETTE.length)];
    }
  }

  announcerEl.textContent = lines.join(", ");
  shareCardEl.hidden = false;
}

function resetExperience() {
  shareCardEl.hidden = true;
  copyStatusEl.textContent = "";
  hintEl.classList.remove("is-hidden");
  hintEl.textContent = "Drag the match out of the box to strike it, then touch the fuse";

  state.phase = "idle";
  state.particles = [];
  state.sparks = [];
  state.bangs = [];
  state.fuse.progress = 0;

  state.rocket.x = state.rocket.baseX;
  state.rocket.y = state.rocket.baseY;
  state.rocket.vy = 0;
  state.rocket.visible = true;

  state.match.lit = false;
  state.match.dragging = false;
  state.match.pointerId = null;
  state.match.x = state.match.homeX;
  state.match.y = state.match.homeY;
}

/* ---------------- Pointer interaction for draggable match ---------------- */

/**
 * @param {PointerEvent} e
 * @returns {Point}
 */
function getPointerPos(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

/**
 * @param {Point} pt
 * @returns {boolean}
 */
function isNearMatch(pt) {
  const dx = pt.x - state.match.x;
  const dy = pt.y - state.match.y;
  const nearHead = Math.hypot(dx, dy) < 42;
  const inBox =
    pt.x >= state.matchbox.x - 10 &&
    pt.x <= state.matchbox.x + state.matchbox.width + 36 &&
    pt.y >= state.matchbox.y - 12 &&
    pt.y <= state.matchbox.y + state.matchbox.height + 12;
  return nearHead || inBox;
}

canvas.addEventListener("pointerdown", (e) => {
  sound.ensureContext();
  if (state.phase !== "idle") return;

  const pt = getPointerPos(e);
  if (isNearMatch(pt)) {
    state.match.dragging = true;
    state.match.pointerId = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add("is-grabbing");
    canvas.classList.remove("can-grab");
  }
});

canvas.addEventListener("pointermove", (e) => {
  const pt = getPointerPos(e);

  if (!state.match.dragging) {
    if (state.phase === "idle" && isNearMatch(pt)) {
      canvas.classList.add("can-grab");
    } else {
      canvas.classList.remove("can-grab");
    }
    return;
  }

  if (e.pointerId !== state.match.pointerId) return;

  state.match.x = pt.x;
  state.match.y = pt.y;

  const distFromHome = Math.hypot(
    state.match.x - state.match.homeX,
    state.match.y - state.match.homeY
  );
  if (!state.match.lit && distFromHome > 44) {
    state.match.lit = true;
    sound.strike();
    burstSparks(state.match.x, state.match.y, 26, MARIGOLD_PALETTE, 1.5, 4.8);
    hintEl.textContent = "Now touch the flame to the rocket fuse";
  }

  if (state.match.lit && state.phase === "idle") {
    const fuseTip = getFusePoint(1);
    const distToFuse = Math.hypot(state.match.x - fuseTip.x, state.match.y - fuseTip.y);
    if (distToFuse < 38) {
      state.phase = "fuse";
      state.phaseStart = performance.now();
      state.fuse.progress = 0;
      state.match.dragging = false;
      state.match.lit = false;
      state.match.x = state.match.homeX;
      state.match.y = state.match.homeY;
      canvas.classList.remove("is-grabbing", "can-grab");
      hintEl.classList.add("is-hidden");
      burstSparks(fuseTip.x, fuseTip.y, 20, MARIGOLD_PALETTE, 1, 3.5);
    }
  }
});

/** @param {PointerEvent} e */
function releaseMatch(e) {
  if (!state.match.dragging || e.pointerId !== state.match.pointerId) return;
  state.match.dragging = false;
  state.match.pointerId = null;
  state.match.lit = false;
  state.match.x = state.match.homeX;
  state.match.y = state.match.homeY;
  canvas.classList.remove("is-grabbing");
  if (state.phase === "idle") {
    hintEl.textContent = "Drag the match out of the box to strike it, then touch the fuse";
  }
}

canvas.addEventListener("pointerup", releaseMatch);
canvas.addEventListener("pointercancel", releaseMatch);

/* ---------------- Controls & Share URL handling ---------------- */

soundToggleBtn.addEventListener("click", () => {
  sound.enabled = !sound.enabled;
  soundToggleBtn.setAttribute("aria-pressed", String(sound.enabled));
  soundToggleBtn.textContent = sound.enabled ? "Sound: On" : "Sound: Off";
  if (sound.enabled) {
    sound.shimmer();
  }
});

/** @returns {string} */
function buildShareUrl() {
  const url = new URL(window.location.href);
  const toVal = toInputEl.value.trim();
  const fromVal = fromInputEl.value.trim();

  if (toVal) url.searchParams.set("to", toVal);
  else url.searchParams.delete("to");

  if (fromVal) url.searchParams.set("from", fromVal);
  else url.searchParams.delete("from");

  return url.toString();
}

copyBtnEl.addEventListener("click", async () => {
  const shareUrl = buildShareUrl();
  try {
    await navigator.clipboard.writeText(shareUrl);
    copyStatusEl.textContent = "Shareable link copied to clipboard!";
  } catch {
    const temp = document.createElement("textarea");
    temp.value = shareUrl;
    temp.style.position = "fixed";
    temp.style.opacity = "0";
    document.body.appendChild(temp);
    temp.select();
    document.execCommand("copy");
    document.body.removeChild(temp);
    copyStatusEl.textContent = "Shareable link copied!";
  }
});

shareFormEl.addEventListener("submit", (e) => {
  e.preventDefault();
  state.recipient = toInputEl.value.trim().slice(0, 24);
  state.sender = fromInputEl.value.trim().slice(0, 24);

  try {
    window.history.replaceState(null, "", buildShareUrl());
  } catch {
    // Ignore history restrictions on file:// protocol
  }

  resetExperience();
});

/* ---------------- Rendering helpers ---------------- */

/** @param {number} now */
function drawSky(now) {
  const skyGrad = ctx.createLinearGradient(0, 0, 0, state.height);
  skyGrad.addColorStop(0, "#040714");
  skyGrad.addColorStop(0.65, "#0b142c");
  skyGrad.addColorStop(1, "#132042");
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, state.width, state.height);

  for (const s of state.stars) {
    const alpha = 0.35 + 0.6 * (0.5 + 0.5 * Math.sin(now * s.speed + s.phase));
    ctx.fillStyle = `rgba(255, 248, 232, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  const moonX = state.width * 0.16;
  const moonY = Math.max(84, state.height * 0.16);
  ctx.save();
  ctx.fillStyle = "#fff5d6";
  ctx.shadowColor = "rgba(255, 240, 195, 0.45)";
  ctx.shadowBlur = 22;
  ctx.beginPath();
  ctx.arc(moonX, moonY, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#060b1d";
  ctx.beginPath();
  ctx.arc(moonX + 9, moonY - 5, 19, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSkylineAndLedge() {
  for (const b of state.buildings) {
    ctx.fillStyle = "#090f20";
    ctx.fillRect(b.x, state.ledgeY - b.height, b.width, b.height);

    ctx.fillStyle = "rgba(255, 214, 130, 0.48)";
    for (const w of b.windows) {
      if (w.lit) {
        ctx.fillRect(w.x, w.y, 6, 8);
      }
    }
  }

  ctx.fillStyle = "#141b2d";
  ctx.fillRect(0, state.ledgeY, state.width, state.height - state.ledgeY);
  ctx.fillStyle = "rgba(255, 245, 220, 0.1)";
  ctx.fillRect(0, state.ledgeY, state.width, 2);
}

function drawBottleAndRocket() {
  const bx = state.bottle.x;
  const by = state.bottle.y;

  if (state.rocket.visible) {
    const rx = state.rocket.x;
    const ry = state.rocket.y;

    ctx.strokeStyle = "#caa272";
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(rx, ry + 18);
    ctx.lineTo(rx, ry + 108);
    ctx.stroke();

    if (state.phase === "idle" || state.phase === "fuse") {
      const remainingEnd = 1 - state.fuse.progress;
      ctx.strokeStyle = "#d9c29c";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      const startPt = getFusePoint(0);
      ctx.moveTo(startPt.x, startPt.y);
      const steps = 16;
      for (let i = 1; i <= steps; i++) {
        const t = (i / steps) * remainingEnd;
        const p = getFusePoint(t);
        ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(rx, ry);
    ctx.fillStyle = "#f4efe6";
    ctx.fillRect(-10, -28, 20, 46);

    ctx.fillStyle = "#d94e41";
    ctx.fillRect(-10, -22, 20, 9);
    ctx.fillRect(-10, -4, 20, 9);

    ctx.fillStyle = "#e63946";
    ctx.beginPath();
    ctx.moveTo(-13, -28);
    ctx.lineTo(0, -52);
    ctx.lineTo(13, -28);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#f4b942";
    ctx.fillRect(-10, 12, 20, 5);
    ctx.restore();
  }

  ctx.save();
  ctx.translate(bx, by);
  ctx.fillStyle = "rgba(24, 92, 62, 0.74)";
  ctx.strokeStyle = "rgba(170, 240, 205, 0.28)";
  ctx.lineWidth = 1.5;

  ctx.beginPath();
  ctx.moveTo(-8, -112);
  ctx.lineTo(8, -112);
  ctx.lineTo(8, -80);
  ctx.quadraticCurveTo(22, -68, 22, -46);
  ctx.lineTo(22, -4);
  ctx.quadraticCurveTo(22, 0, 16, 0);
  ctx.lineTo(-16, 0);
  ctx.quadraticCurveTo(-22, 0, -22, -4);
  ctx.lineTo(-22, -46);
  ctx.quadraticCurveTo(-22, -68, -8, -80);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-14, -44);
  ctx.lineTo(-14, -10);
  ctx.stroke();
  ctx.restore();
}

/** @param {number} now */
function drawMatchboxAndMatch(now) {
  const { x, y, width, height } = state.matchbox;

  ctx.fillStyle = "#d9c29c";
  ctx.fillRect(x + width - 6, y + 6, 18, height - 12);

  ctx.fillStyle = "#b83b36";
  ctx.strokeStyle = "#f4d38c";
  ctx.lineWidth = 1.5;
  ctx.fillRect(x, y, width, height);
  ctx.strokeRect(x + 4, y + 4, width - 8, height - 8);

  ctx.fillStyle = "#3a2520";
  ctx.fillRect(x + 6, y + height - 11, width - 12, 6);

  ctx.fillStyle = "#fff1d0";
  ctx.font = '700 12px Georgia, "Times New Roman", serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("STRIKE", x + width / 2, y + height * 0.42);

  if (state.phase === "idle") {
    const mx = state.match.x;
    const my = state.match.y;
    const angle = state.match.dragging ? -0.45 : 0;

    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(angle);

    ctx.fillStyle = "#e0bc89";
    ctx.fillRect(0, -2.5, 52, 5);

    ctx.fillStyle = state.match.lit ? "#3d2219" : "#d94136";
    ctx.beginPath();
    ctx.ellipse(0, 0, 7.5, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (state.match.lit) {
      const flicker = Math.sin(now * 0.03) * 2.2;
      ctx.save();
      ctx.translate(mx, my - 4);

      const glow = ctx.createRadialGradient(0, -10, 2, 0, -10, 34);
      glow.addColorStop(0, "rgba(255, 210, 90, 0.55)");
      glow.addColorStop(1, "rgba(255, 140, 20, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, -10, 34, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ff9f1c";
      ctx.beginPath();
      ctx.moveTo(0, 2);
      ctx.quadraticCurveTo(10, -8, flicker, -26);
      ctx.quadraticCurveTo(-10, -8, 0, 2);
      ctx.fill();

      ctx.fillStyle = "#fff6cc";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(5, -6, flicker * 0.5, -16);
      ctx.quadraticCurveTo(-5, -6, 0, 0);
      ctx.fill();

      ctx.restore();
    }
  }
}

function drawParticlesAndEffects() {
  for (let i = state.bangs.length - 1; i >= 0; i--) {
    const b = state.bangs[i];
    b.radius += (b.maxRadius - b.radius) * 0.2;
    b.alpha *= 0.84;

    const grad = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.radius);
    grad.addColorStop(0, `rgba(255, 248, 220, ${b.alpha.toFixed(3)})`);
    grad.addColorStop(0.5, `rgba(255, 190, 70, ${(b.alpha * 0.45).toFixed(3)})`);
    grad.addColorStop(1, "rgba(255, 140, 20, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.fill();

    if (b.alpha < 0.02) {
      state.bangs.splice(i, 1);
    }
  }

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let i = state.sparks.length - 1; i >= 0; i--) {
    const sp = state.sparks[i];
    sp.x += sp.vx;
    sp.y += sp.vy;
    sp.vy += 0.06;
    sp.vx *= 0.97;
    sp.life -= 0.025 / sp.maxLife;

    if (sp.life <= 0) {
      state.sparks.splice(i, 1);
      continue;
    }

    ctx.globalAlpha = Math.max(0, sp.life);
    ctx.fillStyle = sp.color;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const p of state.particles) {
    if (p.alpha <= 0.01) continue;
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/* ---------------- Main animation loop ---------------- */

function updateParticlesTowardsTargets() {
  for (const p of state.particles) {
    if (p.hasTarget) {
      const dx = p.tx - p.x;
      const dy = p.ty - p.y;
      p.vx = p.vx * 0.78 + dx * 0.075;
      p.vy = p.vy * 0.78 + dy * 0.075;
      p.x += p.vx;
      p.y += p.vy;
      p.alpha = Math.min(1, p.alpha + 0.08);
    } else {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.04;
      p.alpha = Math.max(0, p.alpha - 0.018);
    }
  }
}

/** @param {number} now */
function update(now) {
  const elapsed = now - state.phaseStart;

  if (state.phase === "fuse") {
    state.fuse.progress = Math.min(1, elapsed / 1350);
    const tip = getFusePoint(1 - state.fuse.progress);
    burstSparks(tip.x, tip.y, 2, MARIGOLD_PALETTE, 0.8, 2.8);
    sound.sizzle(now);

    if (state.fuse.progress >= 1) {
      state.phase = "launch";
      state.phaseStart = now;
      state.rocket.vy = -3.5;
      sound.launch();
    }
  } else if (state.phase === "launch") {
    state.rocket.vy -= 0.58;
    state.rocket.y += state.rocket.vy;
    state.rocket.x += Math.sin(now * 0.04) * 0.45;

    burstSparks(state.rocket.x, state.rocket.y + 22, 4, PALETTE, 0.6, 2.6);

    if (state.rocket.y <= state.rocket.burstY) {
      triggerExplosion();
    }
  } else if (state.phase === "explode") {
    for (const p of state.particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.965;
      p.vy = p.vy * 0.965 + 0.035;
    }

    if (elapsed > 850) {
      formYear2026();
    }
  } else if (state.phase === "year2026") {
    updateParticlesTowardsTargets();
    if (elapsed > 2100) {
      changeLastDigit();
    }
  } else if (state.phase === "morph2027") {
    if (!state.digitSwapped && elapsed > 360) {
      reformDigit7();
    }
    updateParticlesTowardsTargets();
    if (elapsed > 2500) {
      writeTextWish();
    }
  } else if (state.phase === "wish") {
    updateParticlesTowardsTargets();

    if (now - state.lastBgFirework > 1900) {
      state.lastBgFirework = now;
      const fx = state.width * (0.14 + Math.random() * 0.72);
      const fy = state.height * (0.14 + Math.random() * 0.34);
      burstSparks(fx, fy, 42, PALETTE, 1.2, 4.8);
      addBang(fx, fy, 70);
      sound.boom(0.45);
    }
  }
}

/** @param {number} now */
function frame(now) {
  update(now);
  drawSky(now);
  drawSkylineAndLedge();
  drawBottleAndRocket();
  drawMatchboxAndMatch(now);
  drawParticlesAndEffects();
  requestAnimationFrame(frame);
}

loadParams();
layoutScene();
window.addEventListener("resize", layoutScene);
requestAnimationFrame(frame);