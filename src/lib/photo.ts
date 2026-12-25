import { level } from "./level";
import { straighten, type Corners } from "./straighten";

/** Photos bigger than this are scaled down on opening: iPhones refuse larger canvases. */
const MAX_SIDE = 4000;

export type Photo = { url: string; width: number; height: number };
export type Page = { url: string; base64: string };

/** Opens a picture file, turned the right way up. Fails if the browser can't show it. */
export async function openPhoto(file: File): Promise<Photo> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    return { url, width: Math.round(img.naturalWidth * scale), height: Math.round(img.naturalHeight * scale) };
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
}

/** Cuts the page out of the photo, makes it flat and levels the staves. Corners go from 0 to 1 across the photo. */
export async function flatten({ url: source, width, height }: Photo, corners: Corners): Promise<Page> {
  const img = new Image();
  img.src = source;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const drawn = canvas.getContext("2d", { willReadFrequently: true })!;
  drawn.drawImage(img, 0, 0, width, height);
  const photo = drawn.getImageData(0, 0, width, height);
  canvas.width = canvas.height = 0; // gives the memory back right away, which iPhones need
  const flat = level(straighten(photo, corners.map((c) => ({ x: c.x * width, y: c.y * height })) as Corners));
  const out = document.createElement("canvas");
  out.width = flat.width;
  out.height = flat.height;
  const context = out.getContext("2d")!;
  const pixels = context.createImageData(flat.width, flat.height);
  pixels.data.set(flat.data);
  context.putImageData(pixels, 0, 0);
  const url = out.toDataURL("image/jpeg", 0.9);
  return { url, base64: url.slice(url.indexOf(",") + 1) };
}
