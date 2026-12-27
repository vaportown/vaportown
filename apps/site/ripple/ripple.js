// Water behind the opening of a page. Put `data-ripple` on an element and load this file as a module.
//
// After the first paint it places one canvas behind the content of that element, and the water fades out toward the
// bottom. The page is finished without it: with no WebGL, a lost graphics context, or a wish for more contrast, the
// plain background stays.

/** The water's colours. `strength` is the most it covers of the page, so text keeps 7 to 1 over every colour here. */
export const LOOKS = {
  light: { strength: 0.5, body: [205, 228, 242], sky: [163, 240, 255], sun: [255, 225, 125], glow: [255, 255, 255] },
  // The glow is brighter than the rest and keeps 4.5 to 1. It stays right of the text, over 440 pixels from the middle.
  dark: { strength: 0.39, body: [2, 4, 8], sky: [14, 56, 78], sun: [73, 50, 21], glow: [170, 118, 52] },
};

/**
 * The shortest wait between two frames in milliseconds, at rest and behind a moving pointer. The display adds a little,
 * so the first step is 12 and 30 frames a second. At 12, nearly every pixel changes by less than 2 of 255 levels.
 */
export const STEPS = [[80, 32], [125, 64], [250, 125]];
export const STILL = STEPS.length; // the step after the last one is a picture that stands still

const SPEED = 0.00045; // water seconds in a millisecond
const START = 11; // the still picture shows this moment, when light lies along the right edge
const DENSITY = 0.5; // pixels drawn for each pixel of the page, across and down
const MOST_PIXELS = 600_000;
const CRESTS = 8;
const LIFE = 1650;
const APART = 55;

/** Where to start on this device. */
export function firstStep({ still = false, cores = 8, memory = 8 } = {}) {
  if (still) return STILL;
  return cores <= 2 || memory <= 2 ? 1 : 0;
}

/** Lowers the frame rate when frames take long, and stops before the page could feel slow. */
export class Pace {
  constructor(first = 0) {
    Object.assign(this, { step: first, first, early: 3, slow: 0, stalls: 0, good: 0, raised: false });
  }

  /** Takes one frame: the time spent on it, the gap since the one before, and the wait that was asked for. */
  frame(work, gap, wait) {
    if (this.step === STILL) return;
    work = work > 0 ? work : 0;
    gap = gap > 0 && gap <= 10_000 ? gap : 0; // a longer gap is a computer that slept
    const stalled = Math.max(320, wait * 2.5 + 80);
    const frozen = work >= 280 || gap >= stalled * 1.5;
    if (this.early > 0 && !frozen) return void this.early--; // the first frames wait for the graphics driver
    const stall = work >= 140 || gap >= stalled;
    const late = stall || work > 8 || gap > Math.max(75, wait * 1.5 + 25);
    this.stalls = stall ? this.stalls + 1 : 0;
    this.slow = late ? this.slow + 1 : 0;
    this.good = late ? 0 : this.good + 1;
    if (this.stalls >= 2 || this.slow >= 6) this.#move(1);
    else if (this.good >= 120 && this.step > this.first && !this.raised) {
      this.raised = true; // once, so the rate can't swing up and down
      this.#move(-1);
    }
  }

  #move(by) {
    this.step += by;
    this.slow = this.stalls = this.good = 0;
  }
}

/** Remembers where the pointer went. Each point becomes a small wave that widens and fades. */
export class Wake {
  #points = [];
  #next = null;
  crests = new Float32Array(CRESTS * 4); // x, y, radius, and strength of each wave

  get active() {
    return Boolean(this.#next || this.#points.length);
  }

  clear() {
    this.#points = [];
    this.#next = null;
  }

  move(x, y) {
    if (Number.isFinite(Math.fround(x)) && Number.isFinite(Math.fround(y))) this.#next = { x, y };
  }

  /** Ages the waves and returns how many there are. */
  update(now) {
    const last = this.#points[0];
    if (this.#next && (!last || now - last.at >= APART)) {
      const { x, y } = this.#next;
      const way = last ? Math.hypot(x - last.x, y - last.y) : 0;
      this.#next = null;
      if (!last || way >= 5 || now - last.at >= LIFE) {
        this.#points.unshift({ x, y, at: now, force: 0.55 + 0.45 * Math.min(1, last ? way / (now - last.at) : 0) });
      }
    }
    this.#points = this.#points.filter((point) => now - point.at < LIFE).slice(0, CRESTS);
    this.#points.forEach(({ x, y, at, force }, i) => {
      const age = (now - at) / LIFE;
      // The oldest three fade as new ones arrive, so none is cut off when it leaves the list.
      const pushed = this.#points[i - (CRESTS - 3)];
      const stay = pushed ? Math.max(0, 1 - (now - pushed.at) / (3 * APART)) : 1;
      this.crests.set([x, y, 12 + 145 * age, force * Math.min(1, age * 22) * (1 - age) ** 2 * stay], i * 4);
    });
    return this.#points.length;
  }
}

