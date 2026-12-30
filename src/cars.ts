import { BufferAttribute, BufferGeometry, Color, CylinderGeometry, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshPhongMaterial, SphereGeometry, TorusGeometry, Vector2 } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { roundel } from './roundel'
import { Batch, flat, shade } from './Shapes'
import type { Colour, Place } from './Shapes'
import { CAR } from './game/Car'
import type { Car, CarDef, Model } from './game/Car'

const DARK = 0x26272d, BLACK = 0x15161a, CHROME = 0xd3d8dd, STEEL = 0x8f959d, RED = 0xd8352c, CREAM = 0xf3ead6, YELLOW = 0xffbe3d, SMOKE = 0x223240, LEATHER = 0x8a5533, IRON = 0x4a4d57
const BODY = 0xffffff // in the painted parts, white is whatever colour the car is
/** A pair of wheels: how far along the car, how far out, their radius, and half their width (m). */
interface Axle { z: number; x: number; r: number; half: number; /** How many spokes, how wide each is, and their colour. */ spokes: [number, number, number] }
/** What a body sits on, from back to front. `arch` is the gap round each wheel, or nothing if they are out in the open. `well` is how deep the holes for them go (m from the middle). */
interface Chassis { axles: [Axle, Axle]; arch?: number; well: number }

type V = [x: number, y: number, z: number]
type Keys = number | [at: number, value: number][]
type Line = (at: number) => number
const pair = (f: (side: number) => void) => { f(-1); f(1) }
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const steps = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => mix(a, b, i / n))
/** A smooth line through some points that never overshoots them. */
function line(keys: Keys): Line {
  if (typeof keys === 'number') return () => keys
  const n = keys.length, d = keys.slice(1).map(([x, y], i) => (y - keys[i][1]) / (x - keys[i][0]))
  const m = keys.map((_, i) => i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]))
  return at => {
    if (at <= keys[0][0]) return keys[0][1]
    if (at >= keys[n - 1][0]) return keys[n - 1][1]
    const i = keys.findIndex(([x]) => x > at) - 1, w = keys[i + 1][0] - keys[i][0], t = (at - keys[i][0]) / w, u = 1 - t
    return keys[i][1] * (1 + 2 * t) * u * u + m[i] * w * t * u * u + keys[i + 1][1] * t * t * (3 - 2 * t) - m[i + 1] * w * t * t * u
  }
}

/** The lines a body is drawn from, each along the car from back to front (m). */
interface Lines {
  z: [back: number, front: number]
  /** Half the width at its widest, the sill, where the sides turn into the top, and the height along the middle. */
  waist: Keys; low: Keys; shoulder: Keys; deck: Keys
  /** How square the shoulders are, how far the sides lean in, and how much the arches swell. */
  square: number; lean: number; flare?: number
  /** Raised front wings, and how far out they are. */
  wing?: [x: number, height: Keys]
  /** The cockpit, from back to front. */
  pit: [number, number]
}
/** The glass and roof on top. `sides`, `rear` and `screen` are where the windows are. */
interface Top { z: [number, number]; height: Keys; base: Keys; edge: Keys; rear?: [number, number]; screen: [number, number]; sides: [number, number][] }
type Pick = (k: number, j: number) => [Batch, Colour]

/** Everything that goes into a car, sorted by what it is made of. */
class Kit {
  /** Painted, matt, shiny, and see-through. */
  paint = new Batch(); trim = new Batch(); shine = new Batch(); glass = new Batch()
  head = new Batch(); tail = new Batch()
  badges: { p: number[]; uv: number[] } = { p: [], uv: [] }
  readonly on: Chassis
  constructor(on: Chassis) { this.on = on }
  private lines!: Lines
  private waist!: Line; private low!: Line; private shoulder!: Line; private deck!: Line; private wing!: Line
  private roof?: { height: Line; base: Line; edge: Line }

  /** Half the width of the body at a height. */
  side = (y: number, z: number) => {
    const lo = this.low(z), hi = this.shoulder(z), mid = mix(lo, hi, 0.58), w = this.waist(z) + (this.lines.flare ?? 0) * this.on.axles.reduce((n, a) => n + Math.exp(-(((z - a.z) / (a.r + 0.05)) ** 2)), 0)
    return w - (y < mid ? 0.07 * ((mid - y) / (mid - lo)) ** 2 : this.lines.lean * Math.min(1, (y - mid) / (hi - mid)) ** 2)
  }
  /** Height of the bodywork, without the roof. */
  top = (x: number, z: number) => {
    const s = this.shoulder(z), edge = this.side(s, z), u = Math.min(1, Math.abs(x) / edge), p = this.lines.square
    return s + (this.deck(z) - s) * (1 - u ** p) ** (1 / p) + this.wing(z) * Math.exp(-(((Math.abs(x) - (this.lines.wing?.[0] ?? 0)) / 0.17) ** 2))
  }
  /** Height of the roof and windows. */
  over = (x: number, z: number) => {
    const { height, base, edge } = this.roof!, foot = this.top(base(z), z) - 0.03, rim = mix(foot, height(z), 0.84), u = Math.min(1, Math.abs(x) / edge(z))
    return rim + (height(z) - rim) * (1 - u ** 3) ** (1 / 3)
  }

