// 1000 red blood cells that spell BLOODTEST. Cell n is the test twice(n).
import { LETTERS, GAP } from './cells.js'

const N = 1000, RADIUS = .058
const RINGS = 14, SPOKES = 30

/** The measured shape of a red blood cell (Evans and Fung), as half the thickness at radius r. */
const half = r => .5 * Math.sqrt(Math.max(0, 1 - r * r)) * (.207 + 2.003 * r * r - 1.123 * r ** 4) * 1.25

function mesh() {
  const v = [], ix = []
  for (const side of [1, -1]) {
    const base = v.length / 4
    for (let i = 0; i <= RINGS; i++) {
      const r = Math.sin(i / RINGS * Math.PI / 2)  // more rings near the edge, where the surface turns
      for (let j = 0; j < SPOKES; j++) {
        const a = j / SPOKES * Math.PI * 2
        v.push(Math.cos(a) * r, Math.sin(a) * r, side * half(r), r)
      }
    }
    for (let i = 0; i < RINGS; i++) for (let j = 0; j < SPOKES; j++) {
      const a = base + i * SPOKES + j, b = base + i * SPOKES + (j + 1) % SPOKES
      ix.push(a, a + SPOKES, b, b, a + SPOKES, b + SPOKES)
    }
  }
  return [new Float32Array(v), new Uint16Array(ix)]
}

const VERT = `#version 300 es
layout(location=0) in vec4 p;
layout(location=1) in vec4 at;    // x, y, depth, size
layout(location=2) in vec3 pose;  // axis, tilt, life
uniform vec2 view; uniform bool shade;
out vec3 n; out float r; out float life; out vec2 q;
vec3 turn(vec3 v) {
  vec3 k = vec3(cos(pose.x), sin(pose.x), 0.);
  float c = cos(pose.y), s = sin(pose.y);
  return v * c + cross(k, v) * s + k * dot(k, v) * (1. - c);
}
float slope(float r) {
  float s = sqrt(max(1. - r * r, .002)), f = .207 + 2.003 * r * r - 1.123 * r * r * r * r;
  return .625 * (-r / s * f + s * (4.006 * r - 4.492 * r * r * r));
}
void main() {
  float side = p.z < 0. ? -1. : 1.;
  vec2 dir = p.w > .001 ? p.xy / p.w : vec2(0.);
  n = turn(normalize(vec3(-dir * slope(p.w), 1.) * vec3(1., 1., side)));
  r = p.w; life = pose.z; q = p.xy;
  vec3 w = turn(p.xyz) * at.w;
  if (shade) w = vec3(p.xy * at.w * vec2(1.25, mix(1.25, .8, clamp(pose.y - .6, 0., 1.))) + vec2(.3, .5) * at.w, 0.);
  vec2 c = (at.xy + w.xy) / view * 2. - 1.;
  gl_Position = vec4(c.x, -c.y, shade ? .99 : -(at.z + w.z) / 2000., 1.);
}`
const FRAG = `#version 300 es
precision highp float;
in vec3 n; in float r; in float life; in vec2 q;
uniform bool shade;
out vec4 color;
void main() {
  if (shade) {
    float a = smoothstep(1., .35, length(q)) * mix(.12, .3, life);
    color = vec4(vec3(.36, .07, .02) * a, a);
    return;
  }
  vec3 m = normalize(n); if (m.z < 0.) m = -m;
  vec3 l = normalize(vec3(-.5, -.72, .62));
  float d = dot(m, l), wrap = clamp(d * .62 + .38, 0., 1.);
  float edge = pow(1. - m.z, 2.4);
  float thin = smoothstep(.75, 0., r);
  float shine = pow(max(dot(m, normalize(l + vec3(0., 0., 1.))), 0.), 34.);
  vec3 red = mix(vec3(.30, .008, .035), vec3(.80, .075, .10), wrap);
  red += vec3(.12, .035, .03) * thin + vec3(.34, .05, .05) * edge * (.35 + wrap) + vec3(1., .72, .62) * shine * .42;
  vec3 pale = mix(vec3(.70, .47, .33), vec3(.99, .90, .76), wrap) + shine * .18;
  color = vec4(mix(pale, red, life), 1.);
}`

