import { useEffect, useRef, useState } from "react";
import { tokens } from "../../design/tokens";

/** "Soprano 1" becomes "S1", because long names don't fit on a phone. */
const short = (name: string) => name.split(/\s+/).map((w) => (/^\d/.test(w) ? w : w.charAt(0).toUpperCase())).join("");

/** Draws a MusicXML file. The drawing library is big, so it only loads here. */
export function Notation({ xml }: { xml: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"drawing" | "done" | "failed">("drawing");

  useEffect(() => {
    const element = box.current!;
    let stopped = false;
    let resize: ResizeObserver | undefined;
    (async () => {
      const { OpenSheetMusicDisplay } = await import("opensheetmusicdisplay");
      if (stopped) return;
      const sheet = new OpenSheetMusicDisplay(element, {
        autoResize: false,
        backend: "svg",
        drawingParameters: "compact",
        drawTitle: true,
        newSystemFromXML: true, // a gap where a page is missing gets its own line
        drawPartNames: true,
        drawPartAbbreviations: false,
        defaultFontFamily: tokens.font.body.family,
        defaultColorMusic: tokens.color.ink,
      });
      await sheet.load(xml);
      if (stopped) return;
      const voices = sheet.Sheet.Instruments.map((i) => ({ label: i.NameLabel, name: i.NameLabel.text }));
      let width = 0;
      const draw = () => {
        if (!element.clientWidth || element.clientWidth === width) return;
        width = element.clientWidth;
        const narrow = width < tokens.size.wide / 2;
        sheet.zoom = narrow ? 0.6 : 0.7;
        for (const v of voices) v.label.text = narrow ? short(v.name) : v.name;
        sheet.render();
      };
      draw();
      setState("done");
      resize = new ResizeObserver(() => draw());
      resize.observe(element);
    })().catch((e) => {
      console.error("Couldn't draw the notation:", e);
      if (!stopped) setState("failed");
    });
    return () => {
      stopped = true;
      resize?.disconnect();
      element.replaceChildren();
    };
  }, [xml]);

  return (
    <>
      {state === "failed" && <p className="help">Die Noten lassen sich hier nicht anzeigen, aber du kannst die Datei trotzdem herunterladen.</p>}
      <div ref={box} className="notation" role="img" aria-label="Die Noten, die aus deinem Foto gelesen wurden" aria-busy={state === "drawing"} />
    </>
  );
}