  /** Joins rings of points into a surface, on both sides of the car. Each ring goes from the middle underneath, out and up to the middle on top. */
  private skin(rings: V[][], pick: Pick) {
    const lots = new Map<Batch, Map<Colour, number[]>>()
    const lot = ([b, c]: [Batch, Colour]) => { let m = lots.get(b); if (!m) lots.set(b, m = new Map()); let p = m.get(c); if (!p) m.set(c, p = []); return p }
    for (let k = 0; k < rings.length - 1; k++) for (let j = 0; j < rings[k].length - 1; j++) {
      const a = rings[k][j], b = rings[k][j + 1], c = rings[k + 1][j + 1], d = rings[k + 1][j], p = lot(pick(k, j))
      for (const [q, r, s] of [[a, b, c], [a, c, d]]) { p.push(...q, ...r, ...s); p.push(-q[0], q[1], q[2], -s[0], s[1], s[2], -r[0], r[1], r[2]) }
    }
    for (const [b, m] of lots) for (const [c, p] of m) b.add(solid(p), c)
  }
  body(l: Lines) {
    this.lines = l; [this.waist, this.low, this.shoulder, this.deck] = [l.waist, l.low, l.shoulder, l.deck].map(line); this.wing = line(l.wing?.[1] ?? 0)
    const [z0, z1] = l.z, { arch: gap, well } = this.on, holes = gap === undefined ? [] : this.on.axles.map(a => ({ z: a.z, y: a.r, r: a.r + gap })), across = [0.985, 0.95, 0.89, 0.8, 0.7, 0.62, 0.62, 0.45, 0.25, 0], FIRST = 10 + 6
    // Slices are closer round the arches. There are two in the same place where an arch or the cockpit starts, one each side of the step.
    type Hole = typeof holes[number]
    const cuts: { z: number; arch?: Hole; pit: boolean }[] = [], inPit = (z: number) => z > l.pit[0] && z < l.pit[1]
    for (const a of holes) for (const t of steps(0, Math.PI, 14)) cuts.push({ z: a.z - Math.cos(t) * a.r, arch: a, pit: false })
    for (const a of holes) for (const s of [-1, 1]) cuts.push({ z: a.z + s * (a.r + 1e-5), pit: false })
    l.pit.forEach((z, i) => { for (const s of [-1, 1]) cuts.push({ z: z + s * 1e-5, pit: i ? s < 0 : s > 0 }) })
    for (const z of steps(z0, z1, 40)) if (cuts.every(c => Math.abs(c.z - z) > 0.025)) cuts.push({ z, arch: holes.find(a => Math.abs(a.z - z) < a.r), pit: inPit(z) })
    cuts.sort((a, b) => a.z - b.z)
    const slice = ({ z, arch, pit }: typeof cuts[number]): V[] => {
      const lo = this.low(z), hi = this.shoulder(z), e = arch ? Math.max(lo, arch.y + Math.sqrt(Math.max(0, arch.r ** 2 - (z - arch.z) ** 2))) : lo, out = this.side(hi, z)
      return [[0, lo, z], [Math.min(well, out * 0.9), lo, z], [Math.min(well, out * 0.9), e > lo ? Math.min(e, this.top(well, z) - 0.03) : e, z], ...steps(e, hi, 6).map((y): V => [this.side(y, z), y, z]), ...across.map((u, i): V => [u * out, pit && i > 5 ? this.low(z) + 0.25 : this.top(u * out, z), z])]
    }
    const rings = cuts.map(slice), ends = (at: number, way: number) => steps(0, Math.PI / 2, 5).slice(1).map(t => { // the nose and tail are rounded off
      const r = 0.1, cy = (this.low(at) + this.deck(at)) / 2, pull = r * (1 - Math.cos(t)), w = this.waist(at), h = (this.deck(at) - this.low(at)) / 2
      return slice({ z: at, pit: false }).map(([x, y]): V => [x * (1 - pull / w), cy + (y - cy) * (1 - pull / h), at + way * r * Math.sin(t)])
    })
    const back = ends(z0, -1).reverse(), front = ends(z1, 1), flat = (r: V[]): V[] => r.map(([, , z]) => [0, (this.low(z) + this.deck(z)) / 2, z])
    const all = [flat(back[0]), ...back, ...rings, ...front, flat(front[front.length - 1])], skip = back.length + 1
    this.skin(all, (k, j) => j < 3 && k > back.length && k < all.length - front.length - 1 ? [this.trim, BLACK] : j >= FIRST - 1 && (cuts[k - skip]?.pit || cuts[k + 1 - skip]?.pit) ? [this.trim, 0x33343c] : [this.paint, BODY])
    for (const a of holes) this.onSide(steps(0.08, Math.PI - 0.08, 18).map(t => [a.z - Math.cos(t) * (a.r + 0.02), a.y + Math.sin(t) * (a.r + 0.02)]), 0.04, this.paint, shade(BODY, 0.72), 0.01)
    return this
  }
  cabin(t: Top) {
    const height = line(t.height), base = line(t.base), edge = line(t.edge), within = (r: [number, number] | undefined, z: number) => !!r && z > r[0] && z < r[1]
    this.roof = { height, base, edge }
    const marks = [...t.z, ...t.screen, ...(t.rear ?? []), ...t.sides.flat()], cuts = [...marks, ...steps(...t.z, 30).filter(z => marks.every(m => Math.abs(m - z) > 0.03))].sort((a, b) => a - b)
    const rings = cuts.map(z => {
      const foot = this.top(base(z), z) - 0.03, rim = this.over(edge(z), z)
      return [...[0, 0.1, 0.3, 0.6, 0.88, 1].map((v): V => [mix(base(z), edge(z), v) + 0.025 * Math.sin(v * Math.PI), mix(foot, rim, v), z]), ...[0.985, 0.95, 0.88, 0.74, 0.6, 0.45, 0.3, 0].map((u): V => [u * edge(z), this.over(u * edge(z), z), z])]
    })
    this.skin(rings, (k, j) => {
      const z = (cuts[k] + cuts[k + 1]) / 2
      return j > 0 && j < 4 && t.sides.some(s => within(s, z)) || j > 7 && (within(t.screen, z) || within(t.rear, z)) ? [this.glass, SMOKE] : [this.paint, BODY]
    })
    // Black rubber round the windscreen, and two wipers.
    const [a, b] = t.screen, up = (x: number, z: number, lift = 0.02): V => [x, this.over(x, z) + lift, z]
    pair(s => this.rod(up(s * 0.22 + 0.2, b - 0.04), up(s * 0.22 - 0.2, mix(a, b, 0.74)), 0.011, this.trim, BLACK))
    return this
  }

