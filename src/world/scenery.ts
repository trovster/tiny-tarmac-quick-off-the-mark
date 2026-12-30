import { BufferAttribute, BufferGeometry, ConeGeometry, SphereGeometry } from 'three'
import { EDGE } from '../game/Strips'
import type { StripDef } from '../game/Strips'
import { TRAFFIC } from '../models'
import { shade } from '../Shapes'
import type { Batch, Colour } from '../Shapes'
import { AWNINGS, GRASS, hedge, INK, IRON, PAINT, PAVING, RED, shops, SNOW, STEEL, TARMAC, terrace, tower, tree, WATER, WHITE, WOOD, YELLOW } from './props'
import type { Kit } from './props'

/** Where scenery goes: beside the strip, from one distance to another (m). `lamps` are places with a pool of light at night. */
export interface Site { kit: Kit; strip: StripDef; lamps: { x: number; z: number }[]; from: number; to: number }
type Place = (site: Site) => Generator<void>

const lazy = (make: () => BufferGeometry) => { let g: BufferGeometry | undefined; return () => g ??= make() }
const FLAG = lazy(() => new ConeGeometry(1, 1, 3).rotateX(Math.PI)), DOME = lazy(() => new SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2))
/** A triangle standing up, a metre each way, seen from both sides. */
const SAIL = lazy(() => { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 1, 0]), 3)); return g })
const CELL = 12, COLUMNS = 5, NEAR = EDGE + 5 // the size of a plot (m), how many there are on each side, and where they start
const pair = (f: (side: number) => void) => { f(-1); f(1) }
interface Plot { x: number; z: number; side: number; /** 0 is beside the strip. */ column: number; row: number }
/** Every plot on both sides, nearest the start first. */
function* plots({ from, to }: Site): Generator<Plot> {
  for (let z = from + CELL / 2, row = 0; z < to; z += CELL, row++) for (let column = 0; column < COLUMNS; column++) for (const side of [-1, 1]) yield { x: side * (NEAR + CELL * (column + 0.5)), z, side, column, row }
}
/** The ground under everything, and the bit between the wall and the first plot. */
function* floor({ kit: { ground, rand }, from, to }: Site, colour: number, near: number = colour, vary = 0.1) {
  for (let z = from; z < to; z += CELL) {
    yield
    for (const s of [-1, 1]) {
      const g = ground.at(s * (NEAR + 30), z + CELL / 2)
      for (let c = 0; c < COLUMNS; c++) g.quad(shade(colour, 1 - vary / 2 + rand() * vary), CELL + 0.02, CELL + 0.02, s * (CELL * (c + 0.5) - 30), 0, 0)
      ground.at(s * (EDGE + 2), z + CELL / 2).quad(shade(near, 1 - vary / 2 + rand() * vary), NEAR - EDGE + 0.6, CELL + 0.02, s * ((NEAR + EDGE) / 2 - EDGE - 2), 0, 0.012)
    }
  }
}
const wheels = (b: Batch, x: number, zs: number[], r = 0.42) => { for (const s of [-1, 1]) for (const z of zs) b.cylinder(INK, r, 0.3, { x: s * x - 0.15, y: r, z, rz: -Math.PI / 2 }, 10).cylinder(0xd9d4c8, r * 0.45, 0.32, { x: s * x - 0.16, y: r, z, rz: -Math.PI / 2 }, 8) }
function parked(kit: Kit, x: number, z: number, ry: number, kind = 0) {
  const t = TRAFFIC[kind], b = kit.solid.put({ x, z }, ry)
  t.build(b, kit.pick(t.colours)); wheels(b, 1, [-0.3 * t.length, 0.3 * t.length])
}
const tent = (b: Batch, colour: Colour) => { pair(s => pair(e => b.cylinder(0xe9e2d2, 0.06, 2.3, { x: s * 1.7, z: e * 1.7 }, 6))); b.taper(colour, 3.8, 1.1, 3.8, 0.2, 0.2, { y: 2.3 }).box(shade(colour, 0.85), 3.8, 0.35, 3.8, { y: 2 }).box(WOOD, 2.8, 0.85, 0.8, { z: 0.8 }) }

