const FONT = 'font-family="Barlow, sans-serif" font-weight="900" font-style="italic"'
/** A waving chequered flag, 5 squares by 3: `at` is a point on the cloth, from 0 to 1 each way. */
const at = (u: number, v: number) => `${(-17 + 122 * u - 9 * v).toFixed(1)} ${(46 + 72 * v - 8 * Math.sin(2 * Math.PI * u)).toFixed(1)}`
const cloth = (u0: number, u1: number, v0: number, v1: number) => {
  const across = Array.from({ length: 9 }, (_, i) => u0 + (u1 - u0) * i / 8)
  return `M${[...across.map(u => at(u, v0)), ...across.reverse().map(u => at(u, v1))].join('L')}z`
}
const SQUARES = Array.from({ length: 15 }, (_, i) => [i % 5, Math.floor(i / 5)]).filter(([x, y]) => (x + y) % 2 === 0).map(([x, y]) => cloth(x / 5, (x + 1) / 5, y / 3, (y + 1) / 3)).join('')
const POLE = 'M-35 168L-16 42'
/** The Flat Out flag, the same on every game in the series. */
export const FLAG = `<path d="${POLE}" stroke="#1d1e23" stroke-width="18" stroke-linecap="round"/><path d="${POLE}" stroke="#7b8594" stroke-width="7" stroke-linecap="round"/>
    <path fill="#fff" d="${cloth(0, 1, 0, 1)}"/><path fill="#1d1e23" d="${SQUARES}"/><path fill="none" stroke="#1d1e23" stroke-width="7" stroke-linejoin="round" d="${cloth(0, 1, 0, 1)}"/>`
/** The app icon: a dragster with its nose in the air, about 260 × 200 from the origin. */
const NOSE = 'M34 146L70 112L116 118L246 152Q258 158 248 166L90 170L34 168z'
const PIPES = 'M112 112L94 78M128 114L110 80M144 118L126 84'
/** The dragster on its own, without the flag or the ground, and the white border that goes behind it: for the icon and the logo. */
const CAR = `<g stroke="#1d1e23" stroke-width="8" stroke-linejoin="round" stroke-linecap="round">
    <path fill="none" stroke-width="22" d="${PIPES}"/><path fill="none" stroke="#d3d8dd" stroke-width="8" d="${PIPES}"/>
    <circle cx="76" cy="92" r="20" fill="#ffbe3d"/><path fill="#1d1e23" stroke="none" d="M78 84h20v13H80z"/>
    <path fill="#c5a8ff" d="${NOSE}"/>
    <circle cx="228" cy="166" r="20" fill="#2f3138"/><circle cx="228" cy="166" r="6" fill="#f3ead6" stroke="none"/>
    <circle cx="52" cy="156" r="50" fill="#2f3138"/><circle cx="52" cy="156" r="24" fill="#f3ead6"/><circle cx="52" cy="156" r="6" fill="#1d1e23" stroke="none"/>
  </g>`
const OUTLINE = `<circle cx="52" cy="156" r="50"/><circle cx="228" cy="166" r="20"/><path d="${NOSE}"/><path fill="none" stroke-width="42" d="${PIPES}"/><circle cx="76" cy="92" r="20"/>`
export const ICON = `
  <g fill="#fff" stroke="#fff" stroke-width="26" stroke-linejoin="round" stroke-linecap="round">${OUTLINE}<path d="M-4 206h264"/><path transform="translate(138 -8) scale(.98)" d="${cloth(0, 1, 0, 1)}"/><path d="M106 36l22 86"/></g>
  <g transform="translate(138 -8) scale(.98)">${FLAG}</g>
  <path d="M-4 207h264" stroke="#1d1e23" stroke-width="10" stroke-linecap="round"/>
  ${CAR}`
/** Where they stand on the logo: the flag is in the same place on every Flat Out game, and stays inside the end of the slab under it. */
const CAR_AT = 'translate(540 -19) scale(1.05)', FLAG_AT = 'translate(860 34) scale(.95)'
/** The tagline, and again with a narrower outline: the wide one alone leaves see-through specks inside letters like o. The words are a little closer together than usual, or there would be more between them. */
const outlined = (text: string) => text + text.replace('stroke-width="14"', 'stroke-width="7"')
/** The title lockup: Tiny Tarmac's road-sign slabs with the car and the Flat Out flag, and a plate for the game's name. */
export const LOGO = `<svg class="logo-art" viewBox="0 -4 1000 604" role="img" aria-label="Tiny Tarmac: Quick Off the Mark">
  <g transform="rotate(-3 500 300)">
    <g fill="#fff" stroke="#fff" stroke-width="34" stroke-linejoin="round"><path d="M78 66h432l-22 146H56zM52 200h922l-34 224H18z"/><g transform="${FLAG_AT}"><path d="${cloth(0, 1, 0, 1)}"/><path d="${POLE}" stroke-width="50" stroke-linecap="round"/></g><g transform="${CAR_AT}">${OUTLINE}<path fill="none" stroke-width="54" stroke-linecap="round" d="${PIPES}"/><path d="M52 156h176v50H52z"/></g><path d="M104 414h800l-14 102H90z"/></g>
    <path fill="#26272d" d="M78 66h432l-22 146H56zM52 200h922l-34 224H18z"/>
    <path fill="#34353d" d="M66 372h880l-8 52H18l4-24z"/>
    <g fill="#f3ead6"><path d="M66 387h70l-2 12H64zM186 387h70l-2 12h-70zM306 387h70l-2 12h-70zM426 387h70l-2 12h-70zM546 387h70l-2 12h-70zM666 387h70l-2 12h-70zM786 387h70l-2 12h-70z"/></g>
    <g ${FONT}>
      <text x="92" y="190" font-size="156" fill="#ffbe3d" textLength="372" lengthAdjust="spacingAndGlyphs">TINY</text>
      <text x="58" y="364" font-size="216" fill="#fff" textLength="872" lengthAdjust="spacingAndGlyphs">TARMAC</text>
    </g>
    <g transform="${FLAG_AT}">${FLAG}</g>
    <g transform="${CAR_AT}">${CAR}</g>
    <path fill="#c5a8ff" stroke="#26272d" stroke-width="10" stroke-linejoin="round" d="M104 416h800l-14 100H90z"/>
    <text x="494" y="497" text-anchor="middle" ${FONT} font-size="88" fill="#26272d" textLength="716" lengthAdjust="spacingAndGlyphs">QUICK OFF THE MARK</text>
    ${outlined(`<text x="494" y="578" text-anchor="middle" ${FONT} font-size="44" fill="#fff6e4" stroke="#26272d" stroke-width="14" word-spacing="-3" stroke-linejoin="round" paint-order="stroke">Blink and you’ve lost.</text>`)}
  </g></svg>`
