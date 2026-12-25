import type { Reading } from "./musicxml";

/** Address of the "note-taker-read" function on Supabase. Without it, `npm run dev` plays back a saved reading. */
const READ_URL = import.meta.env.VITE_READ_URL as string | undefined;
const PLAYBACK = import.meta.env.DEV && !READ_URL;
const KEY = "note-taker.passcode";

export class WrongPasscode extends Error {}

export const savedPasscode = () => localStorage.getItem(KEY);
export const forgetPasscode = () => localStorage.removeItem(KEY);

async function call(passcode: string, body: unknown, signal?: AbortSignal) {
  if (!READ_URL) throw new Error("Reading isn't connected yet.");
  let response: Response;
  try {
    response = await fetch(READ_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-passcode": encodeURIComponent(passcode) },
      body: JSON.stringify(body),
      signal,
    });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new Error("No connection. Check your internet and try again.", { cause: e });
  }
  const answer = await response.json().catch(() => null);
  if (response.status === 401) throw new WrongPasscode("That passcode isn't right.");
  if (!response.ok || !answer) throw new Error(answer?.error ?? "Reading didn't work this time.");
  return answer;
}

/** Checks the passcode and remembers it on this device. */
export async function enterPasscode(passcode: string) {
  if (PLAYBACK) {
    if (passcode === "wrong") throw new WrongPasscode("That passcode isn't right.");
  } else await call(passcode, {});
  localStorage.setItem(KEY, passcode);
}

/** `index` is the page's place in the piece; only the playback needs it. */
export async function readPage(base64: string, index: number, signal: AbortSignal): Promise<Reading> {
  if (PLAYBACK) return playBack(index, signal);
  const { reading } = await call(savedPasscode() ?? "", { photo: base64, type: "image/jpeg" }, signal);
  return reading;
}

/**
 * Only while developing: ?sheet=worry, music-1, unreadable or error picks what comes back.
 * Several names with commas are for several pages.
 */
async function playBack(index: number, signal: AbortSignal): Promise<Reading> {
  const sheets = (new URLSearchParams(location.search).get("sheet") ?? "music-1,music-2,music-3").split(",");
  const sheet = sheets[index % sheets.length];
  await new Promise((done) => setTimeout(done, 2500 + 700 * index));
  signal.throwIfAborted();
  if (sheet === "error") throw new Error("Reading didn't work this time.");
  if (sheet === "unreadable") return { readable: false, title: "", tempo: 0, key: 0, time: "4/4", signs: [], parts: [] };
  const response = await fetch(`/test-results/${sheet}.json`, { signal });
  return response.json();
}
