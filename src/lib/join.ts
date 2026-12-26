import type { Gap } from './gaps'
import type { Clef, Reading } from './musicxml'

type Voice = { name: string; clef: Clef; bars: string[][] }

/** `unsure` lists the items (from 1) where it wasn't obvious which voice is which. */
export type Joined = { reading: Reading; unsure: number[] }

/** "Soprano 2" and "Soprano II" both belong to "soprano". */
const family = (name: string) => name.toLowerCase().replace(/[\s.]*(\d+|i{1,3}|iv)[\s.]*$/, '').trim()
const isTreble = (clef: Clef) => clef.startsWith('treble')

/** How well a staff continues a voice; -1 if it can't. */
function fit(voice: Voice, staff: Voice) {
  if (voice.name && staff.name) {
    if (voice.name.toLowerCase() === staff.name.toLowerCase()) return 5
    return family(voice.name) === family(staff.name) ? 4 : -1
  }
  if (voice.clef === staff.clef) return 3
  return isTreble(voice.clef) === isTreble(staff.clef) ? 1 : -1
}

/**
 * Finds the voice each staff continues, keeping both in order from top to bottom. Null means a new voice.
 * When one voice splits in two, the lower staff carries it on and the upper one is new.
 */
function match(voices: Voice[], staves: Voice[]): (number | null)[] {
  const best = Array.from({ length: voices.length + 1 }, () => Array<number>(staves.length + 1).fill(0))
  for (let v = 1; v <= voices.length; v++) {
    for (let s = 1; s <= staves.length; s++) {
      const f = fit(voices[v - 1], staves[s - 1])
      best[v][s] = Math.max(best[v - 1][s], best[v][s - 1], f < 0 ? 0 : best[v - 1][s - 1] + f)
    }
  }
  const found = Array<number | null>(staves.length).fill(null)
  let v = voices.length
  let s = staves.length
  while (v && s) {
    const f = fit(voices[v - 1], staves[s - 1])
    if (f >= 0 && best[v][s] === best[v - 1][s - 1] + f) found[--s] = --v
    else if (best[v][s] === best[v - 1][s]) v--
    else s--
  }
  return found
}

/** The marks of one written note, without its pitch, length and lyrics. */
const marksOf = (note: string) => note.split(/\s+=/)[0].trim().split(/\s+/).slice(2)
const isRest = (note: string) => /^r\s/.test(note.trim())
const addMark = (note: string, mark: string) => note.trim().replace(/^(\S+\s+\S+)/, `$1 ${mark}`)

/** The note where a slur is still open at the end of these bars, if there is one. */
function openSlur(bars: string[][]): string | null {
  let open: string | null = null
  for (const note of bars.flat()) {
    if (marksOf(note).includes(')')) open = null
    if (marksOf(note).includes('(')) open = note
  }
  return open
}

/** A slur that runs over the page turn ends on the first note of the new page, unless the page says otherwise. */
function endSlur(bars: string[][]): string[][] {
  const notes = bars.flat()
  if (!notes.length || isRest(notes[0])) return bars
  const next = notes.find((n) => marksOf(n).some((m) => m === '(' || m === ')'))
  if (next && marksOf(next).includes(')')) return bars
  const first = bars.findIndex((b) => b.length)
  return bars.map((bar, i) => (i === first ? [addMark(bar[0], ')'), ...bar.slice(1)] : bar))
}

/** If the new page starts with the end of a slur, a slur that was ended on the last note of the page before goes on instead. */
function reopenSlur(voice: Voice, next: string[][]) {
  const first = next.flat()[0]
  const bar = voice.bars.at(-1)
  const last = bar?.at(-1)
  if (!first || !bar || !last || !marksOf(first).includes(')') || !marksOf(last).includes(')')) return
  voice.bars[voice.bars.length - 1] = [...bar.slice(0, -1), last.replace(/ \)(?= |$)/, '')]
}

/**
 * Under a treble clef with a small 8, notes are written as printed, so they sit around the middle of the staff.
 * If a whole page averages below D4, the octave was already taken off while reading: put it back.
 */