const CORNERS = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0, 1); }`;

const WATER = `#version 300 es
precision highp float;
uniform vec2 size;       // of the element, in page pixels
uniform float density, time, strength, dark;
uniform vec3 body, sky, sun, glow;
uniform vec4 crests[${CRESTS}];
uniform int count;
out vec4 colour;

float sq(float x) { return x * x; }

vec3 hash(vec2 p) {
  vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xxy + q.yzz) * q.zyx);
}

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f *= f * (3. - 2. * f);
  return mix(mix(hash(i).x, hash(i + vec2(1, 0)).x, f.x), mix(hash(i + vec2(0, 1)).x, hash(i + vec2(1, 1)).x, f.x), f.y);
}

// Small mirrors on the water, one in each cell of a loose grid. Each is bright while it tilts toward the sun.
// They are soft enough that half the page's resolution shows no steps along their edges.
float glints(vec2 p, vec2 cell, vec2 reach, float tilt, float time) {
  p /= cell;
  p.x += .618 * floor(p.y);
  vec3 seed = hash(floor(p));
  float lit = sq(sq(.5 + .5 * sin(tilt + 4.8 * seed.x + 1.1 * sin(time + 6.28 * seed.y))));
  reach.x *= (.45 + .55 * seed.z) * (.7 + .3 * lit);
  vec2 room = max(.5 - reach / cell, 0.);
  vec2 d = (fract(p) - .5 - (seed.yx * 2. - 1.) * room) * cell;
  d.y += (seed.z - .5) * d.x * .16;
  d /= reach;
  return sq(max(0., 1. - dot(d, d))) * (.03 + 1.95 * lit);
}

