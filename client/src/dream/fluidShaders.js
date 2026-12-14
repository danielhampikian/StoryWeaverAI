// GLSL for the dream field. Two passes run every frame:
//
// 1. SIM (low resolution, ping-pong between two textures)
//    A "feedback" fluid: each pixel looks a little way *upstream* along a velocity field and
//    copies what it finds there (semi-Lagrangian advection), so colour flows like smoke.
//    The velocity is the curl of animated fractal noise (divergence-free, so it swirls instead
//    of bunching up) plus a little vortex around every impulse from your touches and notes.
//    Heat is added by three drifting embers and by the impulses, and slowly cools.
//    Texture channels: r = heat (0..1), g = hue (0 = cool ultramarine flame, 1 = sodium/gold).
//
// 2. DISPLAY (screen resolution)
//    Maps heat + hue through the portal palette (navy -> ultramarine -> violet -> sodium -> gold),
//    adds thin luminous contour bands (the "flame fractal" filaments), expanding ripple rings
//    where notes landed, and a brightness pulse that follows the music.

export const MAX_SHADER_IMPULSES = 12;

const PRECISION = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;

const NOISE = `
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}
`;

export const VERTEX = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

export const SIM = `${PRECISION}
uniform sampler2D uPrev;
uniform vec2 uTexel;
uniform float uTime;
uniform float uDt;
uniform float uIntensity;
uniform float uAspect;
uniform vec4 uImp[${MAX_SHADER_IMPULSES}];   // x, y, swirl * strength, radius
uniform vec4 uImpB[${MAX_SHADER_IMPULSES}];  // hue, strength, age, unused
uniform vec3 uEmb[3];                        // x, y, hue
varying vec2 vUv;
${NOISE}
// Stream function: the fluid flows along its contour lines
float psi(vec2 p) {
  return fbm(p * 1.6 + vec2(0.0, uTime * 0.05)) + 0.5 * fbm(p * 3.1 - vec2(uTime * 0.08, 0.0));
}

vec2 flow(vec2 p) {
  float e = 0.01;
  vec2 v = vec2(psi(p + vec2(0.0, e)) - psi(p - vec2(0.0, e)),
              -(psi(p + vec2(e, 0.0)) - psi(p - vec2(e, 0.0)))) / (2.0 * e);
  v *= 0.035 * (0.5 + uIntensity);
  for (int i = 0; i < ${MAX_SHADER_IMPULSES}; i++) {
    vec2 d = p - vec2(uImp[i].x * uAspect, uImp[i].y);
    float r = uImp[i].w;
    float f = exp(-dot(d, d) / (r * r));
    v += uImp[i].z * vec2(-d.y, d.x) / r * f * 0.9;   // spin around the touch
    v += d / r * f * uImpB[i].y * 0.12;               // and push gently outward
  }
  return v;
}

void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  vec2 vel = flow(p);
  vel.x /= uAspect;
  vec2 back = vUv - vel * uDt;

  vec4 here = texture2D(uPrev, back);
  vec4 blur = 0.25 * (texture2D(uPrev, back + vec2(uTexel.x, 0.0)) + texture2D(uPrev, back - vec2(uTexel.x, 0.0)) +
                      texture2D(uPrev, back + vec2(0.0, uTexel.y)) + texture2D(uPrev, back - vec2(0.0, uTexel.y)));
  here = mix(here, blur, 0.25);

  float frames = uDt * 60.0;
  float heat = here.r * pow(0.985, frames) - 0.0025 * frames;
  float hue = here.g;

  for (int i = 0; i < 3; i++) {
    vec2 d = p - vec2(uEmb[i].x * uAspect, uEmb[i].y);
    float add = exp(-dot(d, d) / 0.0025) * (0.35 + uIntensity) * uDt * 2.2;
    hue = mix(hue, uEmb[i].z, clamp(add * 4.0, 0.0, 1.0));
    heat += add;
  }
  for (int i = 0; i < ${MAX_SHADER_IMPULSES}; i++) {
    vec2 d = p - vec2(uImp[i].x * uAspect, uImp[i].y);
    float r = uImp[i].w * 0.6;
    float add = exp(-dot(d, d) / (r * r)) * uImpB[i].y * uDt * 4.0;
    hue = mix(hue, uImpB[i].x, clamp(add * 3.0, 0.0, 1.0));
    heat += add;
  }
  gl_FragColor = vec4(clamp(heat, 0.0, 1.0), clamp(hue, 0.0, 1.0), 0.0, 1.0);
}
`;

export const DISPLAY = `${PRECISION}
uniform sampler2D uSim;
uniform float uTime;
uniform float uPulse;
uniform float uAspect;
uniform float uDim;
uniform vec4 uImp[${MAX_SHADER_IMPULSES}];
uniform vec4 uImpB[${MAX_SHADER_IMPULSES}];
varying vec2 vUv;
${NOISE}
void main() {
  vec4 s = texture2D(uSim, vUv);
  float h = s.r;
  float hue = s.g;
  vec2 p = vec2(vUv.x * uAspect, vUv.y);

  vec3 navy = vec3(0.024, 0.04, 0.27);
  vec3 ultra = vec3(0.106, 0.157, 0.831);
  vec3 violet = vec3(0.46, 0.22, 0.86);
  vec3 sodium = vec3(1.0, 0.478, 0.102);
  vec3 gold = vec3(1.0, 0.84, 0.5);

  vec3 cool = mix(ultra, violet, smoothstep(0.4, 0.95, h));
  vec3 hot = mix(sodium, gold, smoothstep(0.55, 1.0, h));
  vec3 flame = mix(cool, hot, smoothstep(0.35, 0.75, hue));
  vec3 c = mix(navy, flame, smoothstep(0.02, 0.55, h));

  // Filaments: contour lines of heat, wobbled by noise, glow like the threads of a flame fractal
  float band = abs(sin((h * 7.0 + fbm(p * 2.5 + uTime * 0.04) * 3.0) * 3.14159));
  c += mix(vec3(0.75, 0.78, 1.0), gold, hue) * pow(1.0 - band, 10.0) * smoothstep(0.05, 0.4, h) * 0.45;

  // Ripples: a ring expands from every impulse and fades as it ages
  for (int i = 0; i < ${MAX_SHADER_IMPULSES}; i++) {
    vec2 d = p - vec2(uImp[i].x * uAspect, uImp[i].y);
    float age = uImpB[i].z;
    float ring = exp(-pow((length(d) - age * 0.22) * 38.0, 2.0)) * exp(-age * 1.4) * uImpB[i].y;
    c += mix(vec3(0.7, 0.75, 1.0), gold, uImpB[i].x) * ring * 0.4;
  }

  c *= 1.0 + uPulse * 0.4;
  c = mix(c, navy, uDim);
  gl_FragColor = vec4(c, 1.0);
}
`;