  /** A strip of paint or a gap between panels that follows the bodywork, through [z, y] on both sides. */
  onSide(path: [number, number][], wide: number, b = this.trim, colour: Colour = BLACK, lift = 0.009) {
    this.strip(path, wide, (z, y, s) => [s * (this.side(y, z) + lift), y, z], b, colour); return this
  }
  /** The same on top, through [x, z]. `both` repeats it on the other side. */
  onTop(path: [number, number][], wide: number, b = this.trim, colour: Colour = BLACK, both = true, height = this.top) {
    const lift = b === this.shine ? 0.007 : 0.011 // gaps between panels go over stripes
    this.strip(path, wide, (x, z, s) => [s * x, height(x, z) + lift, z], b, colour, both); return this
  }
  private strip(path: [number, number][], wide: number, at: (u: number, v: number, side: number) => V, b: Batch, colour: Colour, both = true) {
    const fine = path.flatMap(([u, v], i) => { if (!i) return [[u, v]]; const [a, c] = path[i - 1], n = Math.ceil(Math.hypot(u - a, v - c) / 0.07); return steps(0, 1, n).slice(1).map(t => [mix(a, u, t), mix(c, v, t)]) })
    const across = Math.max(1, Math.ceil(wide / 0.08))
    for (const s of both ? [-1, 1] : [1]) {
      const rows = fine.map(([u, v], i) => { const [a, c] = fine[Math.max(0, i - 1)], [e, f] = fine[Math.min(fine.length - 1, i + 1)], l = Math.hypot(e - a, f - c) || 1; return steps(-wide / 2, wide / 2, across).map(o => at(u - (f - c) / l * o, v + (e - a) / l * o, s)) })
      b.add(sheet(rows), colour)
    }
  }
  /** White circles for the number: one lying on top, read from behind, and one on each door. */
  number(top: [z: number, r: number, on: 'roof' | 'body'], door: [z: number, y: number, r: number]) {
    const { p, uv } = this.badges, n = 8, [tz, tr, on] = top, [dz, dy, dr] = door, up = on === 'roof' ? this.over : this.top
    const patch = (at: (u: number, v: number) => V) => { for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (const [a, b] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]) { p.push(...at(a / n * 2 - 1, b / n * 2 - 1)); uv.push(a / n, b / n) } }
    patch((u, v) => [-u * tr, up(u * tr, tz + v * tr) + 0.018, tz + v * tr])
    pair(s => patch((u, v) => [s * (this.side(dy + v * dr, dz - s * u * dr) + 0.014), dy + v * dr, dz - s * u * dr]))
    return this
  }

  /** A box with soft edges. Its `y` is the middle, unlike Batch's boxes. */
  soft(b: Batch, colour: Colour, w: number, h: number, d: number, place: Place = {}, r = Math.min(w, h, d) * 0.32) { b.add(new RoundedBoxGeometry(w, h, d, 2, r), colour, place); return this }
  ring(b: Batch, colour: Colour, r: number, thick: number, place: Place = {}) { b.add(new TorusGeometry(r, thick, 8, 22), colour, place); return this }
  ball(b: Batch, colour: Colour, r: number, place: Place = {}) { b.add(new SphereGeometry(r, 18, 12), colour, place); return this }
  rod(a: V, b: V, r: number, to = this.shine, colour: Colour = CHROME) {
    const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], flat = Math.hypot(x, z)
    to.add(new CylinderGeometry(r, r, Math.hypot(flat, y), 8).translate(0, Math.hypot(flat, y) / 2, 0), colour, { x: a[0], y: a[1], z: a[2], ry: Math.atan2(x, z), rx: Math.atan2(flat, y) }); return this
  }
  /** A round lamp in a chrome ring, facing forwards or (`way` -1) backwards. */
  lamp(b: Batch, x: number, y: number, z: number, r: number, way = 1, rx = 0) {
    pair(s => { b.add(new SphereGeometry(r, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.35, 1), 0xffffff, { x: s * x, y, z, rx: way * Math.PI / 2 + rx }); this.ring(this.shine, CHROME, r, r * 0.13, { x: s * x, y, z, rx }) }); return this
  }
  /** Gaps round the doors, and handles. */
  doors(back: number, front: number, foot = 0.36, handle: Colour = CHROME) {
    const top = (z: number) => this.shoulder(z) - 0.01, r = 0.08
    this.onSide([[back, top(back)], [back + 0.02, foot + r], [back + 0.02 + r, foot], [front - r, foot], [front, foot + r], [front, top(front)]], 0.02)
    pair(s => this.soft(this.shine, handle, 0.035, 0.035, 0.17, { x: s * (this.side(top(back) - 0.09, back + 0.13) + 0.015), y: top(back) - 0.09, z: back + 0.13 }))
    return this
  }
  mirrors(z: number, y: number, colour: Colour | null = null) {
    pair(s => { const x = this.side(this.shoulder(z), z); this.rod([s * (x - 0.05), y - 0.1, z], [s * (x + 0.07), y, z], 0.016, this.trim, BLACK).soft(colour === null ? this.paint : this.shine, colour ?? BODY, 0.17, 0.11, 0.1, { x: s * (x + 0.12), y, z }).soft(this.shine, 0x9db4be, 0.13, 0.08, 0.02, { x: s * (x + 0.12), y, z: z - 0.045 }) })
    return this
  }
  /** Somebody in a yellow helmet, strapped in with both hands on the wheel. */
  driver(x: number, y: number, z: number, wheel = z + 0.42, seat: Colour = LEATHER) {
    this.soft(this.trim, seat, 0.42, 0.12, 0.42, { x, y: y - 0.32, z: z + 0.08 }).soft(this.trim, seat, 0.42, 0.52, 0.12, { x, y: y - 0.08, z: z - 0.17, rx: -0.14 })
    this.soft(this.trim, 0x3f7f6e, 0.38, 0.42, 0.24, { x, y: y - 0.06, z, rx: -0.08 }).ball(this.shine, YELLOW, 0.185, { x, y: y + 0.27, z: z + 0.01 })
    this.trim.add(new SphereGeometry(0.19, 14, 6, Math.PI * 0.18, Math.PI * 0.64, Math.PI * 0.38, Math.PI * 0.22), BLACK, { x, y: y + 0.27, z: z + 0.01 })
    for (const s of [-1, 1]) this.soft(this.trim, RED, 0.045, 0.4, 0.02, { x: x + s * 0.1, y: y - 0.04, z: z + 0.125, rx: -0.08 }, 0.008).rod([x + s * 0.19, y + 0.05, z + 0.03], [x + s * 0.13, y + 0.02, wheel], 0.05, this.trim, 0x3f7f6e)
    return this.ring(this.trim, BLACK, 0.15, 0.022, { x, y: y + 0.02, z: wheel, rx: 0.35 })
  }
  /** What it's all about: a blower with its belt and a scoop on top, and under those, if you can see it, a V8 with its valve covers and plugs. */
  engine(y: number, z: number, block = true, scoop: 'catcher' | 'stacks' = 'catcher') {
    if (block) {
      this.soft(this.trim, IRON, 0.42, 0.4, 0.86, { y: y - 0.12, z }, 0.05).soft(this.trim, BLACK, 0.34, 0.16, 0.8, { y: y - 0.37, z }, 0.05)
      pair(s => {
        this.soft(this.trim, IRON, 0.22, 0.26, 0.84, { x: s * 0.23, y: y + 0.03, z, rz: s * -0.7 }, 0.04).soft(this.shine, CHROME, 0.17, 0.11, 0.86, { x: s * 0.33, y: y + 0.15, z, rz: s * -0.7 }, 0.04)
        for (const e of [-0.3, -0.1, 0.1, 0.3]) this.rod([s * 0.4, y + 0.04, z + e], [s * 0.2, y + 0.24, z + e * 0.6], 0.012, this.trim, YELLOW)
      })
    }
    this.soft(this.shine, STEEL, 0.3, 0.1, 0.66, { y: y + 0.21, z }, 0.02).soft(this.shine, CHROME, 0.36, 0.2, 0.62, { y: y + 0.35, z }, 0.07)
    for (let i = 0; i < 6; i++) this.soft(this.shine, STEEL, 0.385, 0.15, 0.022, { y: y + 0.36, z: z - 0.24 + i * 0.096 }, 0.008)
    // The belt: over two pulleys on the front.
    this.soft(this.trim, BLACK, 0.17, 0.52, 0.07, { y: y + 0.12, z: z + 0.45 }, 0.03)
    for (const [h, r] of [[0.33, 0.1], [-0.12, 0.13]]) this.shine.add(new CylinderGeometry(r, r, 0.1, 18), CHROME, { y: y + h, z: z + 0.46, rx: Math.PI / 2 })
    if (scoop === 'stacks') { for (const e of [-0.2, 0, 0.2]) pair(s => { this.shine.add(new CylinderGeometry(0.075, 0.05, 0.22, 14, 1, true), CHROME, { x: s * 0.09, y: y + 0.55, z: z + e }); this.trim.add(new CylinderGeometry(0.066, 0.066, 0.01, 14), BLACK, { x: s * 0.09, y: y + 0.61, z: z + e }) }); return this }
    this.soft(this.shine, STEEL, 0.3, 0.08, 0.42, { y: y + 0.48, z }, 0.02).soft(this.paint, BODY, 0.42, 0.24, 0.5, { y: y + 0.62, z, rx: 0.08 }, 0.07)
    for (const x of [-0.12, 0, 0.12]) this.soft(this.trim, BLACK, 0.1, 0.15, 0.04, { x, y: y + 0.6, z: z + 0.245, rx: 0.08 }, 0.015)
    return this
  }
  /** Four pipes a side, swept up and back. The flames come out of the ends. */
  headers(y: number, z: number, out = 0.62, up = 0.3) {
    pair(s => { for (const e of [-0.3, -0.1, 0.1, 0.3]) {
      const elbow: V = [s * (out - 0.06), y - 0.05, z + e - 0.05], end: V = [s * out, y + up, z + e - 0.34]
      this.rod([s * 0.3, y + 0.02, z + e], elbow, 0.04).ball(this.shine, CHROME, 0.042, { x: elbow[0], y: elbow[1], z: elbow[2] }).rod(elbow, end, 0.042).ball(this.trim, BLACK, 0.036, { x: end[0], y: end[1] + 0.008, z: end[2] - 0.01 })
      this.flames.push(end)
    } })
    return this
  }
  /** Where the flames come out. */
  flames: V[] = []
  /** A folded parachute, on the back. */
  chute(y: number, z: number) {
    this.soft(this.trim, 0x2f3b46, 0.42, 0.26, 0.24, { y, z }, 0.08).soft(this.trim, RED, 0.44, 0.05, 0.26, { y: y + 0.03, z }, 0.02).ball(this.shine, YELLOW, 0.04, { y: y - 0.02, z: z - 0.15 }); return this
  }
  /** Two arms with little wheels, to stop it going over backwards. */
  wheelie(x: number, y: number, z: number, back: number) {
    pair(s => { this.rod([s * x, y, z], [s * x, 0.16, back], 0.024).rod([s * x, y - 0.12, z], [s * x, 0.16, back], 0.018); this.trim.add(new CylinderGeometry(0.1, 0.1, 0.06, 16), BLACK, { x: s * x, y: 0.12, z: back, rz: Math.PI / 2 }); this.shine.add(new CylinderGeometry(0.045, 0.045, 0.07, 12), CHROME, { x: s * x, y: 0.12, z: back, rz: Math.PI / 2 }) })
    return this.rod([-x, 0.2, back + 0.12], [x, 0.2, back + 0.12], 0.018)
  }
  /** Bent tube, through some points. */
  tube(path: V[], r: number, b = this.shine, colour: Colour = CHROME) { path.forEach((p, i) => { if (i) this.rod(path[i - 1], p, r, b, colour); this.ball(b, colour, r, { x: p[0], y: p[1], z: p[2] }) }); return this }
  plates(front: V, back: V) { return this.soft(this.trim, 0xffffff, 0.5, 0.12, 0.025, { x: front[0], y: front[1], z: front[2] }, 0.01).soft(this.trim, YELLOW, 0.5, 0.12, 0.025, { x: back[0], y: back[1], z: back[2] }, 0.01) }
}
const solid = (p: number[]) => { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); return g }
/** Rows of points as a surface that faces away from the middle of the car. */
function sheet(rows: V[][]) {
  const p: number[] = []
  const tri = (a: V, b: V, c: V) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    p.push(...a, ...((u[1] * v[2] - u[2] * v[1]) * a[0] + (u[2] * v[0] - u[0] * v[2]) * (a[1] - 0.3) > 0 ? [...b, ...c] : [...c, ...b]))
  }
  for (let k = 0; k < rows.length - 1; k++) for (let j = 0; j < rows[k].length - 1; j++) { tri(rows[k][j], rows[k][j + 1], rows[k + 1][j + 1]); tri(rows[k][j], rows[k + 1][j + 1], rows[k + 1][j]) }
  return solid(p)
}