function fixOctave(staff: Voice): Voice {
  if (staff.clef !== 'treble-8') return staff
  const heights = staff.bars.flat().flatMap((note) =>
    [...note.trim().split(/\s/)[0].matchAll(/([A-G])[#b]*(\d)/g)].map((p) => 'CDEFGAB'.indexOf(p[1]) + 7 * Number(p[2])),
  )
  const average = heights.reduce((a, b) => a + b, 0) / heights.length
  if (!(average < 1 + 7 * 4)) return staff
  const up = (note: string) => note.trim().replace(/^\S+/, (pitch) => pitch.replace(/\d/g, (octave) => String(Number(octave) + 1)))
  return { ...staff, bars: staff.bars.map((bar) => bar.map(up)) }
}

const heightOf = (pitch: string) => 'CDEFGAB'.indexOf(pitch[0]) + 7 * Number(pitch.at(-1))

/** Gives a staff that two voices share to both: the top note of each chord to the first, the rest to the second. */
function share(staff: Voice, names: string[]): Voice[] {
  return names.map((name, which) => ({
    ...staff,
    name,
    bars: staff.bars.map((bar) =>
      bar.map((note) =>
        note.trim().replace(/^\S+/, (chord) => {
          const [top, ...others] = chord.split('+').sort((a, b) => heightOf(b) - heightOf(a))
          return which && others.length ? others.reverse().join('+') : top
        }),
      ),
    ),
  }))
}

/** "Soprano Alto" is one staff for two voices. */
const VOICES = 'soprano|mezzo|alto|tenor|baritone|bass'
const twoVoices = (name: string) => new RegExp(`^(${VOICES})[\\s/&+,-]+(${VOICES})$`, 'i').exec(name.trim())?.slice(1)

/**
 * Splits the staves that are shared by two voices. When a voice is sometimes printed as two staves (or with
 * separate stems) and sometimes as one with chords, both halves keep singing all the way through.
 */
function shareStaves(pages: Reading[]): Reading[] {
  const named = pages.map((page) => ({ ...page, parts: page.parts.flatMap((p) => { const two = twoVoices(p.name); return two ? share(p, two) : [p] }) }))
  const halves = new Map<string, string[]>()
  const withChords = new Set<string>()
  for (const page of named) {
    for (const part of page.parts) {
      const same = page.parts.filter((p) => p.name && family(p.name) === family(part.name))
      if (same.length === 2) halves.set(family(part.name), same.map((p) => p.name))
      if (same.length === 1 && part.bars.flat().some((note) => /^\S+\+/.test(note.trim()))) withChords.add(family(part.name))
    }
  }
  return named.map((page) => ({
    ...page,
    parts: page.parts.flatMap((part) => {
      const names = halves.get(family(part.name))
      const alone = page.parts.filter((p) => family(p.name) === family(part.name)).length === 1
      return names && alone && withChords.has(family(part.name)) ? share(part, names) : [part]
    }),
  }))
}

/** Works out the time signature from the bars, for a piece whose first page doesn't print one. */
function guessTime(page: Reading): string {
  const until = Math.min(...page.signs.filter((s) => s.kind === 'time').map((s) => s.bar - 1), barsOf(page))
  const votes = new Map<number, number>()
  for (const bar of page.parts.flatMap((p) => p.bars.slice(0, until))) {
    let eighths = 0
    for (const note of bar) {
      const size = /^\S+\s+(\d+)(\.{0,2})(t?)/.exec(note.trim())
      if (size) eighths += ((8 / Number(size[1])) * (2 - 0.5 ** size[2].length) * (size[3] ? 2 : 3)) / 3
    }
    eighths = Math.round(eighths * 1000) / 1000
    if (eighths && Number.isInteger(eighths)) votes.set(eighths, (votes.get(eighths) ?? 0) + 1)
  }
  const [eighths] = [...votes].sort((a, b) => b[1] - a[1])[0] ?? [8]
  return eighths % 2 ? `${eighths}/8` : `${eighths / 2}/4`
}

const barsOf = (page: Reading) => Math.max(0, ...page.parts.map((p) => p.bars.length))
const rests = (n: number) => Array.from({ length: n }, () => ['r bar'])

/** Empty bars for a gap: enough to stand out as an empty line, whatever program shows them. */
const GAP_BARS = 4

/** How long a bar is, in whole notes. */
const lengthOf = (time: string) => { const [beats, type] = time.split('/').map(Number); return beats / type }

/** Claude names the voices in English; the app speaks German. */
const GERMAN: Record<string, string> = { soprano: 'Sopran', alto: 'Alt', baritone: 'Bariton', voice: 'Stimme' }
const inGerman = (name: string) => name.replace(/\b(soprano|alto|baritone|voice)\b/gi, (word) => GERMAN[word.toLowerCase()])

/**
 * Joins the pages of one piece, in order, into a single reading with the bars counted straight through.
 * A gap becomes a line of empty bars. Nothing runs on across it: slurs and words end before it.
 */
export function joinPages(items: (Reading | Gap)[]): Joined {
  const read = shareStaves(items.filter((i): i is Reading => !('gap' in i))).map((page) => ({ ...page, parts: page.parts.map(fixOctave) }))
  const [first] = read
  const gaps: NonNullable<Reading['gaps']> = []
  let afterGap = false
  const voices: Voice[] = []
  const signs: Reading['signs'] = []
  const unsure: number[] = []
  let count = 0
  let key = first.key
  const start = first.time || guessTime(first)
  let time = start
  let previous: { staves: Voice[]; voices: Voice[] } = { staves: [], voices: [] }

  let next = 0
  items.forEach((item, index) => {
    if ('gap' in item) {
      gaps.push({ bar: count + 1, bars: GAP_BARS, text: item.gap })
      count += GAP_BARS
      for (const voice of voices) voice.bars.push(...rests(GAP_BARS))
      afterGap = true
      return
    }
    const page = read[next++]
    const bars = barsOf(page)
    if (page !== first) {
      // The time may have changed on the part that's missing.
      if (afterGap && !page.time) {
        const guess = guessTime(page)
        if (lengthOf(guess) !== lengthOf(time)) page.time = guess
      }
      // What's printed at the top of a page is a change if it differs from how the last page ended.
      if (page.key !== key) signs.push({ bar: count + 1, kind: 'key', value: String(page.key) })
      if (page.time && page.time !== time) signs.push({ bar: count + 1, kind: 'time', value: page.time })
      if (page.tempo > 0) signs.push({ bar: count + 1, kind: 'tempo', value: String(page.tempo) })
    }
    key = page.key
    time = page.time || time
    for (const sign of [...page.signs].sort((a, b) => a.bar - b.bar)) {
      if (sign.kind === 'key') key = Number(sign.value)
      if (sign.kind === 'time') time = sign.value
      signs.push({ ...sign, bar: sign.bar + count })
    }

    // Later pages often leave out the names. The same staves as on the page before are the same voices.
    const same =
      page.parts.length === previous.staves.length &&
      page.parts.every((p, i) => p.clef === previous.staves[i].clef && (!p.name || fit(previous.voices[i], p) >= 4))
    const voicesBefore = [...voices]
    const found = match(voicesBefore, page.parts)
    let after = -1 // a new voice goes right below the one above it
    const mapped = page.parts.map((staff, i) => {
      const at = found[i]
      let voice = same ? previous.voices[i] : at === null ? undefined : voicesBefore[at]
      if (!voice) {
        voice = { name: staff.name, clef: staff.clef, bars: rests(count) }
        voices.splice(after + 1, 0, voice)
      } else if (staff.name.length > voice.name.length) voice.name = staff.name // Soprano becomes Soprano 2
      after = voices.indexOf(voice)
      if (!afterGap) reopenSlur(voice, staff.bars)
      const own = !afterGap && openSlur(voice.bars) ? endSlur(staff.bars) : staff.bars
      // Bars that are missing at the end stay empty, so they're pointed out later.
      voice.bars.push(...Array.from({ length: bars }, (_, b) => own[b] ?? []))
      return voice
    })
    if (page !== first && !same) unsure.push(index + 1)
    count += bars
    for (const voice of voices) voice.bars.push(...rests(count - voice.bars.length))
    previous = { staves: page.parts, voices: mapped }
    afterGap = false
  })

  return {
    reading: { readable: true, title: first.title, tempo: first.tempo, key: first.key, time: start, signs, gaps, parts: voices.map((v, i) => ({ ...v, name: inGerman(v.name || `Voice ${i + 1}`) })) },
    unsure,
  }
}
