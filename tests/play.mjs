// Lets the computer drive every strip and prints how it got on: node tests/play.mjs
import { modules } from './harness.mjs'
const { server, result: [{ STRIPS }, { Race, MANNERS, ROUNDS, RIVALS }, { CARS }] } = await modules(['game/Strips', 'game/Race', 'game/Car'])
const DT = 1 / 120, RUNS = 40
const run = (strip, options) => { const race = new Race(strip, { auto: true, ...options }); let spin = 0, wide = 0; while (!race.finished && race.time < 40) { race.step(DT); if (!race.player.car.parked) { spin = Math.max(spin, race.player.car.spin); wide = Math.max(wide, Math.abs(race.player.car.d)) } } return { race, spin, wide } }
const mean = list => list.reduce((a, b) => a + b, 0) / list.length
for (const strip of STRIPS) {
  console.log(`\n${strip.name}: ${strip.length} m, grip ${strip.grip}`)
  for (const car of CARS) {
    const all = Array.from({ length: RUNS }, (_, i) => run(strip, { manners: 2, round: 2, seed: i + 1, car })), clean = all.filter(a => a.race.player.finish)
    console.log(`  ${car.name.padEnd(9)} ${mean(clean.map(a => a.race.player.run)).toFixed(2)}s at ${(mean(clean.map(a => a.race.player.speed)) * 2.237).toFixed(0)} mph, most spin ${mean(all.map(a => a.spin)).toFixed(1)}, widest ${Math.max(...all.map(a => a.wide)).toFixed(2)} m, launches ${all.filter(a => a.race.player.car.launch === 'perfect').length}/${RUNS}, changes ${mean(all.map(a => a.race.player.car.perfect)).toFixed(1)}`)
  }
  for (const [m, { name }] of MANNERS.entries()) console.log(`  ${name.padEnd(9)} ${ROUNDS.map((_, round) => {
    const all = Array.from({ length: RUNS }, (_, i) => run(strip, { manners: m, round, seed: i + 1, rival: RIVALS[i % 5] }).race), won = all.filter(r => r.won)
    return `round ${round + 1}: rival ${mean(all.filter(r => r.rival.finish).map(r => r.rival.finish)).toFixed(2)}s from green, tidy driver wins ${won.length}/${RUNS} by ${mean(won.filter(r => r.margin).map(r => r.margin)).toFixed(2)}s, rival fouls ${all.filter(r => r.rival.foul).length}`
  }).join(' | ')}`)
}
await server.close()
