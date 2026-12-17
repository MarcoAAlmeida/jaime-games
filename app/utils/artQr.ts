// A QR code drawn with the dots' own shapes, for a match link, with a small picture in the middle.
// Measured against the plain code on 2026-12-17 (small, turned, leaning, blurred, dim). What made it
// hard to read: cut or round corner marks, lighter colours, a picture over 7 squares wide. Measure
// again before changing those.
import { encode } from 'uqr'

const ORANGE = '#9a3412' // the square's colour and the circle's, dark enough for a camera
const CYAN = '#155e75'
const PURPLE = '#581c87'
const QUIET = 4 // the empty border every reader expects, in squares
const HOLE = 7 // the room for the picture; odd, like the code's own size

/** `picture` is SVG drawn in a 7 by 7 box. */
export function artQr(text: string, picture: string): string {
  const { data, size } = encode(text, { ecc: 'Q', border: 0 })
  const from = (size - HOLE) / 2
  const corner = (x: number, y: number) => (x < 7 || x >= size - 7) && (y < 7 || (y >= size - 7 && x < 7))
  const hole = (x: number, y: number) => x >= from && x < from + HOLE && y >= from && y < from + HOLE
  let squares = ''
  let dots = ''
  data.forEach((line, y) => line.forEach((dark, x) => {
    if (!dark || corner(x, y) || hole(x, y)) return
    // which is which only has to look random, and be the same every time
    if ((x * 7 + y * 13 + x * y) % 5 < 2) dots += `<circle cx="${x + 0.5}" cy="${y + 0.5}" r=".56"/>`
    else squares += `M${x} ${y}h1v1h-1z`
  }))
  // a doll in a doll in each corner
  const doll = (x: number, y: number) => `<g transform="translate(${x} ${y})">`
    + `<path fill="${PURPLE}" d="M0 0h7v7h-7zM1 1v5h5v-5z"/><path fill="${ORANGE}" d="M2 2h3v3H2z"/></g>`
  const all = size + QUIET * 2
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-QUIET} ${-QUIET} ${all} ${all}">`
    + `<path fill="#fff" d="M${-QUIET} ${-QUIET}h${all}v${all}h${-all}z"/>`
    + `<path fill="${ORANGE}" shape-rendering="crispEdges" d="${squares}"/><g fill="${CYAN}">${dots}</g>`
    + doll(0, 0) + doll(size - 7, 0) + doll(0, size - 7)
    + `<g transform="translate(${from} ${from})">${picture}</g></svg>`
}

/** for the middle of the code */
export const QR_PICTURES = {
  /** a crate of TNT with its fuse lit */
  tnt: '<path fill="#dc2626" d="M.5 2h6v5h-6z"/><path fill="#fff" d="M.5 3.6h6v1.8h-6z"/>'
    + '<path fill="#18181b" d="M1.1 3.9h1.3v.4h-.45v.8h-.4v-.8h-.45zM2.8 3.9h.4l.6.65v-.65h.4v1.2h-.4l-.6-.65v.65h-.4zM4.6 3.9h1.3v.4h-.45v.8h-.4v-.8h-.45zM3.3.9h.4V2h-.4z"/>'
    + '<path fill="#f97316" d="M3 0h1v1H3z"/>',
  /** a nesting doll, a smaller one painted on its belly */
  doll: '<circle cx="3.5" cy="1.9" r="1.6" fill="#9a3412"/><ellipse cx="3.5" cy="4.9" rx="2.6" ry="2.1" fill="#9a3412"/>'
    + '<circle cx="3.5" cy="1.9" r="1" fill="#fde68a"/><circle cx="3.5" cy="5" r="1.2" fill="#581c87"/><circle cx="3.5" cy="5" r=".5" fill="#fde68a"/>'
}