/** A light aircraft, wings and all. */
function plane(b: Batch, colour: Colour) {
  b.taper(colour, 1.15, 1.1, 4.2, 0.95, 3.6, { y: 0.8, z: 0.4 }).taper(colour, 0.8, 0.75, 3.4, 0.3, 3.2, { y: 1.1, z: -2.9 }).taper(0x2c3f4d, 1.05, 0.6, 1.7, 0.85, 1.1, { y: 1.85, z: 0.3 }).taper(shade(colour, 1.05), 1, 0.9, 1, 0.8, 0.7, { y: 0.85, z: 2.6 })
  b.box(WHITE, 9.6, 0.16, 1.5, { y: 2.42, z: 0.4 }).box(RED, 1.3, 0.18, 1.52, { x: 4.2, y: 2.415, z: 0.4 }).box(RED, 1.3, 0.18, 1.52, { x: -4.2, y: 2.415, z: 0.4 }).box(WHITE, 3.2, 0.1, 0.9, { y: 1.7, z: -4.2 }).taper(colour, 0.12, 1.5, 1.1, 0.12, 0.6, { y: 1.7, z: -4.3 })
  pair(s => { b.box(0xe9e2d2, 0.08, 1.7, 0.1, { x: s * 1.5, y: 0.95, z: 0.4, rz: s * -0.75 }).cylinder(INK, 0.3, 0.2, { x: s * 0.95 - 0.1, y: 0.3, z: 0.7, rz: -Math.PI / 2 }, 10).box(IRON, 0.08, 0.7, 0.1, { x: s * 0.7, y: 0.35, z: 0.7, rz: s * 0.6 }) })
  b.cylinder(INK, 0.24, 0.16, { x: -0.08, y: 0.24, z: 2.6, rz: -Math.PI / 2 }, 9).cone(YELLOW, 0.2, 0.4, { y: 1.35, z: 3.1, rx: Math.PI / 2 }, 8).box(INK, 0.16, 2, 0.06, { y: 0.35, z: 3.22, rz: 0.5 })
}
/** An old round-topped hangar, open at the front, with something inside. */
function hangar(b: Batch, glass: Batch, colour: number, wide: number, long: number) {
  const n = 12, r = wide / 2, arch = Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI; return [Math.cos(a) * r, Math.sin(a) * r * 0.72] })
  for (let i = 0; i < n; i++) {
    const [x, y] = arch[i], [u, w] = arch[i + 1], l = Math.hypot(u - x, w - y), a = Math.atan2(w - y, u - x)
    for (let k = 0; k < 4; k++) b.box(shade(colour, (i % 2 ? 0.94 : 1.03) * (k % 2 ? 0.96 : 1.02)), l + 0.06, 0.2, long / 4 + 0.01, { x: (x + u) / 2, y: (y + w) / 2, z: (k - 1.5) * long / 4, rz: a })
    b.box(shade(colour, 0.72), l + 0.1, 0.3, 0.3, { x: (x + u) / 2, y: (y + w) / 2 - 0.02, z: long / 2, rz: a })
    if (i === 5 || i === 6) glass.box(0x7fa9b4, l * 0.7, 0.06, long * 0.7, { x: (x + u) / 2, y: (y + w) / 2 + 0.2, rz: a })
  }
  b.box(0x2a2c33, wide - 1, 0.04, long - 0.4, { y: 0.02 }).box(shade(colour, 0.6), wide - 0.6, r * 0.5, 0.2, { z: -long / 2 + 0.2 })
  pair(s => b.box(shade(colour, 0.82), r * 0.42, r * 0.52, 0.2, { x: s * r * 0.74, z: long / 2 + 0.16 }))
}
/** An airfield that hasn't had a proper aeroplane since the war. */
const airfield: Place = function* (site) {
  const { kit, strip } = site, { ground, solid, glass, rand, pick } = kit, apron = 0xa8a59b
  yield* floor(site, GRASS, GRASS)
  for (const p of plots(site)) {
    yield
    const { x, z, side, column, row } = p, g = ground.at(x, z)
    if (column === 1) { g.quad(shade(apron, 0.97 + rand() * 0.05), 9, CELL + 0.02, 0, 0, 0.02).quad(YELLOW, 0.24, 7, 0, 0, 0.03).quad(0x77756f, 9, 0.12, 0, 6, 0.028); continue }
    if (column > 1 && row % 8 === 4) g.quad(shade(apron, 0.97 + rand() * 0.05), CELL + 0.02, 9, 0, 0, 0.018)
    for (let i = 0; i < 5; i++) g.quad(shade(GRASS, 0.86 + rand() * 0.26), 1 + rand() * 3, 0.5 + rand() * 1.4, (rand() - 0.5) * 9, (rand() - 0.5) * 9, 0.013 + i * 0.001, rand() * 3)
    if (column === 0) { if (row % 3 === 1 && z > 44) { const b = solid.at(x, z); if (rand() < 0.5) tent(b, pick([...AWNINGS, RED])); else parked(kit, x, z, side * 1.57 + rand() * 0.2, rand() < 0.35 ? 2 : 0) } continue }
    if (column === 2 && row % 4 === 1) plane(solid.put({ x: x + side, z }, side * -1.9 + rand() * 0.3), pick([0xe0705a, 0x4b6fa5, YELLOW, 0x5b8f52, 0xd8d2c4]))
    if (column === 3 && row % 5 === 2) hangar(solid.put({ x: x + side * 6, z }, -side * Math.PI / 2), glass.put({ x: x + side * 6, z }, -side * Math.PI / 2), pick([0x6f8465, 0x7d8a93, 0x8a7f6a]), 17, 15)
    else if (column === 4 && row % 5 === 0) tree(kit, x, z)
  }
  // The control tower, a windsock, and a fuel bowser.
  const at = strip.length * 0.62, b = solid.at(NEAR + 9, at), g = glass.at(NEAR + 9, at)
  b.box(WHITE, 7, 5.6, 6).box(shade(WHITE, 0.86), 7.6, 0.3, 6.6, { y: 5.6 }).box(WHITE, 4.6, 0.7, 4.2, { y: 5.9 }).box(0x5d6472, 5.4, 0.35, 5, { y: 8.3 }).cylinder(STEEL, 0.06, 2.6, { y: 8.6 }, 6).box(YELLOW, 7.05, 0.5, 6.05, { y: 4.3 })
  g.box(0x7fa9b4, 4.9, 1.7, 4.5, { y: 6.6 }); for (const u of [-2, 0, 2]) for (const y of [1, 3]) g.box(0x5f8a9c, 0.08, 1, 1.3, { x: -3.52, y, z: u })
  for (const [x, z] of [[-NEAR - 2, 70], [NEAR + 3, strip.length + 26]]) { const s = solid.at(x, z); s.cylinder(WHITE, 0.09, 5.4, {}, 6); for (let i = 0; i < 5; i++) s.cylinder(i % 2 ? WHITE : 0xf08a2c, 0.42 - i * 0.06, 0.6, { x: 0.1 + i * 0.58, y: 5.2 - i * 0.1, rz: -Math.PI / 2 - 0.15 }, 9, 0.36 - i * 0.06) }
  const f = solid.put({ x: -NEAR - 6, z: strip.length * 0.3 }, 0.3); f.box(RED, 2.2, 1.9, 1.7, { y: 0.5, z: 2.8 }).box(0x2c3f4d, 2, 0.7, 0.1, { y: 1.5, z: 3.63 }).cylinder(0xd9d4c8, 1.15, 4.6, { y: 1.75, z: -2.6, rx: Math.PI / 2 }, 12).box(INK, 1.6, 0.3, 6.4, { y: 0.4 }); wheels(f, 1, [2.6, -1.6, -2.6])
}

