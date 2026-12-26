/**
 * Turns what Claude read from the photo into a MusicXML file.
 * The reading comes from the "note-taker-read" function on Supabase (supabase/functions/note-taker-read), which explains the note format.
 */

export type Clef = 'treble' | 'treble-8' | 'bass' | 'alto' | 'tenor'
export type Sign = { bar: number; kind: 'repeat-start' | 'repeat-end' | 'ending' | 'key' | 'time' | 'tempo'; value: string }
export type Reading = {
  readable: boolean
  title: string
  tempo: number
  key: number
  time: string
  signs: Sign[]
  /** Empty bars that stand for something that couldn't be read. Only the app adds these, when it joins the pages. */
  gaps?: { bar: number; bars: number; text: string }[]
  parts: { name: string; clef: Clef; bars: string[][] }[]
}

/** Nothing on the picture could be read. */
export const isEmpty = (r: Reading) => !r.readable || !r.parts.some((p) => p.bars.length)

type Pitch = { step: string; alter: number; octave: number }
type Note = {
  pitches: Pitch[] // empty for a rest
  type: string
  dots: number
  triplet: boolean
  length: number
  wholeBar: boolean
  tie: boolean
  tied: Pitch[] // the notes of a chord that go on in the next one
  slurStart: boolean
  slurStop: boolean
  marks: string[]
  dynamic: string | null
  lyrics: string[] // one per verse, still with the - or _ at the end
}
type Meter = { beats: number; beatType: number; length: number }

/** `check` lists the bars whose notes don't add up, so they're worth a closer look. `gaps` lists the bars where something is missing. */
export type Result = { xml: string; check: number[]; gaps: number[] }

const QUARTER = 48
const TYPES: Record<string, string> = { '1': 'whole', '2': 'half', '4': 'quarter', '8': 'eighth', '16': '16th', '32': '32nd' }
const BEAMS: Record<string, number> = { eighth: 1, '16th': 2, '32nd': 3 }
const ARTICULATIONS: Record<string, string> = { stacc: 'staccato', accent: 'accent', tenuto: 'tenuto' }
const DYNAMICS = new Set(['ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff', 'fp', 'sf', 'sfz'])
const CLEFS: Record<Clef, string> = {
  treble: '<sign>G</sign><line>2</line>',
  'treble-8': '<sign>G</sign><line>2</line><clef-octave-change>-1</clef-octave-change>',
  bass: '<sign>F</sign><line>4</line>',
  alto: '<sign>C</sign><line>3</line>',
  tenor: '<sign>C</sign><line>4</line>',
}

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const samePitch = (a: Pitch, b: Pitch) => a.step === b.step && a.alter === b.alter && a.octave === b.octave

function meter(time: string): Meter {
  const [, beats, beatType] = /^(\d{1,2})\/(1|2|4|8|16)$/.exec(time.trim()) ?? ['', '4', '4']
  return { beats: +beats, beatType: +beatType, length: (+beats * QUARTER * 4) / +beatType }
}

