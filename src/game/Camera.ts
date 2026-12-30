import { PerspectiveCamera, Vector3 } from 'three'
import type { Car } from './Car'
import { CAR } from './Car'

const FOV = 40, VIEW = 2 * Math.tan(FOV / 2 * Math.PI / 180) // metres seen from top to bottom, per metre away
/** How far the camera leans back from straight down, and how far away it is (m): on the line, and flat out. */
const LEAN = [57, 50].map(d => d * Math.PI / 180), AWAY = [21, 31]
const NARROWEST = 17.5 // always show both lanes, so portrait pulls back

/** Behind and above, looking up the strip: low on the line, and higher the faster it gets. */
export class Chase {
  readonly camera = new PerspectiveCamera(FOV, 1, 2, 360)
  readonly focus = new Vector3()
  /** How far away the edge of the picture is (m), for fitting shadows. */
  reach = 40
  /** Share of the picture's width and height to move the car right and down by, for the title screen. */
  aside = 0; lower = 0
  private pace = 0; private x = 0; private lead = 4; private jolt = 0; private aspect = 1
  resize(width: number, height: number) { this.aspect = width / height; this.camera.aspect = this.aspect; this.camera.updateProjectionMatrix() }
  shake(amount: number) { this.jolt = Math.min(1, Math.max(this.jolt, amount)) }
  update(c: Car, dt: number, snap = false) {
    const ease = (rate: number) => snap ? 1 : 1 - Math.exp(-rate * dt)
    this.pace += (Math.min(1, c.v / (CAR.top * 0.8)) - this.pace) * ease(1.8)
    this.x += (c.x * 0.32 - this.x) * ease(4) // between the car and the middle, so that both lanes show
    this.lead += (4.4 + c.v * 0.045 - this.lead) * ease(2.4)
    const p = this.pace, lean = LEAN[0] + (LEAN[1] - LEAN[0]) * p, away = Math.max(AWAY[0] + (AWAY[1] - AWAY[0]) * p, NARROWEST / (VIEW * this.aspect)), deep = away * VIEW
    this.reach = Math.min(74, deep * 1.7 + 12)
    this.focus.set(this.x + deep * this.aspect * this.aside, 0, c.z + this.lead + deep * this.lower)
    this.jolt *= Math.exp(-5 * dt)
    const t = performance.now() / 1000, sx = Math.sin(t * 61) * this.jolt * 0.5, sz = Math.cos(t * 47) * this.jolt * 0.5
    this.camera.position.set(this.focus.x + sx, Math.cos(lean) * away, this.focus.z - Math.sin(lean) * away + sz)
    this.camera.lookAt(this.focus.x + sx, 0, this.focus.z + sz)
  }
}