/** A pier that's far too long, with the sea on both sides. */
const pier: Place = function* (site) {
  const { kit, strip, from, to } = site, { ground, solid, glass, rand, pick } = kit, deck = NEAR + 4.6, boards = 0xb0936c, low = -3.6
  for (let z = from; z < to; z += CELL) {
    yield
    for (const s of [-1, 1]) {
      const far = s * (NEAR + 34), g = ground.at(far, z + CELL / 2)
      for (let k = 0; k < 6; k++) g.quad(shade(WATER, 0.94 + rand() * 0.1), CELL + 0.02, CELL + 0.02, s * (k * CELL - 30), 0, low)
      for (let k = 0; k < 9; k++) g.quad(shade(WATER, 1.18 + rand() * 0.3), 1.5 + rand() * 4, 0.16, (rand() - 0.5) * 62, (rand() - 0.5) * CELL, low + 0.02, rand() * 0.3)
      const b = solid.at(s * (EDGE + 4), z + CELL / 2), out = s * (deck - EDGE - 4)
      for (let k = 0; k < 15; k++) b.box(shade(boards, 0.86 + rand() * 0.22), deck - EDGE - 0.5, 0.2, 0.76, { x: s * ((deck + EDGE + 0.5) / 2 - EDGE - 4), y: -0.2, z: -5.6 + k * 0.8 })
      b.box(shade(WOOD, 0.7), 0.35, 0.6, CELL, { x: out, y: -0.75 }).box(0xe9f2f2, 0.1, 0.1, CELL, { x: out, y: 1.15 }).box(0xe9f2f2, 0.07, 0.07, CELL, { x: out, y: 0.62 })
      for (let k = 0; k < 8; k++) b.box(0xe9f2f2, 0.09, 1.15, 0.09, { x: out, z: -5.25 + k * 1.5 })
      for (const e of [-3, 3]) b.cylinder(shade(WOOD, 0.6), 0.32, 4, { x: out - s * 0.3, y: low - 0.4, z: e }, 8).cylinder(0xe9f2f2, 0.4, 0.14, { x: out - s * 0.3, y: low + 0.02, z: e }, 10)
    }
  }
  // Huts, stalls and slot machines down both sides.
  const HUTS = [0xe0705a, 0x7ccbd6, YELLOW, 0x8fd19e, 0xf2b8c6, 0xc5a8ff]
  for (let z = 47, k = 0; z < to - 30; z += 4.1, k++) for (const s of [-1, 1]) {
    yield
    if (Math.abs(z - strip.length) < 5 || s > 0 && Math.abs(z + 3) < 8 || s < 0 && Math.abs(z - strip.length * 0.42) < 9 || rand() < 0.12) continue
    const x = s * (deck - 2.2), b = solid.put({ x, z }, s > 0 ? -Math.PI / 2 : Math.PI / 2), c = HUTS[(k + (s > 0 ? 3 : 0)) % 6], group = Math.floor(k / 7) % 3
    if (group < 2) { // beach huts
      b.box(c, 2.7, 2.3, 2.6).gable(shade(c, 0.72), c, 3.1, 1.1, 3, { y: 2.3, ry: Math.PI / 2 }).box(0xffffff, 1.1, 1.9, 0.08, { z: 1.32 }).box(shade(c, 0.8), 0.9, 1.75, 0.1, { z: 1.34 })
      for (const o of [-1.05, 1.05]) b.box(0xffffff, 0.16, 2.3, 0.06, { x: o, z: 1.32 })
    } else { // rock, whelks and candyfloss
      b.box(c, 3.2, 1, 1.7).box(0xffffff, 3.3, 0.1, 1.9, { y: 1 }); for (const o of [-1.5, 1.5]) b.box(0xffffff, 0.1, 2.5, 0.1, { x: o, z: 0.8 }).box(0xffffff, 0.1, 2.5, 0.1, { x: o, z: -0.7 })
      for (let i = 0; i < 6; i++) b.box(i % 2 ? 0xffffff : c, 0.57, 0.08, 2.5, { x: (i - 2.5) * 0.57, y: 2.5, z: 0.1, rx: 0.14 }).blob(pick([0xf2b8c6, 0xfdf6e6, 0x9fd8d0]), 0.2, { x: (i - 2.5) * 0.45, y: 1.2, z: 0.4 })
    }
  }
  // Platforms of their own for the big wheel, the helter-skelter and the pavilion.
  const platform = (x: number, z: number, r: number) => { solid.at(x, z).cylinder(shade(boards, 0.95), r, 0.4, { y: -0.4 }, 20).cylinder(shade(WOOD, 0.62), r * 0.94, 0.5, { y: -0.9 }, 20); for (let i = 0; i < 9; i++) solid.at(x, z).cylinder(shade(WOOD, 0.55), 0.35, 4, { x: Math.cos(i * 0.7) * r * 0.85, y: low - 0.6, z: Math.sin(i * 0.7) * r * 0.85 }, 7) }
  const bridge = (s: number, z: number, x: number) => solid.at(s * (deck + (x - deck) / 2), z).box(boards, x - deck + 1, 0.3, 3.4, { y: -0.32 })
  for (const [s, z] of [[1, 92], [-1, strip.length - 70], [1, strip.length + 74]]) {
    const x = deck + 14, b = solid.at(s * x, z); platform(s * x, z, 8.5); bridge(s, z, x); yield
    if (z === 92) { // the wheel, side on to the strip
      const r = 9.5, y = 11.2, n = 16
      pair(e => { b.box(0xffffff, 0.35, 12.4, 0.35, { x: e * 1.1, z: 3, rx: -0.27 }).box(0xffffff, 0.35, 12.4, 0.35, { x: e * 1.1, z: -3, rx: 0.27 }) }); b.cylinder(RED, 0.6, 3, { x: -1.5, y, rz: -Math.PI / 2 }, 12)
      for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, c = Math.cos(a), d = Math.sin(a); for (const e of [-0.7, 0.7]) b.box(0xffffff, 0.16, 0.16, r * 0.4, { x: e, y: y + Math.sin(a + 0.196) * r, z: Math.cos(a + 0.196) * r, rx: Math.PI / 2 - a - 0.196 }).box(0xe9e2d2, 0.08, r, 0.08, { x: e, y, rx: Math.PI / 2 - a }); if (i % 2) b.box(HUTS[(i >> 1) % 6], 1.5, 1.2, 1.4, { y: y + d * r - 1.5, z: c * r }).taper(0xffffff, 1.7, 0.4, 1.6, 0.3, 0.3, { y: y + d * r - 0.3, z: c * r }) }
    } else if (z < strip.length) { // the helter-skelter
      for (let i = 0; i < 9; i++) b.cylinder(i % 2 ? 0xffffff : RED, 2.7 - i * 0.16, 1, { y: i }, 14, 2.54 - i * 0.16)
      b.cone(0x4b6fa5, 1.9, 2.4, { y: 10.1 }, 14).cylinder(0xffffff, 1.5, 1.1, { y: 9 }, 14).add(FLAG(), YELLOW, { x: 0.6, y: 13, rz: Math.PI / 2, sx: 0.4, sy: 1, sz: 0.06 }).cylinder(0xffffff, 0.06, 1.4, { y: 12.1 }, 6)
      for (let i = 0; i < 40; i++) { const a = i * 0.34, r = 3.3 - i * 0.034 + 0.2, y = 0.5 + i * 0.2; b.box(YELLOW, 1, 0.14, 1.35, { x: Math.cos(a) * r, y, z: Math.sin(a) * r, ry: -a }).box(shade(YELLOW, 0.8), 0.1, 0.45, 1.35, { x: Math.cos(a) * (r + 0.5), y, z: Math.sin(a) * (r + 0.5), ry: -a }) }
    } else { // the pavilion
      b.box(WHITE, 9, 3.6, 8).box(0x7ccbd6, 9.4, 0.5, 8.4, { y: 3.4 }); b.add(DOME(), 0x5f9a8c, { y: 3.8, sx: 3.6, sy: 2.6, sz: 3.6 }).cone(YELLOW, 0.3, 1.4, { y: 6.3 }, 8)
      pair(e => pair(f => { b.cylinder(WHITE, 0.9, 5, { x: e * 4.2, z: f * 3.7 }, 10).cone(0x5f9a8c, 1.2, 1.6, { x: e * 4.2, y: 5, z: f * 3.7 }, 10) })); for (let i = -3; i <= 3; i++) glass.at(s * x, z).box(0x7fa9b4, 0.08, 2, 0.7, { x: -s * 4.53, y: 0.8, z: i * 1.05 })
    }
  }
  // Boats, gulls and buoys.
  for (let z = from + 10; z < to; z += 26 + rand() * 24) for (const s of [-1, 1]) {
    yield
    const x = s * (deck + 8 + rand() * 32), hull = pick([0x2f5f74, 0x7a3f4a, 0x3f6b4f, WHITE, 0xe0705a])
    if ([92, strip.length - 70, strip.length + 74].some(p => Math.abs(p - z) < 15)) continue
    const b = solid.put({ x, z }, rand() * 6, low)
    if (rand() < 0.25) { b.cylinder(RED, 0.7, 1.2, {}, 10, 0.3).blob(YELLOW, 0.2, { y: 1.4 }); continue }
    boat(b, hull, 6 + rand() * 4, rand() < 0.5)
  }
  for (let i = 0; i < 46; i++) { const s = rand() < 0.5 ? -1 : 1, b = solid.put({ x: s * deck, z: 50 + rand() * (to - 100) }, rand() * 6); b.blob(0xffffff, 0.2, { y: 1.42, sz: 1.6, sy: 0.8 }).blob(0xffffff, 0.12, { y: 1.6, z: 0.26 }).cone(0xf08a2c, 0.05, 0.16, { y: 1.58, z: 0.36, rx: Math.PI / 2 }, 5).box(0x8d9196, 0.36, 0.06, 0.4, { y: 1.5, z: -0.06 }) }
}
function boat(b: Batch, hull: Colour, long: number, sail: boolean) {
  b.prism(hull, ([[-1.3, -long / 2], [-1.3, long * 0.26], [0, long / 2], [1.3, long * 0.26], [1.3, -long / 2]] as [number, number][]), 1, {}, 1.06, WOOD)
  if (sail) b.cylinder(0xe9e2d2, 0.08, long, { y: 1 }, 6).add(SAIL(), 0xffffff, { y: 1.8, z: -0.1, sy: long * 0.8, sz: -long * 0.42 }).add(SAIL(), pick2(long), { y: 1.8, z: 0.15, sy: long * 0.6, sz: long * 0.36 })
  else b.box(WHITE, 1.6, 1.2, long * 0.35, { y: 1, z: -long * 0.08 }).box(shade(hull, 1.2), 1.9, 0.12, long * 0.4, { y: 2.2, z: -long * 0.08 }).box(0x2c3f4d, 1.65, 0.5, long * 0.3, { y: 1.5, z: -long * 0.05 })
}
const pick2 = (n: number) => [RED, YELLOW, 0x4b6fa5][Math.floor(n * 7) % 3]