/** Reads one note or rest, e.g. "F#4 4. ( stacc mf". Null if it doesn't follow the format. */
function parseNote(token: string, bar: Meter): Note | null {
  const [music, ...lyrics] = token.trim().split(/\s+=/)
  const [name = '', size = '', ...marks] = music.split(/\s+/)
  const match = /^(1|2|4|8|16|32)(\.{0,2})(t?)$/.exec(size)
  if (!match && !(name === 'r' && size === 'bar')) return null
  const [, number, dots, triplet] = match ?? ['', '1', '', '']
  const plain = (QUARTER * 4) / +number
  const wholeBar = size === 'bar'

  const pitches: Pitch[] = []
  for (const p of name === 'r' ? [] : name.split('+')) {
    const found = /^([A-G])(##|bb|#|b)?(\d)$/.exec(p)
    if (!found) return null
    const sign = found[2] ?? ''
    pitches.push({ step: found[1], alter: sign.startsWith('#') ? sign.length : 0 - sign.length, octave: +found[3] })
  }

  return {
    pitches,
    type: TYPES[number],
    dots: dots.length,
    triplet: triplet === 't',
    length: wholeBar ? bar.length : (plain * (2 - 0.5 ** dots.length) * (triplet ? 2 : 3)) / 3,
    wholeBar,
    tie: marks.includes('~'),
    tied: [],
    slurStart: marks.includes('('),
    slurStop: marks.includes(')'),
    marks,
    dynamic: marks.find((m) => DYNAMICS.has(m)) ?? null,
    lyrics: lyrics.map((l) => l.trim()),
  }
}

/** Makes ties and slurs fit together: every one that starts also ends, and only equal notes are tied. */
function settle(notes: Note[]) {
  notes.forEach((n, i) => {
    const next = notes[i + 1]
    // And the other way round: a curve from one note to the same note right after it is a tie.
    if (n.slurStart && next?.slurStop && n.pitches.length && n.pitches.length === next.pitches.length && n.pitches.every((p, j) => samePitch(p, next.pitches[j]))) {
      n.slurStart = next.slurStop = false
      n.tie = true
    }
    if (n.tie && !(next && n.pitches.some((p) => next.pitches.some((q) => samePitch(p, q))))) {
      n.tie = false
      // A curve between two different notes is a slur, not a tie.
      if (next?.pitches.length && n.pitches.length && !n.slurStart) {
        n.slurStart = true
        next.slurStop = true
      }
    }
  })
  notes.forEach((n, i) => { n.tied = n.tie ? n.pitches.filter((p) => notes[i + 1].pitches.some((q) => samePitch(p, q))) : [] })
  let open: Note | null = null
  let last: Note | null = null // the last sounding note since the slur began
  for (const n of notes) {
    if (n.slurStop) {
      if (open) open = null
      else n.slurStop = false
    }
    if (n.slurStart) {
      if (open || !n.pitches.length) n.slurStart = false
      else {
        open = n
        last = null
        continue
      }
    }
    if (open && n.pitches.length) last = n
  }
  // The slur runs on past the end of the page: end it on the last note we have.
  if (open && last) last.slurStop = true
  else if (open) open.slurStart = false
}

/** Joins short notes with beams, one group per beat. 7/8 counts as 2 + 2 + 3. */
function beams(notes: Note[], bar: Meter): string[] {
  const eighths = bar.beatType >= 8
  const beat = ((QUARTER * 4) / bar.beatType) * (!eighths ? 1 : bar.beats % 3 === 0 ? 3 : 2)
  const lastBeat = Math.max(1, Math.floor(bar.length / beat)) - 1
  let at = 0
  const spots = notes.map((n) => {
    const level = n.pitches.length ? (BEAMS[n.type] ?? 0) : 0
    const spot = { level, beat: Math.min(lastBeat, Math.floor(at / beat)) }
    at += n.length
    return spot
  })
  return spots.map((s, i) => {
    const joins = (other: typeof s | undefined, level: number) => !!other && other.beat === s.beat && other.level >= level
    let out = ''
    for (let level = 1; level <= s.level; level++) {
      const before = joins(spots[i - 1], level)
      const after = joins(spots[i + 1], level)
      const lone = level > 1 && (joins(spots[i - 1], 1) ? 'backward hook' : joins(spots[i + 1], 1) && 'forward hook')
      const kind = before && after ? 'continue' : before ? 'end' : after ? 'begin' : lone
      if (kind) out += `<beam number="${level}">${kind}</beam>`
    }
    return out
  })
}

/** Marks where each triplet starts and ends, so the little 3 is printed once per group. */
function triplets(notes: Note[]): string[] {
  let sum = 0
  return notes.map((n) => {
    if (!n.triplet) {
      sum = 0
      return ''
    }
    const start = sum === 0
    sum += n.length
    const full = [QUARTER / 4, QUARTER / 2, QUARTER, QUARTER * 2, QUARTER * 4].includes(sum)
    if (full) sum = 0
    return start === full ? '' : `<tuplet type="${start ? 'start' : 'stop'}"/>`
  })
}

const SHARPS = 'FCGDAEB'
const inKey = (step: string, key: number) =>
  key > 0 && SHARPS.indexOf(step) < key ? 1 : key < 0 && SHARPS.indexOf(step) >= 7 + key ? -1 : 0
const ACCIDENTALS: Record<number, string> = { [-2]: 'flat-flat', [-1]: 'flat', 0: 'natural', 1: 'sharp', 2: 'double-sharp' }

/** Writes the syllables under a note. `inWord` remembers which verses are in the middle of a word. */
function writeLyrics(lyrics: string[], inWord: boolean[]) {
  return lyrics
    .map((lyric, verse) => {
      const [, text, end] = /^(.*?)\s*([-_]*)$/.exec(lyric)!
      if (!text) return ''
      const goesOn = end.includes('-')
      const syllabic = inWord[verse] ? (goesOn ? 'middle' : 'end') : goesOn ? 'begin' : 'single'
      inWord[verse] = goesOn
      return `<lyric number="${verse + 1}" placement="below"><syllabic>${syllabic}</syllabic><text>${escape(text)}</text>${end.includes('_') ? '<extend/>' : ''}</lyric>`
    })
    .join('')
}

function writeBar(notes: Note[], bar: Meter, key: number, tiedInto: Pitch[], inWord: boolean[]) {
  const shown = new Map<string, number>() // accidentals so far in this bar
  const beam = beams(notes, bar)
  const tuplet = triplets(notes)
  let out = ''
  let held = tiedInto
  notes.forEach((n, i) => {
    if (n.dynamic) out += `<direction placement="above"><direction-type><dynamics><${n.dynamic}/></dynamics></direction-type></direction>\n`
    const time = `<duration>${n.length}</duration>`
    const type =
      `<voice>1</voice>` +
      (n.wholeBar ? '' : `<type>${n.type}</type>${'<dot/>'.repeat(n.dots)}`)
    const triplet = n.triplet ? '<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>' : ''
    if (!n.pitches.length) {
      out += `<note><rest${n.wholeBar ? ' measure="yes"' : ''}/>${time}${type}${triplet}${tuplet[i] && `<notations>${tuplet[i]}</notations>`}</note>\n`
      held = []
      return
    }
    const next: Pitch[] = []
    n.pitches.forEach((p, chord) => {
      const stop = held.some((h) => samePitch(h, p))
      const start = n.tied.includes(p)
      if (start) next.push(p)
      const place = p.step + p.octave
      const usual = shown.get(place) ?? inKey(p.step, key)
      let accidental = ''
      if (!stop && p.alter !== usual) {
        accidental = `<accidental>${ACCIDENTALS[p.alter]}</accidental>`
        shown.set(place, p.alter)
      }
      let notations = (stop ? '<tied type="stop"/>' : '') + (start ? '<tied type="start"/>' : '')
      if (!chord) {
        notations += tuplet[i] + (n.slurStop ? '<slur type="stop" number="1"/>' : '') + (n.slurStart ? '<slur type="start" number="1"/>' : '')
        const marks = n.marks.flatMap((m) => (ARTICULATIONS[m] ? [`<${ARTICULATIONS[m]}/>`] : [])).join('')
        if (marks) notations += `<articulations>${marks}</articulations>`
        if (n.marks.includes('fermata')) notations += '<fermata/>'
      }
      out +=
        `<note>${chord ? '<chord/>' : ''}<pitch><step>${p.step}</step>${p.alter ? `<alter>${p.alter}</alter>` : ''}<octave>${p.octave}</octave></pitch>` +
        `${time}${stop ? '<tie type="stop"/>' : ''}${start ? '<tie type="start"/>' : ''}${type}${accidental}${triplet}${chord ? '' : beam[i]}` +
        `${notations ? `<notations>${notations}</notations>` : ''}${chord ? '' : writeLyrics(n.lyrics, inWord)}</note>\n`
    })
    held = next
  })
  return { out, held }
}

export function toMusicXml(reading: Reading): Result {
  const count = Math.max(0, ...reading.parts.map((p) => p.bars.length))
  if (!reading.readable || !count) throw new Error('Nothing to write')

  // Key and time for each bar, following any changes along the way.
  const at = (bar: number, kind: Sign['kind']) => reading.signs.find((s) => s.bar === bar && s.kind === kind)
  const clampKey = (n: number) => (Number.isInteger(n) && Math.abs(n) <= 7 ? n : 0)
  let key = clampKey(reading.key)
  let time = meter(reading.time)
  const layout = Array.from({ length: count }, (_, i) => {
    const newKey = at(i + 1, 'key')
    const newTime = at(i + 1, 'time')
    if (newKey) key = clampKey(+newKey.value)
    if (newTime) time = meter(newTime.value)
    return { key, time, changed: !i || !!newKey || !!newTime }
  })

  const gaps = reading.gaps ?? []
  const gapAt = (bar: number) => gaps.find((g) => g.bar === bar)
  const gapEnds = (bar: number) => gaps.some((g) => g.bar - 1 + g.bars === bar)
  const unclear = new Set<number>() // bars that are missing in a voice, or have something unreadable in them
  const parts = reading.parts.map((part) => {
    const bars = layout.map((l, i) => {
      const notes = (part.bars[i] ?? []).flatMap((token) => parseNote(token, l.time) ?? [])
      if (notes.length !== part.bars[i]?.length || !notes.length) unclear.add(i + 1)
      return notes.length ? notes : [parseNote('r bar', l.time)!]
    })
    // Nothing is tied or slurred across a gap.
    const edges = [0, ...gaps.flatMap((g) => [g.bar - 1, g.bar - 1 + g.bars]), count]
    edges.slice(1).forEach((end, i) => settle(bars.slice(edges[i], end).flat()))
    // Notes under a treble clef with a small 8 are read as written, but sound an octave lower.
    if (part.clef === 'treble-8') for (const n of bars.flat()) for (const p of n.pitches) p.octave -= 1
    return { ...part, bars }
  })

  const lengthOf = (notes: Note[]) => notes.reduce((sum, n) => sum + n.length, 0)
  const isRest = (notes: Note[]) => notes.length === 1 && notes[0].wholeBar
  // A short first bar is a pickup when every voice that sings in it agrees on its length.
  const first = parts.map((p) => p.bars[0]).filter((b) => !isRest(b)).map(lengthOf)
  const pickup = count > 1 && first.length > 0 && first[0] < layout[0].time.length && first.every((l) => l === first[0])
  if (pickup) for (const p of parts) if (isRest(p.bars[0])) p.bars[0][0].length = first[0]
  const check = layout.flatMap((l, i) =>
    unclear.has(i + 1) || (!(pickup && !i) && parts.some((p) => Math.abs(lengthOf(p.bars[i]) - l.time.length) > 0.01)) ? [pickup ? i : i + 1] : [],
  )

  const ending = (bar: number) => at(bar, 'ending')?.value.replace(/[^\d,]/g, '')
  let xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="3.1">
<work><work-title>${escape(reading.title || 'Ohne Titel')}</work-title></work>
<identification><encoding><software>note-taker</software></encoding></identification>
<part-list>
${parts.map((p, i) => `<score-part id="P${i + 1}"><part-name>${escape(p.name || `Stimme ${i + 1}`)}</part-name></score-part>`).join('\n')}
</part-list>
`
  parts.forEach((part, index) => {
    xml += `<part id="P${index + 1}">\n`
    let held: Pitch[] = []
    const inWord: boolean[] = []
    part.bars.forEach((notes, i) => {
      const bar = i + 1
      const l = layout[i]
      xml += `<measure number="${pickup ? i : bar}"${pickup && !i ? ' implicit="yes"' : ''}>\n`
      // A gap gets a line of its own.
      if (i && (gapAt(bar) || gapEnds(bar - 1))) xml += '<print new-system="yes"/>\n'
      if (gapAt(bar)) inWord.length = 0
      const end = ending(bar)
      if (at(bar, 'repeat-start') || (end && end !== ending(bar - 1))) {
        xml += `<barline location="left">${at(bar, 'repeat-start') ? '<bar-style>heavy-light</bar-style>' : ''}`
        if (end && end !== ending(bar - 1)) xml += `<ending number="${end}" type="start"/>`
        xml += `${at(bar, 'repeat-start') ? '<repeat direction="forward"/>' : ''}</barline>\n`
      }
      if (l.changed) {
        xml +=
          `<attributes>${i ? '' : `<divisions>${QUARTER}</divisions>`}<key><fifths>${l.key}</fifths></key>` +
          `<time><beats>${l.time.beats}</beats><beat-type>${l.time.beatType}</beat-type></time>${i ? '' : `<clef>${CLEFS[part.clef]}</clef>`}</attributes>\n`
      }
      const tempo = i ? Number(at(bar, 'tempo')?.value) : reading.tempo
      if (!index && tempo > 0) {
        xml +=
          `<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${tempo}</per-minute></metronome></direction-type>` +
          `<sound tempo="${tempo}"/></direction>\n`
      }
      // Programs differ in what they show, and some show one voice at a time: a mark at the top, and words in every voice.
      const say = (what: string) => (xml += `<direction placement="above"><direction-type>${what}</direction-type></direction>\n`)
      if (!index && gapAt(bar)) say(`<rehearsal enclosure="square" font-weight="bold">${escape(gapAt(bar)!.text)}</rehearsal>`)
      if (gapAt(bar - 1)) say(`<words font-weight="bold">${escape(gapAt(bar - 1)!.text)}</words>`)
      const written = writeBar(notes, l.time, l.key, held, inWord)
      held = written.held
      xml += written.out
      const last = bar === count
      const back = at(bar, 'repeat-end')
      const closes = end && end !== ending(bar + 1)
      const edge = !!gapAt(bar + 1) || gapEnds(bar) // a double line on both sides of a gap
      if (back || closes || last || edge) {
        xml += `<barline location="right">${back || last ? '<bar-style>light-heavy</bar-style>' : edge ? '<bar-style>light-light</bar-style>' : ''}`
        if (closes) xml += `<ending number="${end}" type="stop"/>`
        xml += `${back ? '<repeat direction="backward"/>' : ''}</barline>\n`
      }
      xml += '</measure>\n'
    })
    xml += '</part>\n'
  })
  return { xml: `${xml}</score-partwise>\n`, check, gaps: gaps.map((g) => (pickup ? g.bar - 1 : g.bar)) }
}
