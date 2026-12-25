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
- **Instrument Sans 600**, letter-spacing -0.045em, for headlines. Short sentences with a full stop ("Snap your sheet.").
- **Instrument Sans 400 / 600** for everything else.

## The bold choice
The little Poppy orange note with a face: it smiles while things go well and looks sad when a photo can't be read.

## Layout
**Laptop first** (from 900 px wide): the page fills the window, 32 px margin. On the left a 408 px column with step label, headline (80 px) and help line at the top, buttons at the bottom. On the right one big panel over the full height.

**Result on a laptop:** headline (45 px) and buttons in a row at the top. Below, the photo on the left (408 px) and the notation on the right, each scrolling on its own.

**Phone:** everything stacked: label, headline (45 px), help line, panel, buttons across the full width.

## Rules
1. One thing to do per screen: one black button, at most one grey button next to it. The only extra is the small "New sheet" at the top right of the phone's result screen.
2. Colour lives only in the drawings. Buttons, labels and notation stay black, white and grey. No shadows.
3. The result screen has no drawing: the space belongs to the notation, on a laptop with the photo next to it.

## Screens
| Step | Headline | Help line | In the big panel | Buttons |
|---|---|---|---|---|
| Hello (once per device) | Passcode, please. | You only need it once on this device. | `drawings/gramophone.svg` | passcode field, Continue |
| 1 of 4, laptop | Add your sheet. | Upload a sharp photo of each page, taken straight from above. | `drawings/camera.svg` | Upload photos |
| 1 of 4, phone | Snap your sheet. | Lay it flat and fill the frame. One photo per page. | `drawings/camera.svg` | Take photo, Upload |
| 2 of 4 | Straighten it. | Drag the corners to the page. (several pages: "Page 2 of 3." first) | the photo with four corners to drag | Looks good, Add page |
| 3 of 4 | Reading it. | This can take a minute. (several pages: how many are done) | `drawings/metronome.svg`, the pendulum swings (still with reduced motion) | Cancel |
| 4 of 4, laptop | Here you go. | Compare it with your photo. | photo and notation side by side | New sheet, Download |
| 4 of 4, phone | Here you go. | Compare it with your photo. | the notation; Photo switches to the photo | Download, Photo, small New sheet at the top |
| No luck | Can't read it. | Try again with more light, straight from above. | `drawings/stand.svg` | New photo (phone: also Upload) |
| Something broke | That didn't work. | what went wrong | `drawings/stand.svg` | Try again |

**Several pages:** the Straighten screen gets a row of small numbered pages above the buttons (on a phone above the photo), with arrows to go through them. Below it, Move earlier changes the order and Remove takes the page out. With a single photo there's only Remove photo, which goes back to the first step. The result stacks the photos. If one page can't be read, the screen names it and offers New photo and Leave it out. If the voices change on a page, the help line says so: "The voices change on page 3: check who sings what."

On a phone the notation uses short voice names (S1, S2, A, T, B).

If bars don't add up, the result's help line names them: "Look closely at bars 2 and 4: something doesn't add up." A wrong passcode replaces the help line with "That passcode isn't right." The notation is drawn from the MusicXML file.

The drawings have extra scenery left and right: show them with `viewBox="-350 0 1600 1200"` and `preserveAspectRatio="xMidYMid slice"` so they fill any panel. All come from `drawings/make-drawings.py`; `gramophone-wide.svg` isn't used.
