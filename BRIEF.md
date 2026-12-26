# Week 06 brief: note-taker

Week of 21–27 December 2026.

## The build
- **What is it, in one sentence?** Take or upload photos of a music sheet, one per page, and get them back as one MusicXML file to download.
- **Who is it for, and what's the one moment it should nail?** (Claude's suggestion, not confirmed yet) Me. Seeing my photo turn into clean, correct notation.
- **The core flow** (the only thing v1 must do, start to finish):
  1. Upload a photo of a music sheet (or take one on a phone)
  2. Crop and straighten it
  3. Watch it being read
  4. Check the result: clean notation next to the photo
  5. Download the MusicXML file
  - If some pages can't be read: photograph them again, or download the rest with the gaps marked (added by Larissa on 26 Dec)
- **What v1 can read:** printed music with one or several pages, and one or several voices (tested with a choir page of four). Each voice becomes its own part in the file. Notes, rests, ties, slurs, staccato dots, dynamics and lyrics.
- **Explicitly not in v1:** (park ideas here so they don't sneak in)
  - Chord names
  - Handwritten music
  - Editing notes in the app
  - Playback
  - Accounts or a saved library

## The look
- **Mood:** very minimal, with very clear steps
- **References:**
  - `design/references/palette-navy-poppy.png`: the colours of the drawings (Sky, Captain, Navy, Rose, Poppy, Sunshine). `palette-peony-cherry.png` was tried first and dropped.
  - `design/references/sports-clubs.png`: a kids' sports club site. White page, big tight black headlines, light grey cards, flat pastel panels, simple flat shapes with little line faces, black button.
- **The one bold choice** that makes it feel unlike last week's build: a little orange note with a face that stands in every drawing (see `design/DIRECTION.md`)
- **Anything to avoid:** busy layouts, more than one thing to do per step

## Practical
- **Platform:** web app, laptop first. It also works on a phone, where it can still be added to the home screen. (Changed by Larissa on 25 Dec; it started as a phone app.)
- **Timebox:** 6–8 hours (Claude's suggestion, not confirmed yet)
- **Data:** nothing is stored. The photo is only sent off to be read.
- **Reading the notes:** Claude Sonnet 5.6 reads each page as one straightened image, and the app joins the pages, through a small Supabase function that keeps the API key. Picked after two tests (see `NOTES.md`): nearly as accurate as Opus 5.6 at about half the price. Switching to Opus is one line.
- **Language:** all texts in the app are German, because the target users mainly speak German (Larissa, 26 Dec).
- **Passcode:** entered once per device, so nobody else can use Larissa's API credit.
