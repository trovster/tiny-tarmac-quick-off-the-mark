import { CanvasTexture, Color, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3 } from 'three'
import type { Material } from 'three'
import { Batch, flat, Grid, seeded, shade } from '../Shapes'
import type { Colour } from '../Shapes'

export const YELLOW = 0xffbe3d, INK = 0x24262c, LILAC = 0xc5a8ff, GREEN = 0x1f5a48, RED = 0xd8352c, WHITE = 0xf3ead6, STEEL = 0x8d9196, IRON = 0x3b4048
export const GRASS = 0x87964f, HEDGE = 0x5f7440, WATER = 0x4f8a97, TARMAC = 0x4b4c57, PAVING = 0xa39a90, PAINT = 0xe4dfd2, WOOD = 0x9a774f, SNOW = 0xe9eef2
const ROOFS = [0x8a6d60, 0x7a6158, 0x6d6670, 0x5d6472, 0x8f7c68, 0x6b6064], WALLS = [0xe6d9c0, 0xd8c3a0, 0xcdbfb2, 0xb9886a, 0xdccfc4]
const FELT = [0x6b6d75, 0x7b766f, 0x8c8478, 0x5f6670]
export const AWNINGS = [0x3f8f86, 0x4b6fa5, 0xc98a3c, 0x7a6aa8, 0x5b8f52]

export type Pick = <T>(list: readonly T[]) => T
/** What scenery is made into: things on the ground, solid things, leaves, and glass that lights up at night. */
export interface Kit { ground: Grid; solid: Grid; leaves: Grid; glass: Grid; rand: () => number; pick: Pick }

export function tree({ solid, leaves, rand }: Kit, x: number, z: number, r = 1.6 + rand() * 0.9) {
  solid.at(x, z).cylinder(0x6b5140, 0.18, r * 1.3, {}, 6)
  const b = leaves.at(x, z), light = 0.74 + rand() * 0.16
  b.blob(shade(0xffffff, light * 0.66), r, { y: r * 1.5, sy: 0.75, ry: rand() * 6 })
  for (let i = 0, a = rand() * 6; i < 5; i++, a += 1.26 + rand() * 0.3) { // clumps round the crown, lighter towards the top
    const q = r * (0.42 + rand() * 0.16), high = rand()
    b.blob(shade(0xffffff, light * (0.8 + high * 0.24)), q, { x: Math.cos(a) * r * 0.62, y: r * (1.75 + high * 0.35), z: Math.sin(a) * r * 0.62, sy: 0.85, ry: rand() * 6, rx: rand() })
  }
  b.blob(shade(0xffffff, light * 1.12), r * 0.5, { x: -r * 0.1, y: r * 2.2, z: -r * 0.1, sy: 0.8, ry: rand() * 6 })
}
export function hedge({ solid, rand }: Kit, x: number, z: number, w: number, d: number, h = 1) { solid.at(x, z).box(shade(HEDGE, 0.86 + rand() * 0.28), w, h * (0.9 + rand() * 0.2), d) }

