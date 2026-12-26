import { useMemo, useState } from "react";
import { Button } from "../components/Button";
import { Notation } from "../components/Notation";
import { Words } from "../components/Screen";
import { joinPages } from "../lib/join";
import { isEmpty, toMusicXml, type Reading } from "../lib/musicxml";

const list = (n: number[]) => (n.length > 1 ? `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}` : `${n[0]}`);

function download(xml: string, title: string) {
  const url = URL.createObjectURL(new Blob([xml], { type: "application/vnd.recordare.musicxml+xml" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${title.replace(/[\\/:*?"<>|]/g, "").trim() || "Sheet"}.musicxml`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

type Props = { pages: { url: string; readings: Reading[] }[]; onNew: () => void };

export function Result({ pages, onNew }: Props) {
  const { reading, unsure, missing, xml, check } = useMemo(() => {
    const pieces = pages.flatMap(({ readings }, i) => readings.map((reading) => ({ reading, page: i + 1 })));
    const good = pieces.filter((p) => !isEmpty(p.reading));
    const joined = joinPages(good.map((p) => p.reading));
    const unsure = [...new Set(joined.unsure.map((n) => good[n - 1].page))];
    const missing = [...new Set(pieces.filter((p) => isEmpty(p.reading)).map((p) => p.page))];
    return { ...toMusicXml(joined.reading), reading: joined.reading, unsure, missing };
  }, [pages]);
  const [showPhoto, setShowPhoto] = useState(false); // phone only: a laptop shows both
  const many = pages.length > 1;
  const help =
    [
      missing.length && `Part of page${missing.length > 1 ? "s" : ""} ${list(missing)} couldn't be read and is missing here.`,
      check.length && `Look closely at bar${check.length > 1 ? "s" : ""} ${list(check)}: something doesn't add up.`,
      unsure.length && `The voices change on page${unsure.length > 1 ? "s" : ""} ${list(unsure)}: check who sings what.`,
    ].filter(Boolean).join(" ") || `Compare it with your photo${many ? "s" : ""}.`;

  return (
    <main className="result" data-show={showPhoto ? "photo" : "notation"}>
      <Words label="4 of 4" title="Here you go." help={help} />
      <Button variant="small" className="phone" onClick={onNew}>New sheet</Button>
      <div className="actions">
        <Button variant="quiet" className="laptop" onClick={onNew}>New sheet</Button>
        <Button onClick={() => download(xml, reading.title)}>Download</Button>
        <Button variant="quiet" className="phone" onClick={() => setShowPhoto(!showPhoto)}>{showPhoto ? "Notes" : many ? "Photos" : "Photo"}</Button>
      </div>
      <div className="panel photo" tabIndex={0} role="region" aria-label={many ? "Your photos" : "Your photo"}>
        {pages.map((page, i) => <img key={i} src={page.url} alt={`Page ${i + 1}, straightened`} />)}
      </div>
      <div className="panel notes" tabIndex={0} role="region" aria-label="Notation"><Notation xml={xml} /></div>
    </main>
  );
}
