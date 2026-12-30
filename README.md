![Tiny Tarmac: Quick Off the Mark. A yellow hot rod and a purple dragster leave the start line side by side in clouds of tyre smoke, with their front wheels in the air.](public/assets/img/og-image.jpg)

# Tiny Tarmac: Quick Off the Mark

> **Blink and you’ve lost.**

[![Play Tiny Tarmac: Quick Off the Mark](play-the-game.svg)](https://tiny-tarmac-quick-off-the-mark.games.trovster.com)
<br>
[Find out more](https://games.trovster.com/tiny-tarmac/quick-off-the-mark/)

Two cars, one straight line, and about eight seconds to be embarrassed in. There are no corners. There is a set of lights, a rev counter, and somebody called Marjorie in the other lane.

One of the Tiny Tarmac **Flat Out** games: racing games, set in the same small world as [Tiny Tarmac](https://games.trovster.com/tiny-tarmac/).

## How to play

1. **Hold the revs in the green** while you wait. Too few and it bogs down, too many and the tyres spin. The slippery strips want fewer.
2. **Go on the green light**, after three ambers. Go before it and you've lost.
3. **Change up in the green**, four times.
4. **Keep it straight**, on the dark rubber, where the grip is. The other lane belongs to somebody else, and going into it loses.

If the tyres spin, ease off until they stop. Each strip is a knockout: win the quarter-final, the semi-final and the final. Getting to the final opens the next strip.

| Strip | | Length |
| --- | --- | --- |
| 1. Runway Three | Dry concrete, in the morning | 300 m |
| 2. Pier Pressure | Boards, a sea breeze and some sand, at midday | 330 m |
| 3. Muck Spreader | Dirt, some of it wet, at sunset | 290 m |
| 4. Thin Ice | Snow, and then no snow, under a grey sky | 270 m |
| 5. Wet Dock | Standing water, in the rain | 350 m |
| 6. Amber Gambler | Tarmac, then cobbles, at night | 402 m |

Each strip has three stars, for winning the final against three kinds of rival. A harder win earns the easier stars as well.

| Rivals | |
| --- | --- |
| **Polite** | Slower off the line, and slower down the strip |
| **Pushy** | Quicker, and now and then too quick for the lights |
| **Rude** | Nearly as fast as you, and hardly ever untidy |

| Car | |
| --- | --- |
| **Crumpet** | A hot rod. Good at everything, and buttered |
| **Dolores** | A gasser. Goes straight, takes her time |
| **Bruiser** | A muscle car. Leaves hard, then runs out of ideas |
| **Beanpole** | A slingshot dragster. Very fast, and all over the place |

Each has its own colour and its own number, from 00 to 99.

| | Keyboard | Touch |
| --- | --- | --- |
| Rev, on the line | ↑ or W | Rev |
| Go, then change up | Space | Go, then Shift |
| Steer | ← → or A D | Left thumb |
| Ease off | ↓ or S | Ease |
| Pause / mute | P or Escape / M | Buttons |

It runs offline once it has loaded, and can be added to a phone's home screen.

## Development

```bash
npm install
npm run dev          # http://localhost:5173/
npm test             # the strips, the driving, the rivals, the rules, and the brand files
npm run build
npm run artwork      # icons, logo, artwork, social card and launch images: see docs/artwork.md
node tests/play.mjs  # the computer runs every strip at every difficulty, and prints the times
```

`?strip=5` starts a race straight away, with `&manners=3` to choose the rivals, `?unlock` opens every strip, and `?touch=1` shows the touch controls.

`src/game/Strips.ts` has the strips: a length, a grip, and the slippery bits. `Car.ts` is the driving, `Driver.ts` the rivals and `Race.ts` the rules, at a fixed 120 steps a second. None of those draw anything. `src/world/World.ts` builds whichever strip it is given, a few milliseconds at a time so that the menus stay smooth, and `scenery.ts` puts it somewhere. `src/cars.ts` makes the cars, each from a handful of curves, and `Showroom.ts` draws the garage. Three.js, TypeScript and Vite; every model and sound is made in code.
