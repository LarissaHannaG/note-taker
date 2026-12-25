/** Pulls the four corners of a photographed page into a flat, upright rectangle. */

export type Point = { x: number; y: number }
/** Clockwise from the top left. */
export type Corners = [Point, Point, Point, Point]
export type Pixels = { data: Uint8ClampedArray; width: number; height: number }

// How tall the page is when Claude reads it. In the tests, enlarging small photos to this size
// fixed the ties and slurs. Claude can take up to 2576 px and 4784 squares of 28 px.
const LONG_SIDE = 2000
const MOST_ENLARGED = 2

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

/** The size of the straightened page: always about the same, so notes are big enough to read. */
export function pageSize([a, b, c, d]: Corners) {
  const width = Math.max(distance(a, b), distance(d, c))
  const height = Math.max(distance(a, d), distance(b, c))
  const scale = Math.min(MOST_ENLARGED, LONG_SIDE / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/** Works out where each spot of the flat page (0 to 1 across and down) sits in the photo. */
function mapping([a, b, c, d]: Corners) {
  const dx1 = b.x - c.x
  const dx2 = d.x - c.x
  const dy1 = b.y - c.y
  const dy2 = d.y - c.y
  const sx = a.x - b.x + c.x - d.x
  const sy = a.y - b.y + c.y - d.y
  const det = dx1 * dy2 - dx2 * dy1
  const g = (sx * dy2 - dx2 * sy) / det
  const h = (dx1 * sy - sx * dy1) / det
  return (u: number, v: number): Point => {
    const w = g * u + h * v + 1
    return {
      x: ((b.x - a.x + g * b.x) * u + (d.x - a.x + h * d.x) * v + a.x) / w,
      y: ((b.y - a.y + g * b.y) * u + (d.y - a.y + h * d.y) * v + a.y) / w,
    }
  }
}

export function straighten(photo: Pixels, corners: Corners, size = pageSize(corners)): Pixels {
  const { width, height } = size
  const out = new Uint8ClampedArray(width * height * 4)
  const from = mapping(corners)
  const { data, width: pw, height: ph } = photo
  // Average a few spots per pixel when the photo is sharper than the result, so thin staff lines don't break up.
  const shrink = distance(corners[0], corners[1]) / width
  const spots = shrink > 1.3 ? 2 : 1
  let i = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i += 4) {
      let r = 0
      let g = 0
      let b = 0
      for (let sy = 0; sy < spots; sy++) {
        for (let sx = 0; sx < spots; sx++) {
          const p = from((x + (sx + 0.5) / spots) / width, (y + (sy + 0.5) / spots) / height)
          const px = Math.min(Math.max(p.x - 0.5, 0), pw - 1)
          const py = Math.min(Math.max(p.y - 0.5, 0), ph - 1)
          const x0 = Math.floor(px)
          const y0 = Math.floor(py)
          const fx = px - x0
          const fy = py - y0
          const right = x0 < pw - 1 ? 4 : 0
          const down = y0 < ph - 1 ? pw * 4 : 0
          const at = (y0 * pw + x0) * 4
          const mix = (c: number) =>
            (data[at + c] * (1 - fx) + data[at + right + c] * fx) * (1 - fy) +
            (data[at + down + c] * (1 - fx) + data[at + down + right + c] * fx) * fy
          r += mix(0)
          g += mix(1)
          b += mix(2)
        }
      }
      const n = spots * spots
      out[i] = r / n
      out[i + 1] = g / n
      out[i + 2] = b / n
      out[i + 3] = 255
    }
  }
  return { data: out, width, height }
}