/** Big slicks at the back, and as little as possible at the front. */
const CHASSIS: Record<Model, Chassis> = {
  crumpet: { axles: [{ z: -1.12, x: 0.84, r: 0.48, half: 0.21, spokes: [5, 0.13, 0xd9d4c4] }, { z: 1.5, x: 0.76, r: 0.33, half: 0.075, spokes: [5, 0.08, 0xd9d4c4] }], well: 0.4 },
  dolores: { axles: [{ z: -1.28, x: 0.8, r: 0.46, half: 0.17, spokes: [8, 0.06, 0xd8a13a] }, { z: 1.4, x: 0.82, r: 0.36, half: 0.085, spokes: [12, 0.022, CHROME] }], arch: 0.07, well: 0.5 },
  bruiser: { axles: [{ z: -1.36, x: 0.79, r: 0.47, half: 0.19, spokes: [5, 0.12, 0xb9bec5] }, { z: 1.48, x: 0.84, r: 0.35, half: 0.1, spokes: [5, 0.085, 0xb9bec5] }], arch: 0.06, well: 0.5 },
  beanpole: { axles: [{ z: -1.62, x: 0.74, r: 0.56, half: 0.24, spokes: [6, 0.12, 0xd8a13a] }, { z: 2.86, x: 0.52, r: 0.31, half: 0.045, spokes: [18, 0.012, CHROME] }], well: 0.2 },
}
const BODIES: Record<Model, (k: Kit) => void> = {
  /** A hot rod: a small old coupé with its roof chopped, no bonnet, and far too much where the bonnet was. */
  crumpet(k) {
    k.body({
      z: [-1.62, 0.52], square: 4.5, lean: 0.05, pit: [-0.78, 0.2],
      waist: [[-1.62, 0.5], [-1.3, 0.6], [-0.6, 0.66], [0.52, 0.56]], low: [[-1.62, 0.46], [-1.3, 0.36], [0.52, 0.36]],
      shoulder: [[-1.62, 0.7], [-1.25, 0.94], [-0.6, 1.02], [0.52, 0.98]], deck: [[-1.62, 0.78], [-1.2, 1.04], [-0.6, 1.1], [0.52, 1.06]],
    }).cabin({ z: [-1.02, 0.3], height: [[-1.02, 1.1], [-0.88, 1.4], [-0.4, 1.47], [0.05, 1.44], [0.16, 1.38], [0.3, 1.08]], base: [[-1.02, 0.5], [-0.6, 0.57], [0.3, 0.52]], edge: [[-1.02, 0.42], [-0.6, 0.5], [0.3, 0.48]], rear: [-0.99, -0.9], screen: [0.13, 0.28], sides: [[-0.72, 0.06]] })
    k.driver(-0.22, 0.93, -0.42, -0.02).doors(-0.62, 0.22, 0.44)
    k.onTop([[0, -1.56], [0, -1.08]], 0.24, k.shine, CREAM, false).onTop([[0, -0.86], [0, 0.1]], 0.24, k.shine, CREAM, false, k.over).onTop([[0.4, -1.12], [0.38, -1.5], [0, -1.55]], 0.016)
    // Frame rails, the grille and its shell, and a tank for the fuel.
    pair(s => k.tube([[s * 0.34, 0.4, -1.5], [s * 0.36, 0.38, 0.5], [s * 0.3, 0.42, 1.2], [s * 0.26, 0.48, 1.86]], 0.05, k.paint, BODY))
    k.soft(k.paint, BODY, 0.62, 0.7, 0.16, { y: 0.78, z: 1.32 }, 0.07).soft(k.trim, BLACK, 0.48, 0.54, 0.05, { y: 0.77, z: 1.395 }, 0.03).soft(k.shine, CHROME, 0.56, 0.05, 0.1, { y: 1.13, z: 1.34 }, 0.02)
    for (let i = -4; i <= 4; i++) k.soft(k.shine, CHROME, 0.016, 0.52, 0.03, { x: i * 0.052, y: 0.77, z: 1.42 }, 0.006)
    k.ball(k.shine, CHROME, 0.045, { y: 1.18, z: 1.32 }).soft(k.trim, IRON, 0.5, 0.5, 0.06, { y: 0.78, z: 1.2 }, 0.02)
    k.shine.add(new CylinderGeometry(0.12, 0.12, 0.56, 18), CHROME, { y: 0.52, z: 1.78, rz: Math.PI / 2 }); for (const x of [-0.2, 0.2]) k.ring(k.trim, BLACK, 0.122, 0.012, { x, y: 0.52, z: 1.78, ry: Math.PI / 2 })
    // The front axle: a bar, with arms back to the frame. Friction does the rest.
    k.rod([-0.7, 0.33, 1.5], [0.7, 0.33, 1.5], 0.035); pair(s => k.rod([s * 0.62, 0.33, 1.5], [s * 0.38, 0.4, 0.55], 0.02).rod([s * 0.62, 0.33, 1.5], [s * 0.24, 0.6, 1.36], 0.018))
    k.rod([-0.76, 0.48, -1.12], [0.76, 0.48, -1.12], 0.07, k.trim, IRON).ball(k.trim, IRON, 0.15, { y: 0.48, z: -1.12 })
    k.engine(0.78, 0.86).headers(0.7, 0.86, 0.62, 0.22)
    pair(s => { k.rod([s * 0.28, 0.76, 1.3], [s * 0.45, 0.84, 1.34], 0.018); k.shine.add(new SphereGeometry(0.115, 16, 10), CHROME, { x: s * 0.45, y: 0.85, z: 1.33, sz: 1.2 }) })
    k.lamp(k.head, 0.45, 0.85, 1.44, 0.1).lamp(k.tail, 0.36, 0.74, -1.735, 0.06, -1)
    k.soft(k.shine, CHROME, 0.8, 0.05, 0.05, { y: 0.52, z: -1.78 }, 0.02).chute(0.62, -1.84).wheelie(0.2, 0.46, -1.5, -2.2)
    k.number([-0.38, 0.27, 'roof'], [-0.22, 0.72, 0.21])
  },
  /** A family saloon with its nose in the air, and a hole cut in the bonnet by somebody's uncle. */
  dolores(k) {
    k.body({
      z: [-2.12, 2.06], square: 2.5, lean: 0.07, flare: 0.05, pit: [-0.92, 0.5],
      waist: [[-2.12, 0.66], [-1.75, 0.88], [-1.25, 0.95], [0, 0.93], [0.8, 0.93], [1.4, 0.93], [1.8, 0.84], [2.06, 0.66]], low: [[-2.12, 0.44], [-1.8, 0.34], [-1, 0.32], [0.8, 0.42], [1.5, 0.5], [2.06, 0.6]],
      shoulder: [[-2.12, 0.74], [-1.6, 0.95], [-0.8, 0.98], [0.5, 1.02], [1.4, 1.04], [1.85, 0.96], [2.06, 0.84]], deck: [[-2.12, 0.86], [-1.7, 1.06], [-1, 1.12], [0.5, 1.15], [1.3, 1.18], [1.85, 1.08], [2.06, 0.96]],
      wing: [0.66, [[-2, 0], [-1.6, 0.05], [-0.9, 0], [0.7, 0], [1.4, 0.07], [1.95, 0.05], [2.06, 0]]],
    }).cabin({ z: [-1.42, 0.76], height: [[-1.42, 1.06], [-0.98, 1.44], [-0.4, 1.63], [0.12, 1.62], [0.4, 1.46], [0.76, 1.12]], base: [[-1.42, 0.52], [-0.8, 0.76], [0.2, 0.78], [0.76, 0.7]], edge: [[-1.42, 0.42], [-0.7, 0.6], [0.1, 0.64], [0.76, 0.6]], rear: [-1.24, -0.86], screen: [0.24, 0.7], sides: [[-0.98, -0.44], [-0.34, 0.42]] })
    k.driver(-0.32, 1.06, -0.3, 0.14, 0xa3643c).soft(k.trim, 0xa3643c, 0.46, 0.56, 0.14, { x: 0.32, y: 0.98, z: -0.46, rx: -0.16 }).soft(k.trim, DARK, 1.16, 0.2, 0.2, { y: 1.02, z: 0.4 })
    k.doors(-0.52, 0.56, 0.5).mirrors(0.52, 1.2, CHROME)
    // Cream along the sides under a chrome strip, and a cream roof.
    const curve: [number, number][] = [[-1.98, 0.82], [-1.2, 0.86], [-0.5, 0.78], [0.4, 0.88], [1.2, 0.95], [1.92, 0.93]]
    for (const [i, wide] of [0.09, 0.09].entries()) k.onSide(curve.filter(([z]) => z > -0.74 && z < 0.95).map(([z, y]) => [z, y - 0.07 - i * 0.08]), wide, k.shine, CREAM, 0.006)
    k.onSide(curve, 0.03, k.shine, CHROME)
    for (const x of [0, 0.16, 0.32, 0.46]) k.onTop([[x, -0.72], [x, 0.14]], 0.17, k.shine, CREAM, true, k.over)
    k.onTop([[0.52, 0.86], [0.5, 1.5], [0.4, 1.9], [0, 1.96]], 0.016).onTop([[0.48, -1.5], [0.42, -1.92], [0, -1.98]], 0.016)
    k.soft(k.trim, BLACK, 0.58, 0.06, 0.92, { y: 1.18, z: 1.24 }, 0.02).engine(1.02, 1.22, false, 'stacks')
    // The grille, all teeth, and bumpers.
    k.soft(k.trim, BLACK, 0.86, 0.2, 0.06, { y: 0.82, z: 2.14 }, 0.05).ring(k.shine, CHROME, 0.2, 0.026, { y: 0.82, z: 2.165, sx: 2.2, sy: 0.6 })
    for (let i = -4; i <= 4; i++) k.soft(k.shine, CHROME, 0.035, 0.15, 0.05, { x: i * 0.085, y: 0.82, z: 2.17 })
    pair(s => { k.soft(k.shine, CHROME, 0.62, 0.1, 0.1, { x: s * 0.42, y: 0.62, z: 2.13, ry: s * 0.26 }).soft(k.shine, CHROME, 0.7, 0.1, 0.1, { x: s * 0.44, y: 0.52, z: -2.2, ry: s * -0.24 }); k.ball(k.shine, CHROME, 0.07, { x: s * 0.26, y: 0.66, z: 2.24, sz: 1.5 }).soft(k.shine, CHROME, 0.07, 0.2, 0.1, { x: s * 0.36, y: 0.54, z: -2.27 }) })
    pair(s => k.ball(k.paint, BODY, 0.175, { x: s * 0.66, y: 1.0, z: 1.83, sz: 1.2 })); k.lamp(k.head, 0.66, 1.0, 2.0, 0.15)
    pair(s => { k.soft(k.paint, BODY, 0.1, 0.18, 0.62, { x: s * 0.7, y: 1.06, z: -1.86, rx: -0.1 }, 0.045); k.soft(k.shine, CHROME, 0.12, 0.2, 0.05, { x: s * 0.7, y: 1.0, z: -2.17 }, 0.02) }); k.lamp(k.tail, 0.7, 1.02, -2.21, 0.055, -1)
    // The straight front axle, on show because the nose is up.
    k.rod([-0.76, 0.36, 1.4], [0.76, 0.36, 1.4], 0.04); pair(s => k.soft(k.trim, IRON, 0.06, 0.06, 0.95, { x: s * 0.4, y: 0.45, z: 1.35, rx: -0.05 }, 0.02))
    pair(s => { const y = 0.42; for (const e of [0, 0.13, 0.26]) k.rod([s * 0.7, y + 0.1, 0.96 - e], [s * 0.97, y - 0.04, 0.72 - e], 0.036); k.rod([s * 0.97, y - 0.04, 0.78], [s * 0.98, y - 0.08, -0.62], 0.055).ball(k.trim, BLACK, 0.05, { x: s * 0.98, y: y - 0.08, z: -0.63 }); k.flames.push([s * 0.98, y - 0.06, -0.64]) })
    k.plates([0, 0.6, 2.25], [0, 0.68, -2.24]).number([-1.62, 0.26, 'body'], [0.06, 0.66, 0.2])
  },
  /** Mostly bonnet. */
  bruiser(k) {
    k.body({
      z: [-2.2, 2.28], square: 5, lean: 0.09, flare: 0.04, pit: [-1.0, 0.28],
      waist: [[-2.2, 0.84], [-1.5, 0.97], [-0.6, 0.94], [0.6, 0.93], [1.5, 0.95], [2.0, 0.91], [2.28, 0.86]], low: [[-2.2, 0.44], [-1.9, 0.3], [0, 0.22], [1.9, 0.22], [2.28, 0.28]],
      shoulder: [[-2.2, 0.88], [-1.4, 0.96], [-0.8, 0.94], [0.4, 0.87], [1.5, 0.84], [2.28, 0.72]], deck: [[-2.2, 0.96], [-1.4, 1.02], [-0.8, 1.02], [0.4, 0.95], [1.5, 0.91], [2.28, 0.78]],
      wing: [0.72, [[-1.9, 0], [-1.3, 0.06], [-0.6, 0]]],
    }).cabin({ z: [-1.74, 0.52], height: [[-1.74, 0.98], [-1.1, 1.26], [-0.6, 1.39], [-0.2, 1.38], [0.52, 0.92]], base: [[-1.74, 0.6], [-0.9, 0.78], [0, 0.78], [0.52, 0.72]], edge: [[-1.74, 0.5], [-0.8, 0.56], [-0.1, 0.58], [0.52, 0.62]], rear: [-1.6, -1.12], screen: [-0.16, 0.46], sides: [[-0.86, 0.22]] })
    k.driver(-0.32, 0.86, -0.5, -0.08, 0x2f3038).soft(k.trim, DARK, 1.16, 0.18, 0.2, { y: 0.88, z: 0.16 }).doors(-0.76, 0.4, 0.34, BLACK).mirrors(0.32, 1.04)
    k.tube([[-0.5, 0.6, -0.86], [-0.46, 1.24, -0.84], [0.46, 1.24, -0.84], [0.5, 0.6, -0.86]], 0.03, k.trim, CREAM)
    // Two stripes from end to end, and the scoop, which is most of the view.
    for (const [z0, z1, h] of [[0.62, 2.22, k.top], [-1.04, -0.24, k.over], [-2.14, -1.78, k.top]] as const) k.onTop([[0.24, z0], [0.24, z1]], 0.22, k.shine, CREAM, true, h)
    k.soft(k.paint, BODY, 0.64, 0.3, 1.0, { y: 1.06, z: 1.2, rx: 0.04 }, 0.09).soft(k.trim, BLACK, 0.52, 0.19, 0.05, { y: 1.08, z: 1.69 }, 0.03).soft(k.shine, CHROME, 0.03, 0.2, 0.06, { y: 1.08, z: 1.69 }, 0.01)
    pair(s => k.soft(k.shine, CREAM, 0.2, 0.012, 0.86, { x: s * 0.16, y: 1.213, z: 1.2, rx: 0.04 }, 0.005))
    k.onTop([[0.66, 0.58], [0.64, 1.6], [0.6, 2.1], [0, 2.14]], 0.018).onTop([[0.62, -1.8], [0.6, -2.08], [0, -2.1]], 0.018)
    pair(s => k.shine.add(new CylinderGeometry(0.035, 0.035, 0.03, 12), CHROME, { x: s * 0.5, y: k.top(0.5, 2) + 0.01, z: 2 }))
    // A black grille the full width, with the lights at its ends, and a chin.
    k.soft(k.trim, BLACK, 1.56, 0.22, 0.06, { y: 0.57, z: 2.36 }, 0.03).soft(k.shine, CHROME, 1.62, 0.03, 0.07, { y: 0.69, z: 2.355 }, 0.012).soft(k.shine, CHROME, 1.62, 0.03, 0.07, { y: 0.45, z: 2.355 }, 0.012)
    for (let i = -6; i <= 6; i++) k.soft(k.trim, IRON, 0.02, 0.18, 0.05, { x: i * 0.06, y: 0.57, z: 2.375 }, 0.006)
    k.lamp(k.head, 0.67, 0.57, 2.385, 0.08).lamp(k.head, 0.48, 0.57, 2.385, 0.08).soft(k.trim, BLACK, 1.66, 0.05, 0.28, { y: 0.24, z: 2.3 }, 0.02).soft(k.shine, CHROME, 1.7, 0.09, 0.08, { y: 0.36, z: 2.36 }, 0.03)
    // The tail: a wing on two posts, lights across the back, a parachute, and bars to stop it going over.
    pair(s => k.soft(k.trim, BLACK, 0.05, 0.3, 0.3, { x: s * 0.62, y: 1.12, z: -1.98, rx: -0.25 }, 0.02).soft(k.paint, BODY, 0.045, 0.24, 0.52, { x: s * 0.93, y: 1.31, z: -2.06 }, 0.02))
    k.soft(k.paint, BODY, 1.84, 0.05, 0.46, { y: 1.29, z: -2.06, rx: -0.14 }, 0.022).soft(k.trim, BLACK, 1.5, 0.17, 0.05, { y: 0.76, z: -2.285 }, 0.02)
    pair(s => { for (let i = 0; i < 3; i++) k.soft(k.tail, 0xffffff, 0.13, 0.1, 0.04, { x: s * (0.4 + i * 0.15), y: 0.76, z: -2.305 }, 0.015) })
    k.soft(k.shine, CHROME, 1.7, 0.09, 0.08, { y: 0.56, z: -2.29 }, 0.03).chute(0.72, -2.42).wheelie(0.34, 0.42, -2.15, -2.82)
    pair(s => { for (const e of [0, 0.14, 0.28, 0.42]) { const end: V = [s * 1.02, 0.26, 0.62 - e]; k.rod([s * 0.8, 0.32, 0.86 - e], end, 0.045).ball(k.trim, BLACK, 0.038, { x: end[0] + s * 0.012, y: end[1], z: end[2] - 0.014 }); k.flames.push(end) } })
    k.onSide([[-0.8, 0.3], [0.3, 0.3]], 0.07, k.trim, BLACK).plates([0, 0.32, 2.42], [0.5, 0.42, -2.27]).number([-0.62, 0.29, 'roof'], [-0.18, 0.6, 0.24])
  },
  /** An engine, a plank, and somebody at the back who wishes they weren't. */
  beanpole(k) {
    k.body({
      z: [-2.2, 3.12], square: 2.6, lean: 0.03, pit: [-2.02, -1.24],
      waist: [[-2.2, 0.26], [-1.95, 0.35], [-1.3, 0.37], [-0.9, 0.3], [0.4, 0.26], [1.6, 0.19], [3.12, 0.1]], low: [[-2.2, 0.42], [-1.9, 0.28], [-1, 0.24], [2, 0.25], [3.12, 0.3]],
      shoulder: [[-2.2, 0.66], [-1.9, 0.82], [-1.25, 0.84], [-0.85, 0.52], [0.35, 0.5], [0.6, 0.56], [1.6, 0.47], [3.12, 0.38]], deck: [[-2.2, 0.74], [-1.9, 0.92], [-1.25, 0.96], [-0.85, 0.56], [0.35, 0.54], [0.62, 0.68], [1.6, 0.55], [3.12, 0.42]],
    })
    k.driver(0, 0.86, -1.72, -1.3, 0x2f3038)
    // The cage round the driver's head.
    k.tube([[-0.3, 0.72, -2.0], [-0.25, 1.26, -1.96], [-0.1, 1.42, -1.94], [0.1, 1.42, -1.94], [0.25, 1.26, -1.96], [0.3, 0.72, -2.0]], 0.032)
    pair(s => k.tube([[s * 0.25, 1.26, -1.96], [s * 0.27, 1.16, -1.5], [s * 0.3, 0.84, -1.2]], 0.026).rod([s * 0.1, 1.42, -1.94], [s * 0.2, 0.7, -2.2], 0.022))
    k.engine(0.72, -0.34).headers(0.66, -0.34, 0.6, 0.34)
    k.rod([-0.74, 0.56, -1.62], [0.74, 0.56, -1.62], 0.075, k.trim, IRON); pair(s => k.soft(k.trim, IRON, 0.1, 0.2, 0.26, { x: s * 0.42, y: 0.56, z: -1.62 }, 0.04))
    // Stripes, spears down the sides, and a nose with two little wings.
    k.onTop([[0, 0.66], [0, 3.0]], 0.13, k.shine, CREAM, false).onSide([[-1.98, 0.6], [-1.1, 0.52], [-0.8, 0.42]], 0.06, k.shine, CREAM).onSide([[0.5, 0.44], [2.9, 0.35]], 0.045, k.shine, CREAM)
    for (let i = 0; i < 4; i++) k.onTop([[0.09, 0.78 + i * 0.09], [0.2, 0.75 + i * 0.09]], 0.03)
    pair(s => k.soft(k.paint, BODY, 0.36, 0.03, 0.24, { x: s * 0.3, y: 0.44, z: 2.5, rx: 0.12 }, 0.012).soft(k.paint, BODY, 0.03, 0.14, 0.28, { x: s * 0.49, y: 0.46, z: 2.5 }, 0.012))
    k.rod([-0.5, 0.31, 2.86], [0.5, 0.31, 2.86], 0.024); pair(s => k.rod([s * 0.46, 0.31, 2.86], [s * 0.17, 0.4, 1.9], 0.016).rod([s * 0.44, 0.35, 2.86], [s * 0.1, 0.44, 2.7], 0.014))
    k.ball(k.shine, CHROME, 0.07, { y: 0.36, z: 3.2, sz: 1.5 })
    // The wing at the back, up on struts, where the air is.
    pair(s => k.rod([s * 0.24, 0.72, -2.02], [s * 0.46, 1.52, -2.3], 0.022).rod([s * 0.24, 0.6, -2.2], [s * 0.46, 1.52, -2.42], 0.018).soft(k.paint, BODY, 0.04, 0.3, 0.62, { x: s * 0.8, y: 1.56, z: -2.36 }, 0.018))
    k.soft(k.paint, BODY, 1.6, 0.05, 0.42, { y: 1.55, z: -2.34, rx: -0.16 }, 0.022).soft(k.paint, BODY, 1.56, 0.04, 0.16, { y: 1.64, z: -2.6, rx: -0.5 }, 0.018)
    k.chute(0.56, -2.4).wheelie(0.13, 0.42, -2.2, -2.86).lamp(k.tail, 0.17, 0.72, -2.31, 0.045, -1).lamp(k.head, 0.2, 0.62, 0.7, 0.06)
    k.number([1.1, 0.17, 'body'], [-1.56, 0.64, 0.17])
  },
}

