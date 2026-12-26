import type { ReadError } from "./read";

const list = (n: number[]) => (n.length > 1 ? `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}` : `${n[0]}`);

/** Says what went wrong, what is kept, and what to do next. `failed` are page numbers, `total` is all pages. */
export function explain(error: unknown, failed: number[], total: number) {
  const { reason, status } = error as Partial<ReadError>;
  const one = failed.length === 1;
  const done = total - failed.length;
  const it = total === 1 ? "The page" : `Page${one ? "" : "s"} ${list(failed)}`;
  const kept = done ? ` The other ${done === 1 ? "page is" : `${done} pages are`} done and kept.` : "";
  const them = one ? "it" : "them";

  const [what, next] = (() => {
    switch (reason) {
      case "offline":
        return ["You're offline.", "Check your internet, then try again."];
      case "lost":
        return ["The connection broke off.", "Try again, and keep note-taker open while it reads."];
      case "slow":
        return [`${it} took too long to read.`, `Try again. If it keeps happening, take a photo of each half of the page.`];
      case "busy":
        return ["Claude is very busy right now.", "Wait a minute or two, then try again."];
      case "credit":
        return ["The API credit is used up, or the monthly limit is reached.", "Top it up at platform.claude.com, then try again."];
      case "key":
        return ["The API key is missing or doesn't work.", "Check ANTHROPIC_API_KEY in the Supabase secrets, then try again."];
      case "declined":
        return [`Claude didn't want to read ${total === 1 ? "this page" : it.toLowerCase()}.`, "Try again, or take a new photo that only shows the sheet."];
      case "full":
        return [`${it} ${one ? "has" : "have"} too many notes to read in one go.`, `Take a photo of each half of the page.`];
      case "photo":
        return [`The photo of ${total === 1 ? "the page" : it.toLowerCase()} can't be used.`, `Take ${them} again, or upload a JPG or PNG.`];
      default:
        return [`Something went wrong while reading${total === 1 ? "" : ` ${it.toLowerCase()}`}${status ? ` (error ${status})` : ""}.`, "Try again in a minute."];
    }
  })();
  // Trying the same photo again helps with some problems, a new one with others, and with "slow" both can.
  const again = reason !== "full" && reason !== "photo";
  const newPhoto = !again || reason === "slow" || reason === "declined";
  return { again, newPhoto, label: done ? "3 of 4" : "No luck", title: done ? "Almost there." : "That didn’t work.", help: `${what}${kept} ${next}` };
}
