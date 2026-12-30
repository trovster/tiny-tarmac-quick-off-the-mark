import { shade } from './Shapes'
import type { Batch } from './Shapes'

const DARK = 0x26272d, STEEL = 0x9aa0a8, CREAM = 0xf3ead6, GLASS = 0x2c3f4d, YELLOW = 0xffbe3d, RED = 0xdf3b30
const pair = (f: (side: number) => void) => { f(-1); f(1) }

/** The traffic that isn't going anywhere, from the delivery games. */
const windows = (b: Batch, w: number, l: number, y: number, h: number) => pair(s => { for (let z = -l / 2 + 0.6; z < l / 2 - 0.3; z += 1.15) b.box(GLASS, 0.06, h, 0.85, { x: s * w / 2, y, z }) })
export const TRAFFIC: { length: number; colours: number[]; build(b: Batch, c: number): void }[] = [
  { length: 4.2, colours: [0x5b8a9a, 0xb58a52, 0x7d9a62, 0x9a7fa6, 0xd8d2c4], build(b, c) {
    b.taper(c, 2.1, 0.75, 3.9, 1.98, 3.7, { y: 0.35 }).taper(GLASS, 1.86, 0.55, 2.3, 1.45, 1.45, { y: 1.1, z: -0.25 }).taper(c, 1.5, 0.14, 1.5, 1.25, 1.2, { y: 1.64, z: -0.25 })
    b.box(STEEL, 2, 0.2, 0.16, { y: 0.4, z: 1.97 }).box(STEEL, 2, 0.2, 0.16, { y: 0.4, z: -1.97 }).box(0x8a6b4c, 0.95, 0.4, 0.62, { x: 0.05, y: 1.8, z: -0.3, ry: 0.15 })
  } },
  { length: 9, colours: [0x3f8f86, 0x4b6fa5], build(b, c) {
    b.box(c, 2.6, 1.3, 8.6, { y: 0.5 }).box(CREAM, 2.6, 1.7, 8.5, { y: 1.8 }).taper(shade(CREAM, 0.96), 2.6, 0.22, 8.5, 2.2, 8, { y: 3.5 }); windows(b, 2.62, 8, 2.05, 0.95)
    b.box(GLASS, 2.3, 1.1, 0.08, { y: 1.8, z: 4.27 }).box(DARK, 1.7, 0.36, 0.1, { y: 3.05, z: 4.25 }).box(YELLOW, 1.2, 0.2, 0.12, { y: 3.13, z: 4.25 })
    for (const z of [-2.6, 0.4]) b.box(shade(CREAM, 0.8), 1.3, 0.14, 1.3, { y: 3.72, z })
    pair(s => b.box(c, 0.5, 0.02, 7.9, { x: s * 0.78, y: 3.72 }))
  } },
  { length: 5.6, colours: [0xf2b8c6, 0x9fd8d0], build(b, c) {
    b.taper(c, 2.3, 1, 5.3, 2.3, 5.3, { y: 0.45 }).box(CREAM, 2.3, 1.25, 3.7, { y: 1.45, z: -0.75 }).taper(GLASS, 2.2, 0.85, 1.3, 1.9, 0.8, { y: 1.45, z: 1.55 }).taper(c, 2.34, 0.2, 4.6, 2, 4.2, { y: 2.7, z: -0.35 })
    b.cone(0xd39a55, 0.55, 1.7, { y: 3.3, z: -0.1, rx: Math.PI / 2 }, 9).blob(0xfdf6e6, 0.68, { y: 3.4, z: -0.45 }).blob(0xf7cdd6, 0.5, { y: 3.55, z: -1 }).blob(0xfdf6e6, 0.3, { y: 3.62, z: -1.45 })
  } },
  { length: 7.4, colours: [0x5b7d4f, 0xc98a3c], build(b, c) {
    b.box(c, 2.5, 2.3, 1.7, { y: 0.55, z: 2.55 }).box(GLASS, 2.2, 0.85, 0.08, { y: 1.75, z: 3.4 }).taper(shade(CREAM, 0.88), 2.6, 2.6, 4.1, 2.2, 3.9, { y: 0.7, z: -0.4 })
    for (let i = 0; i < 4; i++) b.box(shade(CREAM, 0.7), 2.5, 2.62, 0.12, { y: 0.7, z: -2 + i * 1.1 })
    b.taper(c, 2.6, 1.9, 1.3, 2.3, 0.6, { y: 0.7, z: -2.95 }).box(YELLOW, 1.1, 0.12, 0.25, { y: 2.98, z: 2.2 })
  } },
]