/** Tyres, rims and spokes for one axle. The tyres at the back are smooth, wide and slightly soft. */
function wheel({ r, half, spokes: [spokes, wide, colour] }: Axle) {
  const b = new Batch(), lay = { rz: Math.PI / 2 }, rim = r * (half > 0.15 ? 0.56 : 0.68), h = half, spin = (c: number, p: [r: number, x: number][]) => b.add(new LatheGeometry(p.map(([r, x]) => new Vector2(r, x)), 36), c, lay)
  spin(0x1d1e23, [[rim, -h * 0.9], [mix(rim, r, 0.5), -h], [r - 0.02, -h * 0.92], [r, -h * 0.68], [r, h * 0.68], [r - 0.02, h * 0.92], [mix(rim, r, 0.5), h], [rim, h * 0.9]])
  if (half > 0.15) pair(s => b.add(new TorusGeometry(mix(rim, r, 0.55), 0.008, 6, 40), CREAM, { x: s * h * 0.995, ry: Math.PI / 2 })) // a line round each slick
  pair(s => { spin(colour, s < 0 ? [[rim - 0.03, h * 0.55], [rim - 0.025, h * 0.82], [rim - 0.003, h * 0.96], [rim + 0.01, h * 0.9]] : [[rim + 0.01, -h * 0.9], [rim - 0.003, -h * 0.96], [rim - 0.025, -h * 0.82], [rim - 0.03, -h * 0.55]]); b.cylinder(CHROME, Math.min(0.045, rim * 0.2), h * 1.02, { rz: s * -Math.PI / 2 }, 12) })
  b.cylinder(0x2b2c33, rim - 0.02, 0.04, { x: 0.02, rz: Math.PI / 2 }, 28)
  if (half > 0.06) b.cylinder(STEEL, rim * 0.7, h * 0.6, { x: h * 0.3, rz: Math.PI / 2 }, 24)
  b.cylinder(colour, rim * 0.3, h * 1.6, { x: h * 0.8, rz: Math.PI / 2 }, 16)
  for (let i = 0; i < spokes; i++) pair(s => { const a = i / spokes * Math.PI * 2; b.box(colour, Math.min(0.03, h * 0.3), rim - 0.015, wide, { x: s * h * 0.68, rx: a }) })
  return toCreasedNormals(b.geometry(), 0.7)
}

