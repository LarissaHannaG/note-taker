import type { Reading } from "./musicxml";

/** Address of the "note-taker-read" function on Supabase. Without it, `npm run dev` plays back a saved reading. */
const READ_URL = import.meta.env.VITE_READ_URL as string | undefined;
const PLAYBACK = import.meta.env.DEV && !READ_URL;
const KEY = "note-taker.passcode";

/** Why reading didn't work. The words for each are in lib/problems.ts. */
export type Reason =
  | "passcode"
  | "offline" // no internet
  | "lost" // the connection broke while waiting
  | "slow" // stopped by the time limit
  | "busy" // too many requests, or Claude is overloaded
  | "credit" // the API credit or the spend limit is used up
  | "key" // the API key is missing or doesn't work
  | "declined" // Claude didn't want to read it
  | "full" // more notes than fit in one answer
  | "photo" // the picture itself can't be used
  | "unreadable" // Claude found no music on it
  | "stopped" // cancelled before it was done
  | "other";

export class ReadError extends Error {
  readonly reason: Reason;
  /** The number the server answered with, to look it up in the logs. */
  readonly status?: number;
  constructor(reason: Reason, status?: number, options?: ErrorOptions) {
    super(reason, options);
    this.reason = reason;
    this.status = status;
  }
}

/** These can go better a moment later, so the app tries again by itself. */
const PASSING: Reason[] = ["slow", "busy", "lost", "other"];
/** A slow piece is only tried once more: every try can take over two minutes. */
const TRIES = 3;

export const savedPasscode = () => localStorage.getItem(KEY);
export const forgetPasscode = () => localStorage.removeItem(KEY);

/** 546 and 504 come from Supabase itself, when its time limit cuts a reading off. */
const reasonFor = (status: number, given: unknown): Reason =>
  typeof given === "string" ? (given as Reason) : status === 401 ? "passcode" : status === 546 || status === 504 ? "slow" : status === 429 || status === 503 ? "busy" : status === 413 ? "photo" : "other";

async function call(passcode: string, body: unknown, signal?: AbortSignal) {
  if (!READ_URL) throw new ReadError("other");
  let response: Response;
  let answer;
  try {
    response = await fetch(READ_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-passcode": encodeURIComponent(passcode) },
      body: JSON.stringify(body),
      signal,
    });
    answer = await response.json().catch((e) => {
      if (signal?.aborted) throw e;
      return null;
    });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new ReadError(navigator.onLine ? "lost" : "offline", undefined, { cause: e });
  }
  if (!response.ok || !answer) throw new ReadError(reasonFor(response.status, answer?.reason), response.status);
  return answer;
}

/** Checks the passcode and remembers it on this device. */
export async function enterPasscode(passcode: string) {
  if (PLAYBACK) {
    if (passcode === "wrong") throw new ReadError("passcode", 401);
  } else await call(passcode, {});
  localStorage.setItem(KEY, passcode);
}

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((done, stop) => {
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", () => { clearTimeout(timer); stop(signal.reason); }, { once: true });
  });

/** Reads one piece of a page, and tries again if the problem may pass. `index` is only for the playback. */
export async function readPiece(base64: string, index: number, signal: AbortSignal): Promise<Reading> {
  if (PLAYBACK) return playBack(index, signal);
  for (let attempt = 1; ; attempt++) {
    try {
      const { reading } = await call(savedPasscode() ?? "", { photo: base64, type: "image/jpeg" }, signal);
      if (!Array.isArray(reading?.parts)) throw new ReadError("other");
      return reading;
    } catch (e) {
      if (!(e instanceof ReadError) || !PASSING.includes(e.reason) || attempt === (e.reason === "slow" ? 2 : TRIES)) throw e;
      await pause(e.reason === "slow" ? 1000 : 6000 * attempt, signal);
    }
  }
}

/**
 * Only while developing: ?sheet=worry, music-1, unreadable or error-slow (or another reason) picks what comes back.
 * Several names with commas are for several pages.
 */
async function playBack(index: number, signal: AbortSignal): Promise<Reading> {
  const sheets = (new URLSearchParams(location.search).get("sheet") ?? "music-1,music-2,music-3").split(",");
  const sheet = sheets[index % sheets.length];
  await new Promise((done) => setTimeout(done, 2500 + 700 * index));
  signal.throwIfAborted();
  if (sheet.startsWith("error")) throw new ReadError((sheet.slice(6) || "other") as Reason, 502);
  if (sheet === "unreadable") return { readable: false, title: "", tempo: 0, key: 0, time: "4/4", signs: [], parts: [] };
  const response = await fetch(`/test-results/${sheet}.json`, { signal });
  return response.json();
}