// The waves behind the pointer. Their fronts light the mirrors they pass.
float wake(vec2 p, float chop) {
  float w = 0.;
  for (int i = 0; i < count; i++) {
    float front = abs(length((p - crests[i].xy) * vec2(.82, 1.17)) - crests[i].z - chop * 12.);
    w = max(w, crests[i].w * (1. - smoothstep(2., 49., front)));
  }
  return w;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y * density - gl_FragCoord.y) / density;
  float x = p.x - size.x * .5, slow = time * .42;

  // Two long swells run down the page. Slanted streaks and a finer grain drift across them.
  float swell = .5 + .32 * sin(dot(p, vec2(-.0036, .0132)) - slow * 1.06 + .5 * sin(x * .0037))
                   + .18 * sin(dot(p, vec2(-.0071, .0201)) - slow * 1.42);
  vec2 drift = mat2(.978, -.208, .208, .978) * vec2(x, p.y) + vec2(41., -8.) * slow;
  vec2 band = drift * vec2(.007, .026);
  float streak = .62 * noise(band) + .38 * noise(mat2(1.6, 1.2, -1.2, 1.6) * band + 7.3);
  float grain = noise(drift * vec2(.05, .16)) - .5;
  float chop = streak - .5 + .22 * grain;
  float w = wake(p, chop);

  // The middle stays quiet for the text. The sun lies on the water along the right edge.
  float edge = smoothstep(.16, .5, abs(x / size.x));
  float along = p.y * .0047 + slow * .22;
  float centre = .88 + .086 * sin(along - 1.02 + .59 * cos(along * .45));
  float path = exp(-sq((p.x - centre * size.x) / clamp(.13 * size.x, 86., 285.) + .5 * chop));
  float pool = exp(-sq((p.y - 245. - 70. * sin(.31 * slow)) / 172.));
  path *= .42 + 1.28 * smoothstep(.2, .82, noise(drift * vec2(.004, .006) + 6.7) + .65 * pool);
  float gather = .14 + smoothstep(.34, .86, streak + .38 * (swell - .5));
  float side = .06 + .94 * edge;

  vec2 face = mat2(.935, -.355, .355, .935) * vec2(x, p.y);
  face += vec2(5.4, 3.4) * swell + vec2(0, 1.5) * chop + vec2(2.5, -2.) * w;
  float tilt = 3.4 * swell + .6 * streak + 1.4 * w + dot(face, vec2(.035, .073)) + 1.25 * sin(p.y * .021 + time);
  float large = glints(face, vec2(38, 8), vec2(18, 2.9), tilt + 2.05 * time, time * .63);
  float small = glints(face + 430., vec2(17, 6.6), vec2(7, 2.4), tilt - 1.9 * time, time);

  float cool = gather * (side + .4 * path) + .7 * w;
  float warm = (1.25 * path * gather * side + 1.3 * w) * max(large, .42 * small);
  float bright = min(1., max(warm * 1.4, max(large * .62, small * .72) * cool));
  bright *= .35 + .65 * smoothstep(30., 150., p.y); // fewer glints behind the navigation
  vec3 light = mix(sky, sun, smoothstep(.08, .4, warm));
  light = mix(light, glow, smoothstep(.6, 1.4, warm) * mix(1., smoothstep(440., 580., x), dark));

  float wash = (.08 + .5 * edge) * (.25 + .35 * smoothstep(.2, .9, swell) + .5 * smoothstep(.2, .85, streak) + .25 * grain);
  wash += .12 * w;
  colour = mix(vec4(mix(body, sky, min(1., .36 * cool)) * wash, wash), vec4(light, 1), bright);
  colour *= strength * (1. - smoothstep(.55, 1., p.y / size.y));
}`;

/** The picture: one program that covers the canvas, and the numbers that change from frame to frame. */
export class Water {
  #gl;
  #program;
  #parallel;
  #at = {};

  constructor(gl) {
    this.#gl = gl;
    this.#parallel = gl.getExtension('KHR_parallel_shader_compile');
    this.#program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, CORNERS], [gl.FRAGMENT_SHADER, WATER]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(this.#program, shader);
    }
    gl.linkProgram(this.#program);
  }

  /** Calls back once it can draw. It never does when the program fails or the context goes away. */
  ready(run) {
    const gl = this.#gl;
    // Asking for the result too early would hold up the page until the compiler is done.
    if (this.#parallel && gl.getProgramParameter(this.#program, this.#parallel.COMPLETION_STATUS_KHR) === false) {
      return void setTimeout(() => this.ready(run), 40);
    }
    if (!gl.getProgramParameter(this.#program, gl.LINK_STATUS)) return;
    gl.useProgram(this.#program);
    run();
  }

  #place(name) {
    return (this.#at[name] ??= this.#gl.getUniformLocation(this.#program, name));
  }

  look(name) {
    const { strength, ...colours } = LOOKS[name];
    this.#gl.uniform1f(this.#place('strength'), strength);
    this.#gl.uniform1f(this.#place('dark'), name === 'dark' ? 1 : 0);
    for (const [part, rgb] of Object.entries(colours)) this.#gl.uniform3fv(this.#place(part), rgb.map((v) => v / 255));
  }

  /** Takes the element's size in page pixels. This empties the canvas, so draw right after it. */
  resize(width, height) {
    const { canvas } = this.#gl;
    const density = Math.min(DENSITY, Math.sqrt(MOST_PIXELS / (width * height)));
    canvas.width = Math.max(1, Math.round(width * density));
    canvas.height = Math.max(1, Math.round(height * density));
    this.#gl.viewport(0, 0, canvas.width, canvas.height);
    this.#gl.uniform2f(this.#place('size'), width, height);
    this.#gl.uniform1f(this.#place('density'), density);
  }

  draw(time, count = 0, crests) {
    this.#gl.uniform1f(this.#place('time'), time);
    this.#gl.uniform1i(this.#place('count'), count);
    if (count) this.#gl.uniform4fv(this.#place('crests'), crests);
    this.#gl.drawArrays(this.#gl.TRIANGLES, 0, 3);
  }
}

/** Puts the water behind one element. */
export function ripple(host) {
  if (matchMedia('(prefers-contrast: more), (forced-colors: active)').matches) return;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none';
  const options = { antialias: false, depth: false, powerPreference: 'low-power' };
  let gl = canvas.getContext('webgl2', { ...options, failIfMajorPerformanceCaveat: true });
  const software = !gl; // there is no graphics chip, so every frame would cost processor time
  gl ??= canvas.getContext('webgl2', options);
  if (!gl) return;

  const dark = matchMedia('(prefers-color-scheme: dark)');
  const theme = () => document.documentElement.dataset.theme ?? (dark.matches ? 'dark' : 'light');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const wake = new Wake();
  let water, pace, time = START, last = 0, timer = 0, frame = 0, seen = false, losses = 0, width = 0, height = 0;

  const choosePace = () => {
    pace = new Pace(firstStep({
      still: software || calm.matches || navigator.connection?.saveData,
      cores: navigator.hardwareConcurrency,
      memory: navigator.deviceMemory,
    }));
  };

  const draw = (now = performance.now()) => water?.draw(time, wake.update(now), wake.crests);

  /** Starts or stops, whichever fits what the person can see now. */
  const settle = () => {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    last = 0; // a pause isn't a slow frame
    if (water && seen && !document.hidden && pace.step < STILL) next(0);
  };

  /** Leaves one picture without the pointer's waves. */
  const stay = () => {
    wake.clear();
    draw();
    settle();
  };

  // A timer asks for a frame only when one is due. The display would offer many more than the water needs.
  const next = (spent) => {
    const wait = STEPS[pace.step][wake.active ? 1 : 0];
    timer = setTimeout(() => ask(wait), wait - spent);
  };
  const ask = (wait) => (frame = requestAnimationFrame((now) => tick(now, wait)));

  const tick = (now, wait) => {
    // After a pause a browser can hand out the frame that has just passed. Drawing in it would raise the rate.
    if (last && now - last < wait) return ask(wait);
    const began = performance.now();
    const gap = last && now - last;
    last = now;
    time += Math.min(gap, 100) * SPEED; // at the lowest rates the water slows down, and doesn't jump
    draw(now);
    pace.frame(performance.now() - began, gap, wait);
    if (pace.step === STILL) stay();
    else next(performance.now() - now);
  };

  const measure = () => {
    const { clientWidth, clientHeight } = host;
    if (!clientWidth || !clientHeight || (clientWidth === width && clientHeight === height)) return;
    [width, height] = [clientWidth, clientHeight];
    water?.resize(width, height);
    draw();
  };

  const show = (made) => {
    water = made;
    water.look(theme());
    width = height = 0;
    measure();
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    host.style.isolation = 'isolate';
    host.append(canvas);
    if (pace.step < STILL) canvas.animate({ opacity: [0, 1] }, 1200);
    settle();
  };

  const prepare = () => {
    if (gl.isContextLost()) return;
    const made = new Water(gl);
    made.ready(() => show(made));
  };

  canvas.addEventListener('webglcontextlost', (event) => {
    water = null;
    settle();
    canvas.remove(); // some browsers draw a broken picture in its place
    if (losses++ < 2) event.preventDefault(); // this asks for a new context
  });
  canvas.addEventListener('webglcontextrestored', prepare);
  const recolor = () => {
    water?.look(theme());
    draw();
  };
  dark.addEventListener('change', recolor);
  window.addEventListener('themechange', recolor);
  calm.addEventListener('change', () => { choosePace(); stay(); });
  document.addEventListener('visibilitychange', settle);
  host.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || event.buttons || pace.step === STILL) return;
    const box = host.getBoundingClientRect();
    wake.move(event.clientX - box.left, event.clientY - box.top);
  }, { passive: true });
  new IntersectionObserver((entries) => { seen = entries.at(-1).isIntersecting; settle(); }).observe(host);
  new ResizeObserver(measure).observe(host);
  choosePace();
  prepare();
}

// Wait for the first paint, and then for a quiet moment, so the water never delays the page.
if (globalThis.document && PerformanceObserver.supportedEntryTypes.includes('paint')) {
  new PerformanceObserver((list, observer) => {
    if (!list.getEntriesByName('first-contentful-paint').length) return;
    observer.disconnect();
    const start = () => {
      const host = document.querySelector('[data-ripple]');
      if (host) ripple(host);
    };
    // Without a limit, Chromium sometimes doesn't call back on a page that stands still until something moves.
    if (globalThis.requestIdleCallback) requestIdleCallback(start, { timeout: 1000 });
    else setTimeout(start);
  }).observe({ type: 'paint', buffered: true });
}
