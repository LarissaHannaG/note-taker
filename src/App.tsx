import { useEffect, useRef, useState } from "react";
import { Button } from "./components/Button";
import { CropPhoto } from "./components/CropPhoto";
import { Drawing } from "./components/Drawing";
import { Pages } from "./components/Pages";
import { PickPhoto } from "./components/PickPhoto";
import { Screen } from "./components/Screen";
import { isEmpty, type Reading } from "./lib/musicxml";
import { flatten, openPhoto, type Page, type Photo } from "./lib/photo";
import { explain } from "./lib/problems";
import { forgetPasscode, ReadError, readPiece, savedPasscode, type Reason } from "./lib/read";
import type { Corners } from "./lib/straighten";
import { Passcode } from "./screens/Passcode";
import { Result } from "./screens/Result";

/**
 * One photo of the music, read in pieces. What has been read is kept, so nothing is read (and paid for) twice
 * unless the corners change. A page that's hard to read can be photographed in two halves.
 */
type Sheet = { photo: Photo; corners: Corners; half?: "top" | "bottom"; page?: Page; readings?: (Reading | undefined)[] };

/** The missing photos still to go through, the first one being on screen, and how many there were. */
type Retry = { todo: number[]; total: number };

type Step =
  | { name: "passcode"; problem?: string }
  | { name: "add"; problem?: string }
  | { name: "straighten"; current: number; problem?: string; retry?: Retry }
  | { name: "reading"; done: number; retried: boolean }
  | { name: "result" }
  | { name: "missing"; error: unknown } // some of the music was read, but not all
  | { name: "again"; retry: Retry; problem?: string }
  | { name: "unreadable" } // nothing was read: no music on the photos
  | { name: "failed"; error: unknown }; // nothing was read: something went wrong

// Starts at the edge of the photo, so nothing is cut off if the corners stay where they are.
const START: Corners = [
  { x: 0.02, y: 0.02 },
  { x: 0.98, y: 0.02 },
  { x: 0.98, y: 0.98 },
  { x: 0.02, y: 0.98 },
];
/** How many pieces are read at the same time. */
const AT_ONCE = 6;
/** Every piece would fail for the same reason, so the rest isn't tried. */
const HOPELESS: Reason[] = ["passcode", "offline", "credit", "key"];

const isGood = (r?: Reading) => !!r && !isEmpty(r);
/** Every piece has an answer, even if there was no music on it. */
const isDone = (s: Sheet) => !!s.page && s.page.pieces.every((_, i) => s.readings?.[i]);
const isComplete = (s: Sheet) => isDone(s) && s.readings!.every(isGood);
const missingIn = (sheets: Sheet[]) => sheets.flatMap((s, i) => (isComplete(s) ? [] : [i]));

/** The number of the page a photo belongs to. Two halves are one page. */
const pageOf = (sheets: Sheet[], index: number) => sheets.slice(0, index + 1).filter((s) => s.half !== "bottom").length;
const pagesOf = (sheets: Sheet[], indexes = [...sheets.keys()]) => [...new Set(indexes.map((i) => pageOf(sheets, i)))];
const pagesDone = (sheets: Sheet[]) => pagesOf(sheets).length - pagesOf(sheets, [...sheets.keys()].filter((i) => !isDone(sheets[i]))).length;

const HALF = { top: "obere Hälfte", bottom: "untere Hälfte" };
const missingLabel = ({ todo, total }: Retry) => (total > 1 ? `Fehlende Seite ${total - todo.length + 1} von ${total}` : "Fehlende Seite");
const CANT_OPEN = "Dieses Bild lässt sich nicht öffnen. Versuch es mit einem JPG oder PNG.";

