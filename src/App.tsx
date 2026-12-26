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
 * One page of the music, read in pieces. What has been read is kept, so nothing is read (and paid for) twice
 * unless the corners change.
 */
type Sheet = { photo: Photo; corners: Corners; page?: Page; readings?: (Reading | undefined)[] };

type Step =
  | { name: "passcode"; problem?: string }
  | { name: "add"; problem?: string }
  | { name: "straighten"; current: number; problem?: string }
  | { name: "reading"; done: number }
  | { name: "result"; sheets: Sheet[] }
  | { name: "unreadable"; index: number }
  | { name: "failed"; error: unknown; failed: number[] };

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

const isDone = (s: Sheet) => !!s.page && s.page.pieces.every((_, i) => s.readings?.[i]);
const isUnreadable = (s: Sheet) => !!s.readings?.every((r) => r && isEmpty(r));

export default function App() {
  const [step, setStep] = useState<Step>(() => ({ name: savedPasscode() ? "add" : "passcode" }));
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const reading = useRef<AbortController>(null);
  const many = sheets.length > 1;

  useEffect(() => () => reading.current?.abort(), []);

  /** Adds photos at the end, or puts them in the place of page `instead`. */
  async function pick(files: File[], instead?: number) {
    const opened = await Promise.allSettled(files.map(openPhoto));
    const added = opened.flatMap((o) => (o.status === "fulfilled" ? [{ photo: o.value, corners: START }] : []));
    const problem =
      added.length === files.length
        ? undefined
        : files.length === 1
          ? "This picture can't be opened. Try a JPG or PNG."
          : `${files.length - added.length} of ${files.length} pictures can't be opened. Try JPG or PNG.`;
    if (!added.length) {
      setStep(sheets.length ? { name: "straighten", current: instead ?? sheets.length - 1, problem } : { name: "add", problem });
      return;
    }
    const at = instead ?? sheets.length;
    if (instead !== undefined) URL.revokeObjectURL(sheets[instead].photo.url);
    setSheets(sheets.toSpliced(at, instead === undefined ? 0 : 1, ...added));
    setStep({ name: "straighten", current: at, problem });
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

  async function read(from: Sheet[]) {
    const control = new AbortController();
    reading.current = control;
    const all = [...from];
    const count = () => all.filter(isDone).length;
    setStep({ name: "reading", done: count() });

    const problems: { error: unknown; page: number }[] = [];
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
        problems.push({ error: new ReadError("photo", undefined, { cause: error }), page: p + 1 });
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
            problems.push({ error, page: p + 1 });
          }
          if (control.signal.aborted) return;
          setSheets([...all]);
          setStep({ name: "reading", done: count() });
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
    if (!main) finish(all);
    else if (main.error instanceof ReadError && main.error.reason === "passcode") {
      forgetPasscode();
      setStep({ name: "passcode", problem: "The passcode has changed. Please enter the new one." });
    } else setStep({ name: "failed", error: main.error, failed: all.flatMap((s, i) => (isDone(s) ? [] : [i + 1])) });
  }

  /** Shows the result, or the first page that couldn't be read. */
  function finish(all: Sheet[]) {
    const index = all.findIndex(isUnreadable);
    setStep(index >= 0 ? { name: "unreadable", index } : { name: "result", sheets: all });
  }

  switch (step.name) {
    case "passcode":
      return <Passcode problem={step.problem} onDone={() => setStep(sheets.length ? { name: "straighten", current: sheets.length - 1 } : { name: "add" })} />;

    case "add":
      return (
        <Screen
          key="add"
          label="1 of 4"
          title={<><span className="laptop">Add your sheet.</span><span className="phone">Snap your sheet.</span></>}
          help={step.problem ?? <><span className="laptop">Upload a sharp photo of each page, taken straight from above.</span><span className="phone">Lay it flat and fill the frame. One photo per page.</span></>}
          actions={
            <>
              <PickPhoto className="laptop" multiple onPick={pick}>Upload photos</PickPhoto>
              <PickPhoto className="phone" camera onPick={pick}>Take photo</PickPhoto>
              <PickPhoto className="phone" variant="quiet" multiple onPick={pick}>Upload</PickPhoto>
            </>
          }
        >
          <Drawing name="camera" />
        </Screen>
      );

    case "straighten": {
      const { current } = step;
      const sheet = sheets[current];
      const last = current === sheets.length - 1;
      return (
        <Screen
          key="straighten"
          label="2 of 4"
          title="Straighten it."
          help={step.problem ?? (many ? `Page ${current + 1} of ${sheets.length}. Drag the corners to the page.` : "Drag the corners to the page.")}
          actions={
            <>
              <Button onClick={() => (last ? read(sheets) : setStep({ name: "straighten", current: current + 1 }))}>Looks good</Button>
              <PickPhoto variant="quiet" multiple onPick={pick}>Add page</PickPhoto>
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
          <CropPhoto
            key={sheet.photo.url}
            photo={sheet.photo}
            corners={sheet.corners}
            onChange={(corners) => setSheets(sheets.with(current, { photo: sheet.photo, corners }))}
          />
        </Screen>
      );
    }

    case "reading":
      return (
        <Screen
          key="reading"
          label="3 of 4"
          title="Reading it."
          help={many ? `${step.done} of ${sheets.length} pages done. This can take a few minutes.` : "This can take a minute."}
          actions={
            <Button variant="quiet" onClick={() => { reading.current?.abort(); setStep({ name: "straighten", current: sheets.length - 1 }); }}>Cancel</Button>
          }
        >
          <Drawing name="metronome" />
        </Screen>
      );

    case "result":
      return <Result pages={step.sheets.map((s) => ({ url: s.page!.url, readings: s.readings as Reading[] }))} onNew={startOver} />;

    case "unreadable": {
      const { index } = step;
      const again = (files: File[]) => pick(files, index);
      return (
        <Screen
          key="unreadable"
          label="No luck"
          title={"Can’t read\u00a0it."}
          help={`${many ? `It's page ${index + 1}. ` : ""}Try again with more light, straight from above.`}
          actions={
            many ? (
              <>
                <PickPhoto onPick={again}>New photo</PickPhoto>
                <Button variant="quiet" onClick={() => finish(remove(index))}>Leave it out</Button>
              </>
            ) : (
              <>
                <PickPhoto className="laptop" onPick={again}>New photo</PickPhoto>
                <PickPhoto className="phone" camera onPick={again}>New photo</PickPhoto>
                <PickPhoto className="phone" variant="quiet" onPick={again}>Upload</PickPhoto>
              </>
            )
          }
        >
          <Drawing name="stand" />
        </Screen>
      );
    }

    case "failed": {
      const { label, title, help, again, newPhoto } = explain(step.error, step.failed, sheets.length);
      const good = sheets.filter(isDone);
      return (
        <Screen
          key="failed"
          label={label}
          title={title}
          help={help}
          actions={
            <>
              {again && <Button onClick={() => read(sheets)}>Try again</Button>}
              {newPhoto && (
                <PickPhoto variant={again ? "quiet" : undefined} multiple onPick={(files) => pick(files, step.failed[0] - 1)}>New photo</PickPhoto>
              )}
              {again && newPhoto ? null : good.length ? (
                <Button
                  variant="quiet"
                  onClick={() => {
                    for (const s of sheets) if (!isDone(s)) URL.revokeObjectURL(s.photo.url);
                    setSheets(good);
                    finish(good);
                  }}
                >
                  {step.failed.length > 1 ? "Leave them out" : "Leave it out"}
                </Button>
              ) : (
                <Button variant="quiet" onClick={() => setStep({ name: "straighten", current: step.failed[0] - 1 })}>Back to photos</Button>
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
