// note-taker: reads a photo of a music sheet. Runs as the Edge Function "note-taker-read"
// in the Supabase project of gut-feeling, because the free plan only has room for two projects.
// Gets the straightened photo, asks Claude to transcribe it, and sends the notes back. Nothing is stored.
// The app turns the notes into MusicXML (src/lib/musicxml.ts).
//
// Needs two secrets (Supabase → Edge Functions → Secrets). Never put them in the app:
//   ANTHROPIC_API_KEY    the key from the Anthropic Console, shared with gut-feeling
//   NOTE_TAKER_PASSCODE  the passcode typed in once per device, at least 8 characters
// Turn "Verify JWT" off for this function: there are no accounts, the passcode protects it.

import Anthropic from "npm:@anthropic-ai/sdk@1.23.0";

const MODEL = "claude-sonnet-5-6"; // "claude-opus-5-6" reads slightly better, at about twice the price
const LIMIT = 145_000; // Supabase ends the function 150 seconds after it started, for every photo it is reading
const STARTED = Date.now();
const MAX_PHOTO = 7_000_000; // base64 characters, about 5 MB
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-passcode",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

/** `reason` is what the app explains (src/lib/problems.ts); `error` is for reading the logs or testing by hand. */
const refuse = (reason: string, error: string, status: number) => reply({ reason, error }, status);
class Stopped extends Error {}

const PROMPT = `Transcribe this photo of a page of printed sheet music, exactly as printed. It may be one page, or only a few rows of a page, from the middle of a longer piece.

Parts
- One part per voice, from top to bottom, with the same parts on every row of the page. Name them as printed, writing S, A, T and B as Soprano, Alto, Tenor and Bass. If two staves share a name, number them: Soprano 1, Soprano 2. Without a printed name, leave the name empty.
- If one staff carries two voices with separate stems, make each voice its own part. For piano, each hand is a part.
- Every part has the same number of bars: all bars on the page, in order. If a voice isn't printed on one of the rows, give it whole-bar rests there.

Notes
Each bar is a list of notes in playing order. A note is written as: pitch, length, then any marks, separated by spaces.
- Pitch: letter, accidental, octave, such as F#4, Bb3 or C5 (C4 is middle C). Include the accidentals from the key signature and those that still apply from earlier in the bar. Under a treble clef with a small 8 below (clef "treble-8"), write the pitch as if the 8 were not there: the bottom line is E4, the middle line B4 and the top line F5, as in any treble clef. Join the notes of a chord with +, such as C4+E4+G4. A rest is r.
- Length: 1, 2, 4, 8, 16 or 32, with a dot for dotted (4.) and t for a triplet (8t). A rest that fills the whole bar is "r bar".
- Marks, only where printed:
  ~ tied to the next note, which has the same pitch. The last note of the page can be tied too, if its curve runs on past the end.
  ( a slur starts here, ) a slur ends here. A slur is a curve over or under notes of different pitches. It can run across bar lines and onto the next row. If it runs on past the end of the page, leave it open. A curve that comes in from the left at the first note of the page began on the page before: mark that note with ).
  Each printed curve is either one tie or one slur, never both. Don't add curves that aren't there.
  stacc, accent, tenuto, fermata
  a dynamic that starts at this note: ppp, pp, p, mp, mf, f, ff, fff, fp, sf, sfz
- Lyrics: the syllable printed under a note comes last, after =. End it with - if the word goes on at the next syllable, and with _ if a line after it shows that it's held over more notes. The held notes themselves get no syllable. With several verses, write one = per verse, from top to bottom, and leave it empty where a verse has no syllable. Copy the words as printed, with capitals, punctuation and accents.
Examples: "F#4 4.", "G4 8 ~ =la_", "B2 4 ( stacc mf =Hel-", "A2 4 ) =lo,", "C4 4 =day =night", "r 8".

Leave out chord names, hairpins and grace notes.

Page
- title: as printed, or empty. tempo: quarter notes per minute, or 0 if not printed. time: the time signature printed at the first bar of the page, such as "4/4"; common time is 4/4, cut time is 2/2. If none is printed there, which is normal for later pages, leave it empty. key: number of sharps, or minus the number of flats.
- signs: only repeats, endings, and changes of key, time or tempo after the first bar. A new key or time printed at the very end of a row belongs to the next bar, and is listed once. bar counts from 1 at the top of the page, whatever numbers are printed. value is the ending number, the new key, the new time or the new tempo in quarter notes per minute (an eighth note = 160 is 80), and empty for repeats.

Look carefully at which line or space each note head sits on, especially where the page curves or tilts. Apart from a pickup at the start, the lengths in every bar must add up to the time signature. If it isn't printed on this page, work it out from the bars, but still leave time empty.

If the photo shows no printed sheet music, or it's too blurry or dark to read, set readable to false and leave the parts empty.`;

