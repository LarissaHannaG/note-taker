# Build notes

Jot things down the moment they happen; the Sunday log writes itself from this.
One line each is enough.

## Where the AI went wrong (and how I steered it)
- Result screen: the AI put a gramophone drawing next to the notation. Larissa took it out so the notation fills the space and is easier to check.
- Note character: the AI's darker version (dark blue) wasn't it either, so it went back to peony, then became poppy orange with the last palette.

## Lessons
-

## Time log
-

## Demo
- [ ] Recorded a 5–10 second clip of the core flow
- Setup (25 Dec): web app on the home screen, like bookmarked and gut-feeling.
- Design round 1: Note People, Five Lines, Sheet Eater. Larissa picked Note People.
- Drawings: made with her own flat-drawings skill (camera, metronome, gramophone, music stand).
- Colours: three palettes for the drawings. The AI's first one and Peony/Cherry were dropped; Sky, Captain, Navy, Rose, Poppy, Sunshine stayed.
- Design locked in on 25 Dec. Next: test note reading on a real photo before building the screens.
- Reading test (25 Dec) on a phone photo of "Don't worry" (8 bars, bass clef): Claude Opus 5.6 and Sonnet 5.6, full photo and cropped, twice each. All 8 readings matched the answer key on all 34 notes and 9 rests. The key was Claude's own close reading; Larissa asked to check it against the original Guitar Pro export (Bass part), and it matched completely. Slurs, staccato dots and mf not tested yet. homr (open source) not installed or tested.
- Second reading test (25 Dec), a printed choir page ("Music", 12 bars, four voices, 164 notes and 43 rests) against Larissa's own MusicXML: Opus 5.6 got 3 of 4 readings fully right, the fourth had 1 wrong bar of 48. Sonnet 5.6 had 1 to 3 wrong bars in all 4 readings. Rhythm was always right; every mistake was a pitch near the right edge, where the page curves. So Opus is the better pick, although the first test pointed to Sonnet. Lyrics, chord names, slurs and dynamics not tested.
- Decision (25 Dec): Larissa picked Sonnet 5.6 for the price, several voices, and a passcode.
- Reading part built (25 Dec): `supabase/functions/read` (photo to notes, with passcode), `src/lib/straighten.ts` (flat page), `src/lib/musicxml.ts` (notes to MusicXML). The function isn't online yet.
- Third reading test: photo to finished MusicXML, compared with Larissa's files. Early versions always got the "Music" tenor in bar 4 wrong (E instead of C) and sometimes added a tie or slur. Straightening alone didn't fix it, more thinking doubled the price without helping. Straightening plus enlarging the page to 2000 px did: 3 of 3 "Music" and 3 of 3 "Don't worry" readings had every note, rest, tie, slur, staccato dot and dynamic right. About $0.08 to $0.10 and 25 to 45 seconds each. Only two pages, corners set by hand, run through Claude Code, not yet through the real function.
- Larissa's own "Music" file starts the soprano slur one note later than the printed page; Guitar Pro also leaves the dynamics empty, so those were checked against the photo.
- Tenor (small 8 under the clef): our file stores the real, lower octave. The Guitar Pro export stores it an octave higher with a plain treble clef.
- Change of plan (25 Dec): Larissa made it a web app for laptops first, phone second. Screens redrawn in `design/directions.html` (words left, big panel right, photo and notation side by side on the result). The phone-first version is in `design/archive/directions-round-4-phone-first.html`. Larissa locked it in the same day, with a passcode screen (gramophone drawing) and a "New sheet" button added.
- App screens built (25 Dec): passcode, add, straighten, reading, result, and two "no luck" screens, for laptop and phone. OpenSheetMusicDisplay (BSD licence) draws the notation and only loads on the result screen. Tried in the browser at 1280 × 800 and 375 × 700. The reading itself is still played back from saved files until the Supabase function is online.
- Found while trying it: the corners started inside the page and cut off the clefs if nobody moved them. They now start at the edge of the photo.
- Larissa checked the two MusicXML files (25 Dec): the music is perfect, but the lyrics were missing. The AI had put lyrics on the "not in v1" list; now they're in.
- Lyrics test: four readings of "Music", 118 of 119 syllables on the same note as in Larissa's file and spelled the same. In the one difference (alto, bar 6) the reading follows the printed page. Notes still all right, about $0.11 per page and 50 seconds. Several verses are built in but only tried with made-up text.
- Several pages are in v1 now (Larissa's idea, 25 Dec). Each page is read on its own, up to four at a time, and `src/lib/join.ts` puts them together: bars counted straight through, key and time carried over, slurs across the page turn, voices matched by name and place.
- Test with pages 1–3 of "Music" (bars 1–27: key change, five time signatures, soprano splitting in two): in all four joined scores every note was right against the printed page. In four places the reading was right and Larissa's own file wasn't: soprano 1 bar 26, alto bar 25, tenor bar 24, bass bar 17.
- Two mistakes the test caught: a page's tenor came out an octave too low once, and slurs over the page turn merged into one long one. Fixed with clearer instructions plus a check in `join.ts`. Still seen in one of two readings: one syllable a note early (bass, bar 14).
- Cost: $0.11–0.13 per page and 46–69 seconds, more than the first estimate because these pages are fuller and have lyrics.
- The function goes into the gut-feeling Supabase project (both free projects are taken, 25 Dec). So it's now called `note-taker-read`, with its own secret `NOTE_TAKER_PASSCODE`; `ANTHROPIC_API_KEY` is shared with gut-feeling. If that project is paused or deleted, note-taker stops reading too.
- First real run through Supabase (25 Dec): pages 1–3 of "Music" in 53 seconds, all bars and voices there. Pages 2 and 3 matched the checked result exactly; page 1 had two misread spots (tenor bar 4, last bass note in bar 12).
- Why: the corners on page 1 were set roughly, so the staves still sloped by a few degrees. Read again on the side: tenor bar 4 wrong in 4 of 4 with rough corners, everything right in 2 of 2 with exact ones. Idea: let the app level the staves by itself after the corners are set.
- Automatic levelling (25 Dec, `src/lib/level.ts`): after straightening, the app measures how the staff lines slope across the page and bends them level, about 0.2 seconds per page. If it doesn't find enough clear lines, it leaves the page alone.
- Test: page 1 with rough corners had tenor bar 4 wrong in 4 of 4 readings before; levelled, all notes were right in 5 of 5 (3 with rough corners, 2 with corners not touched at all). Pages 2, 3 and "Don't worry" stayed right. A slur ended one note early at the page turn is now corrected when joining. Not yet read through Supabase with the levelling.
- Lyrics showed above the notes in Guitar Pro 8 (fine in MuseScore). Guitar Pro has its own display setting for it (Stylesheet, Texts & Styles, lyrics placement), which a MusicXML file may not be able to change. Guitar Pro ignores the mark `placement="below"` in the file; changing the setting in Guitar Pro worked (Larissa, 25 Dec).
- Ready for GitHub Pages (25 Dec): icon with the orange note, home screen setup, workflow like gut-feeling's, address of the function in `.env.production`. Commits here use the private GitHub address, not the work email. Published at https://larissahannag.github.io/note-taker/.
- First real try with a 7-page piece failed ("That didn't work"). Supabase's log: one page was cut off after exactly 150 seconds (error 546), the time limit of the free plan. The other six pages were read. Full choir pages take about two minutes in one go.
- Pages are now cut between their rows (`src/lib/rows.ts`) and each row is read by itself. A row is found by the long line that joins its staves on the left, and cut in the widest white band. If that isn't clear, the page stays in one piece.
- Rows are enlarged to the biggest size Claude sees without shrinking (2560 pixels). That made reading faster and small chords much more reliable.
- A failed row is tried again by itself. What has been read is kept, so "Try again" only reads what's missing.
- Every failure has its own message (`src/lib/problems.ts`): offline, connection lost, too slow, busy, credit used up, API key, declined, too many notes, photo unusable, other (with the error number).
- A staff shared by two voices ("Soprano Alto", or a soprano staff with chords that is split elsewhere) is given to both voices when joining.
- Checked on "Music" (known to be right): 1 to 2 of 112 bars wrong when read row by row. "Ist da jemand" has no correct file to compare with; two readings of the same row can still differ in a note or two.
- 26 Dec: Larissa found the error message good but the way on from there too thin. Now, when only some pages were read, you can photograph the missing ones again (also in two halves) or download the rest. Planned and mocked up before building; she asked for an explanation next to "add other half", which wasn't clear by itself.
- A missing part became one empty bar with a line of text at the top. Larissa didn't see it in the finished file. Now it's four empty bars between double bar lines, with "Seite 2 fehlt hier" in a box and in every voice, and the app names the bar (`src/lib/gaps.ts`). Ties, slurs and words end before it. The bar numbers after it don't match the paper. Checked with 12 combinations of missing pages and rows; without gaps, the files are the same as before apart from the voice names.
- All texts are German now, also the voice names in the file (Sopran, Alt). Claude still reads with English names, so the Supabase function didn't change.
- A tied chord whose next chord lacks one of its notes left a loose tie in the file. Fixed.
