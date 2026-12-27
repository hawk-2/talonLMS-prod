// Files the student adds to an assignment: ones they saved, photos of a textbook's pages, or ones
// they pick from Google Classroom. They're read on this device, and only their words are kept.
import { addFiles, sizeOf } from "../core/files/index.ts";
import type { Assignment, AttachedFile } from "../core/records/index.ts";
import { accountOf, googleFiles, readFiles } from "./live.ts";
import type { TalonApp } from "./main.ts";
import type { FoundFile } from "./school/google-picker.ts";
import { list } from "./views/shared.ts";

/** Word, PowerPoint, PDF, text and photos. An iPhone turns its own photo format into JPEG for this. */
const ACCEPTS = ".pdf,.docx,.pptx,.txt,.md,.csv,image/jpeg,image/png,image/webp";
const MAX_BYTES = 30 * 1024 * 1024;
const MOST = 10;

export class AddedFiles {
  /** What to say under each assignment's buttons. */
  private notes: Record<string, string> = {};
  private busy = new Set<string>();
  /** Kept, because Safari can forget an input that isn't on the page before the student chooses. */
  private input?: HTMLInputElement;

  constructor(private app: TalonApp) {}

  note = (id: string) => this.notes[id] ?? "";
  working = (id: string) => this.busy.has(id);
  /** Whether Google has files for this one that Talon still can't read. */
  onGoogle = (a: Assignment) =>
    accountOf(a.id)?.id === "google" &&
    !!this.app.linkedAccounts.find((x) => x.id === "google")?.files &&
    !!a.files?.some((f) => !f.text && !f.added);

  /** Call this straight from the button press, or the browser won't open its file list. */
  choose(id: string) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ACCEPTS;
    input.multiple = true;
    input.onchange = () => {
      const files = [...(input.files ?? [])].slice(0, MOST);
      if (files.length)
        void this.add(id, async () =>
          Promise.all(
            files.map(async (f) => ({
              name: f.name,
              ...(f.size <= MAX_BYTES ? { bytes: new Uint8Array(await f.arrayBuffer()) } : {}),
            })),
          ),
        );
    };
    this.input = input;
    this.input.click();
  }
  /** Call this straight from the button press too, for Google's window. */
  fromGoogle = (id: string) => this.add(id, () => googleFiles(id));

  private say(id: string, text: string) {
    this.notes = { ...this.notes, [id]: text };
    this.app.requestUpdate();
  }
  private async add(id: string, find: () => Promise<FoundFile[]>) {
    if (this.busy.has(id)) return;
    this.busy.add(id);
    this.say(id, "");
    try {
      const found = await find();
      if (!found.length) return;
      this.say(id, `Reading ${found.length === 1 ? found[0]!.name : `${found.length} files`}…`);
      const read = await readFiles(found);
      const good = read.filter((file) => file.text);
      const bad = read.filter((file) => !file.text).map((file) => file.name);
      if (good.length) this.app.keepFiles(id, good);
      this.say(id, [this.told(good), this.missed(bad)].filter(Boolean).join(" "));
    } catch (error) {
      this.say(id, error instanceof Error ? error.message : "That didn't work. Try again.");
    } finally {
      this.busy.delete(id);
      this.app.requestUpdate();
    }
  }
  private told(files: AttachedFile[]) {
    if (!files.length) return "";
    const [only] = files;
    return files.length === 1
      ? `Talon read ${only!.name}${sizeOf(only!) ? ` (${sizeOf(only!)})` : ""}.`
      : `Talon read ${files.length} files.`;
  }
  private missed = (names: string[]) =>
    names.length
      ? `Talon couldn't read ${list(names)}. It reads print, not handwriting. For a photo, try again in good light.`
      : "";
}

/** The student's files stay when the assignment's page is read again. */
export const withAdded = (files: AttachedFile[], before: AttachedFile[] = []) =>
  addFiles(
    files,
    before.filter((file) => file.added),
  );
