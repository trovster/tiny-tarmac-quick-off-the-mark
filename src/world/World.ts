import { BufferAttribute, BufferGeometry, Color, ConeGeometry, Group, InstancedMesh, Matrix4, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry } from 'three'
import { glow } from '../game/Effects'
import { AFTER, BEFORE, EDGE, GROOVE, LANE } from '../game/Strips'
import type { StripDef, Surface } from '../game/Strips'
import { redTruck } from '../models'
import { Batch, flat, Grid, seeded, shade } from '../Shapes'
import { SCENERY } from './scenery'
import type { Site } from './scenery'
import { Crowd, dispose, GREEN, INK, IRON, LILAC, PAINT, RED, WHITE, words, YELLOW } from './props'
import type { Kit, Pick } from './props'

/** Heights of the flat things on the ground (m): the strip, then what's on it. Scenery stays below. */
const Y = { road: 0.045, patch: 0.056, rubber: 0.062, mark: 0.07 }
const ROAD: Record<Surface, number> = { concrete: 0x9a988f, boards: 0xa98a63, dirt: 0x94714e, snow: 0xe3eaf0, wet: 0x3c4450, tarmac: 0x4b4c57 }
/** The rubber laid down each lane, which on snow is where it's been swept, and on dirt where it's packed. */
const RUBBER: Record<Surface, number> = { concrete: 0x5b5a58, boards: 0x6d5842, dirt: 0x6d5038, snow: 0xb9c8d4, wet: 0x262c36, tarmac: 0x2f3038 }
const FLAGS = [LILAC, YELLOW, 0x7fd8f5, WHITE, 0x8fd19e]
const FLAG = new ConeGeometry(1, 1, 3).rotateX(Math.PI)
/** In the world, right is -x. */
const X = (right: number) => -right

/** Everything that stands still: the strip, and wherever it has been put. */
export class World {
  readonly root = new Group()
  readonly strip: StripDef
  private leafMaterial = flat()
  private glassMaterial = new MeshLambertMaterial({ vertexColors: true })
  private pools?: InstancedMesh
  private crowd!: Crowd
  private lamps: { x: number; z: number }[] = []
  /** The tree of lights between the lanes: a lamp for each of the three ambers, green and red, on each side. */
  private tree: { mesh: InstancedMesh; lit: string } | undefined
  /** The boards over the finish, one for each lane. */
  private boards: InstancedMesh | undefined

