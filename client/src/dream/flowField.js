// The shared "physics" of the dream field, kept in plain JavaScript so it is easy to test.
//
// The picture itself is drawn on the GPU (see DreamField.js and fluidShaders.js), but the GPU
// only knows what this object tells it each frame:
//   - impulses: short-lived swirls left by your touches and by notes from the Loom instrument
//   - embers:   three glowing sources that drift on their own, so the field is never still
//   - intensity: how lively everything is (calm while you read, "dreaming" while the AI writes)
//   - pulse:    how loud the Loom is right now, so the colors breathe with the music
//
// Because the same numbers drive the shader, the Loom can also *read* the field back:
// energyAt(x, y) says how much the fluid is swirling under your finger, and the instrument uses
// that to make notes shimmer more in turbulent water (see dreamController.js).

export const MAX_IMPULSES = 12;

// Target intensity for each mood; the field eases toward it so changes feel like weather
export const MOODS = { door: 0.45, calm: 0.35, dream: 1 };

// How long a swirl takes to fade (seconds, e-folding time)
const IMPULSE_LIFETIME = 1.8;

const clamp01 = (value) => Math.min(1, Math.max(0, value));

const defaultNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;

export class FlowField {
  constructor({ now = defaultNow, random = Math.random } = {}) {
    this.now = now;
    this.random = random;
    this.origin = now();
    this.impulses = [];
    this.intensity = MOODS.calm;
    this.targetIntensity = MOODS.calm;
    this.pulse = 0;
  }

  // Seconds since the field was created; kept small so it stays precise as a shader float
  time() {
    return this.now() - this.origin;
  }

  setMood(mood) {
    this.targetIntensity = MOODS[mood] ?? MOODS.calm;
  }

  // x and y are fractions of the screen (0,0 = top left). hue 0..1 runs ultramarine -> gold.
  addImpulse({ x, y, strength = 1, hue = 0.5, radius = 0.09, swirl }) {
    const spin = swirl ?? (this.random() < 0.5 ? -1 : 1) * (0.6 + this.random() * 0.6);
    this.impulses.push({
      x: clamp01(x), y: clamp01(y), hue: clamp01(hue), radius,
      swirl: spin, strength: clamp01(strength), born: this.time()
    });
    // Drop the oldest swirls beyond the shader's fixed-size uniform arrays
    if (this.impulses.length > MAX_IMPULSES) {
      this.impulses.splice(0, this.impulses.length - MAX_IMPULSES);
    }
  }

  // Advance by dt seconds: swirls fade, intensity eases toward the mood, the music pulse decays
  step(dt) {
    const fade = Math.exp(-dt / IMPULSE_LIFETIME);
    this.impulses.forEach(impulse => { impulse.strength *= fade; });
    this.impulses = this.impulses.filter(impulse => impulse.strength > 0.02);
    const ease = 1 - Math.exp(-dt * 1.5);
    this.intensity += (this.targetIntensity - this.intensity) * ease;
    this.pulse *= Math.exp(-dt * 4);
  }

  setPulse(level) {
    this.pulse = Math.max(this.pulse, clamp01(level));
  }

  // The three self-moving glow sources: slow Lissajous orbits, faster while dreaming
  embers(t = this.time()) {
    const s = t * (0.6 + this.intensity * 0.8);
    return [
      { x: 0.5 + 0.34 * Math.sin(s * 0.13), y: 0.55 + 0.3 * Math.sin(s * 0.21 + 1.3), hue: 0.15 },
      { x: 0.5 + 0.38 * Math.sin(s * 0.09 + 2.1), y: 0.45 + 0.32 * Math.cos(s * 0.17), hue: 0.62 },
      { x: 0.5 + 0.3 * Math.cos(s * 0.11 + 0.7), y: 0.5 + 0.28 * Math.sin(s * 0.07 + 2.6), hue: 0.9 }
    ];
  }

  // How turbulent the fluid is at (x, y), roughly 0..1. Mirrors the swirl term in the shader.
  energyAt(x, y) {
    let energy = this.intensity * 0.25;
    this.impulses.forEach((impulse) => {
      const dx = x - impulse.x;
      const dy = y - impulse.y;
      const falloff = Math.exp(-(dx * dx + dy * dy) / (impulse.radius * impulse.radius * 4));
      energy += impulse.strength * Math.abs(impulse.swirl) * falloff;
    });
    return clamp01(energy);
  }

  // Overall liveliness of the whole field, used to swell the Loom's drone
  totalEnergy() {
    const swirls = this.impulses.reduce((sum, impulse) => sum + impulse.strength, 0);
    return clamp01(this.intensity * 0.5 + swirls * 0.15);
  }
}
