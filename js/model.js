(() => {
"use strict";
// The hill itself, as a block of land you can pick up and turn. WebGL 2, no library.
//
// The shape is survey data, cut square like a relief model: ground on top, bare sides, a thin
// base and its shadow. The light is a low sun in the south-west, worked out properly, shadows
// and all, so it stays put as the block turns. The colours are a guess from height and steepness
// (grass, then bracken, then heather, rock where it's steep). From above, the contours come through.

const SUN = [225, 27];               // bearing and height in the sky, degrees
const DEPTH = 0.34;                  // how strongly near things look bigger
const LOW = 8, HIGH = 89;            // tilt in degrees: nearly level, looking down on a map
const NEAR = 3;                      // how far you can zoom in
const CUT = 0.8;                     // how much of the survey square the block uses
const THICK = 0.05, BASE = 0.03, LIP = 1.03;      // least depth of land, depth of the base, how far it sticks out. All relative to the block
const rad = Math.PI / 180;
// The helicopter's route: when (0 to 1), how far from the summit, how high above it. In half-widths of the block
const FLIGHT = [[0, 1.5, 0.9], [0.22, 0.86, 0.34], [0.45, 0.56, 0.22], [0.66, 0.62, 0.36], [0.86, 0.12, 1.9], [1, 0.1, 2.05]], FLIGHT_TIME = 17000;
const ease = k => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };
const RUN_TIME = 21000, RUN = 0.68, TURN = 0.92;      // the fell runner: all of it, then when they reach the top and when they've seen the view
/** A smooth run through one column of the route. */
function along(t, column) {
  const i = Math.max(0, FLIGHT.findIndex(f => f[0] >= t) - 1), [a, b] = [FLIGHT[i], FLIGHT[i + 1]], wide = b[0] - a[0], k = (t - a[0]) / wide;
  const lean = j => { const p = FLIGHT[Math.max(0, j - 1)], n = FLIGHT[Math.min(FLIGHT.length - 1, j + 1)]; return j === 0 || j === FLIGHT.length - 1 ? 0 : (n[column] - p[column]) / (n[0] - p[0]); };
  return (2 * k ** 3 - 3 * k ** 2 + 1) * a[column] + (k ** 3 - 2 * k ** 2 + k) * wide * lean(i) + (3 * k ** 2 - 2 * k ** 3) * b[column] + (k ** 3 - k ** 2) * wide * lean(i + 1);
}

const VERTEX = `#version 300 es
in vec4 at;            // east, north, height, sunlight reaching it (0 to 1)
in vec4 lie;           // slope as a normal, and how open to the sky it is
in float kind;         // 0 ground, 1 top of a side, 1.5 foot of a side, 2 base, 3 shadow
uniform mat4 camera;
uniform float side, low, stretch, grow;
out vec3 spot; out vec3 normal; out float sunlit; out float open; out float part;
void main() {
  float z = kind < 1.25 ? side * ${THICK} + (at.z - low) * stretch * grow : kind < 1.75 ? 0.0 : at.z;
  gl_Position = camera * vec4(at.xy, z, 1.0);
  spot = at.xyz; normal = lie.xyz; sunlit = at.w; open = lie.w; part = kind;
}`;
const FRAGMENT = `#version 300 es
precision highp float;
in vec3 spot; in vec3 normal; in float sunlit; in float open; in float part;
uniform sampler2D slopes;
uniform float fine;
uniform float gap, density, surveyed, radius, side, low, high, map, stretch, wild;
uniform vec3 sun, paper;
uniform vec4 shadow;   // the helicopter's: where, how big, how far round the rotor is
uniform vec2 nose;     // which way it's pointing
out vec4 ink;
const vec3 INK = vec3(0.098, 0.102, 0.090), RUST = vec3(0.71, 0.27, 0.11);
float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
}
float patches(vec2 p) { return noise(p) * 0.5 + noise(p * 2.1 + 7.0) * 0.3 + noise(p * 4.3 + 3.0) * 0.2; }
float chopper(vec2 at) {
  vec2 q = at - shadow.xy; q = vec2(q.x * nose.y - q.y * nose.x, dot(q, nose)) / shadow.z;
  vec2 r = vec2(cos(shadow.w) * q.x - sin(shadow.w) * q.y, sin(shadow.w) * q.x + cos(shadow.w) * q.y);
  float body = min(length(q / vec2(0.34, 0.62)) - 1.0, max(abs(q.x) - 0.07, abs(q.y + 0.85) - 0.75)), tail = max(abs(q.x) - 0.26, abs(q.y + 1.5) - 0.09);
  float blades = max(min(abs(r.x), abs(r.y)) - 0.05, length(q) - 1.35), edge = 0.07;
  return max(1.0 - smoothstep(-edge, edge, min(min(body, tail), blades)), 0.18 * (1.0 - smoothstep(1.25, 1.4, length(q))));
}
float line(float every, float width) {
  float v = spot.z / every, perPixel = max(fwidth(v), 1e-5);
  float away = abs(fract(v - 0.5) - 0.5) / perPixel;
  return (1.0 - smoothstep(width * 0.5 - 0.5, width * 0.5 + 0.5, away)) * (1.0 - smoothstep(0.2, 0.5, perPixel));
}
void main() {
  if (part > 2.5) {                                   // the shadow it throws on the page
    vec2 q = abs(spot.xy - side * 0.045) - side * ${LIP};
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
    float shade = 0.34 * (1.0 - smoothstep(-0.05 * side, 0.20 * side, d)) + 0.16 * (1.0 - smoothstep(-0.02 * side, 0.05 * side, d));
    ink = vec4(mix(paper, vec3(0.24, 0.22, 0.15), shade), 1.0); return;
  }
  if (part > 1.75) { ink = vec4(vec3(0.150, 0.155, 0.135) * (0.75 + 0.55 * max(dot(normal, sun), 0.0) + 0.5 * normal.z), 1.0); return; }
  if (part > 0.5) {                                   // cut sides, with the contours carried down them like layers of card
    vec3 card = vec3(0.835, 0.780, 0.655) * (0.70 + 0.42 * max(dot(normal, sun), 0.0) + 0.05 * normal.x);
    ink = vec4(mix(card, INK, max(line(gap, 0.8 * density) * 0.16, line(gap * 5.0, density) * 0.34)), 1.0); return;
  }
  // Where the survey's good enough, light every pixel from it, so banks and crags catch the sun
  vec3 lie = normal;
  if (fine > 0.5) { vec2 g = texture(slopes, (spot.xy / radius * 0.5 + 0.5) * (1.0 - 1.0 / float(textureSize(slopes, 0).x)) + 0.5 / float(textureSize(slopes, 0).x)).rg * 2.0 - 1.0; lie = vec3(g, sqrt(max(0.02, 1.0 - dot(g, g)))); }
  vec2 p = spot.xy / radius + 40.0;
  float broad = patches(p * 7.0), small = patches(p * 34.0), grain = noise(p * 190.0);
  float up = (spot.z - low) / (high - low) + (broad - 0.5) * 0.34, steep = length(lie.xy) / max(lie.z, 0.01) / stretch;

  vec3 land = mix(vec3(0.50, 0.56, 0.31), vec3(0.62, 0.62, 0.36), small);                                  // pasture
  land = mix(land, mix(vec3(0.43, 0.48, 0.25), vec3(0.55, 0.52, 0.29), small), smoothstep(0.12, 0.36, up));    // rough grass
  land = mix(land, mix(vec3(0.56, 0.40, 0.22), vec3(0.47, 0.42, 0.24), small), smoothstep(0.40, 0.66, up) * smoothstep(0.30, 0.62, broad + small * 0.3) * wild);   // bracken
  land = mix(land, mix(vec3(0.39, 0.30, 0.27), vec3(0.45, 0.41, 0.25), small), smoothstep(0.68, 0.95, up) * 0.8 * wild);   // heather
  land = mix(land, vec3(0.56, 0.53, 0.46), smoothstep(0.52, 0.78, steep + (small - 0.5) * 0.3) * 0.75);        // rock
  land *= 0.93 + 0.14 * grain;

  vec3 n = normalize(lie);
  float sunny = max(dot(n, sun), 0.0) * sunlit;
  vec3 light = vec3(0.50, 0.53, 0.57) * (0.62 + 0.38 * n.z) * open + vec3(1.34, 1.15, 0.86) * sunny;
  vec3 hill = land * light;
  if (shadow.z > 0.0) hill *= 1.0 - 0.62 * chopper(spot.xy);
  float lines = max(line(gap, 0.9 * density) * 0.55, line(gap * 5.0, 1.5 * density) * 0.9);
  float known = 1.0 - smoothstep(-0.004, 0.004, (spot.z - surveyed) / (high - low));                            // the reveal: contours climb the hill
  hill = mix(hill, INK, lines * max(mix(0.04, 0.72, map), known * 0.62));
  float front = 1.0 - smoothstep(0.9, 2.2, abs(spot.z - surveyed) / max(fwidth(spot.z), 1e-4) / density);
  hill = mix(hill, RUST, front * step(surveyed, high) * step(low, surveyed));
  ink = vec4(mix(vec3(dot(hill, vec3(0.3, 0.59, 0.11))), hill, 0.86), 1.0);
}`;

/** Heights between grid points, on a smooth curve rather than straight lines. */
function sampler({ size, heights, radius, unit = 0.1 }) {
  const get = (i, j) => heights[Math.min(size - 1, Math.max(0, j)) * size + Math.min(size - 1, Math.max(0, i))] * unit;
  const curve = (a, b, c, d, t) => b + t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))) / 2;
  return (x, y) => {
    const u = (x / radius + 1) / 2 * (size - 1), v = (y / radius + 1) / 2 * (size - 1);
    const i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j;
    const row = k => curve(get(i - 1, k), get(i, k), get(i + 1, k), get(i + 2, k), s);
    return curve(row(j - 1), row(j), row(j + 1), row(j + 2), t);
  };
}