export default function App() {
  const [step, setStep] = useState<Step>(() => ({ name: savedPasscode() ? "add" : "passcode" }));
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const reading = useRef<AbortController>(null);
  const total = pagesOf(sheets).length;
  const many = total > 1;

  useEffect(() => () => reading.current?.abort(), []);

  /** Adds photos at the end, or puts them in the place of page `instead`. */
  async function pick(files: File[], instead?: number) {
    const opened = await Promise.allSettled(files.map(openPhoto));
    const added = opened.flatMap((o) => (o.status === "fulfilled" ? [{ photo: o.value, corners: START }] : []));
    const problem =
      added.length === files.length
        ? undefined
        : files.length === 1
          ? CANT_OPEN
          : `${files.length - added.length} von ${files.length} Bildern ${files.length - added.length === 1 ? "lässt" : "lassen"} sich nicht öffnen. Versuch es mit JPG oder PNG.`;
    if (!added.length) {
      setStep(sheets.length ? { name: "straighten", current: instead ?? sheets.length - 1, problem } : { name: "add", problem });
      return;
    }
    const at = instead ?? sheets.length;
    if (instead !== undefined) URL.revokeObjectURL(sheets[instead].photo.url);
    setSheets(sheets.toSpliced(at, instead === undefined ? 0 : 1, ...added));
    setStep({ name: "straighten", current: at, problem });
  }

  /** Puts a new photo in the place of a missing one, or adds the other half of its page. */
  async function pickAgain(file: File, retry: Retry, otherHalf: boolean) {
    const [index, ...rest] = retry.todo;
    const old = sheets[index];
    const photo = await openPhoto(file).catch(() => null);
    if (!photo) {
      setStep(otherHalf ? { name: "straighten", current: index, problem: CANT_OPEN, retry } : { name: "again", retry, problem: CANT_OPEN });
      return;
    }
    if (otherHalf) {
      setSheets(sheets.toSpliced(index, 1, { ...old, half: "top" }, { photo, corners: START, half: "bottom" }));
      // The new half pushes the photos after it one further.
      setStep({ name: "straighten", current: index + 1, retry: { ...retry, todo: [index + 1, ...rest.map((i) => i + 1)] } });
    } else {
      URL.revokeObjectURL(old.photo.url);
      setSheets(sheets.with(index, { photo, corners: START, half: old.half }));
      setStep({ name: "straighten", current: index, retry });
    }
  }

  const retryMissing = (todo = missingIn(sheets)) => setStep({ name: "again", retry: { todo, total: todo.length } });

  /** On to the next missing photo, or to reading when all have been looked at. */
  function next({ todo, total }: Retry) {
    if (todo.length > 1) setStep({ name: "again", retry: { todo: todo.slice(1), total } });
    else read(sheets, true);
  }

  function remove(index: number) {
    URL.revokeObjectURL(sheets[index].photo.url);
    const left = sheets.toSpliced(index, 1);
    setSheets(left);
    return left;
  }

  function startOver() {
    for (const s of sheets) URL.revokeObjectURL(s.photo.url);
    setSheets([]);
    setStep({ name: "add" });
  }

  function moveEarlier(index: number) {
    setSheets(sheets.toSpliced(index, 1).toSpliced(index - 1, 0, sheets[index]));
    setStep({ name: "straighten", current: index - 1 });
  }

  /** Reads everything that hasn't been read yet, or had no music on it the last time. */
  async function read(from: Sheet[], retried = false) {
    const control = new AbortController();
    reading.current = control;
    const all = from.map((s) => ({ ...s, readings: s.readings?.map((r) => (isGood(r) ? r : undefined)) }));
    const show = () => setStep({ name: "reading", done: pagesDone(all), retried });
    setSheets([...all]);
    show();

    const problems: { error: unknown }[] = [];
    const stop = () => control.signal.aborted || problems.some(({ error }) => error instanceof ReadError && HOPELESS.includes(error.reason));
    const waiting: (() => Promise<void>)[] = [];
    // Let the metronome appear before the straightening keeps the browser busy.
    await new Promise((done) => setTimeout(done, 50));
    for (const [p, sheet] of all.entries()) {
      if (isDone(sheet)) continue;
      try {
        const page = sheet.page ?? (await flatten(sheet.photo, sheet.corners));
        all[p] = { ...sheet, page, readings: page.pieces.map((_, i) => sheet.readings?.[i]) };
      } catch (error) {
        problems.push({ error: new ReadError("photo", undefined, { cause: error }) });
        continue;
      }
      if (control.signal.aborted) return;
      all[p].page!.pieces.forEach((piece, i) => {
        if (all[p].readings![i]) return;
        waiting.push(async () => {
          try {
            const reading = await readPiece(piece, p, control.signal);
            all[p] = { ...all[p], readings: all[p].readings!.with(i, reading) };
          } catch (error) {
            if (!control.signal.aborted) console.error(`page ${p + 1}, piece ${i + 1}:`, error);
            problems.push({ error });
          }
          if (control.signal.aborted) return;
          setSheets([...all]);
          show();
        });
      });
    }
    const work = async () => {
      while (waiting.length && !stop()) await waiting.shift()!();
    };
    await Promise.all(Array.from({ length: AT_ONCE }, work));
    if (control.signal.aborted) return;
    setSheets([...all]);

    // A reason that stops everything says more than the others.
    const main = problems.find(({ error }) => error instanceof ReadError && HOPELESS.includes(error.reason)) ?? problems[0];
    if (main?.error instanceof ReadError && main.error.reason === "passcode") {
      forgetPasscode();
      setStep({ name: "passcode", problem: "Das Passwort hat sich geändert. Bitte gib das neue ein." });
    } else finish(all, main?.error);
  }

  /** Shows the result, or what's missing. */
  function finish(all: Sheet[], error?: unknown) {
    if (!missingIn(all).length) setStep({ name: "result" });
    else if (all.some((s) => s.readings?.some(isGood))) setStep({ name: "missing", error: error ?? new ReadError("unreadable") });
    else setStep(error ? { name: "failed", error } : { name: "unreadable" });
  }

  function cancel(retried: boolean) {
    reading.current?.abort();
    if (retried) finish(sheets, new ReadError("stopped"));
    else setStep({ name: "straighten", current: sheets.length - 1 });
  }

  switch (step.name) {
    case "passcode":
      return <Passcode problem={step.problem} onDone={() => (sheets.some((s) => s.half || s.readings?.some(isGood)) ? read(sheets, true) : setStep(sheets.length ? { name: "straighten", current: sheets.length - 1 } : { name: "add" }))} />;

    case "add":
      return (
        <Screen
          key="add"
          label="1 von 4"
          title={<><span className="laptop">Lad deine Noten hoch.</span><span className="phone">Fotografier deine Noten.</span></>}
          help={step.problem ?? <><span className="laptop">Ein scharfes Foto pro Seite, gerade von oben aufgenommen.</span><span className="phone">Leg das Blatt flach hin und füll das Bild aus. Ein Foto pro Seite.</span></>}
          actions={
            <>
              <PickPhoto className="laptop" multiple onPick={pick}>Fotos hochladen</PickPhoto>
              <PickPhoto className="phone" camera onPick={pick}>Foto machen</PickPhoto>
              <PickPhoto className="phone" variant="quiet" multiple onPick={pick}>Hochladen</PickPhoto>
            </>
          }
        >
          <Drawing name="camera" />
        </Screen>
      );

    case "straighten": {
      const { current, retry } = step;
      const sheet = sheets[current];
      const crop = (
        <CropPhoto
          key={sheet.photo.url}
          photo={sheet.photo}
          corners={sheet.corners}
          onChange={(corners) => setSheets(sheets.with(current, { photo: sheet.photo, corners, half: sheet.half }))}
        />
      );
      if (retry) {
        const which = `${many ? `Seite ${pageOf(sheets, current)}` : ""}${sheet.half ? `${many ? ", " : ""}${HALF[sheet.half]}` : ""}`;
        return (
          <Screen
            key={`retry ${sheet.photo.url}`}
            label={missingLabel(retry)}
            title="Rück es gerade."
            help={step.problem ?? `${which && `${which}. `}Zieh die Punkte auf die Ecken der Seite.`}
            hint={sheet.half ? undefined : "Sehr volle Seite? Mach zwei Fotos: obere und untere Hälfte. Sie werden wieder zusammengefügt."}
            actions={
              <>
                <Button onClick={() => next(retry)}>Passt so</Button>
                {!sheet.half && <PickPhoto variant="quiet" onPick={([file]) => pickAgain(file, retry, true)}>Zweite Hälfte</PickPhoto>}
              </>
            }
          >
            {crop}
          </Screen>
        );
      }
      const last = current === sheets.length - 1;
      return (
        <Screen
          key="straighten"
          label="2 von 4"
          title="Rück es gerade."
          help={step.problem ?? (many ? `Seite ${current + 1} von ${sheets.length}. Zieh die Punkte auf die Ecken der Seite.` : "Zieh die Punkte auf die Ecken der Seite.")}
          actions={
            <>
              <Button onClick={() => (last ? read(sheets) : setStep({ name: "straighten", current: current + 1 }))}>Passt so</Button>
              <PickPhoto variant="quiet" multiple onPick={pick}>Seite hinzufügen</PickPhoto>
            </>
          }
          extra={
            <Pages
              photos={sheets.map((s) => s.photo)}
              current={current}
              onOpen={(i) => setStep({ name: "straighten", current: i })}
              onMoveEarlier={() => moveEarlier(current)}
              onRemove={() => {
                const left = remove(current).length;
                setStep(left ? { name: "straighten", current: Math.min(current, left - 1) } : { name: "add" });
              }}
            />
          }
        >
          {crop}
        </Screen>
      );
    }

    case "reading":
      return (
        <Screen
          key="reading"
          label="3 von 4"
          title="Wird gelesen."
          help={many ? `${step.done} von ${total} Seiten fertig. Das kann ein paar Minuten dauern.` : "Das kann eine Minute dauern."}
          actions={
            <Button variant="quiet" onClick={() => cancel(step.retried)}>Abbrechen</Button>
          }
        >
          <Drawing name="metronome" />
        </Screen>
      );

    case "result":
      return (
        <Result
          scans={sheets.map((s, i) => ({ url: s.page?.url, number: pageOf(sheets, i), readings: s.readings ?? [] }))}
          onNew={startOver}
          onAdd={(index) => retryMissing([index])}
        />
      );

    case "missing": {
      const missing = pagesOf(sheets, missingIn(sheets));
      return (
        <Screen
          key="missing"
          label="3 von 4"
          title="Fast geschafft."
          help={explain(step.error, missing, total, true).help}
          stacked
          actions={
            <>
              <Button onClick={() => retryMissing()}>{missing.length > 1 ? `${missing.length} Seiten nochmal` : many ? `Seite ${missing[0]} nochmal` : "Seite nochmal"}</Button>
              <Button variant="quiet" onClick={() => setStep({ name: "result" })}>Trotzdem herunterladen</Button>
            </>
          }
        >
          <Drawing name="stand" />
        </Screen>
      );
    }

    case "again": {
      const { retry } = step;
      const index = retry.todo[0];
      const { photo, half } = sheets[index];
      return (
        <Screen
          key={`again ${photo.url}`}
          label={missingLabel(retry)}
          title={many ? `Seite ${pageOf(sheets, index)} nochmal.` : "Nochmal, bitte."}
          help={step.problem ?? `${half ? `Es geht um die ${HALF[half]}. ` : ""}Mach ein schärferes Foto, gerade von oben. Wenn dieses gut aussieht, behalt es.`}
          stacked
          actions={
            <>
              <PickPhoto onPick={([file]) => pickAgain(file, retry, false)}>Neues Foto</PickPhoto>
              <Button variant="quiet" onClick={() => next(retry)}>Foto behalten</Button>
            </>
          }
        >
          <div className="old-photo"><img src={photo.url} alt="Das Foto, das nicht gelesen werden konnte" /></div>
        </Screen>
      );
    }

    case "unreadable":
      return (
        <Screen
          key="unreadable"
          label="Schade"
          title="Nicht lesbar."
          help="Versuch es nochmal mit mehr Licht, gerade von oben."
          actions={
            many ? (
              <Button onClick={() => retryMissing()}>Neue Fotos</Button>
            ) : (
              <>
                <PickPhoto className="laptop" onPick={(files) => pick(files, 0)}>Neues Foto</PickPhoto>
                <PickPhoto className="phone" camera onPick={(files) => pick(files, 0)}>Neues Foto</PickPhoto>
                <PickPhoto className="phone" variant="quiet" onPick={(files) => pick(files, 0)}>Hochladen</PickPhoto>
              </>
            )
          }
        >
          <Drawing name="stand" />
        </Screen>
      );

    case "failed": {
      const { help, again, newPhoto } = explain(step.error, pagesOf(sheets), total);
      const variant = again ? "quiet" : "primary";
      return (
        <Screen
          key="failed"
          label="Schade"
          title="Das hat nicht geklappt."
          help={help}
          stacked
          actions={
            <>
              {again && <Button onClick={() => read(sheets)}>Nochmal versuchen</Button>}
              {newPhoto &&
                (many ? (
                  <Button variant={variant} onClick={() => retryMissing()}>Neue Fotos</Button>
                ) : (
                  <PickPhoto variant={variant} multiple onPick={(files) => pick(files, 0)}>Neues Foto</PickPhoto>
                ))}
              {!(again && newPhoto) && (
                <Button variant="quiet" onClick={() => setStep({ name: "straighten", current: 0 })}>Zurück zu den Fotos</Button>
              )}
            </>
          }
        >
          <Drawing name="stand" />
        </Screen>
      );
    }
  }
}