/** A farm at the end of the day, on a track that a tractor made. */
const farm: Place = function* (site) {
  const { kit, strip } = site, { ground, solid, glass, rand, pick } = kit, FIELDS = [[0x9aa04a, 0x86913f], [0xc9a24e, 0xb58f42], [0x8f7048, 0x7b5f3c], [0x7f9a4a, 0x6d8840]]
  yield* floor(site, GRASS, 0x9c8a55)
  for (const p of plots(site)) {
    yield
    const { x, z, side, column, row } = p, g = ground.at(x, z), b = solid.at(x, z), field = Math.floor(row / 4) + (side > 0 ? 2 : 0) + (column > 2 ? 1 : 0), [a, c] = FIELDS[field % 4], gap = row % 4 === 3
    if (column === 0) {
      if (z < 44) continue
      const what = rand()
      if (what < 0.16) tree(kit, x + side * 2, z)
      else if (what < 0.34) for (let i = 0; i < 3; i++) bale(b, (i - 1) * 1.9, i % 2, rand() * 3)
      else if (what < 0.46) parked(kit, x, z, rand() * 6, rand() < 0.5 ? 3 : 0)
      else if (what < 0.62) cow(solid.put({ x, z }, rand() * 6), rand)
      continue
    }
    if (gap) { hedge(kit, x, z, CELL, 1.2, 1.1); if (rand() < 0.45) tree(kit, x + (rand() - 0.5) * 6, z + 2.5); continue }
    if (column === 1) hedge(kit, x - side * 5.4, z, 0.9, CELL + (row % 4 === 2 ? 4 : 0), 1)
    g.quad(shade(a, 0.96 + rand() * 0.08), CELL + 0.02, CELL + 0.02, 0, 0, 0.016)
    if (field % 4 === 3) { if (rand() < 0.55) cow(solid.put({ x: x + (rand() - 0.5) * 7, z: z + (rand() - 0.5) * 7 }, rand() * 6), rand); if (rand() < 0.3) cow(solid.put({ x: x + 4, z: z - 4 }, rand() * 6), rand); continue }
    for (let i = 0; i < 8; i++) { g.quad(c, 0.8, CELL, (i - 3.5) * 1.5, 0, 0.022); if (field % 4 === 0) for (let k = 0; k < 7; k++) kit.leaves.at(x, z).blob(shade(0xffffff, 0.8 + rand() * 0.2), 0.36, { x: (i - 3.5) * 1.5, y: 0.2, z: (k - 3) * 1.7, sy: 0.8 }, 0) }
    if (field % 4 === 1 && rand() < 0.3) bale(b, 0, false, rand() * 3)
  }
  // Two farmyards, a tractor or two, and a scarecrow.
  for (const [s, z] of [[-1, strip.length * 0.34], [1, strip.length * 0.8], [-1, strip.length + 60]]) {
    yield
    const x = s * (NEAR + 13), b = solid.put({ x, z }, -s * Math.PI / 2), g = glass.put({ x, z }, -s * Math.PI / 2)
    ground.at(x, z).quad(0x9b8060, 24, 26, 0, 0, 0.03)
    b.box(0xa8392e, 13, 4.4, 8.6).gable(0x5d5f68, 0xa8392e, 13.6, 3.4, 9.6, { y: 4.4 }).box(0x57382a, 3.6, 3.4, 0.1, { z: 4.32 }).box(WHITE, 0.2, 4.4, 0.16, { x: 0, z: 4.36, rz: 0.8 }).box(WHITE, 0.2, 4.4, 0.16, { x: 0, z: 4.36, rz: -0.8 }).box(WHITE, 3.9, 0.2, 0.18, { y: 3.4, z: 4.34 })
    for (const u of [-4.5, 4.5]) { b.box(WHITE, 1.6, 1.5, 0.08, { x: u, y: 1.5, z: 4.31 }); g.box(0x6b97a6, 1.3, 1.2, 0.1, { x: u, y: 1.65, z: 4.32 }) }
    for (let i = 0; i < 9; i++) for (const e of [-1, 1]) b.box(shade(0x5d5f68, 0.85), 0.08, 0.08, 5.7, { x: (i - 4) * 1.5, y: 6.05, z: e * 2.45, rx: e * 0.616 })
    b.cylinder(0xb9bcbe, 1.8, 8.6, { x: 9, z: -1 }, 14).add(DOME(), 0xd3d6d8, { x: 9, y: 8.6, z: -1, sx: 1.8, sy: 1.1, sz: 1.8 }); for (let i = 1; i < 6; i++) b.cylinder(0x9a9da1, 1.84, 0.12, { x: 9, y: i * 1.4, z: -1 }, 14)
    tractor(solid.put({ x: x - s * 7.4, z: z + 9 }, s * 0.7 + 1.5), pick([0x3f7f4a, 0x4b6fa5]))
  }
  const b = solid.at(NEAR + 16, 70); b.box(WOOD, 0.14, 2.4, 0.14).box(WOOD, 2, 0.12, 0.12, { y: 1.6 }).taper(0x8a5f7a, 0.9, 1, 0.4, 0.7, 0.35, { y: 0.9 }).blob(0xe3c98f, 0.3, { y: 2.2 }).cylinder(0x57382a, 0.5, 0.05, { y: 2.4 }, 9).cylinder(0x57382a, 0.28, 0.35, { y: 2.43 }, 9)
}
const bale = (b: Batch, x: number, up: number | boolean, ry: number) => up ? b.cylinder(0xd2ab58, 0.85, 1.3, { x, ry }, 14).cylinder(0xb58f42, 0.5, 0.02, { x, y: 1.3 }, 12) : b.cylinder(0xd2ab58, 0.85, 1.3, { x: x - 0.65 * Math.cos(ry), y: 0.85, z: 0.65 * Math.sin(ry), rz: -Math.PI / 2, ry }, 14)
function cow(b: Batch, rand: () => number) {
  const c = rand() < 0.5 ? 0xf1ebe0 : 0x8a5a3c
  b.box(c, 0.85, 0.85, 1.7, { y: 0.7 }).box(rand() < 0.6 ? 0x2b2c33 : shade(c, 0.8), 0.87, 0.5, 0.7, { y: 1.06, z: -0.25 }).box(c, 0.5, 0.5, 0.6, { y: 1.25, z: 1.05 }).box(0xe3a99a, 0.42, 0.26, 0.2, { y: 1.27, z: 1.38 })
  pair(s => { for (const z of [-0.65, 0.65]) b.box(shade(c, 0.85), 0.2, 0.75, 0.2, { x: s * 0.28, z }); b.box(c, 0.26, 0.1, 0.12, { x: s * 0.36, y: 1.6, z: 0.95 }) })
}
function tractor(b: Batch, c: Colour) {
  b.box(c, 1.1, 0.9, 2, { y: 0.9, z: 1 }).box(INK, 0.9, 0.7, 0.08, { y: 1, z: 2.02 }).box(c, 1.5, 0.5, 1.4, { y: 0.9, z: -0.6 }).box(0x2c3f4d, 1.3, 1.1, 1.2, { y: 1.5, z: -0.5 }).box(c, 1.6, 0.14, 1.5, { y: 2.6, z: -0.5 }).cylinder(INK, 0.08, 1.2, { x: 0.35, y: 1.8, z: 1.3 }, 7)
  pair(s => b.cylinder(INK, 0.95, 0.5, { x: s * 1.05 - 0.25, y: 0.95, z: -0.7, rz: -Math.PI / 2 }, 14).cylinder(YELLOW, 0.5, 0.54, { x: s * 1.05 - 0.27, y: 0.95, z: -0.7, rz: -Math.PI / 2 }, 12).cylinder(INK, 0.5, 0.34, { x: s * 0.85 - 0.17, y: 0.5, z: 1.6, rz: -Math.PI / 2 }, 12).cylinder(YELLOW, 0.26, 0.38, { x: s * 0.85 - 0.19, y: 0.5, z: 1.6, rz: -Math.PI / 2 }, 10))
}