/** Which way every bit of ground faces, as a picture for the graphics card. */
function facings({ size, heights, radius, unit = 0.1 }, stretch) {
  const out = new Uint8Array(size * size * 4), k = stretch * unit * (size - 1) / (4 * radius);
  for (let j = 0, o = 0; j < size; j++) for (let i = 0; i < size; i++, o += 4) {
    const w = j * size + Math.max(0, i - 1), e = j * size + Math.min(size - 1, i + 1), s = Math.max(0, j - 1) * size + i, n = Math.min(size - 1, j + 1) * size + i;
    const x = (heights[w] - heights[e]) * k, y = (heights[s] - heights[n]) * k, l = Math.hypot(x, y, 1);
    out[o] = (x / l * 0.5 + 0.5) * 255; out[o + 1] = (y / l * 0.5 + 0.5) * 255; out[o + 3] = 255;
  }
  return out;
}

const sunward = [Math.sin(SUN[0] * rad) * Math.cos(SUN[1] * rad), Math.cos(SUN[0] * rad) * Math.cos(SUN[1] * rad), Math.sin(SUN[1] * rad)];

function build(land, stretch, cells) {
  const at = sampler(land), R = land.radius, verts = [], tris = [], e = R / 80, { size, heights, unit = 0.1 } = land;
  // Straight-line heights: rougher, but quick enough to ask for a million times
  const quick = (x, y) => {
    const u = (x / R + 1) / 2 * (size - 1), v = (y / R + 1) / 2 * (size - 1);
    if (u < 0 || v < 0 || u >= size - 1 || v >= size - 1) return -Infinity;
    const i = u | 0, j = v | 0, s = u - i, t = v - j, k = j * size + i;
    return ((heights[k] * (1 - s) + heights[k + 1] * s) * (1 - t) + (heights[k + size] * (1 - s) + heights[k + size + 1] * s) * t) * unit;
  };
  const step = R / 45, [sx, sy] = [Math.sin(SUN[0] * rad), Math.cos(SUN[0] * rad)], climb = Math.tan(SUN[1] * rad) / stretch;
  /** Walk towards the sun and see if anything's in the way. Soft-edged, as shadows are. */
  const sunlight = (x, y, h) => {
    let clear = 1;
    for (let d = step; d < R * 0.9; d += step) {
      const over = (quick(x + sx * d, y + sy * d) - h - climb * d) * stretch / (d * 0.09 + step * 0.25);
      if (over > -1) clear = Math.min(clear, -over);
      if (clear <= 0) return 0;
    }
    return Math.max(0, clear);
  };
  /** Hollows see less sky than tops do. */
  const openness = (x, y, h) => {
    let sum = 0;
    for (let i = 0; i < 8; i++) { const q = quick(x + Math.sin(i * Math.PI / 4) * R * 0.09, y + Math.cos(i * Math.PI / 4) * R * 0.09); sum += q === -Infinity ? h : q; }
    return Math.min(1.15, Math.max(0.55, 1 - (sum / 8 - h) * stretch / (R * 0.05)));
  };
  const S = R * CUT, n = cells + 1, on = i => (i / cells * 2 - 1) * S;
  let low = Infinity, high = -Infinity;
  const put = (x, y, z, sun, nx, ny, nz, open, kind) => verts.push(x, y, z, sun, nx, ny, nz, open, kind) / 9 - 1;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = on(i), y = on(j), h = at(x, y);
    low = Math.min(low, h); high = Math.max(high, h);
    put(x, y, h, sunlight(x, y, h),
      (at(x - e, y) - at(x + e, y)) / (2 * e) * stretch, (at(x, y - e) - at(x, y + e)) / (2 * e) * stretch, 1, openness(x, y, h), 0);
  }
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
    const a = j * n + i;
    tris.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
  }
  // Four cut sides
  const foot = low - S * THICK / stretch;
  for (const [nx, ny] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) for (let i = 0; i < n; i++) {
    const x = nx ? nx * S : on(i), y = ny ? ny * S : on(i), k = put(x, y, at(x, y), 1, nx, ny, 0, 1, 1);
    put(x, y, foot, 1, nx, ny, 0, 1, 1.5);
    if (i) tris.push(k - 2, k - 1, k, k, k - 1, k + 1);
  }
  // The base, then the shadow under it
  const L = S * LIP, d = -S * BASE, quad = (a, b, c, e, n, kind) => { const k = put(...a, 1, ...n, 1, kind); put(...b, 1, ...n, 1, kind); put(...c, 1, ...n, 1, kind); put(...e, 1, ...n, 1, kind); tris.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  quad([-L, -L, 0], [L, -L, 0], [L, L, 0], [-L, L, 0], [0, 0, 1], 2);
  for (const [nx, ny] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
    const p = [nx * L - ny * L, ny * L + nx * L], q = [nx * L + ny * L, ny * L - nx * L];
    quad([...q, d], [...p, d], [...p, 0], [...q, 0], [nx, ny, 0], 2);
  }
  const far = S * 1.5;
  quad([-far, -far, d], [far, -far, d], [far, far, d], [-far, far, d], [0, 0, 1], 3);
  return { top: land.top || [0, 0], verts: new Float32Array(verts), tris: new Uint32Array(tris), R, S, low, high, at };
}