  private constructor(strip: StripDef) { this.strip = strip }
  /** Builds a world in slices of a few milliseconds at most, so that it can go up while something else is on the screen. */
  static *build(strip: StripDef): Generator<void, World> {
    const w = new World(strip), rand = seeded(strip.id.length * 977 + strip.length), pick: Pick = list => list[Math.floor(rand() * list.length)]
    const kit: Kit = { ground: new Grid(50), solid: new Grid(50), leaves: new Grid(50), glass: new Grid(50), rand, pick }
    const site: Site = { kit, strip, lamps: w.lamps, from: -BEFORE - 24, to: strip.length + AFTER }
    yield* w.road(kit)
    yield* w.sides(kit)
    w.ends(kit); yield
    redTruck(kit.solid.put({ x: X(EDGE + 6.4), z: strip.length * 0.42 }, 0.05))
    yield* SCENERY[strip.place](site)
    w.crowd = new Crowd(w.stands(kit), rand); yield
    for (const [grid, material, cast] of [[kit.ground, flat(), false], [kit.solid, flat(), true], [kit.leaves, w.leafMaterial, true], [kit.glass, w.glassMaterial, false]] as const) for (const m of grid.meshes(material, cast)) { w.root.add(m); yield }
    w.root.add(w.crowd.root); w.lights(); w.lettering()
    return w
  }
  /** leaves: tint for every tree. light: how brightly the windows and lamps are lit, 0 to 1. */
  mood(leaves: number, light: number) {
    this.leafMaterial.color.set(leaves).multiplyScalar(1 + light * 0.5)
    this.glassMaterial.color.set(light > 0.4 ? 0x6b5a48 : 0xffffff)
    this.glassMaterial.emissive.set(0xffb04a).multiplyScalar(light)
    if (light < 0.4 || this.pools) return
    const m = new Matrix4()
    this.pools = new InstancedMesh(new PlaneGeometry(24, 24).rotateX(-Math.PI / 2), glow(128, 128, this.strip.light === 'rain' ? 0xc4d6dc : 0xffa03c, (u, v) => 0.46 * light * Math.max(0, 1 - Math.hypot(u - 0.5, v - 0.5) * 2) ** 1.8), this.lamps.length)
    this.lamps.forEach((l, i) => this.pools!.setMatrixAt(i, m.makeTranslation(l.x, 0.13, l.z)))
    this.pools.frustumCulled = false; this.root.add(this.pools)
  }
  /** `lit` is how many of the lights are on, 4 being green, and `jumped` is whether each lane went too soon, left then right. `won` lights a board: -1 for the left. */
  update(time: number, lit = 0, jumped: readonly [boolean, boolean] = [false, false], won = 0) {
    this.crowd.update(time)
    const key = `${lit} ${jumped} ${won}`
    if (!this.tree || this.tree.lit === key) return
    this.tree.lit = key
    const { mesh } = this.tree, c = new Color()
    for (const [side, jump] of jumped.entries()) for (let i = 0; i < 5; i++) {
      const on = jump ? i === 4 : i < 3 ? lit > i && lit < 4 : i === 3 && lit === 4
      mesh.setColorAt(side * 5 + i, c.set(on ? [0xffb52e, 0xffb52e, 0xffb52e, 0x4dff7a, 0xff4034][i] : [0x5a4420, 0x5a4420, 0x5a4420, 0x1f4a2c, 0x4c1e1b][i]))
    }
    mesh.instanceColor!.needsUpdate = true
    for (const i of [0, 1]) this.boards!.setColorAt(i, c.set(won === i * 2 - 1 ? 0xffd75a : 0x33343d))
    this.boards!.instanceColor!.needsUpdate = true
  }