/** A frozen lake, in the woods, on a day off school. */
const lake: Place = function* (site) {
  const { kit, strip } = site, { ground, solid, glass, rand, pick } = kit
  yield* floor(site, 0xdfe7ee, 0xe6edf2, 0.06)
  for (const p of plots(site)) {
    yield
    const { x, z, side, column, row } = p, g = ground.at(x, z)
    for (let i = 0; i < 4; i++) g.quad(shade(SNOW, 0.94 + rand() * 0.1), 1 + rand() * 4, 0.6 + rand() * 2, (rand() - 0.5) * 9, (rand() - 0.5) * 9, 0.016 + i * 0.001, rand() * 3)
    if (Math.abs(z - strip.length * 0.42) < 14 && side < 0 && column < 1) continue
    const cabin = column === 1 && row % 7 === (side > 0 ? 2 : 5) && z > 40
    if (cabin) { lodge(solid.put({ x, z }, -side * Math.PI / 2 + (rand() - 0.5) * 0.3), glass.put({ x, z }, -side * Math.PI / 2), kit); site.lamps.push({ x: x - side * 5, z }); continue }
    if (column === 0) {
      if (z < 44) continue
      const what = rand(), b = solid.put({ x, z }, -side * Math.PI / 2 + (rand() - 0.5))
      if (what < 0.2) snowman(b, pick([RED, 0x4b6fa5, 0x5b8f52]))
      else if (what < 0.34) { ground.at(x, z).disc(0x4f7f98, 1.1, 0, 0, 0.03, 12); b.box(WOOD, 0.6, 0.45, 0.45, { z: 1.8 }).cylinder(IRON, 0.03, 1.8, { z: 1.4, y: 0.4, rx: -0.9 }, 5).cylinder(0xe0705a, 0.24, 0.5, { x: 1, z: 1.7 }, 8) } // fishing
      else if (what < 0.62) pine(solid.at(x, z), 1 + rand() * 0.4, rand)
      else if (what < 0.72) { for (const s of [-0.4, 0.4]) b.box(RED, 0.08, 0.08, 2.2, { x: s, y: 0.05 }).box(RED, 0.08, 0.4, 0.08, { x: s, y: 0.1, z: 1 }); for (let i = 0; i < 3; i++) b.box(WOOD, 0.26, 0.05, 1.8, { x: (i - 1) * 0.32, y: 0.32 }) } // a sledge
      continue
    }
    const thick = column > 2 ? 3 : 2
    for (let i = 0; i < thick; i++) if (rand() < 0.8) pine(solid.at(x, z), 1.1 + rand() * 0.9, rand, (rand() - 0.5) * 10, (i / thick - 0.3) * 11)
    if (rand() < 0.2) solid.at(x + 3, z).blob(0x8f979f, 0.9 + rand() * 0.6, { sy: 0.7, ry: rand() * 6 }).blob(SNOW, 0.8, { y: 0.45, sy: 0.4 })
  }
}
function pine(b: Batch, r: number, rand: () => number, x = 0, z = 0) {
  b.cylinder(0x5b4636, 0.2 * r, 1.2 * r, { x, z }, 6)
  for (let i = 0; i < 4; i++) { const w = (1.75 - i * 0.38) * r, y = (0.8 + i * 1.05) * r, ry = rand() * 6; b.cone(shade(0x3f6a58, 0.85 + rand() * 0.25), w, 1.7 * r, { x, y, z, ry }, 8).cone(shade(SNOW, 0.95 + rand() * 0.06), w * 0.72, 1.25 * r, { x, y: y + 0.5 * r, z, ry: ry + 0.3 }, 8) }
}
function lodge(b: Batch, glass: Batch, { rand }: Kit) {
  for (let i = 0; i < 6; i++) b.box(shade(0x8a5f3f, i % 2 ? 0.88 : 1.05), 7, 0.45, 5.4, { y: i * 0.45 })
  b.gable(SNOW, 0x7d5539, 8, 2.7, 7, { y: 2.7 }).box(shade(SNOW, 0.9), 8.1, 0.18, 0.3, { y: 2.62, z: 3.5 }).box(0x57382a, 1.1, 2, 0.1, { z: 2.74 }).box(0x8f979f, 0.9, 2.4, 0.9, { x: 2.3, y: 3.6, z: -1 }).box(SNOW, 1, 0.2, 1, { x: 2.3, y: 6, z: -1 })
  for (const x of [-2.2, 2.2]) { glass.box(0xe8c98a, 1.2, 1.1, 0.1, { x, y: 1, z: 2.72 }); b.box(WHITE, 1.5, 0.12, 0.2, { x, y: 0.85, z: 2.76 }).box(SNOW, 1.5, 0.12, 0.3, { x, y: 0.95, z: 2.78 }) }
  for (let i = 0; i < 6; i++) b.cylinder(shade(0x9a774f, 0.8 + rand() * 0.4), 0.18, 1, { x: 4 - (i % 3) * 0.02, y: 0.2 + Math.floor(i / 3) * 0.34, z: (i % 3) * 0.38, rz: -Math.PI / 2 }, 7)
}
function snowman(b: Batch, scarf: Colour) {
  b.blob(0xffffff, 0.75, { y: 0.6 }, 2).blob(0xffffff, 0.52, { y: 1.5 }, 2).blob(0xffffff, 0.36, { y: 2.2 }, 2).cone(0xf08a2c, 0.08, 0.4, { y: 2.2, z: 0.3, rx: Math.PI / 2 }, 6).cylinder(scarf, 0.4, 0.16, { y: 1.88 }, 10).box(scarf, 0.18, 0.6, 0.08, { x: 0.2, y: 1.4, z: 0.46 }).cylinder(INK, 0.44, 0.05, { y: 2.48 }, 10).cylinder(INK, 0.28, 0.42, { y: 2.5 }, 10)
  pair(s => b.blob(INK, 0.05, { x: s * 0.13, y: 2.3, z: 0.32 }).box(0x5b4636, 0.9, 0.05, 0.05, { x: s * 0.8, y: 1.7, rz: s * 0.4 })); for (const y of [1.35, 1.6]) b.blob(INK, 0.055, { y, z: 0.5 })
}

