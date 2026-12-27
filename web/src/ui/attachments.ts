// Turns a teacher's file into words, on the student's own device. The readers are large, so they
// load only when there's a file to read.
import { FILE_CHARS, joinLines, officeText } from "../core/files/index.ts";
import type { AttachedFile } from "../core/records/index.ts";

/** A long packet's length is still counted, but only its first pages are read. */
const MAX_PAGES = 40;
/** Reading a picture of a page takes seconds, so a scan stops at either of these. */
const MAX_SCANNED = 10;
const SCAN_MS = 40_000;
/** The long side of a page or photo, in pixels: about 200 dots an inch on paper. */
const SCAN_SIDE = 2200;
/** With fewer words than this, a page is taken for a picture of one. */
const FEW_WORDS = 5;
const MAX_UNPACKED = 20 * 1024 * 1024;

type Contents = Pick<AttachedFile, "text" | "pages" | "words" | "read" | "unreadable">;

const wordsIn = (text: string) => text.match(/[\p{L}\p{N}]+/gu)?.length ?? 0;

function blank(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  return canvas;
}

/** Scanners pack pages in formats a browser can't open. pdf.js asks for its own readers by name. */
class Decoders {
  async fetch({ filename }: { filename: string }): Promise<Uint8Array> {
    const { default: url } = await (filename === "jbig2.wasm"
      ? import("pdfjs-dist/wasm/jbig2.wasm?url")
      : filename === "openjpeg.wasm"
        ? import("pdfjs-dist/wasm/openjpeg.wasm?url")
        : Promise.reject(new Error(`Talon doesn't have ${filename}`)));
    return new Uint8Array(await (await fetch(url)).arrayBuffer());
  }
}

async function photo(bytes: Uint8Array): Promise<Contents> {
  // The browser turns a photo the way it was held.
  const picture = await createImageBitmap(new Blob([bytes as BlobPart]));
  const scale = Math.min(1, SCAN_SIDE / Math.max(picture.width, picture.height));
  const canvas = blank(picture.width * scale, picture.height * scale);
  canvas.getContext("2d")!.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  const { withReader } = await import("./scans.ts");
  return { text: await withReader((readPicture) => readPicture(canvas)) };
}

async function pdf(bytes: Uint8Array): Promise<Contents> {
  const [{ getDocument, GlobalWorkerOptions, OPS }, worker] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
  ]);
  GlobalWorkerOptions.workerSrc = worker.default;
  const loading = getDocument({
    data: bytes,
    disableFontFace: true,
    verbosity: 0,
    BinaryDataFactory: Decoders,
  });
  try {
    const document = await loading.promise;
    const pages: string[] = [];
    const pictures: number[] = [];
    for (let n = 1; n <= Math.min(document.numPages, MAX_PAGES); n++) {
      const page = await document.getPage(n);
      const { items } = await page.getTextContent();
      let line = "";
      const lines: string[] = [];
      for (const item of items) {
        if (!("str" in item)) continue;
        line += item.str;
        if (item.hasEOL) {
          lines.push(line);
          line = "";
        }
      }
      const text = joinLines([...lines, line]);
      pages.push(text);
      if (wordsIn(text) < FEW_WORDS) {
        const { fnArray } = await page.getOperatorList();
        const pictured = [
          OPS.paintImageXObject,
          OPS.paintImageMaskXObject,
          OPS.paintInlineImageXObject,
        ];
        if (fnArray.some((drawn) => pictured.includes(drawn))) pictures.push(n);
      }
      page.cleanup();
    }
    let read = pages.length;
    if (pictures.length) {
      const { withReader } = await import("./scans.ts");
      await withReader(async (readPicture) => {
        const started = performance.now();
        for (const [done, n] of pictures.entries()) {
          const kept = pages.slice(0, n - 1).join("\n").length;
          if (
            done &&
            (done >= MAX_SCANNED || kept >= FILE_CHARS || performance.now() - started > SCAN_MS)
          ) {
            // The pages after this one may have words of their own, but not all of them do.
            read = n - 1;
            return;
          }
          const page = await document.getPage(n);
          const { width, height } = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale: SCAN_SIDE / Math.max(width, height) });
          const canvas = blank(viewport.width, viewport.height);
          // Print pages draw even while Talon is in the background.
          await page.render({ canvas, viewport, intent: "print" }).promise;
          pages[n - 1] = (await readPicture(canvas)) || pages[n - 1]!;
          canvas.width = canvas.height = 0;
          page.cleanup();
        }
      });
    }
    return {
      pages: document.numPages,
      text: pages.slice(0, read).filter(Boolean).join("\n"),
      ...(read < document.numPages ? { read } : {}),
    };
  } finally {
    await loading.destroy();
  }
}

async function office(bytes: Uint8Array): Promise<Contents> {
  const { unzipSync, strFromU8 } = await import("fflate");
  let size = 0;
  const parts = unzipSync(bytes, {
    filter: ({ name, originalSize }) =>
      /^(?:word\/document|ppt\/slides\/slide\d+)\.xml$/.test(name) &&
      (size += originalSize) <= MAX_UNPACKED,
  });
  const names = Object.keys(parts).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  const text = names.map((name) => officeText(strFromU8(parts[name]!))).join("\n");
  return { text, ...(names[0]?.startsWith("ppt/") ? { pages: names.length } : {}) };
}

const starts = (bytes: Uint8Array, text: string) =>
  [...text].every((letter, i) => bytes[i] === letter.charCodeAt(0));

/** JPEG, PNG, GIF and WebP. */
const isPhoto = (bytes: Uint8Array) =>
  (bytes[0] === 0xff && bytes[1] === 0xd8) ||
  (bytes[0] === 0x89 && starts(bytes.subarray(1), "PNG")) ||
  starts(bytes, "GIF8") ||
  (starts(bytes, "RIFF") && starts(bytes.subarray(8), "WEBP"));

/** Goes by what the file holds, since a teacher can name it anything. */
export async function readFile(name: string, bytes: Uint8Array): Promise<Contents> {
  let found: Contents = {};
  try {
    if (starts(bytes, "%PDF")) found = await pdf(bytes);
    else if (starts(bytes, "PK")) found = await office(bytes);
    else if (isPhoto(bytes)) found = await photo(bytes);
    else if (/\.(?:txt|md|csv)$/i.test(name))
      found = { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes).trim() };
  } catch (error) {
    // Nothing is wrong with the file, so it isn't given up on.
    if (error instanceof Error && error.name === "ReaderMissing") throw error;
    // Damaged, locked with a password, or not what it claims to be.
  }
  const text = found.text?.replace(/\u0000/g, "").trim() ?? "";
  const words = wordsIn(text);
  const pages = found.pages ? { pages: found.pages } : {};
  // Handwriting or drawings, with at most a stray header to read.
  if (words < FEW_WORDS * (found.read ?? found.pages ?? 1)) return { ...pages, unreadable: true };
  return { ...pages, words, text, ...(found.read ? { read: found.read } : {}) };
}
