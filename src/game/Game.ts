import { MeshBasicMaterial, OrthographicCamera, Scene, WebGLRenderer, WebGLRenderTarget } from 'three'
import { CarModel, vehicleMood } from '../cars'
import { Haptics } from '../Haptics'
import { open, UI } from '../ui/UI'
import { World } from '../world/World'
import { Chase } from './Camera'
import { CARS } from './Car'
import type { Car } from './Car'
import { headlights, Puffs, Rain, SkidMarks, Snow } from './Effects'
import { Input } from './Input'
import { Light } from './Mood'
import { placeAfter, Race, rivalFor, starsFor } from './Race'
import { Showroom } from './Showroom'
import { Sound } from './Sound'
import { FINALIST, loadBest, loadMuted, saveMuted, saveRun } from './Storage'
import { STRIPS } from './Strips'
import type { StripDef } from './Strips'

/** Runs work that comes in slices all the way to the end. */
function finish<T>(work: Generator<void, T>) { for (;;) { const r = work.next(); if (r.done) return r.value } }
const STEP = 1 / 120
/** Vibration, in milliseconds on, off, on… */
const FEEL = { rev: [12, 30], sweet: [26, 10], spin: [18, 26], knock: [60], crash: [160, 40, 90], go: [70], gear: [35] }
type Mode = 'title' | 'garage' | 'playing' | 'paused' | 'results'

