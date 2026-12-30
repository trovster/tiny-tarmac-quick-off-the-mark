import assert from 'node:assert/strict'
import { after, beforeEach, test } from 'node:test'
import { modules } from './harness.mjs'
const { server, result: [{ STRIPS, EDGE, LANE, GROOVE, gripAt }, { Car, CARS, CAR, launchZone }, { Race, MANNERS, ROUNDS, RIVALS, rivalFor, starsFor, placeAfter }, Storage] } = await modules(['game/Strips', 'game/Car', 'game/Race', 'game/Storage'])
after(() => server.close())
const DT = 1 / 120, IDLE = { steer: 0, rev: 0, ease: 0, go: false }, GO = { ...IDLE, go: true }
const store = new Map()
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }
beforeEach(() => store.clear())
/** A car that leaves with these revs, then runs for a while. Changes up when `change` says so. */
const leave = (rev, { strip = STRIPS[0], def = CARS[0], time = 2, drive = IDLE, change = c => c.rev > 0.9 } = {}) => {
  const c = new Car(strip, def, -1); c.rev = rev; c.step(DT, GO)
  for (let t = 0; t < time; t += DT) c.step(DT, { ...drive, go: change(c) })
  return c
}
const middle = (strip, def = CARS[0]) => { const [lo, hi] = launchZone(strip, def); return (lo + hi) / 2 }
/** Runs a race to its end. */
const run = (strip, options) => { const race = new Race(strip, { auto: true, ...options }); while (!race.finished && race.time < 60) race.step(DT); return race }
const mean = list => list.reduce((a, b) => a + b, 0) / list.length

