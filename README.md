![Tiny Tarmac: Kerb Appeal. Six little sports cars fighting over a corner of a closed city street, with a coral one up on the red and white kerb.](public/assets/img/og-image.jpg)

# Tiny Tarmac: Kerb Appeal

> **Park the manners.**

[![Play Tiny Tarmac: Kerb Appeal](play-the-game.svg)](https://tiny-tarmac-kerb-appeal.games.trovster.com)
<br>
[Find out more](https://games.trovster.com/tiny-tarmac/kerb-appeal/)

The council has shut the city for the afternoon. Six sports cars, no buses, and red and white kerbs on every corner. Put two wheels on a kerb and it fills your boost, so the tidy way round is not the quick one.

The first of the Tiny Tarmac **Flat Out** games: racing games, set in the same small world as [Tiny Tarmac](https://games.trovster.com/tiny-tarmac/), with no parcels and no red truck.

## How to play

Start at the back, and finish in the top three to open the next track. **Kerbs fill the boost gauge**, and holding Boost empties it. The plain pavement only slows you down. Pull the handbrake while turning and the tail comes round.

Choose a track and your rivals, then a car. Each has its own colour and its own number, from 00 to 99. Drag the turntable to turn the car round yourself.

| Track | | Laps |
| --- | --- | --- |
| 1. High Street | Wide and friendly, in the morning | 3 |
| 2. Market Day | Two tight left-rights, at midday | 3 |
| 3. Embankment | Flat out beside the river, then a hairpin, at sunset | 3 |
| 4. Cobbles | Narrow, twisty and slippery | 3 |
| 5. Square Mile | Right angles between the towers, in the rain | 2 |
| 6. Last Orders | A bit of everything, at night | 3 |

Each track has three stars, for winning against three kinds of rival. A harder win earns the easier stars as well.

| Rivals | |
| --- | --- |
| **Polite** | Slower, and they wait for you if you fall behind |
| **Pushy** | Quicker, and they'll use a gap |
| **Rude** | Nearly as quick as you, and they'll make a gap |

| Car | |
| --- | --- |
| **Duchess** | Good at everything |
| **Pippin** | Grips and gets away well, but has a lower top speed |
| **Cheddar** | The fastest, and the worst in corners |
| **Sloane** | Slow to leave, with boost that lasts longer |

| | Keyboard | Touch |
| --- | --- | --- |
| Steer | ← → or A D | Left thumb |
| Drive | ↑ or W | Drive |
| Brake and reverse | ↓ or S | Brake |
| Handbrake | Space | Skid |
| Boost | B | Boost |
| Back to the middle of the road | R | ↻ |
| Pause / mute | P or Escape / M | Buttons |

It runs offline once it has loaded, and can be added to a phone's home screen.

## Development

```bash
npm install
npm run dev          # http://localhost:5173/
npm test             # the tracks, the driving, the rivals, the rules, and the brand files
npm run build
npm run artwork      # icons, logo, artwork, social card and launch images: see docs/artwork.md
node tests/play.mjs  # the computer races every track at every difficulty, and prints the times
```

`?track=5` starts a race straight away, with `&manners=3` to choose the rivals, and `?unlock` opens every track.

`src/game/Tracks.ts` has the tracks: a list of corners, each with a radius. `Track.ts` turns those into a road and finds the quickest line round it. `Car.ts` is the driving, `Driver.ts` the rivals and `Race.ts` the rules, at a fixed 120 steps a second. None of those draw anything. `src/city/City.ts` builds the city round whichever track it is given, a few milliseconds at a time so that the menus stay smooth. `src/cars.ts` makes the cars, each from a handful of curves, and `Showroom.ts` draws the garage. Three.js, TypeScript and Vite; every model and sound is made in code.