export function blood(hero, canvas, title) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true })
  if (!gl) return null
  const still = matchMedia('(prefers-reduced-motion: reduce)')

  const program = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const s = gl.createShader(type)
    gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(program, s)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.useProgram(program)
  const uView = gl.getUniformLocation(program, 'view'), uShade = gl.getUniformLocation(program, 'shade')

  const instances = new Float32Array(N * 7), buffer = gl.createBuffer()
  const bind = verts => {
    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    for (const [slot, size, from] of [[1, 4, 0], [2, 3, 16]]) {
      gl.enableVertexAttribArray(slot); gl.vertexAttribPointer(slot, size, gl.FLOAT, false, 28, from); gl.vertexAttribDivisor(slot, 1)
    }
    return vao
  }
  const [verts, index] = mesh()
  const flat = bind(new Float32Array([-1, -1, 0, 1, 1, -1, 0, 1, -1, 1, 0, 1, 1, 1, 0, 1]))
  const solid = bind(verts)
  gl.bufferData(gl.ARRAY_BUFFER, instances.byteLength, gl.DYNAMIC_DRAW)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW)

  const cells = Array.from({ length: N }, () => ({
    x: 0, y: 0, vx: 0, vy: 0, z: Math.random() * 60, axis: Math.random() * 6.28, lean: .1 + Math.random() ** 2 * .75,
    tilt: 0, turn: 0, life: 1, alive: true, wait: 0, hx: 0, hy: 0, fx: 0, fy: 0, size: .93 + Math.random() * .14, down: false,
  }))
  cells.forEach(c => { c.turn = c.axis; c.tilt = c.lean })

  let W = 0, H = 0, R = 0, arrived = false
  function layout() {
    const box = hero.getBoundingClientRect(), s = Math.min(devicePixelRatio || 1, 2)
    const lines = [...title.children].map(l => l.getBoundingClientRect())
    const before = [W, H]
    W = box.width; H = box.height
    canvas.width = Math.round(W * s); canvas.height = Math.round(H * s)
    gl.viewport(0, 0, canvas.width, canvas.height)
    let n = 0
    for (const [line, from, to] of [[lines[0], 0, 5], [lines[1], 5, 9]]) {
      const cap = line.height
      R = cap * RADIUS
      let x = line.left - box.left + R * .6
      for (const { width, at } of LETTERS.slice(from, to)) {
        for (let i = 0; i < at.length; i += 2, n++) {
          cells[n].hx = x + at[i] * cap
          cells[n].hy = line.top - box.top + at[i + 1] * cap
        }
        x += (width + GAP) * cap
      }
    }
    // Every cell also owns a place in the sediment. They lie flat and stack like coins.
    const cols = Math.max(8, Math.floor(W / (R * 1.75))), high = Array(cols * 3).fill(0)
    for (const c of cells) {
      let best = 0, score = Infinity
      for (let k = 0; k < 5; k++) {
        const col = Math.max(0, Math.min(cols - 1, Math.round(c.hx / W * cols + (Math.random() - .5) * cols * .45)))
        const slot = col * 3 + Math.floor(Math.random() * 3)
        if (high[slot] < score) { score = high[slot]; best = slot }
      }
      high[best]++
      const depth = best % 3
      c.fx = (Math.floor(best / 3) + .5 + (depth - 1) * .3 + (Math.random() - .5) * .25) / cols * W
      c.fy = H - R * .3 - score * R * .56 - (2 - depth) * R * .18
      c.fz = depth * 80 + score
    }
    if (!arrived) {
      arrived = true
      for (const c of cells) {
        if (still.matches) { c.x = c.hx; c.y = c.hy; continue }
        c.x = -R * 3 - Math.random() * W * .35
        c.y = H * (.25 + Math.random() * .3)
        c.wait = .1 + (1 - c.hx / W) * .45 + Math.random() * .4
      }
    } else if (before[0] !== W || before[1] !== H) {
      for (const c of cells) { c.x = c.alive ? c.hx : c.fx; c.y = c.alive ? c.hy : c.fy; c.vx = c.vy = 0; c.down = !c.alive }
    }
  }

  const pointer = { x: -1e4, y: -1e4 }, waves = []
  let clock = 0

  function step(dt) {
    clock += dt
    const reach = Math.max(R * 6.5, 46)
    for (let i = waves.length; i--;) if (clock - waves[i].t > 1.4) waves.splice(i, 1)
    for (const c of cells) {
      if (c.wait > 0) {
        c.wait -= dt
        if (c.wait > 0) { if (!c.alive || c.life > .9) { if (c.x < 0) continue } }
        else if (!c.alive) { c.vx += (Math.random() - .5) * R * 14; c.vy -= R * (6 + Math.random() * 16); c.down = false }
      }
      const falling = !c.alive && c.wait <= 0
      c.life += ((falling ? 0 : c.alive && c.wait > 0 && c.life < .5 ? 0 : 1) - c.life) * Math.min(1, dt * 9)
      let ax = 0, ay = 0
      if (falling && !c.down) {
        ay = R * 170
        ax = (c.fx - c.x) * 9 - c.vx * 2.4
        if (c.y >= c.fy && c.vy > 0) {
          c.y = c.fy
          if (c.vy < R * 22) c.down = true
          c.vy *= -.28; c.vx *= .5
        }
      } else {
        const [tx, ty] = c.alive && !(c.wait > 0 && c.life < .5) ? [c.hx, c.hy] : falling || c.life < .5 ? [c.fx, c.fy] : [c.hx, c.hy]
        ax = (tx - c.x) * 42 - c.vx * 9.5
        ay = (ty - c.y) * 42 - c.vy * 9.5
      }
      const dx = c.x - pointer.x, dy = c.y - pointer.y, d = Math.hypot(dx, dy) || 1
      if (d < reach) {
        const f = (1 - d / reach) ** 2 * R * 620
        ax += dx / d * f; ay += dy / d * f
      }
      for (const w of waves) {
        const ex = c.x - w.x, ey = c.y - w.y, e = Math.hypot(ex, ey) || 1, front = (clock - w.t) * 1500
        const hit = Math.exp(-(((e - front) / 70) ** 2)) * R * 900 * Math.exp(-(clock - w.t) * 2.2)
        ax += ex / e * hit; ay += ey / e * hit
      }
      c.vx += ax * dt; c.vy += ay * dt
      c.x += c.vx * dt; c.y += c.vy * dt
      const speed = Math.hypot(c.vx, c.vy) / R, rest = falling && c.down
      c.tilt += ((rest ? 1.28 + c.lean * .2 : c.lean + Math.min(speed * .05, 2.4)) - c.tilt) * Math.min(1, dt * 8)
      c.turn += ((rest ? (c.lean - .4) * .5 : c.axis + Math.sin(clock * .5 + c.axis * 3) * .25) - c.turn) * Math.min(1, dt * 5)
    }
  }
  function settle() {  // the end state, for people who asked for less motion
    for (const c of cells) {
      c.wait = c.vx = c.vy = 0
      c.x = c.alive ? c.hx : c.fx; c.y = c.alive ? c.hy : c.fy
      c.life = +c.alive; c.down = !c.alive
      c.tilt = c.alive ? c.lean : 1.28 + c.lean * .2; c.turn = c.alive ? c.axis : (c.lean - .4) * .5
    }
  }
  function draw() {
    // Two quick swells and a pause, running outwards from the middle.
    const thump = t => { t = ((t % 1.5) + 1.5) % 1.5; return Math.exp(-(((t - .1) / .07) ** 2)) + .6 * Math.exp(-(((t - .36) / .08) ** 2)) }
    cells.forEach((c, i) => {
      const beat = still.matches ? 0 : c.life * thump(clock - Math.abs(c.hx - W / 2) / W * .5) * .07
      instances.set([c.x, c.y, c.down ? c.fz : c.z + 260, R * 1.02 * c.size * (1 + beat), c.turn, c.tilt, c.life], i * 7)
    })
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, instances)
    gl.uniform2f(uView, W, H)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.uniform1i(uShade, 1); gl.bindVertexArray(flat)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, N)
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND)
    gl.uniform1i(uShade, 0); gl.bindVertexArray(solid)
    gl.drawElementsInstanced(gl.TRIANGLES, index.length, gl.UNSIGNED_SHORT, 0, N)
  }

  let frame = 0, last = 0, seen = true
  const tick = now => {
    frame = requestAnimationFrame(tick)
    let dt = Math.min((now - last) / 1000, .05)
    last = now
    for (; dt > 0; dt -= 1 / 120) step(Math.min(dt, 1 / 120))
    draw()
  }
  function wake() {
    cancelAnimationFrame(frame)
    if (still.matches) { settle(); draw() }
    else if (seen) { last = performance.now(); frame = requestAnimationFrame(tick) }
  }
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake() }).observe(hero)
  new ResizeObserver(() => { layout(); if (still.matches) settle(); draw() }).observe(hero)
  still.addEventListener('change', wake)
  canvas.addEventListener('webglcontextlost', () => { cancelAnimationFrame(frame); hero.classList.replace('live', 'plain') })

  const place = e => { const b = hero.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top] }
  hero.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') [pointer.x, pointer.y] = place(e) })
  hero.addEventListener('pointerleave', () => { pointer.x = pointer.y = -1e4 })
  hero.addEventListener('click', e => {
    if (still.matches || e.target.closest('a, button')) return
    const [x, y] = place(e)
    waves.push({ x, y, t: clock })
  })

  layout()
  wake()
  return {
    /** Shows one run. `failed(n)` says whether twice(n) failed. */
    show(failed) {
      cells.forEach((c, n) => {
        const alive = !failed(n)
        if (alive === c.alive) return
        c.alive = alive
        c.wait = n / N * .55 + Math.random() * .12  // tests finish in order
      })
      if (still.matches) wake()
    },
  }
}
