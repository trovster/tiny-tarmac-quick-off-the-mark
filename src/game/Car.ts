import { clamp, EDGE, gripAt, LANE, patchAt } from './Strips.ts'
import type { StripDef } from './Strips.ts'

/** `rev` and `ease` are held. `go` is a press: away from the line, and then up a gear. */
export interface Drive { steer: number; rev: number; ease: number; go: boolean }
export const COAST: Drive = { steer: 0, rev: 0, ease: 0, go: false }

/** What every car shares. Revs run from 0 to 1, which is the limiter. */
export const CAR = {
  halfWidth: 1.05,
  top: 60, // m/s
  gears: [0.38, 0.55, 0.71, 0.87, 1.06], // the speed each gear runs out at, as a share of the top
  power: 445, // push (m/s²) times the speed the gear runs out at
  grip: 16.4, // the most the tyres can push (m/s²)
  drag: 0.0011,
  idle: 0.16,
  ease: 0.5, // share of the power left with the foot off a bit
  /** A tidy start warms the tyres into the road for a moment. */
  bite: { grip: 1.24, lasts: 1.1 },
  /** Changing up. Inside `sweet` hardly any drive is lost. */
  shift: { sweet: [0.8, 0.985] as [number, number], quick: 0.05, slow: 0.24 },
  /** How far either side of the best launch revs is still a good one. */
  window: 0.075,
}
export type Model = 'beanpole' | 'crumpet' | 'dolores' | 'bruiser'
export interface CarDef { id: Model; name: string; note: string; colour: number; number: number; /** From the middle to the front (m). */ nose: number; top: number; power: number; grip: number; steady: number }
/** A little better at one thing each, as a share of the standard car. */
export const CARS: CarDef[] = [
  { id: 'crumpet', name: 'Crumpet', note: 'Good at everything, and buttered', colour: 0xffc23d, number: 32, nose: 2.05, top: 1, power: 1, grip: 1, steady: 1 },
  { id: 'dolores', name: 'Dolores', note: 'Goes straight, takes her time', colour: 0x7ccbd6, number: 55, nose: 2.25, top: 1.005, power: 0.985, grip: 1.015, steady: 1.35 },
  { id: 'bruiser', name: 'Bruiser', note: 'Leaves hard, then runs out of ideas', colour: 0xd8352c, number: 70, nose: 2.4, top: 0.955, power: 1, grip: 1.05, steady: 1.05 },
  { id: 'beanpole', name: 'Beanpole', note: 'Very fast, and all over the place', colour: 0x8d5bd1, number: 1, nose: 3.3, top: 1.04, power: 1.03, grip: 0.985, steady: 0.75 },
]

/** What the garage has in stock. Each car comes in one of these. */
export const PAINTS: [name: string, colour: number][] = [
  ['Lilac', 0xc5a8ff], ['Post box', 0xd8352c], ['Marmalade', 0xf08a2c], ['Custard', 0xffc23d],
  ['Pistachio', 0x37b78c], ['Duck egg', 0x7ccbd6], ['Council blue', 0x3f7fd0], ['Plum', 0x8d5bd1],
]

export type Launch = 'perfect' | 'bog' | 'spin'
export type Shift = 'perfect' | 'early' | 'late'
/** The revs to leave the line with: fewer when it's slippery. */
export const launchZone = (strip: StripDef, def: CarDef): [number, number] => { const mid = clamp(0.24 + 0.5 * strip.grip * def.grip, 0.36, 0.86); return [mid - CAR.window, mid + CAR.window] }
/** How hard the engine pulls at some revs, 0 to 1. Nothing at the limiter. */
const torque = (r: number) => r >= 1 ? 0 : r < 0.55 ? 0.6 + 0.3 * (r - 0.3) / 0.25 : r < 0.8 ? 0.9 + 0.1 * (r - 0.55) / 0.25 : 1 - 0.12 * Math.max(0, r - 0.9) / 0.1

/**
 * A dragster in its lane. The engine turns the wheels and the tyres push the car, but only so hard: any more and they spin, push less,
 * and swing it about. It never goes round a corner, so it has a distance, a place across its lane, and an angle.
 */
export class Car {
  readonly strip: StripDef
  readonly def: CarDef
  /** 1 is the right-hand lane, and -1 the left. */
  readonly lane: 1 | -1
  /** The nose, past the start line (m), and the car, right of the middle of its lane (m). */
  s = 0; d = 0
  /** Which way it points, positive to the right. */
  angle = 0
  v = 0
  rev = CAR.idle
  /** 0 is first. */
  gear = 0
  /** How much faster the driven wheels are going than the road (m/s). */
  spin = 0
  steer = 0
  /** Away from the line. */
  gone = false
  /** Past the finish, parachute out. */
  done = false
  /** Coming to a stop, whatever the driver does. */
  parked = false
  easing = false
  launch?: Launch
  /** How the last change went, and how many have been spot on. */
  shifted?: Shift; perfect = 0
  /** Hardest knock against the wall since the game last read it (m/s). */
  hit = 0
  /** Share of the standard power, and of some of the grip: how rivals are made slower. */
  engine = 1
  private bite = 0; private bog = 0; private gap = 0; private limited = 0

