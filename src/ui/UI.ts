import { CAR, CARS, PAINTS } from '../game/Car'
import type { Control, Input } from '../game/Input'
import { MANNERS, ROUNDS } from '../game/Race'
import type { Race, Racer } from '../game/Race'
import { loadBest, loadChoice, NEVER, saveChoice, unlocked } from '../game/Storage'
import { STRIPS } from '../game/Strips'
import type { StripDef } from '../game/Strips'
import { digits } from '../roundel'
import { icons } from './icons'
import { LOGO } from './logo'

export const seconds = (s: number, places = 2) => `${s < 0 ? '−' : ''}${Math.abs(s).toFixed(places)}`
const mph = (v: number) => Math.round(v * 2.237)
const IDS = STRIPS.map(t => t.id)
/** ?unlock opens every strip. Never saved. */
export const open = (i: number) => new URLSearchParams(location.search).has('unlock') || unlocked(IDS, i)
export interface Choice { strip: number; manners: number; car: number }
export interface Actions { start(): void; next(): void; resume(): void; restart(): void; menu(): void; pause(): void; mute(): void; garage(): void; choose(what: keyof Choice | 'look'): void; turn(by: number): void }
/** What a run came to: where it leaves the player (0 for through to the next round), and what's been saved. */
export interface Outcome { place: number; stars: boolean[]; record: boolean; opened: boolean }

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0')
const starRow = (stars: boolean[]) => `<span class="stars" aria-label="${stars.filter(Boolean).length} of 3 stars">${stars.map(s => `<i class="${s ? 'on' : ''}">${icons.star}</i>`).join('')}</span>`
const pad = (control: Control, label: string, icon: string, text = '') => `<button class="pad ${control}" data-control="${control}" aria-label="${label}">${icon}${text && `<span>${text}</span>`}</button>`
const LOOKS = { sand: '#e8cf93', mud: '#7a5434', ice: '#a9dcf2', puddle: '#6fa3bd', cobbles: '#a59e92' }
/** A strip as seen from the start line, with its slippery bits. */
function picture({ length, patches = [] }: StripDef) {
  const y = (s: number) => 66 - 60 * (1 - 1 / (1 + s / length * 1.6)) / (1 - 1 / 2.6), half = (at: number) => 12 + (at - 6) / 60 * 34
  const band = (a: number, b: number, l = -1, r = 1) => { const [p, q] = [y(a), y(b)]; return `M${60 + l * half(p)} ${p}L${60 + r * half(p)} ${p}L${60 + r * half(q)} ${q}L${60 + l * half(q)} ${q}z` }
  const squares = Array.from({ length: 12 }, (_, i) => { const row = i % 2, k = i >> 1, l = -1 + (k * 2 + row) / 6; return l < 0.99 ? band(length * (0.93 + row * 0.07), length * (1 + row * 0.07), l, l + 1 / 6) : '' }).join('')
  return `<svg viewBox="0 0 120 70" aria-hidden="true"><path class="way" d="${band(0, length * 1.07)}"/>${patches.map(p => `<path fill="${LOOKS[p.look]}" d="${band(p.from, p.to)}"/>`).join('')}<path class="dash" d="${Array.from({ length: 7 }, (_, i) => band(i * length / 7.4, (i + 0.5) * length / 7.4, -0.03, 0.03)).join('')}"/><path class="line" d="${squares}"/></svg>`
}
const PICTURES = STRIPS.map(picture)
/** How a car compares with the others, from a short bar for the worst to a full one for the best. */
const STATS = ([['Speed', 'top'], ['Power', 'power'], ['Grip', 'grip'], ['Steadiness', 'steady']] as const).map(([name, key]) => {
  const all = CARS.map(c => c[key]), least = Math.min(...all), most = Math.max(...all)
  return { name, share: all.map(v => 0.35 + 0.65 * (v - least) / (most - least)) }
})
const FOULS = { jump: 'Red light', line: 'Wrong lane' }

export class UI {
  readonly root = document.createElement('div')
  readonly choice: Choice = { strip: loadChoice('strip', STRIPS.length), manners: loadChoice('manners', MANNERS.length), car: loadChoice('car', CARS.length) }
  /** Which paint each car has on, and its number. */
  private paints = CARS.map(c => loadChoice(`paint:${c.id}`, PAINTS.length, PAINTS.findIndex(([, colour]) => colour === c.colour)))
  readonly numbers = CARS.map(c => loadChoice(`number:${c.id}`, 100, c.number))
  /** Whether the turntable is turning by itself. */
  spinning = !matchMedia('(prefers-reduced-motion: reduce)').matches
  /** The parts that players hold, for vibration. */
  readonly thumbs: HTMLElement[]
  /** Where the garage's cars are drawn: the big one, and one for each card. */
  readonly stage: Element
  readonly windows: Element[]
  private $ = <T extends Element = HTMLElement>(s: string) => this.root.querySelector<T>(s)!
  private actions: Actions
  private toastTimer = 0
  private shown: Record<string, string> = {}

