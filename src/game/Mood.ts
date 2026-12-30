import { Color, DirectionalLight, HemisphereLight, PCFShadowMap, Vector3 } from 'three'
import type { Scene, WebGLRenderer } from 'three'
import type { Light as Name } from './Strips'

interface Mood { sun: number; power: number; from: [number, number, number]; sky: number; earth: number; fill: number; back: number; leaves: number; glow: number; haze: string }
/** One kind of light for each strip. `from` is where the sun is; `haze` tints the edges of the picture (style.css). */
const MOODS: Record<Name, Mood> = {
  morning: { sun: 0xffe2b8, power: 3.3, from: [-0.72, 0.9, -0.42], sky: 0xb4b4d8, earth: 0x8a7484, fill: 1.35, back: 0xb3a596, leaves: 0xa3b24c, glow: 0, haze: '#e2a95a' },
  noon: { sun: 0xfff4dc, power: 3.4, from: [0.4, 1.2, -0.5], sky: 0xbcd4ec, earth: 0x86848c, fill: 1.5, back: 0xaaa79f, leaves: 0x8cb552, glow: 0, haze: '#79b8c9' },
  sunset: { sun: 0xffc188, power: 3.5, from: [-0.95, 0.72, 0.4], sky: 0xaeb0dc, earth: 0x80707c, fill: 1.5, back: 0xa98a86, leaves: 0xb79a4a, glow: 0.25, haze: '#e08a5e' },
  grey: { sun: 0xf3f1ea, power: 1.75, from: [0.6, 1, 0.42], sky: 0xb4c6d8, earth: 0x8b98a6, fill: 1.55, back: 0xcdd7df, leaves: 0x7d9a62, glow: 0.2, haze: '#8fa9bd' },
  rain: { sun: 0xb9d2e2, power: 1.7, from: [-0.45, 1.1, -0.5], sky: 0x8fb2c4, earth: 0x4d6070, fill: 1.8, back: 0x5a6e7a, leaves: 0x5d9079, glow: 0.5, haze: '#2f5f74' },
  night: { sun: 0x7f9fe0, power: 1.3, from: [-0.5, 1.1, -0.5], sky: 0x6478b0, earth: 0x34385e, fill: 1.5, back: 0x1d2a44, leaves: 0x55799a, glow: 1, haze: '#0a1330' },
}

export class Light {
  private sun = new DirectionalLight()
  private sky = new HemisphereLight()
  private from = new Vector3()
  private scene: Scene
  current: Mood = MOODS.morning
  constructor(scene: Scene, renderer: WebGLRenderer) {
    this.scene = scene
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap
    this.sun.castShadow = true; this.sun.shadow.mapSize.setScalar(2048)
    this.sun.shadow.normalBias = 0.05; this.sun.shadow.bias = -0.0004; this.sun.shadow.radius = 1
    this.sun.shadow.camera.near = 1; this.sun.shadow.camera.far = 220
    scene.add(this.sun, this.sun.target, this.sky)
  }
  set(id: Name) {
    const m = this.current = MOODS[id]
    this.sun.color.set(m.sun); this.sun.intensity = m.power; this.from.set(...m.from).normalize()
    this.sky.color.set(m.sky); this.sky.groundColor.set(m.earth); this.sky.intensity = m.fill
    this.scene.background = new Color(m.back)
    document.documentElement.style.setProperty('--haze', m.haze); document.body.dataset.mood = id
    return m
  }
  /** Keeps the shadows sharp by covering only what can be seen. Moves in whole texels so edges don't crawl. */
  follow(focus: Vector3, reach: number) {
    const c = this.sun.shadow.camera, size = Math.ceil(reach / 4) * 4, texel = size * 2 / 2048
    if (c.right !== size) { c.right = c.top = size; c.left = c.bottom = -size; c.updateProjectionMatrix() }
    this.sun.target.position.set(Math.round(focus.x / texel) * texel, 0, Math.round(focus.z / texel) * texel)
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.from, 110)
  }
}
