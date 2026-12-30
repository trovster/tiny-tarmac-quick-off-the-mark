import { Car, CARS, COAST } from './Car.ts'
import type { CarDef, Drive } from './Car.ts'
import { Driver, TIDY } from './Driver.ts'
import type { Skill } from './Driver.ts'
import type { StripDef } from './Strips.ts'

export type Manners = 'polite' | 'pushy' | 'rude'
/** `power` is a rival's engine, as a share of what the player's car has. */
export const MANNERS: { id: Manners; name: string; power: number; skill: Skill }[] = [
  { id: 'polite', name: 'Polite', power: 0.84, skill: { reaction: 0.5, untidy: 1, late: 3.5, jumpy: 0 } },
  { id: 'pushy', name: 'Pushy', power: 0.915, skill: { reaction: 0.34, untidy: 0.6, late: 2.4, jumpy: 0.03 } },
  { id: 'rude', name: 'Rude', power: 0.96, skill: { reaction: 0.25, untidy: 0.25, late: 1.6, jumpy: 0.06 } },
]
/** A knockout: win each to get to the next. `edge` multiplies the rival's power, and `place` is where losing leaves you. */
export const ROUNDS = [{ name: 'Quarter-final', edge: 0.975, place: 5 }, { name: 'Semi-final', edge: 0.988, place: 3 }, { name: 'Final', edge: 1, place: 2 }]
/** The regulars. */
export const RIVALS = [
  { name: 'Marjorie', car: 3, colour: 0x8d5bd1, number: 21 }, { name: 'Tunde', car: 0, colour: 0xf27fb2, number: 8 }, { name: 'Clive', car: 1, colour: 0xf2ead8, number: 42 },
  { name: 'Priya', car: 2, colour: 0xf08a2c, number: 13 }, { name: 'Baz', car: 3, colour: 0x9fd13f, number: 99 },
]
/** What a rival has instead when the player has picked the same. */
const SPARE = { colour: 0x5d6b7d, number: 2 }
/** Who is in the way, on each strip and in each round. */
export const rivalFor = (strip: number, round: number) => RIVALS[(strip * 2 + round * (strip % 2 ? 3 : 1)) % RIVALS.length]

/** The lights: a pause that's never the same twice, then three ambers this far apart (s), and green after the last. */
export const AMBER = 0.5
const SETTLE = [2.3, 3.6]
/** Where the first split is taken (m). */
export const SPLIT = 20

export type Foul = 'jump' | 'line'
export class Racer {
  readonly name: string
  readonly colour: number
  readonly number: number
  readonly car: Car
  readonly driver: Driver
  /** How long after green it left (s). */
  reaction?: number
  split = 0; finish = 0; speed = 0
  foul?: Foul
  /** When the foul was, for when both have one. */
  fouled = Infinity
  constructor(name: string, colour: number, number: number, car: Car, driver: Driver) { this.name = name; this.colour = colour; this.number = number; this.car = car; this.driver = driver }
  /** From leaving the line to the finish (s), without the reaction. */
  get run() { return this.finish ? this.finish - this.reaction! : 0 }
}
export interface Options { manners: number; round?: number; seed?: number; car?: CarDef; colour?: number; number?: number; rival?: typeof RIVALS[number]; /** The computer drives the player's car as well: the title screen and the tests. */ auto?: boolean }

const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }

/** One run down the strip, between two cars. */
export class Race {
  readonly strip: StripDef
  readonly manners: number
  readonly round: number
  readonly racers: [Racer, Racer]
  readonly auto: boolean
  /** Time since green (s), and below nothing before it. */
  time: number
  private over = 0
  private phases: number[]