  constructor(parent: HTMLElement, input: Input, actions: Actions) {
    this.actions = actions
    if (!open(this.choice.strip)) this.choice.strip = 0
    this.root.className = 'ui'
    this.root.innerHTML = `
      <section class="title" aria-label="Title screen">
        <h1 class="lockup">${LOGO}</h1>
        <div class="setup">
          <div class="tracks" role="group" aria-label="Strip"></div>
          <div class="rivals" role="radiogroup" aria-label="Rivals"><b>Rivals</b>${MANNERS.map((m, i) => `<label class="pill"><input type="radio" name="manners" value="${i}"><span>${m.name}</span></label>`).join('')}</div>
          <button class="big to-garage"><span>Choose your car</span> ${icons.right}</button>
        </div>
        <p class="keys"><span><kbd>↑</kbd> Rev</span><span><kbd>Space</kbd> Go, then change up</span><span><kbd>← →</kbd> Keep it straight</span><span><kbd>↓</kbd> Ease off</span></p>
      </section>
      <section class="garage" aria-label="Garage">
        <button class="back" aria-label="Back to the strips">${icons.back}</button>
        <div class="stage"><div class="grab" tabindex="0" role="group" aria-label="Turntable: drag it, or use the left and right arrow keys"></div><button class="spin"></button></div>
        <div class="lineup" role="radiogroup" aria-label="Car">${CARS.map((c, i) => `<label class="bay"><input type="radio" name="car" value="${i}"><i class="window"></i><span>${c.name}</span></label>`).join('')}</div>
        <div class="spec">
          <h2></h2><p class="about"></p>
          <label class="number">Number<select name="number">${Array.from({ length: 100 }, (_, i) => `<option value="${i}">${digits(i)}</option>`).join('')}</select></label>
          <dl class="stats">${STATS.map(s => `<div><dt>${s.name}</dt><dd role="meter" aria-label="${s.name}" aria-valuemin="0" aria-valuemax="100"><i></i></dd></div>`).join('')}</dl>
          <div class="paints" role="radiogroup" aria-label="Colour">${PAINTS.map(([name, colour], i) => `<label style="--paint:${hex(colour)}" title="${name}"><input type="radio" name="paint" value="${i}" aria-label="${name}"><span></span></label>`).join('')}</div>
        </div>
        <button class="big begin">${icons.play} <span>Race</span></button>
      </section>
      <section class="hud" aria-label="Race">
        <div class="card round"><b></b><span class="against"></span></div>
        <div class="card time"><b>0.00</b></div>
        <div class="progress" aria-hidden="true"><i></i><i></i></div>
        <div class="dash" data-phase="line">
          <b class="gear"></b>
          <div class="revs" role="meter" aria-label="Revs" aria-valuemin="0" aria-valuemax="100"><i class="zone"></i><i class="fill"></i><i class="needle"></i><span></span></div>
          <b class="speed"><u>0</u><small>mph</small></b>
        </div>
        <div class="lights" aria-hidden="true"><i></i><i></i><i></i><i class="green"></i></div>
        <div class="toast" role="status" aria-live="polite"></div>
      </section>
      <nav class="tools" aria-label="Game controls"><button class="mute"></button><button class="pause" aria-label="Pause">${icons.pause}</button></nav>
      <div class="touch-controls">
        <div class="steer">${pad('left', 'Steer left', icons.left)}${pad('right', 'Steer right', icons.right)}</div>
        <div class="pedals">${pad('rev', 'Rev the engine', icons.rev, 'Rev')}${pad('ease', 'Ease off', icons.ease, 'Ease')}<button class="pad go" data-control="go" aria-label="Go, then change up">${icons.up}<span class="word">Go</span></button></div>
      </div>
      <section class="sheet paused" aria-label="Paused" hidden><div>
        <h2>Engine off</h2>
        <button class="big resume">${icons.play} <span>Carry on</span></button>
        <button class="big plain restart">${icons.reset} <span>Start again</span></button>
        <button class="link menu">Retire</button>
      </div></section>
      <section class="sheet results" aria-label="Results" hidden><div>
        <h2></h2>
        <table class="slip"></table>
        <div class="summary">
          <ol class="ladder"></ol>
          <ul class="won"></ul>
          <p class="opened"></p>
          <button class="big next">${icons.play} <span></span></button>
          <button class="big plain restart">${icons.reset} <span>Race again</span></button>
          <button class="link menu">Strips and cars</button>
        </div>
      </div></section>`
    parent.append(this.root)
    this.root.querySelectorAll<HTMLElement>('.touch-controls > div').forEach(el => input.bind(el))
    this.thumbs = [...this.root.querySelectorAll<HTMLElement>('.steer .pad, .pedals .pad')]
    const on = (s: string, f: () => void) => this.root.querySelectorAll(s).forEach(el => el.addEventListener('click', f))
    on('.begin', actions.start); on('.next', actions.next); on('.resume', actions.resume); on('.restart', actions.restart); on('.menu', actions.menu); on('.pause', actions.pause); on('.mute', actions.mute); on('.to-garage', actions.garage); on('.back', actions.menu)
    for (const what of ['manners', 'car'] as const) this.root.querySelectorAll<HTMLInputElement>(`[name=${what}]`).forEach(el => {
      el.checked = +el.value === this.choice[what]
      el.addEventListener('change', () => this.pick(what, +el.value))
    })
    this.root.querySelectorAll<HTMLInputElement>('[name=paint]').forEach(el => el.addEventListener('change', () => {
      const { car } = this.choice
      this.paints[car] = +el.value; saveChoice(`paint:${CARS[car].id}`, +el.value); this.spec(); actions.choose('look')
    }))
    const number = this.$<HTMLSelectElement>('[name=number]')
    number.addEventListener('change', () => { const { car } = this.choice; this.numbers[car] = +number.value; saveChoice(`number:${CARS[car].id}`, +number.value); actions.choose('look') })
    this.turntable()
    this.stage = this.$('.stage'); this.windows = [...this.root.querySelectorAll('.window')]
    const touch = () => document.body.classList.add('touch')
    if (matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).get('touch') === '1') touch()
    addEventListener('touchstart', touch, { once: true, passive: true })
    this.root.addEventListener('contextmenu', e => e.preventDefault())
  }
  get colours() { return this.paints.map(i => PAINTS[i][1]) }
  private pick(what: keyof Choice, i: number) { this.choice[what] = i; saveChoice(what, i); this.spec(); this.actions.choose(what) }
  /** Drag the turntable round, or stop it. Turning it yourself stops it too, so that it stays where you leave it. */
  private turntable() {
    const grab = this.$('.grab'), button = this.$('.spin'), spin = (on: boolean) => { this.spinning = on; button.innerHTML = on ? icons.pause : icons.play; button.ariaLabel = on ? 'Stop the turntable' : 'Start the turntable' }
    let last: number | undefined, moved = 0
    grab.addEventListener('pointerdown', e => { if (e.isPrimary && !e.button) { last = e.clientX; moved = 0; grab.setPointerCapture(e.pointerId) } })
    grab.addEventListener('pointermove', e => {
      if (last === undefined || !e.isPrimary) return
      const by = e.clientX - last; last = e.clientX; moved += Math.abs(by)
      if (moved > 4) { spin(false); this.actions.turn(by / Math.min(grab.clientWidth, grab.clientHeight * 1.8) * 2.4) }
    })
    for (const end of ['pointerup', 'pointercancel']) grab.addEventListener(end, () => { last = undefined })
    grab.addEventListener('keydown', e => { const by = { ArrowLeft: -0.15, ArrowRight: 0.15 }[e.key]; if (by) { spin(false); this.actions.turn(by) } })
    button.addEventListener('click', () => spin(!this.spinning)); spin(this.spinning)
  }
  /** The chosen car's name, figures, paint and number. */
  private spec() {
    const { car } = this.choice
    this.$('.spec h2').textContent = CARS[car].name; this.$('.about').textContent = CARS[car].note
    this.$('.garage').style.setProperty('--paint', hex(this.colours[car]))
    this.root.querySelectorAll<HTMLElement>('.stats dd').forEach((el, i) => { const share = STATS[i].share[car]; el.style.setProperty('--share', String(share)); el.ariaValueNow = String(Math.round(share * 100)) })
    this.root.querySelectorAll<HTMLInputElement>('[name=paint]').forEach(el => { el.checked = +el.value === this.paints[car] })
    this.$<HTMLSelectElement>('[name=number]').value = String(this.numbers[car])
  }
  private text(s: string, value: string) { if (this.shown[s] !== value) this.$(s).textContent = this.shown[s] = value }

  private screen(name: 'title' | 'garage' | 'playing' | 'paused' | 'results') {
    document.body.dataset.screen = name
    this.$('.paused').hidden = name !== 'paused'; this.$('.results').hidden = name !== 'results'
    this.$('.title').inert = name !== 'title'; this.$('.garage').inert = name !== 'garage'
  }
  title() {
    this.screen('title'); this.toast('')
    const list = this.$('.tracks')
    list.innerHTML = STRIPS.map((t, i) => {
      const best = loadBest(t.id), free = open(i)
      return `<button class="track ${t.light}" ${free ? '' : 'disabled'} aria-pressed="${i === this.choice.strip}">${PICTURES[i]}<b>${t.name}</b>${free ? `<small class="feel">${t.feel}</small>${starRow(best?.stars ?? [false, false, false])}<small>${best && best.time < NEVER ? `${seconds(best.time)}s` : `${t.length} m`}</small>` : `<span class="lock">${icons.lock}</span><small class="shut">Reach the final at ${STRIPS[i - 1].name}</small>`}</button>`
    }).join('')
    list.querySelectorAll('button').forEach((el, i) => el.addEventListener('click', () => {
      list.querySelectorAll('button').forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)))
      this.pick('strip', i)
    }))
  }
  garage() { this.screen('garage'); this.spec() }
  /** Chooses the next strip, from the results. */
  advance() { this.choice.strip++; saveChoice('strip', this.choice.strip) }
  load({ racers, round, rival }: Race) {
    this.root.querySelectorAll<HTMLElement>('.progress i').forEach((el, i) => { el.style.background = hex(racers[i].colour) })
    this.shown = {}
    this.text('.round b', ROUNDS[round].name); this.text('.against', `against ${rival.name}`)
  }
  play() { this.screen('playing'); if (document.activeElement instanceof HTMLElement) document.activeElement.blur() }
  pause() { this.screen('paused'); this.$('.resume').focus({ preventScroll: true }) }
  muted(on: boolean) { const b = this.$('.mute'); b.innerHTML = on ? icons.muted : icons.sound; b.setAttribute('aria-label', on ? 'Unmute' : 'Mute') }

  /** After each run: the time slip, and what happens next. */
  results(race: Race, { place, stars, record, opened }: Outcome, onStar: (i: number) => void) {
    this.screen('results')
    const { player, rival, manners, round, won, margin } = race, last = this.choice.strip === STRIPS.length - 1, el = this.$('.results'), through = place === 0
    el.querySelector('h2')!.textContent = player.foul && !won ? FOULS[player.foul] : through ? 'Through!' : won ? 'Fastest in town' : 'You blinked'
    const row = (name: string, value: (r: Racer) => string, better?: (r: Racer) => number) => {
      const [a, b] = race.racers.map(r => better?.(r) ?? 0), cell = (r: Racer, best: boolean) => `<td class="${best ? 'best' : ''}">${value(r)}</td>`
      return `<tr><th>${name}</th>${cell(player, a > b)}${cell(rival, b > a)}</tr>`
    }
    const none = '–', time = (v: number | undefined) => v ? seconds(v) : none, low = (v: number | undefined) => v ? -v : -Infinity
    this.$('.slip').innerHTML = `<thead><tr><th></th>${race.racers.map(r => `<th style="--paint:${hex(r.colour)}"><i></i>${r.name}</th>`).join('')}</tr></thead><tbody>${[
      row('Reaction', r => r.reaction === undefined ? none : seconds(r.reaction, 3), r => r.reaction === undefined || r.reaction < 0 ? -Infinity : -r.reaction),
      row('20 metres', r => r.split && r.reaction !== undefined ? seconds(r.split - r.reaction) : none, r => low(r.split && r.split - r.reaction!)),
      row('Run', r => time(r.run) + (r === player && record ? ' <mark>Best</mark>' : ''), r => low(r.run)),
      row('Speed', r => r.speed ? `${mph(r.speed)} mph` : none, r => r.speed),
      row('Total', r => r.foul ? FOULS[r.foul] : time(r.finish), r => r.foul ? -Infinity : low(r.finish)),
    ].join('')}</tbody><tfoot><tr><td colspan="3">${this.verdict(race, margin)}</td></tr></tfoot>`
    this.$('.ladder').innerHTML = ROUNDS.map((r, i) => `<li class="${i < round || i === round && won ? 'on' : i === round ? 'out' : ''}">${r.name}</li>`).join('')
    const over = !through, onward = over && !last && open(this.choice.strip + 1)
    this.$('.won').hidden = !over
    if (over) this.$('.won').innerHTML = MANNERS.map((m, i) => `<li class="${stars[i] ? 'on' : ''}" style="--i:${i}"><i>${icons.star}</i>${i === manners ? `<u>${m.name}</u>` : m.name}</li>`).join('')
    this.$('.opened').textContent = opened ? `${STRIPS[this.choice.strip + 1].name} is open` : over && !onward && !last ? `Reach the final to open ${STRIPS[this.choice.strip + 1].name}` : ''
    this.$('.next').toggleAttribute('hidden', !through && !onward)
    if (through) this.$('.next span').textContent = `On to the ${ROUNDS[round + 1].name.toLowerCase()}`; else if (onward) this.$('.next span').textContent = STRIPS[this.choice.strip + 1].name
    el.querySelector<HTMLElement>('.restart')!.hidden = through
    if (over) stars.forEach((s, i) => { if (s) setTimeout(() => { if (document.body.dataset.screen === 'results') onStar(i) }, 350 + i * 260) })
    el.querySelector<HTMLElement>(through || onward ? '.next' : '.restart')!.focus({ preventScroll: true })
  }
  private verdict({ player, rival, won }: Race, margin: number) {
    if (won) return rival.foul && rival.foul === 'jump' ? `${rival.name} went before green` : rival.foul ? `${rival.name} came over for a chat` : margin ? `Won by ${seconds(margin, 3)}s` : `${rival.name} is still on the way`
    if (player.foul === 'jump') return `You left ${seconds(-player.reaction!, 3)}s before green`
    if (player.foul === 'line') return `That was ${rival.name}’s lane`
    return margin ? `Lost by ${seconds(-margin, 3)}s` : player.reaction === undefined ? 'It went green a while ago' : 'Not in this lifetime'
  }
  toast(text: string, warn = false) {
    const el = this.$('.toast')
    clearTimeout(this.toastTimer)
    el.className = 'toast'; void el.offsetWidth
    el.textContent = text; if (!text) return
    el.classList.add('show'); el.classList.toggle('warn', warn)
    this.toastTimer = window.setTimeout(() => el.classList.remove('show'), 1900)
  }
  /** Three ambers, then green. Below nothing is out of sight. */
  lights(n: number) { const el = this.$('.lights'); el.classList.toggle('show', n >= 0); el.querySelectorAll('i').forEach((l, i) => l.classList.toggle('on', n === 4 ? i === 3 : i < n)) }
  /** Called every frame; only touches the page when something has changed. */
  update(race: Race) {
    const { player, strip } = race, { car } = player, dash = this.$('.dash'), [lo, hi] = car.zone
    this.text('.time b', seconds(Math.max(0, player.finish || race.time)))
    this.text('.gear', car.gone ? String(car.gear + 1) : 'N'); this.text('.speed u', String(mph(car.v)))
    this.text('.revs span', car.gone ? car.spin > 1.5 && !car.parked ? 'Wheelspin' : '' : 'Revs'); this.text('.go .word', car.gone ? 'Shift' : 'Go')
    const phase = car.gone ? 'run' : 'line', top = car.gear === CAR.gears.length - 1
    if (dash.dataset.phase !== phase) this.root.dataset.phase = dash.dataset.phase = phase
    dash.classList.toggle('sweet', !car.parked && !(car.gone && top) && car.rev >= lo && car.rev <= hi); dash.classList.toggle('over', car.rev > hi && !(top && car.rev < 0.985)); dash.classList.toggle('slip', car.gone && car.spin > 1.5)
    dash.classList.toggle('top', car.gone && top || car.parked)
    dash.style.setProperty('--rev', car.rev.toFixed(3)); dash.style.setProperty('--lo', lo.toFixed(3)); dash.style.setProperty('--hi', hi.toFixed(3))
    const percent = String(Math.round(car.rev * 10) * 10), revs = this.$('.revs'); if (revs.ariaValueNow !== percent) revs.ariaValueNow = percent
    this.root.querySelectorAll<HTMLElement>('.progress i').forEach((el, i) => el.style.setProperty('--at', Math.min(1, race.racers[i].car.s / strip.length).toFixed(3)))
  }
}
