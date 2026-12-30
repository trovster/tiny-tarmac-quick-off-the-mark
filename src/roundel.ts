import { CanvasTexture, SRGBColorSpace } from 'three'

/** 7 is painted as 07. */
export const digits = (n: number) => String(n).padStart(2, '0')
const numbers = new Map<number, CanvasTexture>() // ponytail: never freed, 100 small pictures at the very most
/** A white roundel with a number on it. */
export function roundel(n: number) {
  const known = numbers.get(n)
  if (known) return known
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!, map = new CanvasTexture(canvas)
  canvas.width = canvas.height = 256; map.colorSpace = SRGBColorSpace; map.anisotropy = 8
  const draw = () => {
    ctx.clearRect(0, 0, 256, 256); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(128, 128, 124, 0, 7); ctx.fill()
    ctx.fillStyle = '#26272d'; ctx.font = 'italic 900 176px Barlow, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText(digits(n), 122, 190); map.needsUpdate = true
  }
  draw(); void document.fonts.load('italic 900 176px Barlow').then(draw)
  numbers.set(n, map)
  return map
}