  private *road({ ground, rand }: Kit) {
    const { strip } = this, { surface, length } = strip, colour = ROAD[surface], from = -BEFORE - 24, to = length + AFTER, wide = EDGE + 0.6
    const lay = (c: Parameters<Batch['quad']>[0], right: number, w: number, z: number, l: number, y: number) => { const b = ground.at(0, z); b.offset = undefined; b.quad(c, w, l, X(right), z + l / 2, y) }
    const step = 7.2
    for (let z = from; z < to; z += step) {
      yield
      lay(shade(colour, 0.97 + rand() * 0.05), 0, wide * 2, z, step + 0.02, Y.road)
      if (surface === 'concrete') { // slabs, with tar in the joints
        lay(0x6b6a66, 0, wide * 2, z, 0.16, Y.road + 0.004); for (const x of [-LANE - 1.9, 0, LANE + 1.9]) lay(0x7a7973, x, 0.12, z, step, Y.road + 0.004)
        for (const x of [-5.6, -1.9, 1.9, 5.6]) if (rand() < 0.45) lay(shade(colour, 0.9 + rand() * 0.16), x, 3.4, z + 0.2, step - 0.4, Y.road + 0.002)
      } else if (surface === 'boards') for (let k = 0; k < 9; k++) { // planks across
        lay(shade(colour, 0.84 + rand() * 0.28), 0, wide * 2, z + k * 0.8, 0.74, Y.road + 0.003); lay(0x5c4a35, 0, wide * 2, z + k * 0.8 + 0.74, 0.06, Y.road + 0.004)
        for (const x of [-EDGE + 0.5, -LANE - 2.2, -0.9, 0.9, LANE + 2.2, EDGE - 0.5]) lay(0x4d4338, x, 0.1, z + k * 0.8 + 0.32, 0.1, Y.road + 0.005)
      } else if (surface === 'dirt') for (let k = 0; k < 9; k++) { const s = 0.4 + rand() * 1.5; lay(shade(colour, 0.82 + rand() * 0.34), (rand() - 0.5) * (wide * 2 - 3), s, z + rand() * (step - 4), s * (1.5 + rand() * 1.6), Y.road + 0.002 + k * 0.0008) }
      else if (surface === 'snow') for (let k = 0; k < 6; k++) { const s = 0.5 + rand() * 2; lay(shade(colour, 0.93 + rand() * 0.1), (rand() - 0.5) * (wide * 2 - 3), s, z + rand() * (step - 5), s * 1.7, Y.road + 0.002 + k * 0.001) }
      else {
        for (let k = 0; k < 3; k++) { const w = 1 + rand() * 3; lay(shade(colour, 0.86 + rand() * 0.26), (rand() - 0.5) * (wide * 2 - w), w, z + rand() * 2, 2 + rand() * 3, Y.road + 0.002 + k * 0.001) }
        if (surface === 'wet' && rand() < 0.8) { const b = ground.at(0, z); b.offset = undefined; b.add(blot(rand), shade(0x6f8a9c, 0.8 + rand() * 0.3), { x: (rand() - 0.5) * 13, y: Y.road + 0.007, z: z + rand() * step, sx: 0.8 + rand(), sz: 0.6 + rand() }) }
      }
      // The rubber: two dark bands down each lane, darkest at the start.
      for (const lane of [-LANE, LANE]) {
        const dark = shade(RUBBER[surface], z < 60 ? 0.86 : 1)
        lay(shade(RUBBER[surface], 1.2), lane, GROOVE * 2 + 0.5, z, step + 0.02, Y.rubber - 0.004)
        for (const side of [-0.84, 0.84]) lay(dark, lane + side, 0.62, z, step + 0.02, Y.rubber)
      }
      // The middle, dashed, and a line down each side.
      const paint = surface === 'snow' ? 0xd0574b : PAINT
      lay(paint, 0, 0.3, z, step * 0.62, Y.mark); for (const s of [-1, 1]) lay(paint, s * (EDGE - 0.75), 0.16, z, step + 0.02, Y.mark)
    }
    // Stretches of something else.
    for (const p of strip.patches ?? []) {
      yield
      const n = 26, l = p.to - p.from
      if (p.look === 'cobbles') {
        lay(0x5f5d59, 0, wide * 2, p.from, l, Y.mark + 0.004)
        for (let z = p.from, row = 0; z < p.to; z += 0.72, row++) { if (row % 12 === 0) yield; for (let x = -EDGE + (row % 2) * 0.55; x < EDGE; x += 1.1) lay(shade(0x807c74, 0.8 + rand() * 0.34), x, 0.98, z, 0.6, Y.mark + 0.008) }
        for (const x of [-LANE - 0.75, -LANE + 0.75, LANE - 0.75, LANE + 0.75]) lay(0xa7adb3, x, 0.12, p.from, l, Y.mark + 0.014) // tram lines
        continue
      }
      const [main, light] = { sand: [0xdcc58e, 0xefdcaa], mud: [0x4f3826, 0x6b4d34], ice: [0x9cc6dc, 0xd3ecf6], puddle: [0x5f8296, 0x9dbccb] }[p.look]
      const b = ground.at(0, p.from); b.offset = undefined
      const edge = (at: number, side: number) => Array.from({ length: n + 1 }, (_, i): [number, number] => [-wide + 2 * wide * i / n, at + side * (Math.sin(i * 1.7) * 0.5 + rand() * 0.9)])
      b.band(main, edge(p.from, 1), edge(p.to, -1), Y.mark + 0.006)
      for (let i = 0; i < 26; i++) b.add(blot(rand), shade(i % 3 ? light : main, 0.9 + rand() * 0.2), { x: (rand() - 0.5) * 13.5, y: Y.mark + 0.009 + i * 0.0005, z: p.from + 2 + rand() * (l - 4), sx: 0.4 + rand() * 0.9, sz: 0.25 + rand() * 0.6 })
      if (p.look === 'ice') for (let i = 0; i < 16; i++) b.quad(0xf4fbff, 0.05, 2 + rand() * 4, (rand() - 0.5) * 13, p.from + 3 + rand() * (l - 6), Y.mark + 0.026, rand() * 6)
    }
    // Burnt rubber behind the line, where everybody warms their tyres up.
    if (surface !== 'snow' && surface !== 'dirt') for (const lane of [-LANE, LANE]) for (const side of [-0.84, 0.84]) for (let k = 0; k < 4; k++) lay(shade(0x1c1c20, 1 + k * 0.1), lane + side + (rand() - 0.5) * 0.3, 0.5, -26 + rand() * 6, 9 + rand() * 9, Y.rubber + 0.002 + k * 0.001)
    // The start, and a box for each car.
    for (const lane of [-LANE, LANE]) { lay(0xffffff, lane, 5.2, -0.1, 0.36, Y.mark + 0.005); for (const s of [-1, 1]) lay(0xffffff, lane + s * 1.7, 0.16, -7, 6.9, Y.mark + 0.003) }
    // The finish: three rows of squares.
    const across = 17, size = EDGE * 2 / across
    for (let row = 0; row < 4; row++) for (let k = 0; k < across; k++) lay((row + k) % 2 ? INK : 0xffffff, (k - (across - 1) / 2) * size, size, length + row * size, size, Y.mark + 0.012)
  }