/** One canvas, one block of land.
 *  `pin` is a label for the summit, shown once it's been surveyed. `flags` are { x, y, el } in metres
 *  from the middle, each an element to keep in place. `turned` hears about every move.
 *  `zooms` lets people pinch, scroll or press + and - to get closer. The summit comes to the middle as they do.
 *  `flown` hears when the helicopter takes off (true) and lands (false), and the same for the fell runner.
 *  `ran` hears how the run's going: { slope, climbed, top }.
 *  `margin` is [top, side, bottom] in pixels, kept clear of the block. */
function makeModel(canvas, plate, { pin, flags = [], lost, turned, stretch: STRETCH = 2.5, gap, cells = 220, view = 27, wild = 1, margin = [20, 16, 20], idles = false, level = false, zooms = false, flown, ran }) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(program, s);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  for (const [name, count, from] of [["at", 4, 0], ["lie", 4, 16], ["kind", 1, 32]]) {
    const i = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, count, gl.FLOAT, false, 36, from);
  }
  gl.enable(gl.DEPTH_TEST);
  const slopes = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, slopes);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 0, 255]));
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.generateMipmap(gl.TEXTURE_2D);
  const u = Object.fromEntries(["camera", "shadow", "nose", "radius", "side", "grow", "stretch", "gap", "density", "surveyed", "low", "high", "map", "wild", "sun", "paper", "fine"].map(n => [n, gl.getUniformLocation(program, n)]));
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const pole = plate.appendChild(Object.assign(document.createElement("i"), { className: "leader pole", hidden: true }));

  const paper = getComputedStyle(plate).getPropertyValue("--ground").trim().match(/\w\w/g).map(x => parseInt(x, 16) / 255);

  let gliding = false, mesh = null, grow = 1, surveyed = 0, idle = false, bearing = 0, tilt = view, spin = 0, due = 0, open = false, glide = null, fits = {}, zoom = 1, pulling = 0, trip = null;

  /** Where a point lands before scaling. h is in metres above the foot of the block, stretched. */
  const flat = (x, y, z, b, t) => {
    const right = x * Math.cos(b) - y * Math.sin(b), ahead = x * Math.sin(b) + y * Math.cos(b), w = 1 + DEPTH * (ahead * Math.cos(t) - z * Math.sin(t)) / mesh.R;
    return [right / w, (z * Math.cos(t) + ahead * Math.sin(t)) / w];
  };
  /** The room the block needs at this tilt whichever way it's turned, so it doesn't breathe in and out as it goes round. */
  function extent() {
    const key = Math.round(tilt);
    return fits[key] ||= (() => {
      let wide = 0, top = -Infinity, bottom = Infinity;
      const S = mesh.S, up = h => S * THICK + (h - mesh.low) * STRETCH, L = S * LIP;
      for (let b = 0; b < 360; b += 10) {
        for (const [x, y] of [[-L, -L], [L, -L], [L, L], [-L, L]]) { const p = flat(x, y, -S * BASE, b * rad, tilt * rad); wide = Math.max(wide, Math.abs(p[0])); bottom = Math.min(bottom, p[1]); top = Math.max(top, p[1]); }
        for (let i = -1; i <= 1; i += .5) for (let j = -1; j <= 1; j += .5) top = Math.max(top, flat(i * S, j * S, up(mesh.at(i * S, j * S)), b * rad, tilt * rad)[1]);
      }
      return { wide, top, bottom };
    })();
  }

  function draw() {
    due = 0;
    if (!mesh || !open) return;
    const W = canvas.clientWidth, H = canvas.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2);
    if (!W || !H) return;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
    const [roof, edge, foot] = typeof margin === "function" ? margin(W, H) : margin, t0 = extent(), room = H - roof - foot;
    const whole = Math.min((W / 2 - edge) / t0.wide, room / (t0.top - t0.bottom)) * (1 + 0.2 * Math.min(1, Math.max(0, (tilt - 70) / 19)));   // a square on its feet needs less room
    let scale = whole, x0 = W / 2, y0 = roof + (room - (t0.top - t0.bottom) * whole) / 2 + t0.top * whole;      // where the middle of the block sits
    if (zoom > 1) {
      const [a, b] = flat(...mesh.top, mesh.S * THICK + (mesh.at(...mesh.top) - mesh.low) * STRETCH * grow, bearing * rad, tilt * rad), near = Math.min(1, zoom - 1);
      const x = x0 + a * whole * (1 - near), y = (y0 - b * whole) * (1 - near) + (roof + room / 2) * near;
      scale = whole * zoom; x0 = x - a * scale; y0 = y + b * scale;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(...paper, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const eye = camera(W, H, scale, x0, y0);
    gl.uniformMatrix4fv(u.camera, false, eye.matrix);
    gl.uniform4f(u.shadow, ...(trip && !trip.route ? shadowOf(eye) : [0, 0, 0, 0])); gl.uniform2f(u.nose, trip?.nose[0] || 0, trip?.nose[1] || 1);
    gl.uniform1f(u.radius, mesh.R); gl.uniform1f(u.side, mesh.S); gl.uniform1f(u.grow, grow);
    gl.uniform1f(u.stretch, STRETCH); gl.uniform1f(u.low, mesh.low); gl.uniform1f(u.high, mesh.high); gl.uniform1f(u.wild, wild);
    gl.uniform1f(u.map, Math.min(1, Math.max(0, (eye.pitch - 40) / 35))); gl.uniform3f(u.sun, ...sunward); gl.uniform3f(u.paper, ...paper);
    gl.uniform1f(u.surveyed, mesh.low + (mesh.high - mesh.low) * (surveyed * 1.04 - 0.02));
    gl.uniform1f(u.gap, gap || (mesh.high - mesh.low < 140 ? 5 : mesh.high - mesh.low < 230 ? 10 : 20)); gl.uniform1f(u.density, dpr);
    gl.drawElements(gl.TRIANGLES, mesh.tris.length, gl.UNSIGNED_INT, 0);

    const project = (x, y, h) => {
      const [a, b] = flat(x, y, mesh.S * THICK + (h - mesh.low) * STRETCH * grow, bearing * rad, tilt * rad);
      return [x0 + a * scale, y0 - b * scale];
    };
    if (pin) {
      const [px, py] = project(mesh.top[0], mesh.top[1], mesh.at(...mesh.top)), shown = surveyed >= 1 && !trip, top = Math.max(6, py - (W < 700 ? 14 : 30) - pin.offsetHeight);
      pin.hidden = pole.hidden = !shown;
      pin.style.left = `${Math.max(8, Math.min(W - pin.offsetWidth - 8, px - pin.offsetWidth / 2))}px`; pin.style.top = `${top}px`;
      pole.style.left = `${px}px`; pole.style.top = `${top + pin.offsetHeight}px`; pole.style.height = `${Math.max(0, py - top - pin.offsetHeight)}px`;
    }
    const taken = [];
    // Flags: nearest first, and a name only where it won't sit on another
    const placed = flags.map(f => { const [x, y] = project(f.x, f.y, mesh.at(f.x, f.y)); return { ...f, sx: x, sy: y }; }).sort((a, b) => b.sy - a.sy);
    taken.push(...placed.map(f => [f.sx - 4, f.sy - 9, f.sx + 4, f.sy, f]));
    for (const f of placed) {
      f.el.style.transform = `translate(${f.sx.toFixed(1)}px, ${f.sy.toFixed(1)}px)`;
      const w = Number(f.el.dataset.wide ||= f.el.firstElementChild.offsetWidth);
      // Above, right, left or below: whichever's free, starting with where it was so it doesn't hop about
      const spots = [[-w / 2, -40], [12, -18], [-w - 12, -18], [-w / 2, 5]], was = +f.el.dataset.spot || 0;
      let box, spot = [was, 0, 1, 2, 3].find(i => {
        const x = f.sx + spots[i][0], y = f.sy + spots[i][1];
        box = [x - 2, y, x + w + 2, y + 21];
        return x > 2 && x + w < W - 2 && !taken.some(t => t[4] !== f && box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1]);
      });
      const clash = spot === undefined;
      f.el.classList.toggle("quiet", clash);
      if (!clash) {
        if (spot !== +f.el.dataset.spot) f.el.dataset.spot = spot;
        f.el.firstElementChild.style.transform = `translate(${spots[spot][0]}px, ${spots[spot][1]}px)`;
      }
      if (!clash) taken.push([...box, f]);
    }
    canvas.dataset.bearing = Math.round((bearing % 360 + 360) % 360);
    turned?.(eye.heading, tilt, zoom);
  }
  const ask = () => { due ||= requestAnimationFrame(draw); };

  /* ---- the camera ----
     On the block it's a long way off with a long lens. The helicopter is the same camera flown in close with a short one. */
  const mix = (a, b, k) => a + (b - a) * k;
  function camera(W, H, scale, x0, y0) {
    const far = mesh.R / DEPTH, b = bearing * rad, t = tilt * rad, S = mesh.S;
    let from = [-far * Math.sin(b) * Math.cos(t), -far * Math.cos(b) * Math.cos(t), far * Math.sin(t)], to = [0, 0, 0], lens = scale * far, roll = 0;
    if (trip) {
      const m = trip.up, f = trip.route ? stride(trip.t) : fix(trip.t);
      from = from.map((v, i) => mix(v, f.from[i], m)); to = to.map((v, i) => mix(v, f.to[i], m));
      lens = Math.exp(mix(Math.log(lens), Math.log(Math.max(W, H * 1.15) * (trip.route ? 0.66 : 0.8)), m)); x0 = mix(x0, W / 2, m); y0 = mix(y0, H / 2, m); roll = f.roll * m;
      trip.nose = f.nose;
      if (trip.route) from[2] = Math.max(from[2], ground(from[0], from[1]) + mesh.S * 0.03);
    }
    const d = to.map((v, i) => v - from[i]), l = Math.hypot(...d), F = d.map(v => v / l), flatly = Math.hypot(F[0], F[1]) || 1e-6;
    const R0 = [F[1] / flatly, -F[0] / flatly, 0], U0 = [-F[2] * F[0] / flatly, -F[2] * F[1] / flatly, flatly], c = Math.cos(roll), s = Math.sin(roll);
    const R = R0.map((v, i) => v * c + U0[i] * s), U = U0.map((v, i) => v * c - R0[i] * s), dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
    const near = S * 0.03, back = mesh.R * 9, A = (back + near) / (back - near), B = -2 * back * near / (back - near), fx = lens * 2 / W, fy = lens * 2 / H, ox = 2 * x0 / W - 1, oy = 1 - 2 * y0 / H, e = dot(from, F);
    const matrix = [];
    for (let i = 0; i < 3; i++) matrix.push(R[i] * fx + F[i] * ox, U[i] * fy + F[i] * oy, F[i] * A, F[i]);
    matrix.push(-dot(from, R) * fx - e * ox, -dot(from, U) * fy - e * oy, -e * A + B, -e);
    return { matrix, from, heading: trip ? Math.atan2(F[0], F[1]) / rad : bearing, pitch: Math.asin(-F[2]) / rad };
  }
  const ground = (x, y) => { const S = mesh.S, c = v => Math.min(S, Math.max(-S, v)); return S * THICK + (mesh.at(c(x), c(y)) - mesh.low) * STRETCH; };
  /** Where the helicopter is and what it's looking at. */
  function fix(t) {
    const S = mesh.S, [px, py] = trip.over, out = along(t, 1) * S, u = Math.min(1, t / 0.86), go = u - Math.sin(u * 2 * Math.PI) * 0.09, a = (trip.away + 360 * go) * rad, lead = Math.sin(Math.min(1, u * 1.04) * Math.PI) ** 2;
    const side = [-Math.cos(a), Math.sin(a)], i = t * (trip.floor.length - 1), j = Math.floor(i), floor = mix(trip.floor[j], trip.floor[Math.min(j + 1, trip.floor.length - 1)], i - j);
    return {
      from: [px - out * Math.sin(a), py - out * Math.cos(a), Math.max(trip.top + along(t, 2) * S, floor)],
      to: [px + side[0] * lead * S * 0.3, py + side[1] * lead * S * 0.3, trip.top - S * 0.24 * lead],
      nose: [mix(Math.sin(a), side[0], lead), mix(Math.cos(a), side[1], lead)].map((v, _, n) => v / Math.hypot(...n)), roll: lead * 0.1,
    };
  }
  /** Follow the sun's rays down from the helicopter to the ground. */
  function shadowOf({ from: [x, y, z] }) {
    const S = mesh.S, step = S * 0.012;
    for (let i = 0; i < 400; i++) {
      x -= sunward[0] * step; y -= sunward[1] * step; z -= sunward[2] * step;
      if (z < ground(x, y)) return Math.abs(x) < S && Math.abs(y) < S ? [x, y, S * 0.045 * trip.up, performance.now() * 0.02 % 6.283] : [0, 0, 0, 0];
    }
    return [0, 0, 0, 0];
  }
  /* ---- the fell runner ---- */
  /** A sensible way up: from a low edge of the block to the summit, going round the worst of it. */
  function wayUp() {
    const S = mesh.S, n = 57, at = i => (i / (n - 1) * 2 - 1) * 0.93 * S, size = n * n, h = new Float64Array(size), cost = new Float64Array(size).fill(Infinity), next = new Int32Array(size).fill(-1), done = new Uint8Array(size);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = mesh.at(at(i), at(j));
    const near = v => Math.round((v / (0.93 * S) + 1) / 2 * (n - 1));
    let top = near(mesh.top[1]) * n + near(mesh.top[0]);
    for (let turn = 0; turn < 3; turn++) for (const d of [1, -1, n, -n, n + 1, n - 1, 1 - n, -n - 1]) if (h[top + d] > h[top]) top += d;      // the grid's own top, nearby
    cost[top] = 0;
    const steps = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1], [2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [1, -2], [-1, 2], [-1, -2]], cell = at(1) - at(0);
    for (;;) {
      let k = -1; for (let q = 0; q < size; q++) if (!done[q] && cost[q] < Infinity && (k < 0 || cost[q] < cost[k])) k = q;
      if (k < 0) break;
      done[k] = 1;
      const i = k % n, j = (k - i) / n;
      for (const [a, b] of steps) {
        const x = i + a, y = j + b, q = y * n + x; if (x < 0 || y < 0 || x >= n || y >= n || done[q]) continue;
        const far = Math.hypot(a, b) * cell, slope = (h[q] - h[k]) / far, c = cost[k] + far * (1 + 16 * slope * slope);
        if (c < cost[q]) { cost[q] = c; next[q] = k; }
      }
    }
    const rim = [...cost.keys()].filter(q => { const i = q % n, j = (q - i) / n; return !i || !j || i === n - 1 || j === n - 1; }).sort((a, b) => h[a] - h[b]);
    const from = rim.slice(0, rim.length >> 2).reduce((a, b) => cost[b] < cost[a] ? b : a);
    const path = []; for (let q = from; q >= 0; q = next[q]) path.push([at(q % n), at((q - q % n) / n)]);
    return path;
  }
  /** Bunched-up numbers smoothed out, ends left where they are. */
  const soften = (list, wide) => list.map((_, i) => { const r = Math.min(wide, i, list.length - 1 - i); let sum = 0, all = 0; for (let k = -r; k <= r; k++) { const w = 1 + r - Math.abs(k); sum += list[i + k] * w; all += w; } return sum / all; });
  function planRun() {
    const S = mesh.S, path = wayUp(), M = 240, far = [0];
    path.forEach((p, i) => { if (i) far.push(far[i - 1] + Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1])); });
    const long = far[far.length - 1], spot = d => { let i = 1; while (i < far.length - 1 && far[i] < d) i++; const k = Math.min(1, (d - far[i - 1]) / (far[i] - far[i - 1])); return path[i - 1].map((v, c) => mix(v, path[i][c], k)); };
    let pts = Array.from({ length: M + 1 }, (_, i) => spot(long * i / M));
    const x = soften(pts.map(p => p[0]), 16), y = soften(pts.map(p => p[1]), 16), h = x.map((_, i) => mesh.at(x[i], y[i]));
    const step = i => Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]) || 1e-6, slope = soften(h.map((_, i) => i ? (h[i] - h[i - 1]) / step(i) : (h[1] - h[0]) / step(1)), 6);
    // Slower where it's steep (Tobler's rule for walkers), but never at a standstill
    const when = [0]; for (let i = 1; i <= M; i++) when.push(when[i - 1] + step(i) / Math.max(0.3, Math.exp(-3.5 * Math.abs(slope[i] + 0.05))));
    const z = soften(x.map((_, i) => ground(x[i], y[i])), 5), ahead = 26;
    const hx = soften(x.map((_, i) => i + ahead <= M ? x[i + ahead] - x[i] : x[M] - x[M - ahead]), 10), hy = soften(y.map((_, i) => i + ahead <= M ? y[i + ahead] - y[i] : y[M] - y[M - ahead]), 10);
    const lift = soften(z.map((_, i) => i + ahead <= M ? (z[i + ahead] - z[i]) / (Math.hypot(x[i + ahead] - x[i], y[i + ahead] - y[i]) || 1) : 0), 14).map(v => Math.max(-0.45, Math.min(0.55, v * 0.8 - 0.17)));
    let up = 0; const climbed = h.map((v, i) => up += i ? Math.max(0, v - h[i - 1]) : 0);
    return { x, y, z, hx, hy, lift, slope, climbed, when: when.map(v => v / when[M]), M };
  }
  /** Where the runner is, and which way they're looking. */
  function stride(t) {
    const S = mesh.S, r = trip.route, u = Math.min(1, t / RUN); let i = 1; while (i < r.M && r.when[i] < u) i++;
    const k = Math.min(1, Math.max(0, (u - r.when[i - 1]) / (r.when[i] - r.when[i - 1] || 1))), get = a => mix(a[i - 1], a[i], k), l = Math.hypot(get(r.hx), get(r.hy)) || 1;
    const swing = 2 * Math.PI * ease((t - RUN) / (TURN - RUN)), c = Math.cos(swing), s = Math.sin(swing), a = get(r.hx) / l, b = get(r.hy) / l, hx = a * c + b * s, hy = b * c - a * s;
    const beat = still.matches ? 0 : 1 - ease((t - RUN + 0.03) / 0.03), foot = t * RUN_TIME / 1000 * Math.PI * 2.7, high = S * (0.05 + 0.05 * ease((t - RUN) / 0.1)), tall = mix(get(r.lift), -0.24, ease((t - RUN + 0.1) / 0.14));
    trip.now = { slope: get(r.slope), climbed: get(r.climbed), top: t >= RUN - 0.01 };
    const from = [get(r.x), get(r.y), get(r.z) + high + Math.abs(Math.sin(foot)) * S * 0.0045 * beat];
    return { from, to: [from[0] + hx * S * 0.5, from[1] + hy * S * 0.5, from[2] + tall * S * 0.5], nose: [hx, hy], roll: Math.sin(foot) * 0.007 * beat };
  }
  function fly(onFoot = false) {
    if (!mesh || !open || trip) return;
    cancelAnimationFrame(glide); cancelAnimationFrame(pulling); spin = 0; idle = gliding = false; grow = 1; if (surveyed) surveyed = 1;
    const time = onFoot ? RUN_TIME : FLIGHT_TIME, S = mesh.S, over = mesh.top.map(v => v * 0.75), started = performance.now();
    trip = { t: 0, up: 0, over, away: bearing, nose: [0, 1], floor: [0], top: ground(...mesh.top), route: onFoot ? planRun() : null };
    // Height to keep above, all the way round, with the bumps taken out
    if (!onFoot) {
    const raw = Array.from({ length: 121 }, (_, i) => { const { from: [x, y] } = fix(i / 120); let h = 0; for (let k = 0; k < 9; k++) h = Math.max(h, ground(x + (k % 3 - 1) * S * 0.12, y + (Math.floor(k / 3) - 1) * S * 0.12)); return h + S * 0.14; });
    const high = raw.map((_, i) => Math.max(...raw.slice(Math.max(0, i - 7), i + 8)));
    trip.floor = high.map((_, i) => { const near = high.slice(Math.max(0, i - 7), i + 8); return near.reduce((a, b) => a + b) / near.length; });
    }
    flown?.(true, onFoot);
    const mine = trip, step = now => {
      if (trip !== mine) return;
      const gone = Math.max(0, now - started); mine.t = Math.min(1, gone / time);
      if (mine.t > (onFoot ? TURN + 0.01 : 0.9)) land(1700);
      mine.up = mine.down ? mine.was * (1 - ease((now - mine.down) / mine.ms)) : ease(gone / 2600);
      if (mine.down && now - mine.down >= mine.ms) { trip = null; flown?.(false); draw(); return; }
      draw(); if (mine.now) ran?.(mine.now); requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  /** Back to the block from wherever it's got to. */
  function land(ms = 900) { if (trip && !trip.down) Object.assign(trip, { down: performance.now(), was: trip.up, ms }); }

  /** Ease to a bearing and tilt, the short way round. `also` is told how far along we are. */
  function go(toBearing, toTilt, ms, also) {
    cancelAnimationFrame(glide); spin = 0;
    const b0 = bearing, t0 = tilt, db = ((toBearing - b0) % 360 + 540) % 360 - 180;
    if (still.matches) { bearing = toBearing; tilt = toTilt; also?.(1); draw(); return Promise.resolve(); }
    gliding = true;
    return new Promise(done => {
      const start = performance.now();
      const step = now => {
        const k = Math.min(1, Math.max(0, (now - start) / ms)), e = 1 - (1 - k) ** 3;
        bearing = b0 + db * e; tilt = t0 + (toTilt - t0) * e; also?.(k);
        gliding = k < 1 && open; draw();
        if (gliding) glide = requestAnimationFrame(step); else done();
      };
      glide = requestAnimationFrame(step);
    });
  }
  const closer = to => { zoom = Math.min(NEAR, Math.max(1, to)); ask(); };
  /** Ease in or out, without stopping the block turning. */
  function pull(by) {
    const from = zoom, to = Math.min(NEAR, Math.max(1, zoom * by)), start = performance.now();
    cancelAnimationFrame(pulling); grow = 1;
    if (still.matches) return closer(to);
    const step = now => { const k = Math.min(1, Math.max(0, (now - start) / 260)); closer(from * (to / from) ** (1 - (1 - k) ** 3)); if (k < 1 && open) pulling = requestAnimationFrame(step); };
    pulling = requestAnimationFrame(step);
  }
  /** Turn slowly until someone takes hold, and carry on a while after they let go. */
  let then = 0, rest = 0;
  function drift(now) {
    if (!idle || !open || still.matches) return;
    const r = canvas.getBoundingClientRect();
    if (then && r.bottom > 0 && r.top < innerHeight) { bearing += Math.min(50, now - then) * 0.0055; draw(); }
    then = now; glide = requestAnimationFrame(drift);
  }
  const settle = () => { clearTimeout(rest); if (idles) rest = setTimeout(() => { if (held || !open) return; idle = true; then = 0; drift(); }, 2500); };
  function coast() {
    if (Math.abs(spin) < 0.03 || !open) return;
    bearing += spin; spin *= 0.95; draw(); glide = requestAnimationFrame(coast);
  }

  /* dragging: the land follows your finger */
  let held = null, pinch = null;
  const fingers = new Map(), apart = () => { const [a, b] = [...fingers.values()]; return Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)); };
  canvas.addEventListener("webglcontextlost", () => {              // phones do this to pages left in the background
    pole.remove(); open = false; lost();
  }, { once: true });
  canvas.addEventListener("pointerdown", e => {
    land();
    if (zooms) {
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size === 2) {                                     // two fingers: closer or further, no turning
        try { canvas.setPointerCapture(e.pointerId); } catch { /* fine */ }
        cancelAnimationFrame(pulling); pinch = { apart: apart(), zoom }; spin = 0; return;
      }
    }
    if (held) return;
    cancelAnimationFrame(glide); clearTimeout(rest); spin = 0; idle = gliding = false; grow = 1; if (surveyed) surveyed = 1; held = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
    try { canvas.setPointerCapture(e.pointerId); } catch { /* handed over mid-drag */ }
  });
  canvas.addEventListener("pointermove", e => {
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch) { if (fingers.size === 2) closer(pinch.zoom * apart() / pinch.apart); return; }
    if (!held || e.pointerId !== held.id) return;
    const dx = e.clientX - held.x, dy = e.clientY - held.y, by = dx * 200 / Math.max(360, Math.min(900, canvas.clientWidth));
    bearing += by; if (!level) tilt = Math.min(HIGH, Math.max(LOW, tilt + dy * 0.35));
    spin = e.timeStamp > held.t ? by * 16 / (e.timeStamp - held.t) * 0.6 + spin * 0.4 : spin;
    held = { id: held.id, x: e.clientX, y: e.clientY, t: e.timeStamp };
    ask();
  });
  const drop = e => {
    fingers.delete(e.pointerId);
    if (pinch) {                                                    // wait for both to lift, or the last one would yank the block round
      if (!fingers.size) { pinch = null; held = null; }
      return;
    }
    if (!held || e.pointerId !== held.id) return;
    if (e.timeStamp - held.t > 80 || still.matches) spin = 0;
    held = null; glide = requestAnimationFrame(coast); settle();
  };
  canvas.addEventListener("pointerup", drop);
  canvas.addEventListener("pointercancel", drop);
  // Scrolling out past the whole block scrolls the page instead
  if (zooms) canvas.addEventListener("wheel", e => {
    const by = Math.exp(-e.deltaY * (e.deltaMode ? 16 : 1) * (e.ctrlKey ? 0.01 : 0.0016));
    if (by < 1 && zoom === 1 && !e.ctrlKey) return;
    e.preventDefault(); land(); cancelAnimationFrame(pulling); grow = 1; closer(zoom * by);
  }, { passive: false });
  canvas.addEventListener("keydown", e => {
    const by = zooms && !e.ctrlKey && !e.metaKey && { "+": 1.5, "=": 1.5, "-": 1 / 1.5 }[e.key];
    if (by) { e.preventDefault(); land(); return pull(by); }
    const move = { ArrowLeft: [-15, 0], ArrowRight: [15, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key];
    if (!move) return;
    e.preventDefault(); land(); idle = false; grow = 1; settle();
    go(bearing + move[0], Math.min(HIGH, Math.max(LOW, tilt + move[1])), 180);
  });

  return {
    get open() { return open; },
    start(land, from) {
      if (land.steps) { let h = 0; land.heights = land.steps.map(s => h += s); delete land.steps; }
      mesh = build(land, STRETCH, land.fine ? Math.round(cells * 1.2) : cells); fits = {};
      gl.uniform1f(u.fine, land.fine ? 1 : 0);
      if (land.fine) {
        gl.bindTexture(gl.TEXTURE_2D, slopes);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, land.size, land.size, 0, gl.RGBA, gl.UNSIGNED_BYTE, facings(land, STRETCH));
        gl.generateMipmap(gl.TEXTURE_2D);
      }
      gl.bufferData(gl.ARRAY_BUFFER, mesh.verts, gl.STATIC_DRAW);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.tris, gl.STATIC_DRAW);
      open = true; idle = gliding = false; bearing = from; tilt = view; grow = zoom = 1; surveyed = 0; if (trip) { trip = null; flown?.(false); } pinch = held = null; fingers.clear(); cancelAnimationFrame(pulling);
      draw();
    },
    /** The land comes up out of the block. */
    rise: () => { const to = bearing; if (!still.matches) { bearing -= 50; grow = 0; } return go(to, view, 1100, k => { grow = 1 - (1 - k) ** 3; }); },
    /** The same, then keep turning. */
    async show() { await this.rise(); if (!open || held) return; idle = true; then = 0; drift(); },
    /** The answer: come round to where you were standing while the contours climb to the top. */
    survey: to => { const near = zoom; land(); grow = 1; cancelAnimationFrame(pulling); pinch = null; return go(to, Math.min(Math.max(tilt, 20), 34), 1500, k => { surveyed = k; zoom = 1 + (near - 1) * (1 - k) ** 3; }); },
    /** Already answered. */
    known() { surveyed = 1; draw(); },
    pull, fly: () => fly(), run: () => fly(true), land: () => land(),
    get flying() { return !!trip; },
    turn: by => go(bearing + by, tilt, 420),
    face: (to, up = tilt) => go(to, up, 700),
    tip: to => go(bearing, to, 700),
    get gliding() { return gliding; },
    get tilt() { return tilt; },
    get bearing() { return bearing; },
    view,
    stop() { open = idle = false; if (trip) { trip = null; flown?.(false); } cancelAnimationFrame(glide); clearTimeout(rest); held = null; pole.hidden = true; },
    redraw: draw,
  };
}

Object.assign(Hills, { makeModel, CUT, NEAR });
})();
