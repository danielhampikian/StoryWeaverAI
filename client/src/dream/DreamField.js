// DreamField: draws the shared FlowField into a <canvas>.
//
// Several of these can be on screen at once (the door, the Between screen, the story
// background), and they all show the same weather because they read the same FlowField.
// Each canvas maps the field's viewport coordinates into its own rectangle, so a touch in the
// top-left of the screen ripples whichever window happens to be there. The embers are local to
// each window so even a small one (like the door) always has something drifting inside it.
//
// Rendering ladder: WebGL fluid -> 2D canvas glow (no WebGL, e.g. old devices or jsdom) ->
// nothing (the CSS background shows). With prefers-reduced-motion we draw one still frame.
import React, { useEffect, useRef } from 'react';
import { VERTEX, SIM, DISPLAY, MAX_SHADER_IMPULSES } from './fluidShaders';

const DISPLAY_SCALE = 0.5; // the fluid is soft, so half resolution looks the same and costs a quarter
const MAX_DT = 1 / 20;

// Everything the shaders need for one frame, in this canvas's own coordinates
export const frameUniforms = (field, rect, viewport) => {
  const imp = new Float32Array(MAX_SHADER_IMPULSES * 4);
  const impB = new Float32Array(MAX_SHADER_IMPULSES * 4);
  for (let i = 0; i < MAX_SHADER_IMPULSES; i++) imp[i * 4 + 3] = 1; // unused slots: radius 1, strength 0
  const now = field.time();
  field.impulses.slice(-MAX_SHADER_IMPULSES).forEach((impulse, i) => {
    imp[i * 4] = (impulse.x * viewport.width - rect.left) / rect.width;
    imp[i * 4 + 1] = 1 - (impulse.y * viewport.height - rect.top) / rect.height; // GL's y points up
    imp[i * 4 + 2] = impulse.swirl * impulse.strength;
    imp[i * 4 + 3] = Math.max(0.02, (impulse.radius * viewport.height) / rect.height);
    impB[i * 4] = impulse.hue;
    impB[i * 4 + 1] = impulse.strength;
    impB[i * 4 + 2] = Math.max(0, now - impulse.born);
  });
  const emb = new Float32Array(9);
  field.embers().forEach((ember, i) => {
    emb[i * 3] = ember.x;
    emb[i * 3 + 1] = 1 - ember.y;
    emb[i * 3 + 2] = ember.hue;
  });
  return { imp, impB, emb, aspect: rect.width / Math.max(1, rect.height), time: now };
};

const compile = (gl, type, source) => {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader) || 'shader compile failed');
  }
  return shader;
};

const link = (gl, fragmentSource) => {
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragmentSource));
  gl.bindAttribLocation(program, 0, 'aPos');
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) || 'program link failed');
  }
  const locations = {};
  return { program, at: (name) => (name in locations ? locations[name] : (locations[name] = gl.getUniformLocation(program, name))) };
};

