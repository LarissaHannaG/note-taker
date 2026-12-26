import { list } from "./gaps";
import type { ReadError } from "./read";

/**
 * Says what went wrong, what is kept, and what to do next. `failed` are page numbers, `total` is all pages.
 * `some` means that at least part of the music was read.
 */
export function explain(error: unknown, failed: number[], total: number, some = false) {
  const { reason, status } = error as Partial<ReadError>;
  const one = failed.length === 1;
  const done = total - failed.length;
  const pages = total === 1 ? "die Seite" : `${one ? "Seite" : "die Seiten"} ${list(failed)}`;
  const Pages = pages[0].toUpperCase() + pages.slice(1);
  const of = `${one ? "Seite" : "den Seiten"} ${list(failed)}`;
  const halves = one ? "Fotografier die Seite in zwei Hälften." : "Fotografier jede Seite in zwei Hälften.";
  const kept = !some
    ? ""
    : !done
      ? " Was schon gelesen ist, bleibt erhalten."
      : done === 1
        ? " Die andere Seite ist fertig und bleibt erhalten."
        : ` Die anderen ${done} Seiten sind fertig und bleiben erhalten.`;

  const [what, next] = (() => {
    switch (reason) {
      case "offline":
        return ["Du bist offline.", "Prüf deine Internetverbindung und versuch es nochmal."];
      case "lost":
        return ["Die Verbindung ist abgebrochen.", "Versuch es nochmal und lass note-taker dabei offen."];
      case "slow":
        return [`Das Lesen${total === 1 ? "" : ` von ${of}`} hat zu lange gedauert.`, `Versuch es nochmal. Wenn es wieder passiert: ${halves}`];
      case "busy":
        return ["Claude ist gerade sehr ausgelastet.", "Warte ein, zwei Minuten und versuch es dann nochmal."];
      case "credit":
        return ["Das API-Guthaben ist aufgebraucht oder das Monatslimit erreicht.", "Lad es auf platform.claude.com auf und versuch es dann nochmal."];
      case "key":
        return ["Der API-Schlüssel fehlt oder funktioniert nicht.", "Prüf ANTHROPIC_API_KEY in den Supabase-Secrets und versuch es dann nochmal."];
      case "declined":
        return [`Claude wollte ${pages} nicht lesen.`, "Versuch es nochmal oder mach ein neues Foto, auf dem nur die Noten sind."];
      case "full":
        return [`${Pages} ${one ? "hat" : "haben"} zu viele Noten für einen Durchgang.`, halves];
      case "photo":
        return [`${one ? "Das Foto" : "Die Fotos"}${total === 1 ? "" : ` von ${of}`} ${one ? "lässt" : "lassen"} sich nicht verwenden.`, "Mach ein neues oder lad ein JPG oder PNG hoch."];
      case "unreadable":
        return [`${Pages} ${one ? "ließ" : "ließen"} sich nicht ${some && !done ? "ganz " : ""}lesen.`, "Versuch es nochmal mit mehr Licht, gerade von oben."];
      case "stopped":
        return [`${Pages} ${one ? "fehlt" : "fehlen"} noch.`, "Versuch es nochmal oder mach ohne weiter."];
      default:
        return [`Beim Lesen${total === 1 ? "" : ` von ${of}`} ist etwas schiefgegangen${status ? ` (Fehler ${status})` : ""}.`, "Versuch es in einer Minute nochmal."];
    }
  })();
  // Trying the same photo again helps with some problems, a new one with others, and with "slow" both can.
  const again = reason !== "full" && reason !== "photo";
  const newPhoto = !again || reason === "slow" || reason === "declined";
  return { again, newPhoto, help: `${what}${kept} ${next}` };
}
