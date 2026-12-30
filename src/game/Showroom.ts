import { CircleGeometry, Color, CylinderGeometry, DirectionalLight, HemisphereLight, Mesh, PerspectiveCamera, PlaneGeometry, RingGeometry, Scene, ShadowMaterial } from 'three'
import type { WebGLRenderer } from 'three'
import { CarModel, vehicleMood } from '../cars'
import { Batch, flat } from '../Shapes'
import { CARS } from './Car'

const RED = 0xd8352c, CREAM = 0xf3ead6, INK = 0x26272d, GREEN = 0x1f5a48, LILAC = 0xc5a8ff, TABLE = 3.5
const HALF = Math.tan(15 * Math.PI / 180) // half of the camera's 30 degrees

/** A turntable with a kerb round it. Each piece meets the next exactly, so that nothing overlaps. */
function turntable() {
  const b = new Batch(), n = 28, inner = TABLE - 0.36, slice = Math.PI * 2 / n
  for (let i = 0; i < n; i++) {
    const colour = i % 2 ? RED : 0xffffff, from = i * slice
    b.add(new CylinderGeometry(TABLE, TABLE, 0.2, 4, 1, true, from, slice), colour, { y: -0.1 }).add(new RingGeometry(inner, TABLE, 4, 1, from - Math.PI / 2, slice).rotateX(-Math.PI / 2), colour)
    b.add(new CircleGeometry(inner, 4, from - Math.PI / 2, slice).rotateX(-Math.PI / 2), 0x5a5b66)
  }
  return b.mesh()
}
/** The workshop behind the big turntable: council property, on loan for the afternoon. */
function workshop() {
  const b = new Batch(), wall = -7.4, tyres = (x: number, z: number, n: number) => { for (let i = 0; i < n; i++) b.cylinder(i % 3 === 1 ? CREAM : 0x2b2c33, 0.62, 0.42, { x, y: -0.4 + i * 0.44, z, ry: i }, 14).cylinder(0x17181c, 0.34, 0.03, { x, y: 0.02 + i * 0.44, z }, 10) }
  const cone = (x: number, z: number) => b.box(LILAC, 0.8, 0.08, 0.8, { x, y: -0.4, z }).cone(LILAC, 0.3, 0.95, { x, y: -0.34, z }, 12).cylinder(0xffffff, 0.2, 0.2, { x, y: 0, z }, 12, 0.14)
  b.box(0x1a4638, 90, 0.1, 60, { y: -0.5 })
  for (let x = -40; x <= 40; x += 8) b.box(0x235a49, 0.16, 0.02, 60, { x, y: -0.41 })
  b.box(0x17483a, 90, 40, 0.6, { y: -0.5, z: wall })
  for (let x = -44; x < 45; x += 4) b.box(0x1c5243, 0.3, 40, 0.2, { x, y: -0.5, z: wall + 0.35 })
  for (let i = 0; i < 88; i++) for (const row of [0, 1]) b.box((i + row) % 2 ? INK : CREAM, 0.6, 0.6, 0.1, { x: (i - 44) * 0.6, y: 5 + row * 0.6, z: wall + 0.48 }) // a chequered frieze
  b.box(INK, 9.4, 4.4, 0.2, { y: -0.4, z: wall + 0.4 }) // the shutter
  for (let i = 0; i < 9; i++) b.box(i % 2 ? 0x3a3c46 : 0x434550, 9, 0.44, 0.16, { y: -0.36 + i * 0.46, z: wall + 0.5, rx: 0.12 })
  for (const x of [-9.4, 9.4]) { // tool chests
    b.box(RED, 2.6, 2.1, 1.2, { x, y: -0.3, z: wall + 1.4 }).box(0x3b4048, 2.7, 0.1, 1.3, { x, y: 1.8, z: wall + 1.4 })
    for (let i = 0; i < 4; i++) b.box(0xb5281f, 2.4, 0.42, 0.06, { x, y: -0.16 + i * 0.49, z: wall + 2.01 }).box(CREAM, 1.3, 0.06, 0.08, { x, y: 0.12 + i * 0.49, z: wall + 2.06 })
    b.box(GREEN, 0.8, 0.5, 0.5, { x: x - 0.5, y: 1.9, z: wall + 1.4 })
  }
  tyres(-6.2, wall + 1.6, 4); tyres(-6.9, wall + 2.7, 2); tyres(6.3, wall + 1.7, 3); tyres(12.6, wall + 1.6, 5); tyres(-12.4, wall + 1.6, 4)
  cone(5.2, wall + 3); cone(-4.9, wall + 3.4); cone(8, wall + 4)
  return b.mesh(flat())
}

