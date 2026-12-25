/**
 * Makes the staff lines run level. Corners that aren't quite on the page leave the staves sloping,
 * and Claude then misreads which line a note sits on. A page that curves a little is evened out too.
 */
import type { Pixels } from './straighten'

const SQUEEZE = 4 // columns are averaged in fours: faster, and it keeps the lines
const ACROSS = 5 // the page is measured in this many columns ...
const DOWN = 10 // ... and this many rows
const STEEPEST = 0.12 // about 7 degrees
const STEP = 0.004
const LINE = 4 // a staff line is thinner than this many pixels
const FEWEST = 8 // measured spots needed before the page is touched
const GRID = 16

type Spot = { x: number; y: number; slope: number; weight: number }

/** Only thin dark horizontal lines stay bright in here; shadows, letters and note heads mostly drop out. */
function thinLines({ data, width, height }: Pixels) {
  const columns = Math.floor(width / SQUEEZE)
  const grey = new Float32Array(columns * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < columns; x++) {
      let sum = 0
      for (let i = 0; i < SQUEEZE; i++) {
        const at = (y * width + x * SQUEEZE + i) * 4
        sum += data[at] + data[at + 1] + data[at + 2]
      }
      grey[y * columns + x] = sum / (3 * SQUEEZE)
    }
  }
  const lines = new Float32Array(columns * height)
  for (let y = LINE; y < height - LINE; y++) {
    for (let x = 0; x < columns; x++) {
      const at = y * columns + x
      const around = Math.min(grey[at - LINE * columns], grey[at + LINE * columns])
      const depth = around - grey[at]
      if (depth > 8) lines[at] = Math.min(depth, 60)
    }
  }
  return { lines, columns }
}

/** Finds the slope at which the lines in one part of the page add up to the sharpest rows. */
function measure(lines: Float32Array, columns: number, left: number, top: number, w: number, h: number) {
  const middle = (w - 1) / 2
  const count = Math.round(STEEPEST / STEP)
  const margin = Math.ceil(STEEPEST * SQUEEZE * middle) + 1
  const scores: number[] = []
  const rows = new Float32Array(h + 2 * margin)
  for (let s = -count; s <= count; s++) {
    rows.fill(0)
    for (let x = 0; x < w; x++) {
      const shift = margin - Math.round(s * STEP * SQUEEZE * (x - middle))
      for (let y = 0; y < h; y++) rows[y + shift] += lines[(top + y) * columns + left + x]
    }
    scores.push(rows.reduce((sum, r) => sum + r * r, 0))
  }
  const best = scores.indexOf(Math.max(...scores))
  const usual = [...scores].sort((a, b) => a - b)[Math.floor(scores.length / 2)]
  if (!usual || best === 0 || best === scores.length - 1) return null
  // The true peak lies between the steps.
  const [a, b, c] = [scores[best - 1], scores[best], scores[best + 1]]
  const slope = (best - count + (a - c) / (2 * (a - 2 * b + c) || 1)) * STEP
  return { slope, weight: b / usual - 1 }
}

const shape = (x: number, y: number) => [1, y, x, x * y, x * x]

/** The smooth surface that fits the measured slopes best; spots that don't agree count less each round. */
function fit(spots: Spot[]) {
  let k = [0, 0, 0, 0, 0]
  const at = (x: number, y: number) => shape(x, y).reduce((sum, v, i) => sum + v * k[i], 0)
  let trust = spots.map((s) => s.weight)
  for (let round = 0; round < 8; round++) {
    const m = k.map((_, i) => k.map((_, j) => (i === j ? 0.02 : 0)).concat(0))
    spots.forEach((s, n) => {
      const v = shape(s.x, s.y)
      for (let i = 0; i < 5; i++) {
        for (let j = 0; j < 5; j++) m[i][j] += trust[n] * v[i] * v[j]
        m[i][5] += trust[n] * v[i] * s.slope
      }
    })
    for (let i = 0; i < 5; i++) {
      for (let j = i + 1; j < 5; j++) {
        const by = m[j][i] / m[i][i]
        for (let c = i; c <= 5; c++) m[j][c] -= by * m[i][c]
      }
    }
    const next = [0, 0, 0, 0, 0]
    for (let i = 4; i >= 0; i--) next[i] = (m[i][5] - next.reduce((sum, v, j) => sum + (j > i ? v * m[i][j] : 0), 0)) / m[i][i]
    k = next
    trust = spots.map((s) => s.weight / (1 + ((s.slope - at(s.x, s.y)) / 0.006) ** 2))
  }
  const agreeing = spots.filter((s) => Math.abs(s.slope - at(s.x, s.y)) < 0.01).length
  return { at, agreeing }
}

/** Measures how the staves slope across the page. Null if there aren't enough clear lines to be sure. */
export function slopes(page: Pixels) {
  const { lines, columns } = thinLines(page)
  const w = Math.floor(columns / ACROSS)
  const h = Math.floor(page.height / DOWN)
  const spots: Spot[] = []
  for (let row = 0; row < DOWN; row++) {
    for (let column = 0; column < ACROSS; column++) {
      const found = measure(lines, columns, column * w, row * h, w, h)
      // x and y run from -1 to 1 across and down the page
      if (found && found.weight > 0.5) spots.push({ x: (2 * column + 1) / ACROSS - 1, y: (2 * row + 1) / DOWN - 1, slope: found.slope, weight: Math.min(found.weight, 3) })
    }
  }
  if (spots.length < FEWEST) return null
  const surface = fit(spots)
  return surface.agreeing >= Math.max(FEWEST, spots.length * 0.6) ? { ...surface, spots } : null
}

/** Moves every column of the page up or down so the staff lines end up level. Unclear pages stay as they are. */
export function level(page: Pixels): Pixels {
  const { data, width, height } = page
  const found = slopes(page)
  if (!found) return page

  // Follow the slope from the middle of the page to both sides, on a coarse grid.
  const across = Math.ceil(width / GRID) + 1
  const down = Math.ceil(height / GRID) + 1
  const middle = Math.floor(across / 2)
  const from = new Float32Array(across * down)
  for (let row = 0; row < down; row++) {
    for (const way of [1, -1]) {
      let y = row * GRID
      for (let column = middle; column >= 0 && column < across; column += way) {
        from[row * across + column] = y
        const x = (column + way / 2) * GRID
        const limit = (n: number) => Math.min(1, Math.max(-1, n))
        y += way * GRID * found.at(limit((2 * x) / width - 1), limit((2 * y) / height - 1))
      }
    }
  }

  const out = new Uint8ClampedArray(data.length)
  for (let y = 0; y < height; y++) {
    const row = Math.floor(y / GRID)
    const fy = y / GRID - row
    for (let x = 0; x < width; x++) {
      const column = Math.floor(x / GRID)
      const fx = x / GRID - column
      const at = row * across + column
      const source =
        (from[at] * (1 - fx) + from[at + 1] * fx) * (1 - fy) + (from[at + across] * (1 - fx) + from[at + across + 1] * fx) * fy
      const sy = Math.min(Math.max(source, 0), height - 1)
      const y0 = Math.floor(sy)
      const f = sy - y0
      const i = (y * width + x) * 4
      const a = (y0 * width + x) * 4
      const b = y0 < height - 1 ? a + width * 4 : a
      for (let c = 0; c < 3; c++) out[i + c] = data[a + c] * (1 - f) + data[b + c] * f
      out[i + 3] = 255
    }
  }
  return { data: out, width, height }
}
