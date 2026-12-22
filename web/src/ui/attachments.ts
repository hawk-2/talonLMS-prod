// Turns a teacher's file into words, on the student's own device. The readers are large, so they
// load only when there's a file to read.
import { joinLines, officeText } from "../core/files/index.ts";
import type { AttachedFile } from "../core/records/index.ts";

/** A long packet's length is still counted, but only its first pages are read. */
const MAX_PAGES = 40;
const MAX_UNPACKED = 20 * 1024 * 1024;

type Contents = Pick<AttachedFile, "text" | "pages" | "words" | "unreadable">;

async function pdf(bytes: Uint8Array): Promise<Contents> {
  const [{ getDocument, GlobalWorkerOptions }, worker] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
  ]);
  GlobalWorkerOptions.workerSrc = worker.default;
  const loading = getDocument({ data: bytes, disableFontFace: true, verbosity: 0 });
  try {
    const document = await loading.promise;
    const pages: string[] = [];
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
      pages.push(joinLines([...lines, line]));
      page.cleanup();
    }
    return { pages: document.numPages, text: pages.filter(Boolean).join("\n") };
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

/** Goes by what the file holds, since a teacher can name it anything. */
export async function readFile(name: string, bytes: Uint8Array): Promise<Contents> {
  let found: Contents = {};
  try {
    if (starts(bytes, "%PDF")) found = await pdf(bytes);
    else if (starts(bytes, "PK")) found = await office(bytes);
    else if (/\.(?:txt|md|csv)$/i.test(name))
      found = { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes).trim() };
  } catch {
    // Damaged, locked with a password, or not what it claims to be.
  }
  const text = found.text?.replace(/\u0000/g, "").trim() ?? "";
  const words = text.match(/[\p{L}\p{N}]+/gu)?.length ?? 0;
  const pages = found.pages ? { pages: found.pages } : {};
  // A scan is pictures of pages, with at most a stray header to read.
  if (words < 5 * Math.min(found.pages ?? 1, MAX_PAGES)) return { ...pages, unreadable: true };
  return { ...pages, words, text };
}
