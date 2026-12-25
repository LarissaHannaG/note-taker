"""Draws the note-taker set: python3 design/drawings/make-drawings.py
Same size, circle, horizon and floor height in every picture; only the subject and colour jobs change."""
import pathlib
W, H = 900, 1200
# Palette: design/references/palette-peony-cherry.png. Cream is that picture's background, used for paper.
PEONY, CHERRY, SKY, THUNDER, LINEN, LEMON, OLIVE = "#E5A3AD", "#8E2A21", "#9AA7C0", "#434F70", "#E5E0D1", "#EACE94", "#83854E"
CREAM = "#FAF7EF"
D_CHERRY, D_LEMON, D_OLIVE = "#6F1E17", "#D3B06C", "#686A3B"  # darker sides
SHADOW = {LEMON: "#D6B878", OLIVE: "#6C6E3E", SKY: "#8390AC"}


def rect(x, y, w, h, c, r=0, e=""): return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{c}" {e}/>'
def circle(x, y, r, c): return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{c}"/>'
def oval(x, y, rx, ry, c, turn=0): return f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{c}" transform="rotate({turn} {x} {y})"/>'
def path(d, c): return f'<path d="{d}" fill="{c}"/>'
def line(d, c, w): return f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'
def group(b, x=0, y=0, turn=0, scale=1, e=""): return f'<g transform="translate({x} {y}) rotate({turn}) scale({scale})" {e}>{b}</g>'


def note(c, flag=True):
    """A plain eighth note, about 130 high."""
    return oval(0, 0, 28, 20, c, -18) + line("M23-6V-100" + ("q4 26 32 36" if flag else ""), c, 11)


def buddy(c, sad=False):
    """The little note that appears in every picture. 0,0 is where it stands."""
    s = line("M56-62V-218q6 40 48 52", c, 24) + oval(0, -52, 72, 52, c, -16)
    if sad:
        return s + circle(-24, -58, 7, THUNDER) + circle(20, -66, 7, THUNDER) + line("M-14-30q12-14 26-4", THUNDER, 7)
    return s + line("M-38-56q11-15 23-2M10-66q11-15 23-2", THUNDER, 7) + line("M-14-38q14 14 28-3", THUNDER, 7)


def staff(x, y, w, heads):
    s = "".join(line(f"M{x} {y+i*13}h{w}", THUNDER, 3.5) for i in range(5))
    for hx, p in heads:
        cy = y + 52 - p * 6.5
        s += oval(x + hx, cy, 11, 8, THUNDER, -18) + line(f"M{x+hx+9} {cy-2}v-40", THUNDER, 4.5)
    return s


def scene(name, title, ground, big, floor, body, friend, sad=False, wide=False):
    """wide=True gives a 1600 x 900 version of the same picture, for short panels."""
    s = rect(-350, 0, 1600, H, ground) + circle(450, 570, 335, big)
    s += path("M-350 862Q-170 896 0 880Q220 842 450 872T900 860Q1080 850 1250 872V1200H-350Z", floor)
    s += oval(385, 962, 260, 22, SHADOW[floor]) + oval(735, 988, 92, 15, SHADOW[floor])
    s += body + group(buddy(friend, sad), 730, 988)
    w, h = (1600, 900) if wide else (W, H)
    if wide:
        s = group(s, 350, -175)
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" role="img"><title>{title}</title>{s}</svg>'
    (pathlib.Path(__file__).parent / f"{name}.svg").write_text(svg)


# 1. Instant camera with a sheet of music coming out
photo = rect(-130, -215, 260, 260, CREAM, 14) + staff(-100, -165, 200, [(40, 1), (85, 3), (130, 5), (172, 4)]) + staff(-100, -70, 200, [(40, 4), (85, 2), (130, 3), (172, 1)])
camera = (group(photo, 0, -300, -6) + rect(-172, -326, 78, 60, THUNDER, 18) + rect(-215, -300, 430, 300, CHERRY, 52)
          + path("M-215-74H215V-52a52 52 0 0 1-52 52H-163a52 52 0 0 1-52-52Z", D_CHERRY)
          + circle(0, -142, 108, CREAM) + circle(0, -142, 82, THUNDER) + circle(0, -142, 44, SKY) + circle(-18, -160, 13, CREAM)
          + rect(116, -262, 66, 44, LEMON, 14) + circle(-150, -240, 16, LEMON))
scene("camera", "An instant camera printing a sheet of music", LEMON, SKY, OLIVE, group(camera, 385, 962, 0, 1.04), PEONY)

# 2. Metronome in mid-swing. The pendulum is its own group (class "pendulum") so the app can swing it.
ticks = "".join(line(f"M-14 {y}h28", THUNDER, 6) for y in range(-420, -150, 38))
pendulum = line("M0 0V-400", THUNDER, 13) + path("M-42-306H42L30-236H-30Z", CHERRY)
metronome = (rect(-140, -14, 50, 28, THUNDER, 10) + rect(90, -14, 50, 28, THUNDER, 10)
             + path("M-84-478Q-78-510-46-510H46Q78-510 84-478L172-30Q176 0 146 0H-146Q-176 0-172-30Z", OLIVE)
             + path("M-46-452Q-44-468-30-468H30Q44-468 46-452L100-140H-100Z", CREAM) + ticks
             + path("M-150-140H150L172-30Q176 0 146 0H-146Q-176 0-172-30Z", D_OLIVE)
             + group(f'<g class="pendulum">{pendulum}</g>', 0, -128, 17) + circle(0, -128, 20, THUNDER) + rect(-50, -76, 100, 32, LEMON, 16))
scene("metronome", "A metronome keeping time", SKY, LINEN, LEMON, group(metronome, 385, 958, 0, 1.08), PEONY)

# 3. Gramophone playing the finished music
horn = (path("M0-20C-110-32-186-84-240-184V184C-186 84-110 32 0 20Z", LEMON) + oval(-240, 0, 66, 186, D_LEMON) + oval(-246, 0, 40, 130, CHERRY))
gram = (line("M150-318C236-290 226-200 150-160", D_LEMON, 38) + rect(-190, -150, 380, 134, CHERRY, 26) + rect(-216, -36, 432, 36, THUNDER, 16)
        + oval(0, -152, 168, 26, THUNDER) + oval(0, -154, 54, 9, PEONY) + line("M-190-88h-46v-42", THUNDER, 14) + circle(-236, -136, 17, LEMON)
        + rect(-60, -108, 120, 44, CREAM, 22) + group(horn, 152, -322, 26))
for name, wide in (("gramophone", False), ("gramophone-wide", True)):
    scene(name, "A gramophone playing", PEONY, LINEN, OLIVE,
      group(gram, 385, 962, 0, 1.02) + group(note(THUNDER), 215, 340, -10, 1.0) + group(note(THUNDER, False), 520, 340, 12, .8), SKY, wide=wide)

# 4. Music stand with the sheet slipping off, for when a photo can't be read
sheet = rect(-125, -165, 250, 320, CREAM, 12) + staff(-95, -115, 190, [(40, 1), (90, 4), (140, 2)]) + staff(-95, -5, 190, [(40, 5), (90, 3), (140, 4)])
stand = (line("M0-300V-90L-125 -6M0-90L125-6M0-90V-20", THUNDER, 20)
         + group(rect(-205, -270, 410, 290, THUNDER, 26) + rect(-225, 0, 450, 38, CHERRY, 19), 0, -290, -4) + group(sheet, 62, -392, 15))
scene("stand", "A music stand with a sheet slipping off", LINEN, LEMON, SKY, group(stand, 385, 962, 0, 1.08), PEONY, sad=True)
