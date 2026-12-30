import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, IcosahedronGeometry, InstancedMesh, LineBasicMaterial, LineSegments, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, Points, PointsMaterial, Quaternion, Vector3 } from 'three'
import type { Car } from './Car'

const m4 = new Matrix4(), q = new Quaternion(), p = new Vector3(), s = new Vector3(), UP = new Vector3(0, 1, 0)

/** Ring buffer of tyre marks: the oldest are overwritten. */
const MARKS = 2400
export class SkidMarks {
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>
  private positions = new Float32Array(MARKS * 12)
  private next = 0
  private trails = new Map<number, { x: number; z: number; sx: number; sz: number }>()
  constructor() {
    const g = new BufferGeometry(), index: number[] = []
    for (let i = 0; i < MARKS; i++) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
    g.setIndex(index); g.setAttribute('position', new BufferAttribute(this.positions, 3))
    this.mesh = new Mesh(g, new MeshBasicMaterial({ color: 0x17171c, transparent: true, opacity: 0.5, depthWrite: false, side: DoubleSide }))
    this.mesh.frustumCulled = false
  }
  /** Marks from the back wheels of one car. */
  update(c: Car, n: number) {
    for (const [k, side] of [[0, -0.8], [1, 0.8]]) {
      const key = n * 2 + k
      if (c.slide < 0.2) { this.trails.delete(key); continue }
      const x = c.x - Math.sin(c.yaw) * 1.4 - Math.cos(c.yaw) * side, z = c.z - Math.cos(c.yaw) * 1.4 + Math.sin(c.yaw) * side, y = 0.075, last = this.trails.get(key)
      if (!last) { this.trails.set(key, { x, z, sx: 0, sz: 0 }); continue }
      const dx = x - last.x, dz = z - last.z, d = Math.hypot(dx, dz)
      if (d < 0.4) continue
      const sx = -dz / d * 0.24, sz = dx / d * 0.24, px = last.sx || sx, pz = last.sz || sz
      if (d < 4) {
        this.positions.set([last.x - px, y, last.z - pz, last.x + px, y, last.z + pz, x + sx, y, z + sz, x - sx, y, z - sz], this.next * 12)
        this.next = (this.next + 1) % MARKS
        this.mesh.geometry.attributes.position.needsUpdate = true
      }
      this.trails.set(key, { x, z, sx, sz })
    }
  }
  clear() { this.positions.fill(0); this.trails.clear(); this.mesh.geometry.attributes.position.needsUpdate = true }
}

/** Rain, in a box that stays over whatever the camera is looking at. */
const DROPS = 700, BOX = 70, FALL = 46
export class Rain {
  readonly mesh = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ color: 0xcfe0f2, transparent: true, opacity: 0.4 }))
  private drops = Array.from({ length: DROPS }, () => [Math.random() * BOX, Math.random() * 26, Math.random() * BOX])
  private positions = new Float32Array(DROPS * 6)
  constructor() { this.mesh.geometry.setAttribute('position', new BufferAttribute(this.positions, 3)); this.mesh.frustumCulled = false; this.mesh.visible = false }
  update(dt: number, x: number, z: number) {
    if (!this.mesh.visible) return
    const near = (v: number, c: number) => c - BOX / 2 + ((v - c) % BOX + BOX) % BOX
    this.drops.forEach((d, i) => {
      d[1] -= FALL * dt; if (d[1] < 0) d[1] += 26
      const dx = near(d[0], x), dz = near(d[2], z)
      this.positions.set([dx, d[1], dz, dx + 0.12, d[1] + 1.3, dz + 0.1], i * 6)
    })
    this.mesh.geometry.attributes.position.needsUpdate = true
  }
}

/** Snow, in the same sort of box. */
const FLAKES = 520
export class Snow {
  readonly mesh = new Points(new BufferGeometry(), new PointsMaterial({ color: 0xffffff, size: 0.2, transparent: true, opacity: 0.9, depthWrite: false }))
  private flakes = Array.from({ length: FLAKES }, () => [Math.random() * BOX, Math.random() * 20, Math.random() * BOX, Math.random() * 6])
  private positions = new Float32Array(FLAKES * 3)
  private time = 0
  constructor() { this.mesh.geometry.setAttribute('position', new BufferAttribute(this.positions, 3)); this.mesh.frustumCulled = false; this.mesh.visible = false }
  update(dt: number, x: number, z: number) {
    if (!this.mesh.visible) return
    this.time += dt
    const near = (v: number, c: number) => c - BOX / 2 + ((v - c) % BOX + BOX) % BOX
    this.flakes.forEach((f, i) => { f[1] -= 3.4 * dt; if (f[1] < 0) f[1] += 20; this.positions.set([near(f[0] + Math.sin(this.time + f[3]) * 0.7, x), f[1], near(f[2], z)], i * 3) })
    this.mesh.geometry.attributes.position.needsUpdate = true
  }
}

