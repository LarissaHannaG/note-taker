import { level } from "./level";
import { cuts } from "./rows";
import { straighten, type Corners } from "./straighten";

/** Photos bigger than this are scaled down on opening: iPhones refuse larger canvases. */
const MAX_SIDE = 4000;

/**
 * Claude sees pictures up to this size without shrinking them. Smaller ones are enlarged: small note heads
 * are then read much more reliably, and faster.
 */
const SIDE = 2560;
const AREA = 3_700_000;
const BIGGEST = 2;

export type Photo = { url: string; width: number; height: number };
/** `pieces` are the pictures that get read, from top to bottom: the rows of a full page, or the whole page. */
export type Page = { url: string; pieces: string[] };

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

/** Cuts the page out of the photo, makes it flat, levels the staves and divides it into rows. Corners go from 0 to 1 across the photo. */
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
  const edges = [0, ...cuts(flat), flat.height];
  const pieces = edges.slice(1).map((bottom, i) => {
    const height = bottom - edges[i];
    const scale = Math.min(BIGGEST, SIDE / Math.max(flat.width, height), Math.sqrt(AREA / (flat.width * height)));
    const piece = document.createElement("canvas");
    piece.width = Math.round(flat.width * scale);
    piece.height = Math.round(height * scale);
    const drawn = piece.getContext("2d")!;
    drawn.imageSmoothingQuality = "high";
    drawn.drawImage(out, 0, edges[i], flat.width, height, 0, 0, piece.width, piece.height);
    const picture = piece.toDataURL("image/jpeg", 0.9);
    piece.width = piece.height = 0;
    return picture.slice(picture.indexOf(",") + 1);
  });
  out.width = out.height = 0;
  return { url, pieces };
}