  /** The walls, covered in adverts, with a board every fifty metres. */
  private *sides({ solid, glass, rand }: Kit) {
    const { strip } = this, { length, place } = strip, to = length + AFTER, l = 3
    for (let z = -BEFORE; z < to; z += l) {
      if (Math.round(z) % 30 === 0) yield
      const k = Math.floor((z + BEFORE) / l), start = z < 12, stop = z > length - 6
      for (const s of [-1, 1]) {
        const b = solid.at(X(s * (EDGE + 0.2)), z + l / 2)
        if (place === 'farm') { // bales
          b.box(shade(0xd2ab58, 0.9 + rand() * 0.2), 0.9, 0.85, l - 0.08, { x: X(s * 0.25) }); for (const o of [-0.8, 0.8]) b.box(0xa67f3a, 0.93, 0.87, 0.07, { x: X(s * 0.25), z: o })
          if (k % 5 === 0) b.box(shade(0xd2ab58, 0.86), 0.85, 0.75, 1.9, { x: X(s * 0.3), y: 0.85, ry: 0.1 })
        } else if (place === 'lake') { // snow, shovelled to the side
          for (const o of [-1, 0, 1]) b.blob(shade(0xf0f4f7, 0.93 + rand() * 0.1), 0.75 + rand() * 0.3, { x: X(s * 0.55), y: 0.12, z: o, sy: 0.75, ry: rand() * 6 })
          if (k % 3 === 0) b.cylinder(RED, 0.05, 1.7, { x: X(s * 0.2) }, 6).cylinder(YELLOW, 0.055, 0.2, { x: X(s * 0.2), y: 1.3 }, 6)
        } else {
          const plain = start || stop, c = plain ? k % 2 ? RED : 0xffffff : [GREEN, LILAC, 0x2f3138, YELLOW][Math.floor(k / 4) % 4]
          if (plain) b.taper(c, 0.55, 0.85, l, 0.3, l).box(shade(c, 1.1), 0.32, 0.06, l, { y: 0.84 }); else b.box(c, 0.18, 0.95, l).box(0xe9e2d2, 0.26, 0.1, l, { y: 0.93 }).box(0xb9b2a5, 0.5, 0.16, l)
        }
      }
    }
    // Lamps on both sides, and bunting between some of them.
    for (let z = -28, k = 0; z < to - 20; z += 22, k++) for (const s of [-1, 1]) {
      const x = X(s * (EDGE + 1.5)), b = solid.at(x, z), g = glass.at(x, z)
      b.cylinder(IRON, 0.22, 0.5, {}, 7).cylinder(0x4a515c, 0.12, 6.6, { y: 0.4 }, 6, 0.08).box(0x4a515c, 1.7, 0.1, 0.1, { x: s * 0.75, y: 6.9 }).box(IRON, 1, 0.22, 0.6, { x: s * 1.6, y: 6.92 })
      g.box(0xf0ead6, 0.85, 0.08, 0.48, { x: s * 1.6, y: 6.84 }); this.lamps.push({ x: X(s * (EDGE - 1.6)), z })
      if (s < 0 || k % 3 !== 1 || Math.abs(z - length) < 14) continue
      const span = EDGE + 1.5, count = Math.round(span * 2 / 0.95)
      for (let i = 0; i < count; i++) { const t = (i + 0.5) / count, y = 6.8 - Math.sin(Math.PI * t) * 1.1; solid.at(-span + 2 * span * t, z).add(FLAG, FLAGS[i % FLAGS.length], { y: y - 0.35, rx: 0.9, sx: 0.36, sy: 0.75, sz: 0.05 }).box(0xe9e2d2, 1, 0.04, 0.04, { y }) }
    }
  }
  /** What stands at either end of the race: the tree, the grandstands, and the gantry over the finish. */
  private ends({ solid, rand }: Kit) {
    const { strip } = this, { length } = strip, t = solid.at(0, TREE)
    t.box(IRON, 0.7, 0.2, 0.7).box(0x4a515c, 0.22, 3.1, 0.22, { y: 0.2 }).box(INK, 1.25, 2.6, 0.3, { y: 0.75 }).box(YELLOW, 1.33, 0.12, 0.38, { y: 3.35 }).box(YELLOW, 1.33, 0.12, 0.38, { y: 0.68 })
    for (const s of [-1, 1]) for (const z of STANDS) {
      const b = solid.put({ x: X(s * (EDGE + 4.6)), z }, s > 0 ? Math.PI / 2 : -Math.PI / 2), long = 19
      for (let i = 0; i < 4; i++) b.box(i % 2 ? 0x8d8a92 : 0x7a7780, long, 0.55 * (i + 1), 1.12, { z: -(i * 1.12) }).box([LILAC, YELLOW][i % 2], long - 0.4, 0.09, 0.5, { y: 0.55 * (i + 1), z: -(i * 1.12) - 0.2 })
      b.box(shade(GREEN, 1.15), long + 0.3, 3.4, 0.2, { z: -4.1 }).box(WHITE, long + 0.3, 0.2, 0.3, { y: 3.4, z: -4.1 })
      for (const x of [-long / 2, 0, long / 2]) b.cylinder(0xe9e2d2, 0.07, 2.4, { x, y: 3.4, z: -4.1 }, 6).add(FLAG, FLAGS[Math.floor(rand() * FLAGS.length)], { x: x + 0.45, y: 5.45, z: -4.1, rz: Math.PI / 2, sx: 0.4, sy: 0.9, sz: 0.05 })
    }
    // Everything a car needs before a race, scattered about behind the wall.
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const b = solid.at(X(s * (EDGE + 2.6 + rand() * 1.4)), -31 - i * 2.4); for (let k = 0; k < 2 + i % 3; k++) b.cylinder(k % 2 ? 0x2b2c33 : 0x1f2025, 0.6, 0.4, { y: k * 0.42, ry: k }, 12).cylinder(0x17181c, 0.3, 0.02, { y: 0.4 + k * 0.42 }, 9) }
    for (const side of [-1, 1]) for (let m = 50; m < length - 15; m += 50) solid.at(X(side * (EDGE + 0.9)), m).cylinder(IRON, 0.07, 2.2, {}, 6).box(m % 100 ? WHITE : LILAC, 1.5, 0.8, 0.12, { y: 1.7 })
    const g = solid.at(0, length + 1.5), w = EDGE + 0.9
    for (const o of [-w, w]) g.box(IRON, 0.7, 7.2, 0.7, { x: o }).box(LILAC, 0.95, 0.6, 0.95, { x: o }).box(LILAC, 0.95, 0.3, 0.95, { x: o, y: 7.2 })
    g.box(GREEN, w * 2 + 0.7, 1.7, 0.4, { y: 5.6 }).box(IRON, w * 2 + 0.7, 0.14, 1, { y: 7.3 })
    for (let i = 0; i < 28; i++) for (const row of [0, 1]) g.box((i + row) % 2 ? INK : 0xffffff, 0.6, 0.28, 0.06, { x: (i - 13.5) * 0.6, y: 5.62 + row * 0.28, z: -0.22 })
  }
  /** The lamps on the tree and the boards over the finish, which change colour. */
  private lights() {
    const lamp = new Batch().cylinder(0xffffff, 0.19, 0.16, { rx: -Math.PI / 2 }, 16).geometry(), board = new Batch().box(0xffffff, 5, 0.85, 0.1).geometry(), m = new Matrix4()
    const mesh = new InstancedMesh(lamp, new MeshBasicMaterial(), 10)
    for (const side of [0, 1]) for (let i = 0; i < 5; i++) mesh.setMatrixAt(side * 5 + i, m.makeTranslation(X(side ? 0.32 : -0.32), 3.05 - i * 0.48, TREE - 0.14))
    this.boards = new InstancedMesh(board, new MeshBasicMaterial(), 2)
    for (const i of [0, 1]) this.boards.setMatrixAt(i, m.makeTranslation(X((i * 2 - 1) * LANE), 6.28, this.strip.length + 1.24))
    this.tree = { mesh, lit: '' }; this.root.add(mesh, this.boards); this.update(0)
  }
  /** Where people are: sitting at the start, and standing along the walls, most of them near the finish. */
  private stands({ rand }: Kit) {
    const { length } = this.strip, spots: { x: number; y?: number; z: number; yaw: number }[] = []
    for (const s of [-1, 1]) {
      const yaw = s > 0 ? Math.PI / 2 : -Math.PI / 2
      for (const z of STANDS) for (let i = 0; i < 4; i++) for (let u = -8.8; u <= 8.8; u += 1.1) if (rand() < 0.8) spots.push({ x: X(s * (EDGE + 4.6 + i * 1.12)), y: 0.55 * (i + 1), z: z + u + (rand() - 0.5) * 0.3, yaw })
      for (let z = 44; z < length + 40; z += 1.35) if (rand() < (z > length - 60 ? 0.75 : 0.3) && !(s > 0 && Math.abs(z - length * 0.42) < 6)) spots.push({ x: X(s * (EDGE + 1.5 + rand() * 1.3)), z, yaw })
    }
    return spots
  }
  /** Lettering, once the font has loaded: the distances on their boards, and advice on the road. */
  private lettering() {
    const { length } = this.strip, dark = this.strip.surface === 'snow' || this.strip.surface === 'concrete' || this.strip.surface === 'boards'
    void document.fonts.load('italic 900 100px Barlow').then(() => {
      const sign = (text: string, colour: string, wide: number, x: number, y: number, z: number) => { const m = words(text, colour, wide, x, z, Math.PI, y); m.geometry.rotateX(Math.PI / 2); this.root.add(m) } // stood up
      for (const side of [-1, 1]) for (let m = 50; m < length - 15; m += 50) sign(String(m), '#26272d', 1.15, X(side * (EDGE + 0.9)), 2.1, m - 0.075)
      sign('FINISH', '#f3ead6', 3.2, 0, 6.65, length + 1.28)
      ;['STRAIGHT ON', 'NEARLY', 'MIND THE GAP', 'NO STOPPING'].forEach((t, i) => this.root.add(words(t, dark ? '#5a5d68' : '#e4dfd2', Math.min(5.4, t.length * 0.62), X((i % 2 ? 1 : -1) * LANE), length * (0.24 + i * 0.19), Math.PI, Y.mark + 0.04)))
      for (const lane of [-LANE, LANE]) this.root.add(words('BRAKE', dark ? '#b3271d' : '#ffbe3d', 5, X(lane), length + 24, Math.PI, Y.mark + 0.04))
    })
  }
  dispose() { dispose(this.root) }
}
/** Where the tree stands, just past the line so that both drivers can see it (m), and the middle of each grandstand. */
const TREE = 9, STANDS = [-18, 4, 26]

/** An uneven puddle, a metre or two across, lying on the ground. */
function blot(rand: () => number) {
  const n = 9, r = Array.from({ length: n }, () => 0.75 + rand() * 0.5), p: number[] = [], at = (i: number) => { const a = i / n * Math.PI * 2; return [Math.cos(a) * r[i % n] * 1.4, 0, Math.sin(a) * r[i % n] * 1.4] }
  for (let i = 0; i < n; i++) p.push(0, 0, 0, ...at(i + 1), ...at(i))
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); return g
}