export class Game {
  readonly renderer: WebGLRenderer
  readonly input = new Input()
  readonly ui: UI
  readonly view = new Chase()
  race!: Race
  mode: Mode = 'title'
  private scene = new Scene()
  private light: Light
  private world?: World
  /** The next world, going up a few milliseconds at a time so that nothing stutters. */
  private site?: { strip: StripDef; work: Generator<void, World>; world?: World }
  private showroom?: Showroom
  private cars: CarModel[] = []
  private beams = headlights(2)
  private skids = new SkidMarks()
  private puffs = new Puffs()
  private rain = new Rain()
  private snow = new Snow()
  private haptics: Haptics
  private sound?: Sound
  private muted = loadMuted()
  private accumulator = 0
  private last = 0
  private time = 0
  private lamps = -1
  private gear = 0
  private over = false
  private round = 0
  private runs = 0
  private told = new Set<string>()
  private ratio = Math.min(devicePixelRatio, 2)
  private slow = 0
  private controller = new AbortController()
  private canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement, parent: HTMLElement) {
    this.canvas = canvas
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.light = new Light(this.scene, this.renderer)
    this.scene.add(this.beams, this.skids.mesh, this.puffs.mesh, this.rain.mesh, this.snow.mesh)
    this.ui = new UI(parent, this.input, {
      start: () => this.start(), next: () => { if (this.round) this.run(); else { this.ui.advance(); this.start() } }, resume: () => this.pause(), restart: () => this.start(), menu: () => this.title(),
      pause: () => this.pause(), mute: () => this.mute(), garage: () => this.garage(), turn: by => { this.showroom!.angle += by },
      choose: what => { this.sound?.play('tap'); if (what === 'strip') this.plan(STRIPS[this.ui.choice.strip]); else if (this.mode === 'garage') this.dress() },
    })
    this.ui.muted(this.muted)
    this.haptics = new Haptics(...this.ui.thumbs)
    const { signal } = this.controller, sizer = new ResizeObserver(() => this.resize())
    sizer.observe(canvas); signal.addEventListener('abort', () => sizer.disconnect())
    addEventListener('blur', () => { if (this.mode === 'playing') this.pause() }, { signal })
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.mode === 'playing') this.pause() }, { signal })
    // Sound needs a tap or key press first, which ?strip= skips.
    const wake = () => { if (this.mode === 'playing') this.wake() }
    addEventListener('pointerdown', wake, { signal }); addEventListener('keydown', wake, { signal })
    this.title()
    this.resize()
    this.renderer.setAnimationLoop(() => this.frame())
  }
  private resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight
    if (!w || !h) return
    this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h, false)
    this.view.resize(w, h); this.frameUp()
    this.view.update(this.race.player.car, 0, true)
    if (this.mode === 'garage') this.show(0); else this.draw()
  }
  /** On the title screen the car goes where the menu isn't. */
  private frameUp() {
    const wide = this.canvas.clientWidth > this.canvas.clientHeight, title = this.mode === 'title'
    this.view.aside = title && wide ? 0.22 : 0; this.view.lower = !title ? 0 : wide ? 0.14 : -0.2
  }
  private wake() { try { this.sound ??= new Sound(this.muted); this.sound.setActive(true) } catch { /* sound is optional */ } }

  /** Starts on a strip's world, unless it's the one that is already here. */
  private plan(strip: StripDef) {
    if (this.site?.strip === strip) return
    this.site?.world?.dispose()
    this.site = this.world?.strip === strip ? undefined : { strip, work: this.raise(strip) }
  }
  /** Builds a world, then sends it to the graphics card a piece at a time by drawing each on one unseen dot. */
  private *raise(strip: StripDef): Generator<void, World> {
    const world = yield* World.build(strip), dot = new WebGLRenderTarget(1, 1), scene = new Scene(), all = new OrthographicCamera(-2e3, 2e3, 2e3, -2e3, -2e3, 2e3)
    scene.overrideMaterial = new MeshBasicMaterial()
    for (const piece of world.root.children) {
      scene.children = [piece] // borrowed, not moved
      this.renderer.setRenderTarget(dot); this.renderer.render(scene, all); this.renderer.setRenderTarget(null)
      yield
    }
    dot.dispose(); scene.overrideMaterial.dispose()
    return world
  }
  /** Carries on building for a few milliseconds. */
  private build(ms: number) {
    const { site } = this, end = performance.now() + ms
    while (site && !site.world && performance.now() < end) { const r = site.work.next(); if (r.done) site.world = r.value }
  }
  private load(race: Race) {
    this.race = race
    const { strip } = race
    this.plan(strip)
    if (this.site) {
      this.world?.root.removeFromParent(); this.world?.dispose()
      this.world = this.site.world ?? finish(this.site.work); this.site = undefined
      this.scene.add(this.world.root)
      const m = this.light.set(strip.light)
      this.world.mood(m.leaves, m.glow)
      this.beams.visible = m.glow > 0.4; this.beams.material.opacity = m.glow ** 2; this.rain.mesh.visible = strip.light === 'rain'; this.snow.mesh.visible = strip.surface === 'snow'
    }
    vehicleMood(this.light.current.glow)
    this.cars.forEach(c => { c.root.removeFromParent(); c.dispose() })
    this.cars = race.racers.map(r => new CarModel(r.car.def, r.colour, r.number))
    this.scene.add(...this.cars.map(c => c.root))
    this.skids.clear(); this.ui.load(race)
    this.accumulator = 0; this.lamps = -1; this.gear = 0; this.over = false; this.last = performance.now()
    this.input.clear()
  }
  private get mine() { const { car } = this.ui.choice; return { car: CARS[car], colour: this.ui.colours[car], number: this.ui.numbers[car] } }
  /** The computer races itself behind the title, again and again. */
  private demo() {
    const { strip } = this.ui.choice
    this.load(new Race(STRIPS[strip], { ...this.mine, manners: 2, auto: true, seed: ++this.runs, rival: rivalFor(strip, this.runs % 3) }))
    while (this.race.time < -1.6) this.race.step(STEP)
    this.frameUp(); this.view.update(this.race.player.car, 0, true)
  }
  title() { this.mode = 'title'; this.haptics.stop(); this.sound?.setActive(false); this.ui.lights(-1); this.ui.title(); this.demo() }
  garage() { this.mode = 'garage'; this.wake(); this.sound?.setActive(false); this.sound?.play('tap'); this.showroom ??= new Showroom(); this.dress(); this.ui.garage(); this.last = performance.now() }
  /** Makes the garage while the title is up. */
  private prepare() { this.showroom = new Showroom(); this.dress(); vehicleMood(this.light.current.glow); void this.showroom.warm(this.renderer) }
  private dress() { this.showroom!.dress(this.ui.colours, this.ui.numbers) }
  private show(dt: number) { this.showroom!.render(this.renderer, this.canvas, this.ui.stage, this.ui.windows, this.ui.choice.car, this.ui.spinning ? dt : 0) }
  /** From the first round of the knockout. */
  start() { this.round = 0; this.run() }
  private run() {
    const { strip, manners } = this.ui.choice
    this.mode = 'playing'; this.wake(); this.sound?.play('tap')
    this.load(new Race(STRIPS[strip], { ...this.mine, manners, round: this.round, seed: 1 + Math.floor(Math.random() * 1e6), rival: rivalFor(strip, this.round) }))
    this.ui.toast(''); this.ui.play(); this.ui.update(this.race)
    this.frameUp(); this.view.update(this.race.player.car, 0, true)
  }
  pause() {
    if (this.mode === 'playing') { this.mode = 'paused'; this.ui.pause(); this.sound?.setActive(false); this.haptics.stop() }
    else if (this.mode === 'paused') { this.mode = 'playing'; this.ui.play(); this.sound?.setActive(true); this.last = performance.now() }
    this.input.clear()
  }
  private mute() { this.muted = !this.muted; saveMuted(this.muted); this.sound?.setMuted(this.muted); this.ui.muted(this.muted) }
  /** Says something once, the first time it matters. */
  private tip(id: string, text: string) { if (this.told.has(id)) return; this.told.add(id); this.ui.toast(text) }

  private finish() {
    const { race } = this, { player, manners, won, round } = race, { strip } = this.ui.choice, { id } = race.strip, before = (loadBest(id)?.place ?? 9) <= FINALIST || open(strip + 1)
    const place = placeAfter(won, round), reached = place || (round + 1 === 2 ? FINALIST : undefined) // getting to the final counts, even if you never run it
    const { best, record } = saveRun(id, { stars: starsFor(place, manners), place: reached, time: player.foul ? undefined : player.run || undefined, reaction: player.reaction !== undefined && player.reaction >= 0 ? player.reaction : undefined })
    this.mode = 'results'; this.haptics.stop(); this.sound?.setActive(false); this.input.clear()
    this.round = place ? 0 : round + 1
    if (place && place <= FINALIST && STRIPS[strip + 1]) this.plan(STRIPS[strip + 1]) // most likely what's next
    this.ui.results(race, { place, stars: best.stars, record, opened: !before && reached !== undefined && reached <= FINALIST && strip < STRIPS.length - 1 }, i => this.sound?.play('star', i))
  }

  private frame() {
    const now = performance.now(), raw = (now - this.last) / 1000, dt = Math.min(0.1, raw)
    this.last = now
    if (this.input.consume('mute')) this.mute()
    if (this.input.consume('pause')) { if (this.mode === 'garage') this.title(); else if (this.mode === 'playing' || this.mode === 'paused') this.pause() }
    if (this.mode === 'paused' || document.hidden) return
    if (this.mode !== 'playing') this.build(6)
    if (this.mode === 'garage') { this.show(dt); return }
    if (!this.showroom && this.mode === 'title' && this.time > 0.6) this.prepare()
    if (this.mode === 'title' && (this.site?.world || this.race.finished)) { this.demo(); if (!matchMedia('(prefers-reduced-motion: reduce)').matches) this.canvas.animate({ opacity: [0.3, 1] }, 260) }
    const { race } = this, { player, rival } = race, { car } = player
    this.time += dt; this.accumulator += dt
    while (this.accumulator >= STEP) { this.input.update(STEP); race.step(STEP, this.input); this.accumulator -= STEP }

    race.racers.forEach((r, i) => {
      this.cars[i].update(r.car, dt, this.time); this.skids.update(r.car, i); this.knocks(r.car, !i && this.mode === 'playing'); this.smoke(r.car, dt)
    })
    if (this.beams.visible) this.beams.place(race.racers.map(r => r.car))
    this.puffs.update(dt)
    this.view.update(car, dt)
    const ended = !!(player.finish || rival.finish || player.foul || rival.foul)
    this.world!.update(this.time, race.lights, [player.foul === 'jump', rival.foul === 'jump'], !ended ? 0 : race.won ? -1 : 1)
    this.rain.update(dt, this.view.focus.x, this.view.focus.z); this.snow.update(dt, this.view.focus.x, this.view.focus.z)
    if (this.mode === 'playing') {
      this.announce()
      this.sound?.update(car); this.ui.update(race)
      const [lo, hi] = car.zone, sweet = car.rev >= lo && car.rev <= hi
      this.haptics.loop(car.parked ? undefined : car.spin > 1.5 ? FEEL.spin : !car.gone && sweet ? FEEL.sweet : !car.gone && car.rev > hi ? FEEL.rev : undefined)
      if (race.finished) this.finish()
    }
    this.draw()
    this.adapt(raw)
  }
  /** The lights, the launch, each gear, the finish, and a word of advice. */
  private announce() {
    const { race } = this, { player, rival } = race, { car } = player, touch = document.body.classList.contains('touch'), lamps = race.time > 1.1 ? -1 : race.lights
    if (lamps !== this.lamps) {
      if (lamps > 0 && lamps < 4) this.sound?.play('light')
      if (lamps === 4) { this.ui.toast(''); this.sound?.play('go'); if (!car.gone) this.haptics.play(FEEL.go) }
      this.lamps = lamps; this.ui.lights(lamps)
    }
    if (!car.gone) {
      if (race.lights === 0) this.tip('revs', touch ? 'Hold Rev, and keep it in the green' : 'Hold ↑, and keep the revs in the green')
      else if (race.lights < 4) this.tip('wait', 'Wait for the green light…')
      else if (race.time > 0.5) this.tip('go', touch ? 'Press Go!' : 'Go! Press Space')
      return
    }
    if (!this.gear) {
      this.gear = 1
      if (player.foul) { this.sound?.play('foul'); this.ui.toast('Too soon!', true) }
      else {
        this.sound?.play(car.launch === 'perfect' ? 'sweet' : 'gear'); this.haptics.play(FEEL.go)
        const quick = player.reaction! < 0.2 ? 'Quick off the mark!' : 'Good start!'
        this.ui.toast(car.launch === 'perfect' ? quick : car.launch === 'bog' ? 'Not enough revs' : 'Too many revs', car.launch !== 'perfect')
      }
    }
    if (car.gear + 1 > this.gear) {
      this.gear = car.gear + 1; this.haptics.play(FEEL.gear)
      this.sound?.play(car.shifted === 'perfect' ? 'sweet' : 'gear'); this.ui.toast({ perfect: 'Spot on', early: 'Too early', late: 'Too late' }[car.shifted!], car.shifted !== 'perfect')
    }
    if (!car.parked && !player.foul) {
      if (car.gear === 0 && car.rev > 0.62 && car.spin < 1.5) this.tip('shift', touch ? 'Press Shift in the green' : 'Space again, in the green')
      if (car.spin > 3) this.tip('spin', touch ? 'Wheelspin! Hold Ease' : 'Wheelspin! Hold ↓ to ease off')
      if (Math.abs(car.d) > 1.5) this.tip('straight', 'Keep it on the dark bit')
    }
    if (!this.over && (player.finish || player.foul === 'line')) {
      this.over = true
      if (player.foul) { this.sound?.play('foul'); this.haptics.play(FEEL.crash); this.ui.toast('Wrong lane!', true); return }
      const first = race.won
      this.sound?.play(first ? 'finish' : 'beaten'); this.ui.toast(first ? race.round === 2 ? 'You won it!' : 'First!' : rival.finish && race.margin > -0.1 ? 'So close' : 'Beaten')
      if (first) for (const x of [-6, 6]) this.puffs.burst(x, 6, race.strip.length + 4, [0xffbe3d, 0xfff6e4, 0xc5a8ff, 0x37b78c], 40, 0.3, 11)
    }
  }
  private knocks(c: Car, mine: boolean) {
    if (c.hit < 0.8) { c.hit = 0; return }
    const power = c.hit; c.hit = 0
    this.puffs.burst(c.x - c.lane, 0.6, c.z, [0xffe3a6, 0xffbe3d, 0xb9afa3], Math.min(12, 2 + power), 0.14, 6)
    if (!mine) return
    this.sound?.play('bump', power * 2); this.haptics.play(power > 4 ? FEEL.crash : FEEL.knock); this.view.shake(0.1 + power * 0.1)
  }
  /** Tyre smoke, or whatever the strip is made of. */
  private smoke(c: Car, dt: number) {
    const back = c.z - 1.3, { strip } = c, look = c.surface, loose = strip.surface === 'dirt' || strip.surface === 'snow' || look === 'sand' || look === 'mud'
    const colour = look === 'sand' ? 0xe8d29c : look === 'mud' ? 0x5d4229 : look === 'puddle' || strip.surface === 'wet' ? 0xc3d6e2 : strip.surface === 'dirt' ? 0xc4a27a : strip.surface === 'snow' ? 0xffffff : 0xf0ebe0
    const wet = strip.surface === 'wet' || look === 'puddle', thrown = (loose || wet) && c.v > 5 ? 9 + c.v * 0.35 : 0, spinning = c.gone ? c.slide * 46 : 0
    for (const side of [-0.8, 0.8]) {
      if (Math.random() < dt * spinning) this.puffs.add(c.x + side, 0.3, back, colour, 0.35 + Math.random() * 0.6, 0.8, side, 0.9, c.v * 0.4)
      if (Math.random() < dt * thrown * (look ? 1.8 : 1)) this.puffs.add(c.x + side, 0.2, back - 0.4, colour, wet ? 0.13 : 0.2 + Math.random() * 0.2, 0.55, side * (1 + Math.random() * 2), 2 + Math.random() * 2, c.v * 0.55, wet || look === 'mud' ? 9 : 5)
    }
    if (c.launch === 'perfect' && c.v < 9 && c.gone && Math.random() < dt * 40) this.puffs.add(c.x + (Math.random() - 0.5) * 2, 0.25, back, colour, 0.4 + Math.random() * 0.4, 0.8, (Math.random() - 0.5) * 3, 0.7, 0)
  }
  private draw() { this.light.follow(this.view.focus, this.view.reach); this.renderer.render(this.scene, this.view.camera) }
  /** Lowers the resolution, a step at a time, if the device can't keep up. */
  private adapt(raw: number) {
    this.slow = raw > 0.2 ? this.slow : this.slow * 0.98 + raw * 0.02
    if (this.slow > 1 / 45 && this.ratio > 1) { this.ratio = Math.max(1, this.ratio - 0.25); this.slow = 1 / 60; this.renderer.setPixelRatio(this.ratio); this.draw() }
  }
  /** For development and the artwork: draws this moment, and stops. */
  hold() { this.renderer.setAnimationLoop(null); this.last = performance.now() }
  dispose() { this.controller.abort(); this.renderer.setAnimationLoop(null); this.input.dispose(); this.sound?.dispose(); this.world?.dispose(); this.renderer.dispose(); this.ui.root.remove() }
}