  constructor(strip: StripDef, { manners, round = 0, seed = 1, car = CARS[0], colour = car.colour, number = car.number, rival = RIVALS[0], auto = false }: Options) {
    this.strip = strip; this.manners = manners; this.round = round; this.auto = auto
    const rand = seeded(seed * 7919 % 2147483646 + 1), { power, skill } = MANNERS[manners]
    for (let i = 0; i < 3; i++) rand()
    this.time = -(SETTLE[0] + rand() * (SETTLE[1] - SETTLE[0]) + AMBER * 3)
    this.phases = Array.from({ length: 6 }, () => rand() * Math.PI * 2)
    const mine = new Car(strip, car, -1), theirs = new Car(strip, CARS[rival.car], 1)
    theirs.engine = power * ROUNDS[round].edge
    this.racers = [
      new Racer('You', colour, number, mine, new Driver(mine, TIDY, rand)),
      new Racer(rival.name, rival.colour === colour ? SPARE.colour : rival.colour, rival.number === number ? SPARE.number : rival.number, theirs, new Driver(theirs, skill, rand)),
    ]
  }
  get player() { return this.racers[0] }
  get rival() { return this.racers[1] }
  /** Ambers lit, 0 to 3, or 4 for green. */
  get lights() { return this.time >= 0 ? 4 : Math.max(0, Math.min(3, Math.floor(this.time / AMBER) + 4)) }
  /** The first foul loses. Without one, it's whoever crosses the line first. */
  get won() {
    const { player, rival } = this
    if (player.foul || rival.foul) return rival.fouled < player.fouled
    return !!player.finish && (!rival.finish || player.finish < rival.finish)
  }
  /** How far ahead the player finished (s). Below nothing is behind. */
  get margin() { const { player, rival } = this; return player.finish && rival.finish ? rival.finish - player.finish : 0 }
  /** Whether there's anything left to see. The rival gets a moment longer to turn up. */
  get finished() { return this.over > (this.player.finish && !this.rival.finish && !this.rival.foul ? 3.4 : 1.9) }

  /** What the road and the wind do to a car, sideways (m/s²). Everyone gets the same wind. */
  private push(i: number) {
    const { wander, gust = 0 } = this.strip, { s, v } = this.racers[i].car, p = this.phases, k = i * 3, pull = Math.sin(s * 0.043 + p[k]) + 0.7 * Math.sin(s * 0.09 + p[k + 1])
    return (pull * 2 + Math.sin(p[k]) * 1.6) * wander * Math.min(1, v / 14) + gust * Math.max(0, Math.sin(this.time * 1.9 + p[2])) ** 2
  }
  step(dt: number, input: Drive = COAST) {
    const before = this.time
    this.time += dt
    this.racers.forEach((r, i) => {
      const { car } = r, auto = i > 0 || this.auto || car.parked, drive = auto ? r.driver.drive(this.time) : input, from = car.s
      car.step(dt, drive, this.push(i))
      if (car.gone && r.reaction === undefined) { r.reaction = this.time; if (this.time < 0) this.disqualify(r, 'jump') }
      const at = (mark: number) => from < mark && car.s >= mark ? before + dt * (mark - from) / (car.s - from) : 0
      r.split ||= at(SPLIT)
      if (!r.finish && !r.foul && (r.finish = at(this.strip.length))) { r.speed = car.v; car.done = car.parked = true }
      if (car.inside < -0.25 && !r.finish && !r.foul) this.disqualify(r, 'line')
      if (car.inside < 0 && r.foul === 'line') { car.angle = Math.max(-0.1, Math.min(0.1, car.angle)) + car.lane * dt * 0.6; car.d += car.lane * dt * 4 }
    })
    // Over once the player has finished or fouled, or has been beaten and isn't coming.
    const { player, rival } = this
    if (player.finish || player.foul || rival.finish && this.time > rival.finish + 5) this.over += dt
  }
  private disqualify(r: Racer, why: Foul) {
    r.foul = why; r.fouled = this.time
    if (why === 'line') r.car.parked = true
  }
}

/** Winning the final earns the star for that difficulty and every easier one. */
export const starsFor = (place: number, manners: number) => MANNERS.map((_, i) => place === 1 && i <= manners)
/** Where a run leaves you: 0 for through to the next round. */
export const placeAfter = (won: boolean, round: number) => won ? round === ROUNDS.length - 1 ? 1 : 0 : ROUNDS[round].place