/** The big red truck from the delivery games, with everybody's parcels still on the back. There is one on every track, going nowhere. */
export function redTruck(b: Batch) {
  const box = (x: number, y: number, z: number, size: number, ry: number) => {
    const h = size * 0.55, t = size * 0.17, at = { x, y: y + 0.4, z, ry }
    b.box(0xb98a57, size, h, size, at).box(YELLOW, t, h + 0.03, size + 0.03, at).box(YELLOW, size + 0.03, h + 0.025, t, at)
  }
  b.box(DARK, 1.5, 0.3, 7, { y: 0.45 }).box(DARK, 2.7, 0.34, 0.3, { y: 0.4, z: 3.55 }).box(DARK, 2, 0.4, 6.6, { y: 0.85, z: -0.2 }).box(0x9b3029, 2.9, 0.22, 5.3, { y: 1.25, z: -1.1 })
  for (let i = 0; i < 9; i++) b.box(shade(0x9a7550, 0.9 + (i % 3) * 0.08), 0.29, 0.06, 5.1, { x: -1.24 + i * 0.31, y: 1.46, z: -1.1 })
  pair(s => {
    b.box(RED, 0.12, 0.5, 5.3, { x: s * 1.44, y: 1.45, z: -1.1 }).box(shade(RED, 0.72), 0.16, 0.08, 5.3, { x: s * 1.44, y: 1.95, z: -1.1 }).box(STEEL, 0.5, 0.45, 1.2, { x: s * 1.1, y: 0.35, z: 0.2 })
    for (let i = 0; i < 5; i++) b.box(shade(RED, 0.72), 0.17, 0.5, 0.14, { x: s * 1.45, y: 1.45, z: -3.6 + i * 1.25 })
    b.box(RED, 0.12, 0.85, 0.12, { x: s * 1.32, y: 2.24, z: 3.52, rx: -0.6 }).box(RED, 0.12, 0.85, 0.12, { x: s * 1.3, y: 2.24, z: 1.75 }).box(DARK, 0.4, 0.07, 0.07, { x: s * 1.62, y: 2.5, z: 3.3 }).box(DARK, 0.1, 0.5, 0.34, { x: s * 1.78, y: 2.2, z: 3.3 })
    b.box(0xfff2cf, 0.5, 0.3, 0.1, { x: s * 1.02, y: 1.38, z: 3.72 }).box(0xff4a3a, 0.42, 0.18, 0.08, { x: s * 1.15, y: 1.28, z: -3.78 }).cylinder(0xff9d2e, 0.17, 0.2, { x: s * 0.55, y: 3.32, z: 2.08 }, 8)
    for (const z of [-2.2, 2.3]) b.cylinder(DARK, 0.52, 0.44, { x: s * 1.25 + 0.22, y: 0.52, z, rz: Math.PI / 2 }, 14).cylinder(CREAM, 0.29, 0.5, { x: s * 1.25 + 0.25, y: 0.52, z, rz: Math.PI / 2 }, 8)
  })
  b.box(RED, 2.9, 0.5, 0.12, { y: 1.45, z: -3.7 }).box(CREAM, 1.6, 0.26, 0.06, { y: 1.56, z: -3.78 }).box(shade(RED, 0.8), 2.9, 1.5, 0.14, { y: 1.45, z: 1.5 })
  b.taper(RED, 2.94, 1.15, 2.1, 2.94, 2.1, { y: 1.1, z: 2.68 }).taper(GLASS, 2.84, 0.78, 2.1, 2.5, 1, { y: 2.25, z: 2.58 }).taper(0x7fa3b0, 2.3, 0.64, 2.14, 2.06, 1.16, { y: 2.33, z: 2.62 })
  b.taper(RED, 2.58, 0.24, 1.24, 2.4, 1.02, { y: 3, z: 2.42 }).box(CREAM, 0.5, 0.03, 0.96, { y: 3.23, z: 2.42 }).box(CREAM, 2.96, 0.16, 2.12, { y: 1.9, z: 2.68 }).box(DARK, 1.3, 0.42, 0.08, { y: 1.28, z: 3.73 }).box(DARK, 1.5, 0.08, 0.34, { y: 3.24, z: 2.08 })
  b.cylinder(STEEL, 0.13, 2.1, { x: -1.22, y: 1.5, z: 1.68 }, 8).cylinder(DARK, 0.16, 0.2, { x: -1.22, y: 3.6, z: 1.68 }, 8)
  box(0, 1.12, -2.45, 2.15, 0.02); box(0, 1.12, -0.15, 2.15, -0.03); box(0.08, 2.3, -2.2, 1.72, 0.2); box(-0.05, 2.3, -0.3, 1.66, -0.16); box(0.02, 3.25, -1.25, 1.36, 0.42)
}