interface Built { paint: BufferGeometry; trim: BufferGeometry; shine: BufferGeometry; glass: BufferGeometry; head: BufferGeometry; tail: BufferGeometry; badges: BufferGeometry; flames: BufferGeometry; wheels: BufferGeometry[] }
const built = new Map<Model, Built>() // each car is only made once; its colour and number are added when it's drawn
function build(id: Model) {
  let c = built.get(id)
  if (!c) {
    const k = new Kit(CHASSIS[id]), smooth = (b: Batch) => toCreasedNormals(b.geometry(), 0.62), fire = new Batch()
    BODIES[id](k)
    const badges = solid(k.badges.p); badges.setAttribute('uv', new BufferAttribute(new Float32Array(k.badges.uv), 2)); badges.computeVertexNormals()
    for (const [x, y, z] of k.flames) { const up = y > 0.7, place = { x, y, z, rx: up ? -0.7 : -1.35, ry: up ? 0 : Math.sign(x) * -0.3 }; fire.cone(0xffd27a, 0.05, 0.6, place, 7).cone(0xff7a3d, 0.075, 0.36, place, 7) }
    built.set(id, c = { paint: smooth(k.paint), trim: smooth(k.trim), shine: smooth(k.shine), glass: smooth(k.glass), head: k.head.geometry(), tail: k.tail.geometry(), badges, flames: fire.geometry(), wheels: CHASSIS[id].axles.map(wheel) })
  }
  return c
}
/** The parachute: a striped dome, open at the front, on eight strings. */
const canopy = (() => { let g: BufferGeometry | undefined; return () => {
  if (!g) {
    const b = new Batch(), n = 16, R = 1.35, far = -5.2
    for (let i = 0; i < n; i++) {
      const slice = new SphereGeometry(R, 2, 6, i / n * Math.PI * 2, Math.PI * 2 / n, 0, Math.PI * 0.46).rotateX(-Math.PI / 2).scale(1, 1, 0.8), inner = slice.toNonIndexed(), p = inner.attributes.position
      for (let k = 0; k < p.count; k += 3) { const [x, y, z] = [p.getX(k), p.getY(k), p.getZ(k)]; p.setXYZ(k, p.getX(k + 1), p.getY(k + 1), p.getZ(k + 1)); p.setXYZ(k + 1, x, y, z) }
      b.add(slice, i % 2 ? RED : 0xffffff, { z: far }).add(inner, i % 2 ? 0xa82a22 : 0xd8d2c6, { z: far })
    }
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, x = Math.cos(a) * R * 0.98, y = Math.sin(a) * R * 0.98, z = far - 0.1, l = Math.hypot(x, y, z), flat = Math.hypot(x, z); b.add(new CylinderGeometry(0.012, 0.012, l, 4).translate(0, l / 2, 0), CREAM, { ry: Math.atan2(x, z), rx: Math.atan2(flat, y) }) }
    g = b.geometry()
  }
  return g
} })()
const cloth = flat()

