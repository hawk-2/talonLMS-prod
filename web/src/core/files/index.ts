import type { Assignment, AttachedFile } from "../records/index.ts";

/** The most file text kept for one assignment, across all its files. */
export const FILE_CHARS = 12_000;
/** Said about a file whose words aren't available, so nobody guesses what it holds. */
export const UNREAD = "Talon couldn't read what's inside.";

const count = (n: number, thing: string) =>
  `${n.toLocaleString("en-US")} ${thing}${n === 1 ? "" : "s"}`;

/** A file's length, such as "2 pages, 300 words". Empty when nobody knows it. */
export const sizeOf = ({ pages, words }: AttachedFile) =>
  [pages && count(pages, "page"), words && count(words, "word")].filter(Boolean).join(", ");
/** Whether only the start of the file was kept. */
export const cutShort = ({ words, text }: AttachedFile) =>
  !!text && !!words && text.split(/\s+/).length < words;

/** One file as the estimate sees it: its name and size, then its words. */
function described(file: AttachedFile): string {
  const size = sizeOf(file);
  const title = `Attached file: ${file.name}${size ? ` (${size})` : ""}`;
  if (!file.text) return `${title}. ${UNREAD}`;
  const rest = cutShort(file)
    ? "\n[The rest of this file isn't shown.]"
    : file.read
      ? `\n[Only the first ${count(file.read, "page")} could be read.]`
      : "";
  return `${title}\n${file.text}${rest}`;
}

/** The assignment with its files' words after the teacher's own. `none` is the filler for no text. */
export function withFiles<T extends Pick<Assignment, "instructions" | "files">>(
  assignment: T,
  none: string,
): T {
  if (!assignment.files?.length) return assignment;
  const own = assignment.instructions.trim();
  const parts = [own === none ? "" : own.slice(0, 7000), ...assignment.files.map(described)];
  return { ...assignment, instructions: parts.filter(Boolean).join("\n\n").slice(0, 20_000) };
}

/** Whether any file still has to be read. One that can't be read isn't tried again. */
export const filesWaiting = ({ files }: Pick<Assignment, "files">) =>
  !files ||
  files.some((file) => !file.text && !file.unreadable) ||
  // The student added these before the teacher's own page could be read.
  (files.length > 0 && files.every((file) => file.added));

/** A download can gain or lose its ending, or get a number for being the second copy. */
const stem = (name: string) =>
  name
    .toLowerCase()
    .replace(/\.(?:pdf|docx?|pptx?|txt|md|csv|jpe?g|png|webp)$/, "")
    .replace(/ ?\(\d+\)$/, "")
    .trim();

/** Puts the student's files with the teacher's. One that's a copy of a file Talon couldn't open takes its place. */
export function addFiles(files: AttachedFile[], added: AttachedFile[]): AttachedFile[] {
  const all = [...files];
  for (const file of added) {
    const same = all.findIndex(
      (f) => (f.added || !f.text) && (f.name === file.name || stem(f.name) === stem(file.name)),
    );
    if (same < 0) all.push(file);
    else all[same] = file;
  }
  return shareSpace(all);
}

/** Shares the space between an assignment's files, so a long first one can't hide the rest. */
export function shareSpace(files: AttachedFile[]): AttachedFile[] {
  let left = FILE_CHARS;
  let waiting = files.filter((file) => file.text).length;
  return files.map((file) => {
    if (!file.text) return file;
    const text = file.text.slice(0, Math.floor(left / waiting--)).trimEnd();
    left -= text.length;
    return { ...file, text };
  });
}

const ITEM = /^(?:\(?(?:\d{1,3}|[a-zA-Z])[.)]\s|[•●▪◦*–-]\s)/;

/** Joins a page's broken lines back into sentences, and starts a new line for each numbered item. */
export function joinLines(lines: string[]): string {
  let text = "";
  for (const raw of lines) {
    const line = raw.replace(/\s+/g, " ").trim();
    if (!line) {
      if (text && !text.endsWith("\n")) text += "\n";
    } else if (!text || text.endsWith("\n")) text += line;
    else if (ITEM.test(line) || /[.!?:]$/.test(text)) text += `\n${line}`;
    else if (/[a-z]-$/.test(text) && /^[a-z]/.test(line)) text = text.slice(0, -1) + line;
    else text += ` ${line}`;
  }
  return text.trim();
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

/** The words of one Word page or PowerPoint slide. Both mark paragraphs with a `p` tag. */
export const officeText = (xml: string) =>
  xml
    .replace(/<(?:w:tab|w:br|w:cr|a:br)\b[^>]*>/g, " ")
    .replace(/<\/(?:w|a):p>/g, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&#(x?)([0-9a-f]+);/gi, (all, hex: string, digits: string) => {
      const code = parseInt(digits, hex ? 16 : 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
    })
    .replace(/&(amp|lt|gt|quot|apos);/g, (_, name: string) => ENTITIES[name]!)
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n[ \n]*/g, "\n")
    .trim();