/** Lays something flat on one side of a pitched roof. `down` runs from 0 at the ridge to 1 at the gutter. */
const onRoof = (b: Batch, colour: Colour, w: number, l: number, x: number, down: number, side: number, y: number, h: number, d: number, thick = 0.05) => {
  const pitch = Math.atan2(h, d / 2)
  b.box(colour, w, thick, l, { x, y: y + h * (1 - down), z: side * down * d / 2, rx: side * pitch })
}
export function terrace(b: Batch, glass: Batch, { rand, pick }: Kit, length: number) {
  const n = Math.max(1, Math.round(length / 5.2)), w = length / n, d = 8, wall = pick(WALLS), tile = pick(ROOFS)
  for (let i = 0; i < n; i++) {
    const x = -length / 2 + w * (i + 0.5), top = 4.3 + (i % 2) * 0.18 + rand() * 0.15, h = 2.3, roof = shade(tile, 0.86 + rand() * 0.3), deep = d + 0.7
    b.box(rand() < 0.3 ? pick(WALLS) : shade(wall, 0.95 + rand() * 0.1), w, top, d, { x })
    b.gable(roof, wall, w, h, deep, { x, y: top })
    for (const s of [-1, 1]) {
      for (const v of [0.24, 0.46, 0.68, 0.9]) onRoof(b, shade(roof, 0.8), w, 0.07, x, v, s, top, h, deep, 0.03)
      if (rand() < 0.45) { const v = 0.35 + rand() * 0.25, u = x + (rand() - 0.5) * w * 0.4; onRoof(b, 0xd9d4c8, 1.1, 1.4, u, v, s, top, h, deep, 0.09); onRoof(glass, 0x5f8a9c, 0.86, 1.16, u, v, s, top, h, deep, 0.13) }
      else if (rand() < 0.25) for (let k = 0; k < 3; k++) onRoof(b, 0x2f3c55, 0.95, 1.5, x - 1.05 + k * 1.05, 0.5, s, top, h, deep, 0.1) // solar panels
      b.box(pick([0x4f6f7a, 0x8a5f7a, 0x5d7d56, 0xc6a353]), 0.95, 2.1, 0.1, { x: x - w * 0.24, z: s * (d / 2 + 0.03) })
      for (const [u, v] of [[0.2, 0.9], [0.2, 2.7], [-0.24, 2.7]]) glass.box(0x54707f, 1.1, 1.1, 0.1, { x: x + w * u, y: v, z: s * (d / 2 + 0.02) })
      b.box(shade(HEDGE, 0.85 + rand() * 0.3), w * 0.5, 0.7, 0.45, { x: x + w * 0.2, z: s * (d / 2 + 0.45) })
      if (rand() < 0.5) b.box(pick([0x4d6b4f, 0x4a5a78, 0x5b5b5b]), 0.5, 0.95, 0.5, { x: x - w * 0.44, z: s * (d / 2 + 0.4) }) // wheelie bin
    }
    b.box(shade(roof, 0.7), w, 0.16, 0.3, { x, y: top + h - 0.06 })
    b.box(shade(wall, 0.72), 0.75, 1.5, 1.3, { x: x + w / 2 - 0.4, y: top + h - 0.75 }).box(shade(wall, 0.55), 0.9, 0.14, 1.45, { x: x + w / 2 - 0.4, y: top + h + 0.72 })
    for (const z of [-0.36, 0.05, 0.42]) b.cylinder(0xa86f50, 0.13, 0.42, { x: x + w / 2 - 0.4, y: top + h + 0.85, z }, 7)
    if (rand() < 0.4) b.cylinder(0xd5d2ca, 0.38, 0.08, { x: x - w * 0.3, y: top + h * 0.75, z: 1.2, rx: 1.1 }, 9) // satellite dish
  }
}
export function shops(b: Batch, glass: Batch, { rand, pick }: Kit, length: number) {
  const n = Math.max(1, Math.round(length / 9)), w = length / n, d = 8.3
  for (let i = 0; i < n; i++) {
    const x = -length / 2 + w * (i + 0.5), top = 4.2 + rand() * 2.2, wall = pick(WALLS), felt = pick(FELT), stripe = pick(AWNINGS)
    b.box(wall, w - 0.1, top, d, { x })
    b.box(felt, w - 0.7, 0.05, d - 0.6, { x, y: top })
    for (const s of [-1, 1]) b.box(shade(wall, 0.88), w - 0.1, 0.5, 0.3, { x, y: top, z: s * (d / 2 - 0.15) }).box(shade(wall, 0.88), 0.3, 0.5, d, { x: x + s * (w / 2 - 0.2), y: top })
    for (let k = 0; k < 4; k++) { const pw = 1 + rand() * 3, pd = 0.8 + rand() * 2.5; b.box(shade(felt, 0.84 + rand() * 0.3), pw, 0.02, pd, { x: x + (rand() - 0.5) * (w - 1.2 - pw), y: top + 0.05 + k * 0.004, z: (rand() - 0.5) * (d - 1.2 - pd) }) }
    // One thing in each quarter of the roof.
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const u = x + sx * w * 0.24, v = sz * d * 0.23, y = top + 0.05, what = rand()
      if (what < 0.2) { b.box(0xb9bcbe, 1.5, 0.9, 1.5, { x: u, y, z: v }).cylinder(0x4a4d55, 0.55, 0.06, { x: u, y: y + 0.9, z: v }, 12); for (const a of [0, 1.57]) b.box(0x8d9196, 1, 0.03, 0.14, { x: u, y: y + 0.97, z: v, ry: a + 0.4 }) } // air conditioning
      else if (what < 0.4) { b.box(0xd9d4c8, 2.1, 0.3, 1.5, { x: u, y, z: v }); glass.box(0x6b97a6, 1.8, 0.1, 1.2, { x: u, y: y + 0.28, z: v }) } // skylight
      else if (what < 0.52) { b.cylinder(0x8a6b4c, 0.95, 1.5, { x: u, y: y + 0.4, z: v }, 10).cone(0x5d6067, 1.1, 0.6, { x: u, y: y + 1.9, z: v }, 10) } // water tank
      else if (what < 0.66) { // washing line
        for (const s of [-1, 1]) b.box(0xb7b2a6, 0.08, 1.6, 0.08, { x: u + s * 1.5, y, z: v })
        b.box(0xe9e6de, 3, 0.03, 0.03, { x: u, y: y + 1.5, z: v })
        for (let k = 0; k < 4; k++) b.box(pick([0xf1ede2, 0x7fa3b8, 0xd9b45f, 0xa9c08d, 0xe3b7c0]), 0.5, 0.9, 0.05, { x: u - 1.05 + k * 0.7, y: y + 0.6, z: v, rx: 0.5 })
      } else if (what < 0.78) { b.box(0x7b6048, 1.7, 0.35, 1.1, { x: u, y, z: v }); for (let k = 0; k < 6; k++) b.blob(k % 2 ? 0x7d9050 : 0x93a35c, 0.26, { x: u - 0.6 + (k % 3) * 0.6, y: y + 0.45, z: v - 0.25 + Math.floor(k / 3) * 0.5 }) } // planter
      else if (what < 0.86) { b.cylinder(0x8d9196, 0.24, 0.8, { x: u, y, z: v }, 8).cylinder(0x6b6e75, 0.34, 0.12, { x: u, y: y + 0.8, z: v }, 8) } // flue
      else if (what < 0.93) { b.cylinder(0xf1e8d6, 1.05, 0.1, { x: u, y: y + 1.5, z: v }, 8).cylinder(stripe, 0.7, 0.1, { x: u, y: y + 1.56, z: v }, 8).box(0x5b4636, 0.08, 1.5, 0.08, { x: u, y, z: v }) } // parasol
    }
    for (const s of [-1, 1]) {
      const z = s * d / 2, strips = Math.round((w - 1.2) / 0.55), a = (w - 1.2) / strips
      for (let k = 0; k < strips; k++) b.box(k % 2 ? 0xf1e8d6 : stripe, a, 0.07, 1.25, { x: x - (w - 1.2) / 2 + a * (k + 0.5), y: 2.6, z: z + s * 0.55, rx: s * 0.36 })
      b.box(shade(stripe, 0.7), w - 1, 0.65, 0.14, { x, y: 3, z: z + s * 0.02 })
      glass.box(0x7fa9b4, w - 1.6, 1.7, 0.08, { x, y: 0.6, z: z + s * 0.02 })
      if (rand() < 0.6) for (let k = 0; k < 3; k++) b.box(0x9a774f, 0.62, 0.5, 0.5, { x: x - 1.6 + k * 0.75, z: z + s * 0.34 }).blob(pick([0xc77f45, 0x8fa24d, 0xd0a04a]), 0.24, { x: x - 1.6 + k * 0.75, y: 0.55, z: z + s * 0.34 })
    }
  }
}
/** An office block, with its windows lit at whatever hour. */
export function tower(b: Batch, glass: Batch, { rand, pick }: Kit, height: number) {
  const w = 8.6 + rand() * 1.6, d = 8.6 + rand() * 1.6, wall = pick([0x8b96a3, 0xa7a9ad, 0x76838f, 0xb7b0a4, 0x6f7a8c]), floors = Math.max(2, Math.round(height / 3)), top = floors * 3
  b.box(wall, w, top, d).box(shade(wall, 0.72), w - 0.8, 0.06, d - 0.8, { y: top })
  for (const s of [-1, 1]) b.box(shade(wall, 1.12), w + 0.1, 0.6, 0.3, { y: top, z: s * (d / 2 - 0.12) }).box(shade(wall, 1.12), 0.3, 0.6, d, { x: s * (w / 2 - 0.12), y: top })
  for (let f = 0; f < floors; f++) for (const s of [-1, 1]) {
    glass.box(shade(0x5f8a9c, 0.8 + rand() * 0.5), w - 1, 1.5, 0.08, { y: f * 3 + 1, z: s * (d / 2 + 0.01) }).box(shade(0x5f8a9c, 0.8 + rand() * 0.5), 0.08, 1.5, d - 1, { x: s * (w / 2 + 0.01), y: f * 3 + 1 })
    for (let k = -1; k <= 1; k++) b.box(wall, 0.3, 1.6, 0.12, { x: k * w / 4, y: f * 3 + 0.95, z: s * (d / 2 + 0.03) }).box(wall, 0.12, 1.6, 0.3, { x: s * (w / 2 + 0.03), y: f * 3 + 0.95, z: k * d / 4 })
  }
  b.box(0xb9bcbe, 2.4, 1.1, 1.9, { x: -w * 0.2, y: top, z: d * 0.18 }).box(shade(wall, 0.85), 2.6, 1.7, 2.6, { x: w * 0.2, y: top, z: -d * 0.18 })
  if (rand() < 0.35) b.cylinder(0xd5d2ca, 2.1, 0.08, { x: -w * 0.18, y: top + 0.1, z: -d * 0.2 }, 16).box(YELLOW, 0.3, 0.03, 1.5, { x: -w * 0.18 - 0.5, y: top + 0.19, z: -d * 0.2 }).box(YELLOW, 0.3, 0.03, 1.5, { x: -w * 0.18 + 0.5, y: top + 0.19, z: -d * 0.2 }).box(YELLOW, 0.9, 0.03, 0.3, { x: -w * 0.18, y: top + 0.19, z: -d * 0.2 }) // a helipad, for somebody important
  else if (rand() < 0.4) b.cylinder(0x8d9196, 0.08, 4, { x: w * 0.2, y: top + 1.7, z: -d * 0.18 }, 6).blob(RED, 0.2, { x: w * 0.2, y: top + 5.7, z: -d * 0.18 })
}
/** Worn painted lettering that lies on the ground. */
export function words(text: string, colour: string, width: number, x: number, z: number, ry: number, y = 0.02) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!, font = 'italic 900 150px Barlow, sans-serif'
  ctx.font = font
  canvas.width = Math.ceil(ctx.measureText(text).width) + 30; canvas.height = 150
  ctx.font = font; ctx.fillStyle = colour; ctx.textBaseline = 'middle'; ctx.fillText(text, 15, 80)
  ctx.globalCompositeOperation = 'destination-out'
  const rand = seeded(text.length * 97 + 5)
  for (let i = 0; i < canvas.width / 5; i++) ctx.fillRect(rand() * canvas.width, rand() * 150, 3 + rand() * 16, 2 + rand() * 4)
  const map = new CanvasTexture(canvas); map.colorSpace = SRGBColorSpace; map.anisotropy = 4
  const m = new Mesh(new PlaneGeometry(width, width * canvas.height / canvas.width).rotateX(-Math.PI / 2), new MeshLambertMaterial({ map, transparent: true, depthWrite: false, opacity: 0.85 }))
  m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true
  return m
}

