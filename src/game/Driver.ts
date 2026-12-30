import { CAR, launchZone } from './Car.ts'
import type { Car, Drive } from './Car.ts'
import { clamp } from './Strips.ts'

/** How good somebody is: how long they take to see green (s), how untidy they are with the revs and the changes, and how late to catch a slide. */
export interface Skill { reaction: number; untidy: number; late: number; jumpy: number }
export const TIDY: Skill = { reaction: 0.2, untidy: 0.1, late: 1.2, jumpy: 0 }

/** Drives one car: holds the revs, waits for green, changes up, eases off when the tyres spin, and keeps it on the rubber. */
export class Driver {
  readonly car: Car
  /** When it leaves the line (s after green). Below nothing is too soon. */
  readonly leaves: number
  private skill: Skill
  private aim: number
  private changes: number[]
  private easing = false
  private revving = true

  constructor(car: Car, skill: Skill, rand: () => number) {
    this.car = car; this.skill = skill
    const [lo, hi] = launchZone(car.strip, car.def), off = () => (rand() - 0.5) * 2 * skill.untidy
    this.leaves = rand() < skill.jumpy ? -0.06 - rand() * 0.1 : skill.reaction * (1 + (rand() - 0.5) * 0.5)
    this.aim = (lo + hi) / 2 + off() * 0.16
    this.changes = CAR.gears.map(() => 0.9 + Math.min(0.06, off() * 0.2))
  }
  /** `clock` is the time since green, and below nothing before it. */
  drive(clock: number): Drive {
    const { car } = this
    if (!car.gone) {
      if (car.rev > this.aim + 0.012) this.revving = false; else if (car.rev < this.aim - 0.012) this.revving = true
      return { steer: 0, rev: this.revving ? 1 : 0, ease: 0, go: clock >= this.leaves }
    }
    this.easing = this.easing ? car.spin > 0.4 : car.spin > this.skill.late
    const across = Math.sin(car.angle) * car.v, steer = clamp(-(car.d * 0.5 + across * 0.42), -1, 1)
    return { steer: Math.abs(steer) < 0.1 ? 0 : steer, rev: 0, ease: this.easing ? 1 : 0, go: car.rev > this.changes[car.gear] && car.gear < CAR.gears.length - 1 }
  }
}
