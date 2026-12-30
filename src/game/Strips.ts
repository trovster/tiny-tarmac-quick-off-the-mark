export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

export type Light = 'morning' | 'noon' | 'sunset' | 'grey' | 'rain' | 'night'
export type Surface = 'concrete' | 'boards' | 'dirt' | 'snow' | 'wet' | 'tarmac'
/** A stretch across both lanes with a grip of its own, from one distance past the start line to another (m). */
export interface Patch { from: number; to: number; grip: number; look: 'sand' | 'mud' | 'ice' | 'puddle' | 'cobbles' }
export interface StripDef {
  id: string; name: string
  light: Light
  place: 'airfield' | 'pier' | 'farm' | 'lake' | 'docks' | 'city'
  surface: Surface
  /** What the menu calls the surface. */
  feel: string
  /** From the start line to the finish (m). */
  length: number
  /** Tyre grip, 1 = dry concrete. */
  grip: number
  /** How much the road pulls the cars about, 1 = a little. */
  wander: number
  /** Strength of the sea breeze, or any other. It blows from the left. */
  gust?: number
  patches?: Patch[]
}

/** The strip runs north from a start line at z = 0. Each lane is this far from the middle (m), and this wide on either side. */
export const LANE = 3.6
/** How far from the middle the outside walls are (m). */
export const EDGE = 7.6
/** The rubber down the middle of each lane, where the grip is: half its width (m). */
export const GROOVE = 1.15
/** Before the start line, and after the finish (m). */
export const BEFORE = 46, AFTER = 230

export const STRIPS: StripDef[] = [
  { id: 'airfield', name: 'Runway Three', light: 'morning', place: 'airfield', surface: 'concrete', feel: 'Dry concrete', length: 300, grip: 1, wander: 0.8 },
  { id: 'pier', name: 'Pier Pressure', light: 'noon', place: 'pier', surface: 'boards', feel: 'Boards and a breeze', length: 330, grip: 0.92, wander: 0.8, gust: 3.4, patches: [{ from: 118, to: 140, grip: 0.62, look: 'sand' }] },
  { id: 'farm', name: 'Muck Spreader', light: 'sunset', place: 'farm', surface: 'dirt', feel: 'Dirt, some of it wet', length: 290, grip: 0.8, wander: 1.35, patches: [{ from: 62, to: 84, grip: 0.6, look: 'mud' }, { from: 172, to: 196, grip: 0.55, look: 'mud' }] },
  { id: 'lake', name: 'Thin Ice', light: 'grey', place: 'lake', surface: 'snow', feel: 'Snow on ice', length: 270, grip: 0.62, wander: 1.2, patches: [{ from: 96, to: 116, grip: 0.4, look: 'ice' }, { from: 186, to: 204, grip: 0.38, look: 'ice' }] },
  { id: 'docks', name: 'Wet Dock', light: 'rain', place: 'docks', surface: 'wet', feel: 'Standing water', length: 350, grip: 0.74, wander: 1.1, gust: 1.8, patches: [{ from: 52, to: 70, grip: 0.52, look: 'puddle' }, { from: 146, to: 170, grip: 0.46, look: 'puddle' }, { from: 262, to: 284, grip: 0.42, look: 'puddle' }] },
  { id: 'city', name: 'Amber Gambler', light: 'night', place: 'city', surface: 'tarmac', feel: 'Tarmac, then cobbles', length: 402, grip: 0.95, wander: 1.15, patches: [{ from: 150, to: 206, grip: 0.62, look: 'cobbles' }] },
]

/** The stretch at a distance, if it's a special one. */
export const patchAt = (strip: StripDef, s: number) => strip.patches?.find(p => s >= p.from && s < p.to)
/** Tyre grip at a place in a lane. It's best on the rubber. */
export const gripAt = (strip: StripDef, s: number, d: number) => (patchAt(strip, s)?.grip ?? strip.grip) * (Math.abs(d) > GROOVE ? 0.86 : 1)
