import camera from "../../design/drawings/camera.svg?raw";
import gramophone from "../../design/drawings/gramophone.svg?raw";
import metronome from "../../design/drawings/metronome.svg?raw";
import stand from "../../design/drawings/stand.svg?raw";

const drawings = {
  camera: { svg: camera, title: "Eine Sofortbildkamera druckt ein Notenblatt" },
  gramophone: { svg: gramophone, title: "Ein Grammophon spielt" },
  metronome: { svg: metronome, title: "Ein Metronom schlägt den Takt" },
  stand: { svg: stand, title: "Ein Notenständer, von dem ein Blatt rutscht" },
};

/** One of the flat drawings, filling its panel. They have extra scenery left and right for wide panels. */
export function Drawing({ name }: { name: keyof typeof drawings }) {
  const { svg: drawn, title } = drawings[name];
  const svg = drawn.replace(/<title>.*?<\/title>/, `<title>${title}</title>`).replace(
    'viewBox="0 0 900 1200" width="900" height="1200"',
    'viewBox="-350 0 1600 1200" preserveAspectRatio="xMidYMid slice"',
  );
  return <div className="drawing" dangerouslySetInnerHTML={{ __html: svg }} />;
}