/** A container port, in the rain, between ships. */
const docks: Place = function* (site) {
  const { kit, strip, from, to } = site, { ground, solid, glass, rand, pick } = kit, BOXES = [0xc5563f, 0x3f7fa0, 0x4f8a63, 0xd8a13a, 0x7a6aa8, 0x8d9196, 0xb8652f]
  yield* floor(site, 0x5d646c, 0x626970, 0.08)
  const water = NEAR + CELL * 2 // the harbour is on the left, from here
  for (let z = from; z < to; z += CELL) {
    yield
    for (let k = 0; k < 4; k++) ground.at(water + k * CELL, z).quad(shade(0x35606e, 0.94 + rand() * 0.1), CELL + 0.02, CELL + 0.02, CELL / 2, CELL / 2, 0.03).quad(0x6f9aa6, 2 + rand() * 3, 0.14, rand() * 10, rand() * 10, 0.04)
    solid.at(water, z).box(0x8b8a84, 0.9, 0.5, CELL, { z: CELL / 2 }).box(YELLOW, 0.3, 0.03, CELL, { x: -0.25, y: 0.5, z: CELL / 2 }).cylinder(IRON, 0.3, 0.8, { x: -1, z: CELL / 2 }, 9, 0.42)
  }
  const box = (b: Batch, x: number, y: number, z: number, long: number) => { const c = pick(BOXES); b.box(c, 2.4, 2.5, long, { x, y, z }); for (let i = 0; i < Math.round(long / 0.8); i++) b.box(shade(c, 0.82), 2.46, 2.2, 0.16, { x, y: y + 0.15, z: z - long / 2 + 0.4 + i * 0.8 }); b.box(shade(c, 0.7), 2.5, 0.14, long + 0.04, { x, y: y + 2.42, z }).box(shade(c, 1.12), 2.1, 0.03, long - 0.4, { x, y: y + 2.55, z }) }
  for (const p of plots(site)) {
    yield
    const { x, z, side, column, row } = p, left = side > 0
    if (left && column > 1) continue
    if (z < 44 && column === 0 || Math.abs(z - strip.length * 0.42) < 13 && side < 0 && column === 0) continue
    const b = solid.at(x, z), lane = row % 6 === 5
    ground.at(x, z).quad(PAINT, 0.14, CELL, -side * 5.6, 0, 0.02)
    if (lane) { ground.at(x, z).quad(shade(TARMAC, 0.95), CELL, CELL, 0, 0, 0.016); if (rand() < 0.4) parked(kit, x, z, Math.PI / 2 * side, 3); continue }
    if (column === 0) { // forklifts, pallets and drums
      const what = rand()
      if (what < 0.18) { const f = solid.put({ x, z }, rand() * 6); f.box(YELLOW, 1.4, 0.9, 2, { y: 0.3 }).box(INK, 1.2, 0.5, 0.6, { y: 1.2, z: -0.6 }).box(IRON, 1.3, 0.1, 1.4, { y: 2.5, z: -0.2 }); pair(s => { f.box(IRON, 0.1, 1.5, 0.1, { x: s * 0.6, y: 1.1, z: 0.4 }).box(IRON, 0.12, 3, 0.16, { x: s * 0.4, y: 0.1, z: 1.15 }).box(STEEL, 0.16, 0.08, 1.4, { x: s * 0.4, y: 0.2, z: 1.8 }) }); wheels(f, 0.7, [-0.6, 0.7], 0.32) }
      else if (what < 0.45) for (let i = 0; i < 4; i++) b.cylinder(pick([RED, 0x3f7fa0, YELLOW, 0x4f8a63]), 0.45, 1.15, { x: (i % 2) * 1 - 0.5, z: Math.floor(i / 2) - 0.5 }, 10)
      else if (what < 0.7) for (let i = 0; i < 3; i++) for (let k = 0; k <= i; k++) b.box(WOOD, 1.5, 0.18, 1.5, { x: (i - 1) * 1.8, y: k * 0.24, ry: rand() * 0.1 })
      else if (what < 0.85) box(b, 0, 0, 0, 6)
      continue
    }
    if (!left && column === 4 || !left && column === 3 && row % 6 < 3) { if (row % 6 === 1) { b.box(0x7d6a5d, 22, 7, 34, { x: 0 }).gable(0x565c66, 0x7d6a5d, 34.6, 3, 23, { y: 7, ry: Math.PI / 2 }); for (let i = -2; i <= 2; i++) glass.at(x, z).box(0x6b97a6, 0.1, 1.5, 4, { x: 11.02, y: 4.4, z: i * 6.2 }); for (const e of [-9, 0, 9]) b.box(0x3f7f86, 0.12, 4, 4.4, { x: 11.05, z: e }) } continue }
    for (const u of [-3, 0, 3]) { const high = Math.floor(rand() * (column > 1 ? 4.4 : 3.2)); for (let k = 0; k < high; k++) box(b, u, k * 2.6, (rand() - 0.5) * 0.4, 11) }
  }
  // Cranes on the quay, and two ships.
  for (const z of [36, strip.length * 0.55, strip.length + 40]) {
    yield
    const b = solid.at(water - 5, z), c = 0xd8a13a
    for (const x of [-4.4, 4]) for (const e of [-4, 4]) b.box(c, 0.7, 17, 0.7, { x, z: e }).box(INK, 1.1, 0.8, 1.8, { x, z: e })
    for (const x of [-4.4, 4]) b.box(c, 0.6, 0.7, 8, { x, y: 10 }).box(c, 0.6, 0.7, 8, { x, y: 16.4 })
    for (const e of [-1.6, 1.6]) { b.box(c, 34, 0.7, 0.5, { x: 9, y: 17 }); for (let i = 0; i < 11; i++) b.box(shade(c, 0.85), 0.14, 2.4, 0.14, { x: -6 + i * 3, y: 17.4, z: e, rz: i % 2 ? 0.75 : -0.75 }); b.box(c, 34, 0.3, 0.3, { x: 9, y: 19, z: e }) }
    b.box(WHITE, 2.4, 2, 2.4, { x: 2, y: 14.8 }).box(INK, 3, 0.6, 3.4, { x: 13, y: 16.4 }).box(INK, 0.06, 8, 0.06, { x: 13, y: 8.6 }).box(YELLOW, 2.5, 0.4, 6, { x: 13, y: 8.3 })
  }
  for (const z of [strip.length * 0.28, strip.length * 0.92]) {
    yield
    const x = water + 11, b = solid.at(x, z), c = z < strip.length / 2 ? 0x9c3f36 : 0x2f5f74
    b.prism(c, [[-6, -34], [-6, 26], [0, 40], [6, 26], [6, -34]], 5, {}, 1.03, 0x6f7a80).box(WHITE, 10.6, 0.5, 58, { y: 4.4, z: -4 }).box(WHITE, 10, 8, 6, { y: 5, z: -28 }).box(0x2c3f4d, 10.1, 1.2, 6.1, { y: 11, z: -28 }).box(c, 2.6, 4, 3, { y: 13, z: -29 }).box(WHITE, 13, 0.6, 3, { y: 12.6, z: -27 })
    for (let i = 0; i < 4; i++) for (const u of [-3.6, -1.2, 1.2, 3.6]) for (let k = 0; k < 1 + Math.floor(rand() * 3); k++) box(b, u, 5 + k * 2.6, -16 + i * 11.6, 11)
  }
}

