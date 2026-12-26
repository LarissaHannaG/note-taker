# Direction: Note People

**Idea:** A plain white page with one tight black headline and one thing to do per step. The colour comes from flat music drawings, and a little orange note keeps you company in each of them.

See `design/directions.html` for the screens (laptop first, phones below). Earlier rounds are in `design/archive/`.

## Palette

### The app
| Name | Hex | Use |
|---|---|---|
| White | `#FFFFFF` | every screen's background |
| Mist | `#EDEDED` | step label, second button, the panel behind the photo, the frame around the notation |
| Ink | `#111111` | headlines, main button, notation, crop frame |
| Grey | `#555555` | the one line of help under the headline |

### The drawings only
| Name | Hex |
|---|---|
| Sky | `#C3D7EA` |
| Captain | `#4173B0` |
| Navy | `#2B4C6D` |
| Rose | `#EABCB5` |
| Poppy | `#EB8861` |
| Sunshine | `#EDCE7A` |

Plus the off-white `#F2F1EC` for paper and a few darker tones for shadows and sides.

## Fonts
- **Instrument Sans 600**, letter-spacing -0.045em, for headlines. Short sentences with a full stop ("Rück es gerade.").
- **Instrument Sans 400 / 600** for everything else.

## The bold choice
The little Poppy orange note with a face: it smiles while things go well and looks sad when a photo can't be read.

## Layout
**Laptop first** (from 900 px wide): the page fills the window, 32 px margin. On the left a 408 px column with step label, headline (80 px) and help line at the top, buttons at the bottom. On the right one big panel over the full height.

**Result on a laptop:** headline (45 px) and buttons in a row at the top. Below, the photo on the left (408 px) and the notation on the right, each scrolling on its own.

**Phone:** everything stacked: label, headline (45 px), help line, panel, buttons across the full width.

## Rules
1. One thing to do per screen: one black button, at most one grey button next to it. The only extras are the small "Neue Noten" at the top right of the phone's result screen, and the grey button where a page is missing.
2. Colour lives only in the drawings. Buttons, labels and notation stay black, white and grey. No shadows.
3. The result screen has no drawing: the space belongs to the notation, on a laptop with the photo next to it.

## Screens
All texts are German, with "du" (Larissa, 26 Dec: the target users mainly speak German).

| Step | Headline | Help line | In the big panel | Buttons |
|---|---|---|---|---|
| Hallo (once per device) | Passwort, bitte. | Du brauchst es nur einmal auf diesem Gerät. | `drawings/gramophone.svg` | password field, Weiter |
| 1 von 4, laptop | Lad deine Noten hoch. | Ein scharfes Foto pro Seite, gerade von oben aufgenommen. | `drawings/camera.svg` | Fotos hochladen |
| 1 von 4, phone | Fotografier deine Noten. | Leg das Blatt flach hin und füll das Bild aus. Ein Foto pro Seite. | `drawings/camera.svg` | Foto machen, Hochladen |
| 2 von 4 | Rück es gerade. | Zieh die Punkte auf die Ecken der Seite. (several pages: "Seite 2 von 3." first) | the photo with four corners to drag | Passt so, Seite hinzufügen |
| 3 von 4 | Wird gelesen. | Das kann eine Minute dauern. (several pages: how many are done) | `drawings/metronome.svg`, the pendulum swings (still with reduced motion) | Abbrechen |
| 3 von 4, not everything read | Fast geschafft. | what went wrong, what is kept | `drawings/stand.svg` | Seite 2 nochmal, Trotzdem herunterladen |
| Fehlende Seite (1 von 2) | Seite 2 nochmal. | Mach ein schärferes Foto, gerade von oben. Wenn dieses gut aussieht, behalt es. | the photo that failed | Neues Foto, Foto behalten |
| Fehlende Seite, new photo | Rück es gerade. | as above; above the buttons a small line explains the two halves | the photo with four corners | Passt so, Zweite Hälfte |
| 4 von 4, laptop | Bitte schön. | Vergleich es mit deinem Foto. | photo and notation side by side | Neue Noten, Herunterladen |
| 4 von 4, phone | Bitte schön. | Vergleich es mit deinem Foto. | the notation; Foto switches to the photo | Herunterladen, Foto, small Neue Noten at the top |
| Schade, no music on the photos | Nicht lesbar. | Versuch es nochmal mit mehr Licht, gerade von oben. | `drawings/stand.svg` | Neues Foto (phone: also Hochladen) |
| Schade, nothing read | Das hat nicht geklappt. | what went wrong | `drawings/stand.svg` | depends on the problem, see `src/lib/problems.ts` |

Two buttons with long words sit below each other.

**Several pages:** the Straighten screen gets a row of small numbered pages above the buttons (on a phone above the photo), with arrows to go through them. Below it, Nach vorne changes the order and Entfernen takes the page out. With a single photo there's only Foto entfernen, which goes back to the first step. The result stacks the photos. If the voices change on a page, the help line says so.

**Missing pages:** they're photographed again one after the other, and only what's missing is read. Without them, the notes get a line of four empty bars between double bar lines, with "Seite 2 fehlt hier" in a box at the top and above every voice. In the photo column of the result, a white tile stands in the place of the photo, with a grey button "Seite 2 ergänzen".

On a phone the notation uses short voice names (S1, S2, A, T, B).

If bars don't add up, the result's help line names them: "Schau dir die Takte 2 und 4 genauer an: Da geht etwas nicht auf." A wrong passcode replaces the help line with "Das Passwort stimmt nicht." The notation is drawn from the MusicXML file.

The drawings have extra scenery left and right: show them with `viewBox="-350 0 1600 1200"` and `preserveAspectRatio="xMidYMid slice"` so they fill any panel. All come from `drawings/make-drawings.py`; `gramophone-wide.svg` isn't used.