const trim = flat(), shine = new MeshPhongMaterial({ vertexColors: true, specular: 0x9a9a9a, shininess: 70 }), glass = new MeshPhongMaterial({ vertexColors: true, specular: 0xffffff, shininess: 110, transparent: true, opacity: 0.66, depthWrite: false })
const lamps = new MeshBasicMaterial({ color: 0xfff2cf }), fire = new MeshBasicMaterial({ vertexColors: true }), lift = new Color(0xffffff)
/** Cars are lifted and warmed at night, so that they still stand out. Goes for every car made after it. */
export const vehicleMood = (glow: number) => { lift.setRGB(1 + glow * 2, 1 + glow * 1.5, 1 + glow * 0.8); for (const m of [trim, shine, glass]) m.color.copy(lift) }

/** A dragster: it shakes on the line, lifts its front wheels, spits flame while it pulls, and throws out a parachute at the end. */
export class CarModel {
  readonly root = new Group()
  /** Everything but the back wheels, which it all tips up round. */
  private tip = new Group()
  private body = new Group()
  private wheels: Group[]
  private own: [MeshPhongMaterial, MeshLambertMaterial, MeshBasicMaterial]
  private tail: MeshBasicMaterial
  private flames: Mesh
  private chute: Mesh
  private on: Chassis
  private turn = 0; private slicks = 0; private roll = 0; private rear = 0; private last = 0; private open = 0
  constructor(def: CarDef, colour: number, number: number) {
    const c = build(def.id), coat = new MeshPhongMaterial({ vertexColors: true, color: new Color(colour).multiply(lift), specular: 0x6a6a6a, shininess: 55 }), badge = new MeshLambertMaterial({ map: roundel(number), alphaTest: 0.5, color: lift })
    this.on = CHASSIS[def.id]; this.tail = new MeshBasicMaterial({ color: 0x7a1d1a }); this.own = [coat, badge, this.tail]
    const add = (g: BufferGeometry, m: Mesh['material'], cast = true) => { const o = new Mesh(g, m); o.castShadow = cast; o.receiveShadow = cast; this.body.add(o); return o }
    add(c.paint, coat); add(c.trim, trim); add(c.shine, shine); add(c.badges, badge, false).receiveShadow = true; add(c.head, lamps, false); add(c.tail, this.tail, false); add(c.glass, glass, false)
    this.flames = add(c.flames, fire, false); this.flames.visible = false
    const [back] = this.on.axles
    this.wheels = this.on.axles.flatMap((a, i) => [-1, 1].map(s => {
      const pivot = new Group(), m = new Mesh(c.wheels[i], trim)
      m.castShadow = m.receiveShadow = true; pivot.add(m); pivot.position.set(s * a.x, a.r, a.z); return pivot
    }))
    // The tipping part turns about the back axle.
    this.tip.position.set(0, back.r, back.z); this.body.position.set(0, -back.r, -back.z)
    this.wheels.slice(2).forEach(w => { w.position.y -= back.r; w.position.z -= back.z })
    this.tip.add(this.body, ...this.wheels.slice(2)); this.root.add(this.tip, ...this.wheels.slice(0, 2))
    this.chute = new Mesh(canopy(), cloth); this.chute.castShadow = true; this.chute.visible = false; this.chute.position.set(0, 0.7, -def.nose + 0.1); this.root.add(this.chute)
  }
  update(c: Car, dt: number, time: number) {
    this.root.position.set(c.x, 0, c.z); this.root.rotation.y = c.yaw
    const [back, front] = this.on.axles, push = dt ? Math.max(-32, Math.min(32, (c.v - this.last) / dt)) : 0, ease = 1 - Math.exp(-9 * dt)
    this.last = c.v
    const rise = c.gone && !c.parked ? Math.max(0, push - 9) * 0.012 * Math.max(0, 1 - c.v / 34) : 0
    this.rear += (rise + Math.min(0, push) * 0.0006 - this.rear) * (1 - Math.exp(-(rise > this.rear ? 14 : 5) * dt))
    this.roll += ((Math.sin(c.angle) * 1.1 + c.steer * 0.5) * 0.08 - this.roll) * ease
    // Shaking on the line: the more revs, the more it wants to go.
    const shake = c.gone ? c.slide * 0.012 : c.rev * 0.011
    this.tip.rotation.set(-this.rear + Math.sin(time * 71) * shake * 0.3, 0, this.roll + Math.sin(time * 83) * shake)
    this.tip.position.y = back.r + Math.sin(time * 97) * shake * 0.6
    this.turn += c.v * dt; this.slicks += (c.v + c.spin * 2.2) * dt
    this.wheels.forEach((w, i) => { const a = i > 1 ? front : back; if (i > 1) w.rotation.y = -c.steer * 0.3; w.children[0].rotation.x = (i > 1 ? this.turn : this.slicks) / a.r })
    // Slicks get taller and thinner as they spin.
    const grow = 1 + Math.min(1, (c.v + c.spin) / CAR.top) * 0.07
    for (const w of this.wheels.slice(0, 2)) { w.scale.set(2 - grow, grow, grow); w.position.y = back.r * grow }
    this.tail.color.set(c.parked ? 0xff4a3a : 0x7a1d1a)
    const lit = c.pulling && c.v < CAR.top * 1.2 || !c.gone && c.rev > 0.9
    this.flames.visible = lit; if (lit) this.flames.scale.set(1, 1 + 0.05 * Math.sin(time * 70), 1 + 0.02 * Math.sin(time * 53))
    this.open = c.done && c.v > 1.5 ? Math.min(1, this.open + dt * 3.2) : Math.max(0, this.open - dt * 3)
    this.chute.visible = this.open > 0.02
    if (this.chute.visible) { const o = this.open; this.chute.scale.set(0.2 + o * 0.8, 0.2 + o * 0.8, 0.45 + o * 0.55); this.chute.rotation.set(Math.sin(time * 5) * 0.03 + (c.v < 8 ? (8 - c.v) * -0.012 : 0), Math.sin(time * 3.7) * 0.05, Math.sin(time * 2.9) * 0.1) }
  }
  dispose() { for (const m of this.own) m.dispose() } // the shapes are shared, and stay
}