/** Chunky round puffs: tyre smoke, dust and sparks. */
const PUFFS = 260
export class Puffs {
  readonly mesh = new InstancedMesh(new IcosahedronGeometry(1, 1), new MeshLambertMaterial({ flatShading: true, emissive: 0xffffff, emissiveIntensity: 0.12 }), PUFFS)
  private list = Array.from({ length: PUFFS }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 9, life: 1, size: 0, fall: 0 }))
  private next = 0
  private colour = new Color()
  constructor() { this.mesh.frustumCulled = false; this.mesh.castShadow = true; for (let i = 0; i < PUFFS; i++) this.mesh.setColorAt(i, this.colour.set(0xffffff)); this.update(0) }
  add(x: number, y: number, z: number, colour: number, size: number, life: number, vx = 0, vy = 0.6, vz = 0, fall = 0) {
    const i = this.next; this.next = (i + 1) % PUFFS
    Object.assign(this.list[i], { x, y, z, vx, vy, vz, age: 0, life, size, fall })
    this.mesh.setColorAt(i, this.colour.set(colour)); this.mesh.instanceColor!.needsUpdate = true
  }
  burst(x: number, y: number, z: number, colours: number[], n: number, size: number, speed: number, fall = 9) {
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = speed * (0.4 + Math.random() * 0.8); this.add(x, y, z, colours[i % colours.length], size * (0.5 + Math.random()), 0.45 + Math.random() * 0.45, Math.cos(a) * v, 1 + Math.random() * speed * 0.7, Math.sin(a) * v, fall) }
  }
  update(dt: number) {
    this.list.forEach((o, i) => {
      o.age += dt
      const t = o.age / o.life
      if (t < 1) {
        o.x += o.vx * dt; o.y = Math.max(0.05, o.y + o.vy * dt); o.z += o.vz * dt; o.vy -= o.fall * dt
        if (!o.fall) { o.vx *= 1 - 2 * dt; o.vz *= 1 - 2 * dt }
      }
      const r = t < 1 ? o.size * (o.fall ? 1 - t * 0.7 : Math.sin(Math.PI * Math.min(1, t * 0.82 + 0.18))) : 0
      this.mesh.setMatrixAt(i, m4.compose(p.set(o.x, o.y, o.z), q.identity(), s.setScalar(r)))
    })
    this.mesh.instanceMatrix.needsUpdate = true
  }
}

/** A picture made from a brightness (0 to 1) for each point (0 to 1 across and down), added to whatever it is drawn over. */
export function glow(w: number, h: number, colour: number, level: (u: number, v: number) => number) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!, image = ctx.createImageData(w, h)
  canvas.width = w; canvas.height = h
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = level((x + 0.5) / w, (y + 0.5) / h) * 255; image.data.set([v, v, v, 255], (y * w + x) * 4) }
  ctx.putImageData(image, 0, 0)
  return new MeshBasicMaterial({ map: new CanvasTexture(canvas), color: colour, transparent: true, blending: AdditiveBlending, depthWrite: false })
}

/** Fans of light on the road ahead of each car. */
export function headlights(n: number) {
  const beam = (x: number, far: number) => { const spread = 0.05 + far * 0.2, across = Math.abs(x) / spread; return Math.exp(-across * across) }
  const material = glow(128, 256, 0xffdf9e, (u, v) => { const far = 1 - v; return Math.min(1, 0.42 * (beam(u - 0.44 + far * 0.08, far) + beam(u - 0.56 - far * 0.08, far)) * (1 - far) ** 1.5 * Math.min(1, far * 8)) })
  const m = new InstancedMesh(new PlaneGeometry(15, 18).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(0, 0.16, 11.6), material, n)
  m.frustumCulled = false
  return Object.assign(m, { place: (cars: readonly Car[]) => { cars.forEach((c, i) => m.setMatrixAt(i, m4.compose(p.set(c.x, 0, c.z), q.setFromAxisAngle(UP, c.yaw), s.setScalar(1)))); m.instanceMatrix.needsUpdate = true } })
}