/** The high street, late, after somebody's had a word with the traffic lights. */
const city: Place = function* (site) {
  const { kit, strip, from, to } = site, { ground, solid, glass, rand, pick } = kit
  yield* floor(site, PAVING, shade(PAVING, 0.96).getHex(), 0.07)
  for (let z = from; z < to; z += 2.4) { yield; for (const s of [-1, 1]) ground.at(s * (EDGE + 2), z).quad(shade(PAVING, 0.8), NEAR - EDGE, 0.08, s * 0.5, 0, 0.018) }
  // Side streets every so often, shut, with everybody who didn't know waiting in them.
  const BLOCK = CELL * 5, across = (z: number) => { const at = (((z - from) % BLOCK) + BLOCK) % BLOCK; return at > BLOCK - CELL }
  for (const p of plots(site)) {
    yield
    const { x, z, side, column, row } = p
    if (!across(z)) {
      if (row % 5) continue
      // One building runs the length of a block, beside the strip and in rows behind it.
      const long = CELL * 4 - 2, mid = z + CELL * 1.5, kind = (column + Math.floor(row / 5) + (side > 0 ? 1 : 0)) % 3, at = { x: x + side * (column ? 0 : 1.2), z: mid }, turn = Math.PI / 2
      if (column === 0 && (mid < 60 || side < 0 && Math.abs(mid - strip.length * 0.42) < 30)) continue // the grandstands and the truck
      if (kind === 2 && column > 0) for (let i = 0; i < 4; i++) { if (rand() < 0.85) tower(solid.at(x, z + i * CELL), glass.at(x, z + i * CELL), kit, 8 + rand() * 9 + column * 3); yield }
      else (kind === 1 && column > 0 ? terrace : shops)(solid.put(at, turn), glass.put(at, turn), kit, long)
      continue
    }
    ground.at(x, z).quad(shade(TARMAC, 0.98 + rand() * 0.06), CELL + 0.02, 8, 0, 0, 0.02).quad(shade(PAINT, 0.85), 2.6, 0.16, 3, 0, 0.028).quad(shade(PAINT, 0.85), 2.6, 0.16, -3, 0, 0.028)
    if (column === 0) {
      const b = solid.put({ x: x - side * 5, z }, side > 0 ? -Math.PI / 2 : Math.PI / 2)
      for (const o of [-2.6, 0, 2.6]) { for (let i = 0; i < 5; i++) b.box(i % 2 ? RED : 0xffffff, 0.48, 0.42, 0.12, { x: o + (i - 2) * 0.48, y: 0.75 }); for (const s of [-1, 1]) b.box(IRON, 0.1, 1.2, 0.7, { x: o + s }) }
    }
    if (column < 3 && rand() < 0.85) { const kind = rand() < 0.55 ? 0 : Math.floor(rand() * TRAFFIC.length); if (z > 44 || column > 0) parked(kit, x + (rand() - 0.5), z + side * 1.9, -side * Math.PI / 2, kind) }
  }
  // Traffic lights, all on amber, phone boxes and benches.
  for (let z = 50; z < to - 30; z += 15) for (const s of [-1, 1]) {
    if (s > 0 !== rand() < 0.6 || Math.abs(z - strip.length) < 5 || s < 0 && Math.abs(z - strip.length * 0.42) < 10) continue
    const b = solid.put({ x: s * (EDGE + 4), z }, Math.PI), what = rand()
    if (what < 0.5) { b.cylinder(IRON, 0.09, 2.6, {}, 6).box(INK, 0.55, 1.5, 0.45, { y: 2.4 }).cylinder(0x5a1f1c, 0.17, 0.1, { y: 3.6, z: 0.24, rx: Math.PI / 2 }, 10).cylinder(0x1f4a2c, 0.17, 0.1, { y: 2.68, z: 0.24, rx: Math.PI / 2 }, 10); glass.put({ x: s * (EDGE + 4), z }, Math.PI).cylinder(0xffb52e, 0.19, 0.12, { y: 3.14, z: 0.24, rx: Math.PI / 2 }, 10) }
    else if (what < 0.75) b.box(RED, 1.05, 2.5, 1.05).box(WHITE, 1.1, 0.26, 1.1, { y: 2.1 }).box(shade(RED, 1.1), 1.2, 0.16, 1.2, { y: 2.5 }).box(0x9fc4cc, 1.09, 1.5, 0.7, { y: 0.45 })
    else b.box(pick(AWNINGS), 2, 0.12, 0.6, { y: 0.5 }).box(IRON, 0.1, 0.5, 0.5, { x: 0.8 }).box(IRON, 0.1, 0.5, 0.5, { x: -0.8 })
  }
}

export const SCENERY: Record<StripDef['place'], Place> = { airfield, pier, farm, lake, docks, city }
