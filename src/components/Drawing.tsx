import camera from "../../design/drawings/camera.svg?raw";
import gramophone from "../../design/drawings/gramophone.svg?raw";
import metronome from "../../design/drawings/metronome.svg?raw";
import stand from "../../design/drawings/stand.svg?raw";

const drawings = { camera, gramophone, metronome, stand };

/** One of the flat drawings, filling its panel. They have extra scenery left and right for wide panels. */
export function Drawing({ name }: { name: keyof typeof drawings }) {
  const svg = drawings[name].replace(
    'viewBox="0 0 900 1200" width="900" height="1200"',
    'viewBox="-350 0 1600 1200" preserveAspectRatio="xMidYMid slice"',
  );
  return <div className="drawing" dangerouslySetInnerHTML={{ __html: svg }} />;
}