test('strips fit their patches in, and no two feel the same', () => {
  assert.equal(STRIPS.length, 6)
  for (const { name, length, grip, patches = [] } of STRIPS) patches.forEach((p, i) => {
    assert.ok(p.from > 20 && p.to < length && p.from < p.to && p.from >= (patches[i - 1]?.to ?? 0), `${name}: ${p.look} from ${p.from} m`)
    assert.ok(p.grip < grip, `${name}: the ${p.look} isn't slippery`)
  })
  assert.equal(new Set(STRIPS.map(s => s.grip)).size, 6); assert.equal(new Set(STRIPS.map(s => s.light)).size, 6)
  assert.ok(gripAt(STRIPS[0], 50, 0) > gripAt(STRIPS[0], 50, GROOVE + 0.1), 'the rubber should have the grip')
})
test('the revs to leave with are on the dial, and lower when it is slippery', () => {
  for (const strip of STRIPS) for (const def of CARS) { const [lo, hi] = launchZone(strip, def); assert.ok(lo > CAR.idle + 0.05 && hi < 0.95, `${strip.name} ${def.name}: ${lo} to ${hi}`) }
  const [dry, , , ice] = STRIPS
  assert.ok(middle(ice) < middle(dry) - 0.1)
})
test('the right revs win the launch, too few bog down, and too many spin', () => {
  for (const strip of STRIPS) {
    const [lo, hi] = launchZone(strip, CARS[0]), good = leave((lo + hi) / 2, { strip }), bog = leave(lo - 0.15, { strip }), spin = leave(Math.min(0.99, hi + 0.15), { strip })
    assert.deepEqual([good.launch, bog.launch, spin.launch], ['perfect', 'bog', 'spin'])
    assert.ok(good.s > bog.s + 1 && good.s > spin.s + 1, `${strip.name}: ${good.s}, ${bog.s} and ${spin.s} m`)
  }
})
test('easing off catches a wheelspin', () => {
  const strip = STRIPS[3], held = leave(0.99, { strip, time: 0.8, change: () => false }), eased = leave(0.99, { strip, time: 0.8, change: () => false, drive: { ...IDLE, ease: 1 } })
  assert.ok(held.spin > eased.spin + 1, `${held.spin} against ${eased.spin}`)
})
test('changing up in the green beats doing it early, late or never', () => {
  const rev = middle(STRIPS[0]), far = change => leave(rev, { time: 6, change }).s, green = far(c => c.rev > 0.9)
  for (const [when, change] of [['early', c => c.rev > 0.6], ['late', c => c.rev > 0.99], ['never', () => false]]) assert.ok(green > far(change) + 2, when)
  const c = leave(rev, { time: 6 })
  assert.equal(c.gear, CAR.gears.length - 1); assert.equal(c.perfect, CAR.gears.length - 1)
})
test('steering right goes right, which is -x', () => {
  const c = leave(middle(STRIPS[0]), { time: 1, drive: { ...IDLE, steer: 1 } })
  assert.ok(c.d > 0.3 && c.x < LANE)
})
test('no car gets past the wall, whatever it does', () => {
  let seed = 7
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
  for (const strip of STRIPS) for (const def of CARS) for (const lane of [-1, 1]) {
    const c = new Car(strip, def, lane)
    let drive = IDLE
    for (let i = 0; i < 120 * 20; i++) {
      if (i % 40 === 0) drive = { steer: rand() < 0.7 ? lane : -lane, rev: rand() > 0.3 ? 1 : 0, ease: rand() > 0.8 ? 1 : 0, go: false }
      c.step(DT, { ...drive, go: i % 97 === 0 }, (rand() - 0.5) * 8)
      assert.ok(Number.isFinite(c.x + c.z + c.v + c.rev + c.angle) && c.d * lane <= EDGE - LANE - CAR.halfWidth + 1e-9, `${strip.name} ${def.name}`)
      assert.ok(c.v < CAR.top * 1.2 && c.rev >= 0 && c.rev <= 1)
    }
  }
})
test('three ambers, then green, after a wait that is never the same', () => {
  const waits = [1, 2, 3, 4, 5].map(seed => new Race(STRIPS[0], { manners: 0, seed }).time)
  assert.equal(new Set(waits).size, 5)
  const race = new Race(STRIPS[0], { manners: 0 }), seen = [race.lights]
  while (race.time < 0.1) { race.step(DT); if (race.lights !== seen.at(-1)) seen.push(race.lights) }
  assert.deepEqual(seen, [0, 1, 2, 3, 4])
})
test('leaving before green loses, however fast it was', () => {
  const race = new Race(STRIPS[0], { manners: 0 })
  while (race.time < -0.2) race.step(DT)
  race.step(DT, GO)
  while (!race.finished) race.step(DT)
  assert.equal(race.player.foul, 'jump'); assert.ok(race.player.reaction < 0 && !race.won)
})
test('the other lane belongs to the other car', () => {
  const race = new Race(STRIPS[0], { manners: 0 })
  while (race.time < 0.2) race.step(DT, { ...IDLE, rev: race.player.car.rev < 0.7 ? 1 : 0 })
  race.step(DT, GO)
  while (!race.finished) race.step(DT, { ...IDLE, steer: 1 })
  assert.equal(race.player.foul, 'line'); assert.ok(!race.won && !race.player.finish)
})
test('the first foul loses, even when both have one', () => {
  const race = new Race(STRIPS[0], { manners: 0 }), { player, rival } = race
  Object.assign(player, { foul: 'line', fouled: 3 }); Object.assign(rival, { foul: 'jump', fouled: -0.1 })
  assert.ok(race.won)
  rival.fouled = 4; assert.ok(!race.won)
})
test('a player who never leaves is beaten, not stuck', () => {
  const race = new Race(STRIPS[0], { manners: 0 })
  while (!race.finished && race.time < 60) race.step(DT)
  assert.ok(race.finished && !race.won && race.player.reaction === undefined)
})
test('ruder rivals are quicker, and so is the final', () => {
  for (const strip of STRIPS) {
    const time = (manners, round) => mean([1, 2, 3, 4, 5, 6, 7, 8].map(seed => run(strip, { manners, round, seed, rival: RIVALS[seed % 5] })).filter(r => r.rival.finish).map(r => r.rival.finish))
    const times = MANNERS.map((_, m) => time(m, 2))
    assert.ok(times[0] > times[1] && times[1] > times[2], `${strip.name}: ${times}`)
    assert.ok(time(1, 0) > times[1], `${strip.name}: the final isn't the hardest`)
  }
})
test('every car can win every final, with a tidy driver', () => {
  for (const strip of STRIPS) for (const car of CARS) {
    const won = [1, 2, 3, 4, 5, 6, 7, 8].filter(seed => run(strip, { manners: 2, round: 2, seed, car }).won).length
    assert.ok(won >= 4, `${strip.name} in ${car.name}: ${won} of 8`)
  }
})
test('the same race runs the same way every time', () => {
  const twice = [1, 2].map(() => run(STRIPS[2], { manners: 2, seed: 9 }).racers.map(r => [r.reaction, r.finish, r.car.d]))
  assert.deepEqual(...twice)
})
test('nobody meets the same rival twice in a knockout, or one in their own colour or number', () => {
  STRIPS.forEach((s, i) => assert.equal(new Set(ROUNDS.map((_, r) => rivalFor(i, r))).size, 3, s.name))
  for (const rival of RIVALS) {
    const { player, rival: them } = new Race(STRIPS[0], { manners: 0, colour: rival.colour, number: rival.number, rival })
    assert.ok(player.colour === rival.colour && them.colour !== rival.colour && them.number !== rival.number)
  }
})
test('three wins take the knockout, and a harder one counts for the easier stars', () => {
  assert.deepEqual([0, 1, 2].map(r => placeAfter(true, r)), [0, 0, 1]); assert.deepEqual([0, 1, 2].map(r => placeAfter(false, r)), [5, 3, 2])
  assert.deepEqual(starsFor(1, 0), [true, false, false]); assert.deepEqual(starsFor(1, 2), [true, true, true]); assert.deepEqual(starsFor(2, 2), [false, false, false])
})
test('reaching the final opens the next strip, bests are kept, and bad data starts fresh', () => {
  const ids = STRIPS.map(s => s.id), { saveRun, unlocked, loadBest } = Storage
  assert.ok(unlocked(ids, 0) && !unlocked(ids, 1))
  saveRun(ids[0], { place: 3, time: 9, reaction: 0.3 }); assert.ok(!unlocked(ids, 1))
  saveRun(ids[0], { place: 2, time: 8, reaction: 0.4 }); assert.ok(unlocked(ids, 1) && !unlocked(ids, 2))
  assert.ok(saveRun(ids[0], { stars: [true, false, false], place: 1, time: 7.5 }).record && !saveRun(ids[0], { place: 5 }).record)
  assert.deepEqual(loadBest(ids[0]), { stars: [true, false, false], place: 1, time: 7.5, reaction: 0.3 })
  for (const bad of ['{', '{"stars":3}', '[]', '7']) { store.set('tt-quick:strip:' + ids[0], bad); assert.equal(loadBest(ids[0]), null) }
})
test('paint and number saved for Crumpet are now Rod’s, until he gets new ones', () => {
  const { loadChoice, saveChoice } = Storage
  store.set('tt-quick:paint:crumpet', '4'); assert.equal(loadChoice('paint:rod', 8, 3), 4); assert.equal(loadChoice('paint:dolores', 8, 5), 5)
  saveChoice('paint:rod', 2); assert.equal(loadChoice('paint:rod', 8, 3), 2)
})