// The WebGL fluid: a low-res simulation that ping-pongs between two textures, then a display pass
const createWebGLRenderer = (gl) => {
  const sim = link(gl, SIM);
  const show = link(gl, DISPLAY);

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  let targets = [];
  let simSize = [0, 0];

  const makeTarget = (width, height) => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.clearColor(0, 0.15, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { texture, framebuffer };
  };

  const resize = (width, height) => {
    // The simulation grid only needs ~1 cell per 6 css pixels, capped for big screens
    const w = Math.max(48, Math.min(256, Math.round(width / 6)));
    const h = Math.max(48, Math.min(256, Math.round(height / 6)));
    if (w === simSize[0] && h === simSize[1]) return;
    targets.forEach(t => { gl.deleteTexture(t.texture); gl.deleteFramebuffer(t.framebuffer); });
    targets = [makeTarget(w, h), makeTarget(w, h)];
    simSize = [w, h];
  };

  const setShared = (program, u, intensity) => {
    gl.uniform1f(program.at('uTime'), u.time);
    gl.uniform1f(program.at('uAspect'), u.aspect);
    gl.uniform4fv(program.at('uImp[0]'), u.imp);
    gl.uniform4fv(program.at('uImpB[0]'), u.impB);
    if (intensity !== undefined) gl.uniform1f(program.at('uIntensity'), intensity);
  };

  const simulate = (u, dt, intensity) => {
    gl.useProgram(sim.program);
    setShared(sim, u, intensity);
    gl.uniform3fv(sim.at('uEmb[0]'), u.emb);
    gl.uniform1f(sim.at('uDt'), dt);
    gl.uniform2f(sim.at('uTexel'), 1 / simSize[0], 1 / simSize[1]);
    gl.uniform1i(sim.at('uPrev'), 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, targets[0].texture);
    gl.bindFramebuffer(gl.FRAMEBUFFER, targets[1].framebuffer);
    gl.viewport(0, 0, simSize[0], simSize[1]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    targets.reverse();
  };

  const display = (u, width, height, pulse, dim) => {
    gl.useProgram(show.program);
    setShared(show, u);
    gl.uniform1f(show.at('uPulse'), pulse);
    gl.uniform1f(show.at('uDim'), dim);
    gl.uniform1i(show.at('uSim'), 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, targets[0].texture);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  return {
    mode: 'webgl',
    frame({ u, dt, intensity, pulse, dim, width, height, steps = 1 }) {
      resize(width, height);
      for (let i = 0; i < steps; i++) simulate(u, dt, intensity);
      display(u, gl.drawingBufferWidth, gl.drawingBufferHeight, pulse, dim);
    },
    dispose() {
      targets.forEach(t => { gl.deleteTexture(t.texture); gl.deleteFramebuffer(t.framebuffer); });
      gl.deleteBuffer(quad);
      gl.deleteProgram(sim.program);
      gl.deleteProgram(show.program);
    }
  };
};

// Without WebGL: soft additive glows with trails. Much simpler, still alive.
const createCanvasRenderer = (ctx) => ({
  mode: '2d',
  frame({ u, field, width, height, dim, steps = 1 }) {
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(6, 10, 69, ${steps > 1 ? 1 : 0.16 + dim * 0.3})`;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    const glow = (x, y, radius, hue, alpha) => {
      const gradient = ctx.createRadialGradient(x * w, y * h, 0, x * w, y * h, radius);
      const color = hue > 0.5 ? '255, 122, 26' : '51, 65, 242';
      gradient.addColorStop(0, `rgba(${color}, ${alpha})`);
      gradient.addColorStop(1, `rgba(${color}, 0)`);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, w, h);
    };
    const size = Math.max(w, h);
    field.embers().forEach(ember => glow(ember.x, ember.y, size * 0.35, ember.hue, 0.18 * (1 - dim)));
    for (let i = 0; i < MAX_SHADER_IMPULSES; i++) {
      const strength = u.impB[i * 4 + 1];
      if (strength > 0) glow(u.imp[i * 4], 1 - u.imp[i * 4 + 1], size * 0.18, u.impB[i * 4], strength * 0.35);
    }
    ctx.globalCompositeOperation = 'source-over';
  },
  dispose() {}
});

const createRenderer = (canvas) => {
  const options = { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false };
  let gl = null;
  try {
    gl = canvas.getContext('webgl', options) || canvas.getContext('experimental-webgl', options);
  } catch {
    gl = null;
  }
  if (gl) {
    try {
      return createWebGLRenderer(gl);
    } catch (error) {
      // A driver that rejects the shaders: leave the CSS background showing rather than break the page
      console.warn('Dream field WebGL setup failed; showing a still background instead.', error);
      return null;
    }
  }
  let ctx = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    ctx = null;
  }
  return ctx ? createCanvasRenderer(ctx) : null;
};

function DreamField({ field, className = '', reducedMotion = false, dim = 0 }) {
  const canvasRef = useRef(null);
  const dimRef = useRef(dim);
  dimRef.current = dim;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !field) return undefined;
    const renderer = createRenderer(canvas);
    canvas.dataset.mode = renderer ? (reducedMotion ? `${renderer.mode}-still` : renderer.mode) : 'none';
    if (!renderer) return undefined;

    let frameId = null;
    let last = null;
    let disposed = false;
    let lost = false;

    const draw = (dt, steps) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const width = Math.max(1, Math.round(rect.width * DISPLAY_SCALE));
      const height = Math.max(1, Math.round(rect.height * DISPLAY_SCALE));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const viewport = { width: window.innerWidth || rect.width, height: window.innerHeight || rect.height };
      const u = frameUniforms(field, rect, viewport);
      renderer.frame({
        u, field, dt, steps, width: rect.width, height: rect.height,
        intensity: field.intensity, pulse: field.pulse, dim: dimRef.current
      });
    };

    const tick = (timestamp) => {
      if (disposed || lost) return;
      frameId = window.requestAnimationFrame(tick);
      if (document.hidden) {
        last = null;
        return;
      }
      const dt = last === null ? 1 / 60 : Math.min(MAX_DT, (timestamp - last) / 1000);
      last = timestamp;
      draw(dt, 1);
    };

    const onLost = (event) => {
      event.preventDefault();
      lost = true;
      canvas.dataset.mode = 'lost';
    };
    canvas.addEventListener('webglcontextlost', onLost);

    // Let the fluid develop for a moment first so a new window never opens onto an empty field
    draw(1 / 30, reducedMotion ? 150 : 40);
    if (!reducedMotion) frameId = window.requestAnimationFrame(tick);

    const onResize = () => {
      if (reducedMotion) draw(1 / 30, 150);
    };
    window.addEventListener('resize', onResize);

    return () => {
      disposed = true;
      if (frameId !== null) window.cancelAnimationFrame(frameId);
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('webglcontextlost', onLost);
      renderer.dispose();
    };
  }, [field, reducedMotion]);

  return <canvas ref={canvasRef} className={`dreamfield ${className}`.trim()} aria-hidden="true" />;
}

export default DreamField;
