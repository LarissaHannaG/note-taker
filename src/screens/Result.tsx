import { Fragment, useState } from "react";
import { Button } from "../components/Button";
import { Notation } from "../components/Notation";
import { Words } from "../components/Screen";
import { lineUp, list, type Scan } from "../lib/gaps";
import { joinPages } from "../lib/join";
import { isEmpty, toMusicXml } from "../lib/musicxml";

function download(xml: string, title: string) {
  const url = URL.createObjectURL(new Blob([xml], { type: "application/vnd.recordare.musicxml+xml" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${title.replace(/[\\/:*?"<>|]/g, "").trim() || "Noten"}.musicxml`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** `url` is the straightened photo. `onAdd` gets the position of the photo to take again. */
type Props = { scans: (Scan & { url?: string })[]; onNew: () => void; onAdd: (index: number) => void };

export function Result({ scans, onNew, onAdd }: Props) {
  // Counted once: showing the photos again shouldn't redraw the notation.
  const [{ title, unsure, missing, gaps, xml, check }] = useState(() => {
    const { items, pages, missing } = lineUp(scans);
    const joined = joinPages(items);
    const unsure = [...new Set(joined.unsure.map((n) => pages[n - 1]))];
    return { ...toMusicXml(joined.reading), title: joined.reading.title, unsure, missing };
  });
  const [showPhoto, setShowPhoto] = useState(false); // phone only: a laptop shows both
  const many = scans.length > 1;
  const help =
    [
      missing && `${missing}. Die Lücke${gaps.length > 1 ? "n beginnen" : " beginnt"} bei Takt ${list(gaps)}.`,
      check.length && `Schau dir ${check.length > 1 ? "die Takte" : "Takt"} ${list(check)} genauer an: Da geht etwas nicht auf.`,
      unsure.length && `Auf ${unsure.length > 1 ? "den Seiten" : "Seite"} ${list(unsure)} wechseln die Stimmen: Prüf, wer was singt.`,
    ].filter(Boolean).join(" ") || `Vergleich es mit ${many ? "deinen Fotos" : "deinem Foto"}.`;

  return (
    <main className="result" data-show={showPhoto ? "photo" : "notation"}>
      <Words label="4 von 4" title="Bitte schön." help={help} />
      <Button variant="small" className="phone" onClick={onNew}>Neue Noten</Button>
      <div className="actions">
        <Button variant="quiet" className="laptop" onClick={onNew}>Neue Noten</Button>
        <Button onClick={() => download(xml, title)}>Herunterladen</Button>
        <Button variant="quiet" className="phone" onClick={() => setShowPhoto(!showPhoto)}>{showPhoto ? "Noten" : many ? "Fotos" : "Foto"}</Button>
      </div>
      <div className="panel photo" tabIndex={0} role="region" aria-label={many ? "Deine Fotos" : "Dein Foto"}>
        {scans.map(({ url, number, readings }, i) => {
          const good = readings.filter((r) => r && !isEmpty(r)).length;
          const partly = scans.some((s) => s.number === number && s.readings.some((r) => r && !isEmpty(r)));
          const page = many ? `Seite ${number}` : "Die Seite";
          return (
            <Fragment key={i}>
              {!!good && <img src={url} alt={`Seite ${number}, gerade gerückt`} />}
              {(!good || good < readings.length) && (
                <div className="missing">
                  <p>{partly ? `Ein Teil von ${many ? page : "der Seite"} fehlt.` : `${page} fehlt.`}</p>
                  <Button variant="quiet" onClick={() => onAdd(i)}>{many ? `${page} ergänzen` : "Seite ergänzen"}</Button>
                </div>
              )}
            </Fragment>
          );
        })}
      </div>
      <div className="panel notes" tabIndex={0} role="region" aria-label="Noten"><Notation xml={xml} /></div>
    </main>
  );
}