  constructor(strip: StripDef, def: CarDef, lane: 1 | -1) { this.strip = strip; this.def = def; this.lane = lane }
  /** In the world: right is -x, as three.js sees it from behind a car going +z. */
  get x() { return -(this.lane * LANE + this.d) }
  get z() { return this.s - this.def.nose }
  get yaw() { return -this.angle }
  get grip() { return CAR.grip * this.def.grip * (0.4 + 0.6 * this.engine) * gripAt(this.strip, this.s - this.def.nose, this.d) * (this.bite > 0 ? CAR.bite.grip : 1) }
  /** How hard the tyres are sliding, 0 to 1. */
  get slide() { return clamp(this.spin / 9, 0, 1) }
  get surface() { return patchAt(this.strip, this.s - this.def.nose)?.look }
  get zone() { return this.gone ? CAR.shift.sweet : launchZone(this.strip, this.def) }
  /** Metres from the side of the car to the middle of the strip. Below nothing it's in the other lane. */
  get inside() { return LANE + this.d * this.lane - CAR.halfWidth }
  /** Full power on the wheels right now. */
  get pulling() { return this.gone && !this.parked && this.gap <= 0 && !this.easing }

  private go() {
    if (!this.gone) {
      const [lo, hi] = this.zone
      this.gone = true
      this.launch = this.rev < lo ? 'bog' : this.rev > hi ? 'spin' : 'perfect'
      if (this.launch === 'bog') this.bog = Math.min(1, 0.35 + (lo - this.rev) * 1.5)
      else if (this.launch === 'spin') this.spin = 4 + (this.rev - hi) * 34
      else this.bite = CAR.bite.lasts
      return
    }
    if (this.gear >= CAR.gears.length - 1 || this.gap > 0) return
    const [lo, hi] = CAR.shift.sweet
    this.shifted = this.rev < lo ? 'early' : this.rev > hi ? 'late' : 'perfect'
    if (this.shifted === 'perfect') this.perfect++
    this.gap = this.shifted === 'perfect' ? CAR.shift.quick : CAR.shift.slow
    this.gear++; this.limited = 0
  }

  /** `push` is what the road and the wind are doing to it, sideways (m/s²). */
  step(dt: number, { steer, rev, ease, go }: Drive, push = 0) {
    this.steer = this.gone ? steer : 0
    this.easing = this.gone && ease > 0 && !this.parked
    if (go && !this.parked) this.go()
    if (!this.gone) {
      this.rev += (rev ? 0.95 : -0.7) * dt
      if (this.rev > 1) this.rev = 0.955 // bouncing off the limiter
      this.rev = Math.max(CAR.idle, this.rev)
      return
    }
    this.bite -= dt; this.gap -= dt; this.bog = Math.max(0, this.bog - dt * 0.75)
    const most = CAR.gears[this.gear] * CAR.top * this.def.top, { grip } = this
    let forward = 0
    if (this.parked) { forward = -(this.done ? 17 : 11); this.spin = 0; this.rev += (CAR.idle - this.rev) * 3 * dt }
    else {
      const wheels = (this.v + this.spin) / most
      if (wheels >= 1) this.limited = 0.07
      this.limited -= dt
      const drive = this.gap > 0 || this.limited > 0 ? 0 : CAR.power * this.def.power * this.engine / most * torque(Math.max(this.gear ? 0.3 : 0.62, wheels)) * (ease ? CAR.ease : 1) * (1 - this.bog * 0.7)
      // More push than the tyres can take turns into wheelspin, which then takes less than they could have.
      if (drive > grip || this.spin > 0.5) { this.spin = Math.max(0, this.spin + (drive - grip * 0.8) * (drive > grip * 0.8 ? 1.7 : 2.6) * dt); forward = Math.min(drive, grip * (0.82 - 0.3 * Math.min(1, this.spin / 7))) }
      else { this.spin = Math.max(0, this.spin - 20 * dt); forward = drive }
      forward -= CAR.drag * this.v ** 2 + Math.abs(steer) * 1.3
      const seen = clamp(Math.max(this.gear || this.v > 9 ? 0 : 0.34, wheels), CAR.idle, 1)
      this.rev += (seen - this.rev) * Math.min(1, dt * 22)
    }
    this.v = Math.max(0, this.v + forward * dt)
    // Sideways. The faster it goes the less it turns, but the further it gets.
    const loose = this.spin * 0.42 * Math.sin(this.s * 0.21 + this.lane)
    const turning = steer * 11 + (push + loose) / this.def.steady
    this.angle = clamp(this.angle + (this.v > 1 ? turning / Math.max(this.v, 9) : 0) * dt, -0.3, 0.3)
    this.angle *= Math.exp(-(this.parked ? 3 : 1.7) * dt)
    this.d += Math.sin(this.angle) * this.v * dt
    this.s += Math.cos(this.angle) * this.v * dt
    this.wall()
  }
  /** The wall down the outside. */
  private wall() {
    const out = EDGE - LANE - CAR.halfWidth
    if (this.d * this.lane <= out) return
    const into = Math.abs(Math.sin(this.angle) * this.v)
    this.d = this.lane * out; this.hit = Math.max(this.hit, into + 0.6); this.v *= 1 - Math.min(0.2, into * 0.035)
    this.angle = -this.lane * Math.min(0.08, Math.abs(this.angle) * 0.5)
  }
}
