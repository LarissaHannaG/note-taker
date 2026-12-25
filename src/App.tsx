import { useEffect, useRef, useState } from "react";
import { Button } from "./components/Button";
import { CropPhoto } from "./components/CropPhoto";
import { Drawing } from "./components/Drawing";
import { Pages } from "./components/Pages";
import { PickPhoto } from "./components/PickPhoto";
import { Screen } from "./components/Screen";
import type { Reading } from "./lib/musicxml";
import { flatten, openPhoto, type Page, type Photo } from "./lib/photo";
import { forgetPasscode, readPage, savedPasscode, WrongPasscode } from "./lib/read";
import type { Corners } from "./lib/straighten";
import { Passcode } from "./screens/Passcode";
import { Result } from "./screens/Result";

/** One page of the piece. `page` and `reading` are kept, so a page is only read again if its corners change. */
type Sheet = { photo: Photo; corners: Corners; page?: Page; reading?: Reading };

type Step =
  | { name: "passcode"; problem?: string }
  | { name: "add"; problem?: string }
  | { name: "straighten"; current: number; problem?: string }
  | { name: "reading"; done: number }
  | { name: "result"; pages: Page[]; readings: Reading[] }
  | { name: "unreadable"; index: number }
  | { name: "failed"; problem: string };

// Starts at the edge of the photo, so nothing is cut off if the corners stay where they are.
const START: Corners = [
  { x: 0.02, y: 0.02 },
  { x: 0.98, y: 0.02 },
  { x: 0.98, y: 0.98 },
  { x: 0.02, y: 0.98 },
];
/** How many pages are read at the same time. */
const AT_ONCE = 4;

const isEmpty = (r: Reading) => !r.readable || !r.parts.some((p) => p.bars.length);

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
    const count = () => all.filter((s) => s.reading).length;
    setStep({ name: "reading", done: count() });

    const problems: unknown[] = [];
    const waiting = all.keys();
    const work = async () => {
      for (const i of waiting) {
        if (all[i].reading) continue;
        try {
          const page = all[i].page ?? (await flatten(all[i].photo, all[i].corners));
          all[i] = { ...all[i], page };
          all[i] = { ...all[i], reading: await readPage(page.base64, i, control.signal) };
        } catch (e) {
          problems.push(e);
          if (e instanceof WrongPasscode) return;
        }
        if (control.signal.aborted) return;
        setSheets([...all]);
        setStep({ name: "reading", done: count() });
      }
    };
    // Let the metronome appear before the straightening keeps the browser busy.
    await new Promise((done) => setTimeout(done, 50));
    await Promise.all(Array.from({ length: AT_ONCE }, work));
    if (control.signal.aborted) return;

    if (problems.some((e) => e instanceof WrongPasscode)) {
      forgetPasscode();
      setStep({ name: "passcode", problem: "The passcode has changed. Please enter the new one." });
    } else if (problems.length) setStep({ name: "failed", problem: (problems[0] as Error).message });
    else finish(all);
  }

  /** Shows the result, or the first page that couldn't be read. */
  function finish(all: Sheet[]) {
    const index = all.findIndex((s) => isEmpty(s.reading!));
    setStep(index >= 0 ? { name: "unreadable", index } : { name: "result", pages: all.map((s) => s.page!), readings: all.map((s) => s.reading!) });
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
          help={many ? `${step.done} of ${sheets.length} pages done. This can take a minute or two.` : "This can take a minute."}
          actions={
            <Button variant="quiet" onClick={() => { reading.current?.abort(); setStep({ name: "straighten", current: sheets.length - 1 }); }}>Cancel</Button>
          }
        >
          <Drawing name="metronome" />
        </Screen>
      );

    case "result":
      return <Result pages={step.pages} readings={step.readings} onNew={startOver} />;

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

    case "failed":
      return (
        <Screen key="failed" label="No luck" title="That didn’t work." help={step.problem} actions={<Button onClick={() => read(sheets)}>Try again</Button>}>
          <Drawing name="stand" />
        </Screen>
      );
  }
}
