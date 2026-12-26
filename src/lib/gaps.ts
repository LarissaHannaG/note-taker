import { isEmpty, type Reading } from "./musicxml";

/** Something between the pages that couldn't be read. `text` is written into the notes. */
export type Gap = { gap: string };
/** One photo: a whole page, or half of one. A piece without a reading, or with an empty one, is missing. */
export type Scan = { number: number; readings: (Reading | undefined)[] };

const isGood = (r?: Reading): r is Reading => !!r && !isEmpty(r);

/** 2, 3 and 5 becomes "2, 3 und 5". */
export const list = (words: (string | number)[]) =>
  words.length > 1 ? `${words.slice(0, -1).join(", ")} und ${words[words.length - 1]}` : `${words[0]}`;

/** "Die Seiten 2 und 3 fehlen" or "Seite 2 und ein Teil von Seite 4 fehlen", for these page numbers. */
function sayMissing(numbers: number[], scans: Scan[]) {
  const partly = (n: number) => scans.some((s) => s.number === n && s.readings.some(isGood));
  if (numbers.length > 1 && !numbers.some(partly)) return `Die Seiten ${list(numbers)} fehlen`;
  const text = list(numbers.map((n) => (partly(n) ? `ein Teil von Seite ${n}` : `Seite ${n}`)));
  return `${text[0].toUpperCase()}${text.slice(1)} ${numbers.length > 1 ? "fehlen" : "fehlt"}`;
}

/** Lines up everything that was read, with one gap wherever something is missing. `pages` has the page number of each item. */
export function lineUp(scans: Scan[]) {
  const items: (Reading | Gap)[] = [];
  const pages: number[] = [];
  let open: number[] = [];
  const close = () => {
    if (!open.length) return;
    items.push({ gap: `${sayMissing(open, scans)} hier` });
    pages.push(open[0]);
    open = [];
  };
  for (const { number, readings } of scans) {
    for (const reading of readings.length ? readings : [undefined]) {
      if (isGood(reading)) {
        close();
        items.push(reading);
        pages.push(number);
      } else if (!open.includes(number)) open.push(number);
    }
  }
  close();
  const numbers = [...new Set(scans.filter((s) => !s.readings.length || !s.readings.every(isGood)).map((s) => s.number))];
  return { items, pages, missing: numbers.length ? sayMissing(numbers, scans) : null };
}