/** Everyone who came to watch. They bounce. */
export class Crowd {
  readonly root = new Group()
  private bodies: InstancedMesh
  private heads: InstancedMesh
  private people: { x: number; y?: number; z: number; yaw: number; size: number; beat: number; jump: number }[]
  constructor(spots: { x: number; y?: number; z: number; yaw: number }[], rand: () => number) {
    const b = new Batch(), h = new Batch(), tint = new Color()
    b.cylinder(0xffffff, 0.32, 0.95, {}, 7, 0.24).box(0xffffff, 0.86, 0.2, 0.22, { y: 0.66, z: 0.12, rx: -0.3 })
    h.blob(0xffffff, 0.25, { y: 1.16 })
    this.bodies = new InstancedMesh(b.geometry(), flat(), spots.length); this.heads = new InstancedMesh(h.geometry(), flat(), spots.length)
    this.people = spots.map(s => ({ ...s, size: 0.9 + rand() * 0.3, beat: rand() * 6, jump: rand() < 0.5 ? 0.12 + rand() * 0.3 : 0 }))
    spots.forEach((_, i) => {
      this.bodies.setColorAt(i, tint.set([LILAC, 0x3f7fd0, YELLOW, 0x37b78c, WHITE, 0x8d5bd1, 0x5a6470, 0xf27fb2][Math.floor(rand() * 8)]))
      this.heads.setColorAt(i, tint.set([0xf0c9a4, 0xc98f62, 0x8a5a3c, 0x5b3b29, 0xe3b48c][Math.floor(rand() * 5)]))
    })
    this.bodies.castShadow = true
    for (const m of [this.bodies, this.heads]) m.frustumCulled = false
    this.root.add(this.bodies, this.heads); this.update(0)
  }
  private m = new Matrix4(); private q = new Quaternion(); private p = new Vector3(); private s = new Vector3()
  update(time: number) {
    const { m, q, p, s } = this
    this.people.forEach((o, i) => {
      m.compose(p.set(o.x, (o.y ?? 0) + o.jump * Math.abs(Math.sin(time * 5 + o.beat)), o.z), q.setFromAxisAngle(UP, o.yaw), s.setScalar(o.size))
      this.bodies.setMatrixAt(i, m); this.heads.setMatrixAt(i, m)
    })
    this.bodies.instanceMatrix.needsUpdate = this.heads.instanceMatrix.needsUpdate = true
  }
}
const UP = new Vector3(0, 1, 0)

export const dispose = (root: Group) => root.traverse(o => {
  const m = o as Mesh
  if (!m.isMesh) return
  m.geometry.dispose()
  for (const x of [m.material].flat() as Material[]) { (x as MeshBasicMaterial).map?.dispose(); x.dispose() }
})