const text = { type: "string" };
const whole = { type: "integer" };
const list = (items: unknown) => ({ type: "array", items });
const object = (properties: Record<string, unknown>) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const SCHEMA = object({
  readable: { type: "boolean" },
  title: text,
  tempo: whole,
  key: whole,
  time: text,
  signs: list(
    object({ bar: whole, kind: { type: "string", enum: ["repeat-start", "repeat-end", "ending", "key", "time", "tempo"] }, value: text }),
  ),
  parts: list(
    object({ name: text, clef: { type: "string", enum: ["treble", "treble-8", "bass", "alto", "tenor"] }, bars: list(list(text)) }),
  ),
});

/** Compares fingerprints, so the time it takes says nothing about how close a guess was. */
async function matches(given: string, secret: string) {
  const print = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [a, b] = await Promise.all([print(given), print(secret)]);
  return a.reduce((diff, byte, i) => diff | (byte ^ b[i]), 0) === 0;
}

function given(req: Request) {
  try {
    return decodeURIComponent(req.headers.get("x-passcode") ?? "");
  } catch {
    return "";
  }
}

async function readPhoto(photo: string, type: (typeof PHOTO_TYPES)[number]) {
  const client = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY"), timeout: LIMIT, maxRetries: 2 });
  const left = STARTED + LIMIT - Date.now();
  const response = await client.beta.messages
    .stream(
      {
        model: MODEL,
        max_tokens: 32_000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default", // if Claude declines, the API retries on another model
        output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
        messages: [
          {
            role: "user",
            content: [
              { type: "image", source: { type: "base64", media_type: type, data: photo } },
              { type: "text", text: PROMPT },
            ],
          },
        ],
      },
      { signal: AbortSignal.timeout(left > 0 ? left : LIMIT) },
    )
    .finalMessage();
  if (response.stop_reason !== "end_turn") throw new Stopped(String(response.stop_reason));
  return JSON.parse(response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join(""));
}

function whyNot(e: unknown) {
  if (e instanceof Stopped) {
    if (e.message === "refusal") return refuse("declined", "Claude declined to read this.", 502);
    if (e.message === "max_tokens") return refuse("full", "Too many notes for one answer.", 502);
    return refuse("other", `Claude stopped early: ${e.message}`, 502);
  }
  if (e instanceof Anthropic.APIUserAbortError || e instanceof Anthropic.APIConnectionTimeoutError) return refuse("slow", "Reading took too long.", 504);
  if (e instanceof Anthropic.APIError) {
    if (e.status === 402 || /credit balance|usage limits/i.test(e.message)) return refuse("credit", "The API credit or spend limit is used up.", 502);
    if (e.status === 401 || e.status === 403) return refuse("key", "The API key isn't working.", 502);
    if (e.status === 429 || e.status === 529 || e.status === 503) return refuse("busy", "Claude is busy.", 503);
  }
  return refuse("other", "Reading didn't work this time.", 502);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Use POST." }, 405);

  const secret = Deno.env.get("NOTE_TAKER_PASSCODE") ?? "";
  if (secret.length < 8) return refuse("other", "The passcode isn't set up yet, or it's shorter than 8 characters.", 500);
  if (!(await matches(given(req), secret))) {
    await new Promise((done) => setTimeout(done, 1000)); // slows down guessing
    return refuse("passcode", "That passcode isn't right.", 401);
  }

  const body = await req.json().catch(() => null);
  // Without a photo, this only checks the passcode.
  if (!body?.photo) return reply({ ok: true });
  if (typeof body.photo !== "string" || !PHOTO_TYPES.includes(body.type)) return refuse("photo", "This kind of picture doesn't work. Try a JPG or PNG.", 400);
  if (body.photo.length > MAX_PHOTO) return refuse("photo", "The photo is too big.", 413);

  if (!Deno.env.get("ANTHROPIC_API_KEY")) return refuse("key", "The API key is missing.", 500);
  const begun = Date.now();
  try {
    return reply({ reading: await readPhoto(body.photo, body.type) });
  } catch (e) {
    const seconds = Math.round((Date.now() - begun) / 1000);
    console.error(`reading failed after ${seconds} s:`, e instanceof Anthropic.APIError ? `${e.status} ${e.message}` : String(e));
    return whyNot(e);
  }
});