/** The garage screen: the chosen car on a big turntable, and all four from the side in the little windows of their cards. One canvas draws the lot. */
export class Showroom {
  private scene = new Scene()
  private camera = new PerspectiveCamera(30, 1, 0.5, 160)
  private side = new PerspectiveCamera(9, 1, 5, 90)
  private table = turntable()
  private set = workshop()
  private floor = new Mesh(new PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new ShadowMaterial({ opacity: 0.3 }))
  private cars: CarModel[] = []
  private looks: string[] = []
  private back = new Color(0x17483a)
  private plain = new Color(0x4a4b54)
  /** Which way the turntable is facing. */
  angle = 0.7
  constructor() {
    const sun = new DirectionalLight(0xfff0d8, 3.1)
    sun.position.set(-5, 10, 7); sun.castShadow = true; sun.shadow.mapSize.setScalar(2048); sun.shadow.normalBias = 0.02
    Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 9, bottom: -9, near: 1, far: 40 })
    const rim = new DirectionalLight(0xc9b3ff, 1.1); rim.position.set(7, 4, -6)
    this.floor.receiveShadow = true
    this.scene.add(sun, rim, new HemisphereLight(0xe4eef0, 0x3f6a5c, 1.7), this.table, this.set, this.floor)
  }
  /** Gets the graphics card ready, so that the garage opens at once. */
  async warm(renderer: WebGLRenderer) { await renderer.compileAsync(this.scene, this.camera) }
  /** Colours and numbers are one for each car. Only what has changed is made again. */
  dress(colours: number[], numbers: number[]) {
    vehicleMood(0)
    CARS.forEach((def, i) => {
      const look = `${colours[i]} ${numbers[i]}`
      if (this.looks[i] === look) return
      this.cars[i]?.root.removeFromParent(); this.cars[i]?.dispose()
      this.looks[i] = look; this.cars[i] = new CarModel(def, colours[i], numbers[i]); this.scene.add(this.cars[i].root)
    })
  }
  /** Fits the turntable into a box on the page, given in CSS pixels from the top left of the canvas. */
  private aim(w: number, h: number, box: { x: number; y: number; w: number; h: number }, tilt: number) {
    const c = this.camera, scale = Math.min(box.w / (TABLE * 2 + 0.3), box.h / (TABLE * 2 * Math.sin(tilt) + 2.1)), far = h / (2 * HALF * scale)
    c.aspect = w / h; c.position.set(0, Math.sin(tilt) * far + 0.45, Math.cos(tilt) * far); c.lookAt(0, 0.45, 0)
    c.setViewOffset(w, h, w / 2 - box.x - box.w / 2, h / 2 - box.y - box.h / 2, w, h)
  }
  /** Side on, facing right, with room for the name underneath. */
  private profile(w: number, h: number) {
    const c = this.side, wide = Math.max(6.7, 2.5 * w / h), tall = wide * h / w, far = tall / (2 * Math.tan(4.5 * Math.PI / 180)), mid = tall / 2 - (tall - 1.45) * 0.6
    c.aspect = w / h; c.position.set(0, mid + far * 0.05, far); c.lookAt(0, mid, 0); c.updateProjectionMatrix()
  }
  render(renderer: WebGLRenderer, canvas: HTMLCanvasElement, stage: Element, windows: Element[], chosen: number, dt: number) {
    const o = canvas.getBoundingClientRect(), w = o.width, h = o.height, place = (el: Element) => { const r = el.getBoundingClientRect(); return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height } }
    this.angle += dt * 0.55
    const show = (i: number, big: boolean) => { this.cars.forEach((c, k) => { c.root.visible = k === i; c.root.rotation.y = big ? this.angle : Math.PI / 2 }); this.table.rotation.y = this.angle; this.set.visible = this.table.visible = big; this.floor.visible = !big; this.scene.background = big ? this.back : this.plain }
    show(chosen, true); this.aim(w, h, place(stage), 0.3)
    renderer.render(this.scene, this.camera)
    renderer.setScissorTest(true)
    windows.forEach((el, i) => {
      const r = place(el)
      if (r.w < 2 || r.h < 2) return
      show(i, false); this.profile(r.w, r.h)
      renderer.setViewport(r.x, h - r.y - r.h, r.w, r.h); renderer.setScissor(r.x, h - r.y - r.h, r.w, r.h)
      renderer.render(this.scene, this.side)
    })
    renderer.setScissorTest(false); renderer.setViewport(0, 0, w, h)
  }
}
