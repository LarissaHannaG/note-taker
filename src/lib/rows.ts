/**
 * Finds where a full page can be cut between its rows, so each piece is read quickly:
 * the server has to answer within 150 seconds, and a full page of choir music can take longer.
 * A row is found by the long upright line that joins its staves on the left.
 */
import type { Pixels } from './straighten'

const TALL = 1200 // the page is measured at about this height
const REACH = 7 // a line is darker than the paper this many pixels away
const DARK = 22
const GAP = 3 // a line may be interrupted for this many pixels
const CLEAR = 0.5 // this much of a line has paper on both sides
const LEFT = 0.32 // the joining lines are in this part of the page
const SHORTEST = 0.06 // of the page height: longer than any bar line of a single staff
const LONGEST = 0.6 // longer than this is the edge of the paper
const INDENT = 0.14 // rows start at about the same place; the first one is often indented
const WHITE = 0.006 // of the page height: the least white space to cut through
const FULL = 0.3 // short rows are read together until they fill this much of the page

type Row = { top: number; bottom: number; x: number }

/** The page in grey and smaller. The darkest pixel of each block counts, so thin lines survive. */
function shrink({ data, width, height }: Pixels) {
  const by = Math.max(1, Math.round(height / TALL))
  const w = Math.floor(width / by)
  const h = Math.floor(height / by)
  const grey = new Float32Array(w * h).fill(255)
  for (let y = 0; y < h * by; y++) {
    for (let x = 0; x < w * by; x++) {
      const at = (y * width + x) * 4
      const to = Math.floor(y / by) * w + Math.floor(x / by)
      grey[to] = Math.min(grey[to], (data[at] + data[at + 1] + data[at + 2]) / 3)
    }
  }
  return { grey, w, h, by }
}

/** The upright lines on the left that are long enough to join staves, from top to bottom. */
function findRows(grey: Float32Array, w: number, h: number): Row[] {
  const until = Math.floor(w * LEFT)
  let above = Array.from({ length: until }, () => ({ top: 0, miss: GAP + 1, clear: 0 }))
  const lines: Row[] = []
  // The edge of the paper is long and dark too, but has paper on one side only.
  const keep = (l: { top: number; clear: number }, bottom: number, x: number) => {
    if (bottom - l.top > h * SHORTEST && l.clear > (bottom - l.top) * CLEAR) lines.push({ top: l.top, bottom, x })
  }
  for (let y = 0; y < h; y++) {
    const here = above.map((_, x) => {
      // A line can lean a little, so it may come from the pixel next door.
      let from = above[x]
      for (const n of [above[x - 1], above[x + 1]]) if (n && n.miss <= GAP && (from.miss > GAP || n.top < from.top)) from = n
      const at = y * w + x
      const left = x >= REACH && grey[at - REACH] - grey[at] > DARK
      const right = grey[at + REACH] - grey[at] > DARK
      if (left || right) {
        const goesOn = from.miss <= GAP
        return { top: goesOn ? from.top : y, miss: 0, clear: (goesOn ? from.clear : 0) + (left && right ? 1 : 0) }
      }
      const next = { ...above[x], miss: above[x].miss + 1 }
      if (next.miss === GAP + 1) keep(next, y - GAP, x)
      return next
    })
    above = here
  }
  // Lines that run off the picture are left out: they belong to whatever lies under the page.

  const rows: Row[] = []
  for (const line of lines.sort((a, b) => b.bottom - b.top - (a.bottom - a.top))) {
    if (line.bottom - line.top > h * LONGEST) continue
    if (rows.every((r) => line.bottom <= r.top || line.top >= r.bottom)) rows.push(line)
  }
  return rows.sort((a, b) => a.top - b.top)
}

/** The middle of the widest white band between two rows, or null if something is printed all the way through. */
function whiteBand(grey: Float32Array, w: number, h: number, from: number, to: number, left: number) {
  const right = Math.floor(w * 0.97)
  let best = { size: 0, middle: 0 }
  let start = from
  for (let y = from; y <= to; y++) {
    let ink = 0
    for (let x = left; x < right; x++) {
      const at = y * w + x
      const paper = Math.max(grey[at - REACH * w] ?? 0, grey[at + REACH * w] ?? 0)
      if (paper - grey[at] > DARK) ink++
    }
    if (ink <= (right - left) * 0.004 && y < to) continue
    if (y - start > best.size) best = { size: y - start, middle: Math.round((start + y) / 2) }
    start = y + 1
  }
  return best.size >= h * WHITE ? best.middle : null
}

/** The heights at which to cut the page, from top to bottom. Empty if the page should stay in one piece. */
export function cuts(page: Pixels): number[] {
  const { grey, w, h, by } = shrink(page)
  const rows = findRows(grey, w, h)
  if (rows.length < 2) return []
  const size = (r: Row) => r.bottom - r.top
  const usual = [...rows].sort((a, b) => size(a) - size(b))[Math.floor(rows.length / 2)]
  const starts = rows.map((r) => r.x)
  if (Math.max(...starts) - Math.min(...starts) > w * INDENT) return []
  // A big hole means a row was missed, a tiny one that a joining line was broken.
  const spaces = rows.slice(1).map((r, i) => r.top - rows[i].bottom)
  if (spaces.some((s) => s > size(usual) * 1.2 || s < h * 0.02)) return []

  const found: number[] = []
  let filled = size(rows[0])
  for (let i = 1; i < rows.length; i++) {
    const cut = filled + size(rows[i]) > h * FULL ? whiteBand(grey, w, h, rows[i - 1].bottom, rows[i].top, Math.min(...starts)) : null
    if (cut === null) filled += size(rows[i])
    else {
      found.push(cut * by)
      filled = size(rows[i])
    }
  }
  return found
}
