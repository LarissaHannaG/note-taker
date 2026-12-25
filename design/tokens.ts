/**
 * Design tokens: the ONLY place this build's look is defined.
 *
 * The slots stay the same every week; the values change completely.
 * This week: "Note People", described in design/DIRECTION.md.
 * Components read from here (web: via CSS variables, iPhone: via `theme`).
 * Never hardcode colours, sizes, radii or fonts anywhere else.
 */
export const tokens = {
  color: {
    bg: "#FFFFFF",        // White: every screen
    surface: "#EDEDED",   // Mist: step label, second button, panel behind the photo
    ink: "#111111",       // headlines, notation, crop frame
    muted: "#555555",     // the line of help under the headline
    line: "#EDEDED",      // frame around the notation
    accent: "#111111",    // the one black button
    accentInk: "#FFFFFF", // text on the black button
    danger: "#111111",    // no extra colour: errors are ink text
  },

  // Only for the drawings (already baked into design/drawings/*.svg), never for buttons or text.
  drawing: {
    sky: "#C3D7EA",
    captain: "#4173B0",
    navy: "#2B4C6D",
    rose: "#EABCB5",
    poppy: "#EB8861",
    sunshine: "#EDCE7A",
    paper: "#F2F1EC",
  },

  font: {
    display: { family: "Instrument Sans", weight: "600", tracking: "-0.045em" },
    body: { family: "Instrument Sans", weight: "400" },
    bodyStrong: { family: "Instrument Sans", weight: "600" },
    googleFontsUrl: "https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;600&display=swap",
  },

  // size / lineHeight in px
  type: {
    caption: { size: 15, lineHeight: 20 }, // step label
    body: { size: 17, lineHeight: 24 },    // help line
    lead: { size: 18, lineHeight: 24 },    // buttons
    title: { size: 32, lineHeight: 34 },
    display: { size: 45, lineHeight: 45 }, // the headline on a phone, and on the laptop result screen
    hero: { size: 80, lineHeight: 76 },    // the headline on a laptop
  },

  space: { xs: 4, sm: 10, md: 20, lg: 24, xl: 32, xxl: 64 },

  radius: { sm: 10, md: 18, lg: 28, pill: 999 }, // md: buttons, lg: the big panel

  // px
  size: {
    side: 408,   // laptop: the column with the words and buttons, and the photo on the result screen
    wide: 900,   // from this width on, the laptop layout
    tap: 48,     // smallest tap target
    button: 60,
    buttonWide: 160, // laptop: narrowest a button gets
    corner: 20,  // visible crop corner (its tap area is size.tap)
  },

  // No shadows this week.
  shadow: {
    none: { y: 0, blur: 0, opacity: 0 },
    soft: { y: 0, blur: 0, opacity: 0 },
    lifted: { y: 0, blur: 0, opacity: 0 },
  },

  motion: {
    fast: 120, // ms
    base: 220,
    slow: 400,
    swing: 1100, // one swing of the metronome
    easing: "cubic-bezier(0.2, 0.8, 0.2, 1)", // web only
  },
} as const;

export type Tokens = typeof tokens;
