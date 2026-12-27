// Google's own file picker, and the files the student chose in it. Talon can only open those files:
// the permission it uses covers nothing else in the student's Drive.

/** Loads when the student first asks for a file, never before. */
const SCRIPT = "https://apis.google.com/js/api.js";
const DRIVE = "https://www.googleapis.com/drive/v3/files/";
const FILE_MS = 45_000;
const LOAD_MS = 20_000;
const MAX_BYTES = 30 * 1024 * 1024;

/** What Google's own documents are turned into, and the ending that says so. */
const EXPORTS: Record<string, [type: string, ending: string]> = {
  "application/vnd.google-apps.document": ["text/plain", ".txt"],
  "application/vnd.google-apps.presentation": ["text/plain", ".txt"],
  "application/vnd.google-apps.spreadsheet": ["text/csv", ".csv"],
};

export interface Picked {
  id: string;
  name: string;
  mimeType: string;
}
/** A file's contents. `as` is the name that says what kind of file it is. */
export interface FoundFile {
  name: string;
  as?: string;
  /** Nothing when it couldn't be opened. */
  bytes?: Uint8Array;
}

interface Builder {
  addView(view: unknown): Builder;
  enableFeature(feature: unknown): Builder;
  setOAuthToken(token: string): Builder;
  setDeveloperKey(key: string): Builder;
  setAppId(id: string): Builder;
  setOrigin(origin: string): Builder;
  setTitle(title: string): Builder;
  setCallback(callback: (data: { action?: string; docs?: Partial<Picked>[] }) => void): Builder;
  build(): { setVisible(on: boolean): void; dispose(): void };
}
interface Google {
  gapi?: {
    load(name: string, on: { callback(): void; onerror(): void; timeout: number }): void;
  };
  google?: {
    picker: {
      PickerBuilder: new () => Builder;
      DocsView: new () => { setFileIds(ids: string): unknown };
      Feature: { MULTISELECT_ENABLED: unknown };
      Action: { PICKED: string; CANCEL: string; ERROR?: string };
    };
  };
}

let loading: Promise<NonNullable<Google["google"]>["picker"]> | undefined;
function load() {
  const google = globalThis as Google;
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.onload = () =>
      google.gapi!.load("picker", { callback: resolve, onerror: reject, timeout: LOAD_MS });
    script.onerror = reject;
    document.head.append(script);
  }).then(
    () => google.google!.picker,
    () => {
      loading = undefined;
      throw new Error("Google's file list didn't open. Try again.");
    },
  );
  return loading;
}

/** Shows only the files attached to one assignment. Gives nothing when the student closes it. */
export async function pickFiles(options: {
  ids: string[];
  token: string;
  key: string;
  /** The project's number, which starts every client id. */
  app: string;
}): Promise<Picked[]> {
  const picker = await load();
  return new Promise((resolve, reject) => {
    const view = new picker.DocsView();
    view.setFileIds(options.ids.join(","));
    const shown = new picker.PickerBuilder()
      .addView(view)
      .enableFeature(picker.Feature.MULTISELECT_ENABLED)
      .setOAuthToken(options.token)
      .setDeveloperKey(options.key)
      .setAppId(options.app)
      .setOrigin(location.origin)
      .setTitle("Pick the files Talon can read")
      .setCallback(({ action, docs = [] }) => {
        const { PICKED, CANCEL, ERROR = "error" } = picker.Action;
        if (![PICKED, CANCEL, ERROR].includes(action ?? "")) return;
        shown.dispose();
        if (action === ERROR) return reject(new Error("Google's file list didn't open."));
        resolve(
          action === PICKED
            ? docs.flatMap(({ id, name, mimeType }) =>
                id && name ? [{ id, name, mimeType: mimeType ?? "" }] : [],
              )
            : [],
        );
      })
      .build();
    shown.setVisible(true);
  });
}

/** Downloads one picked file, straight from Google to this browser. Never throws. */
export async function download(
  file: Picked,
  token: string,
  fetchFn: (url: string, init?: RequestInit) => Promise<Response>,
): Promise<FoundFile> {
  const { name } = file;
  const [type, ending] = EXPORTS[file.mimeType] ?? [];
  const path = `${DRIVE}${encodeURIComponent(file.id)}`;
  const query = type
    ? `/export?${new URLSearchParams({ mimeType: type })}`
    : "?alt=media&supportsAllDrives=true";
  try {
    const reply = await fetchFn(path + query, {
      headers: { authorization: `Bearer ${token}` },
      credentials: "omit",
      cache: "no-store",
      signal: AbortSignal.timeout(FILE_MS),
    });
    if (!reply.ok || Number(reply.headers.get("content-length")) > MAX_BYTES) return { name };
    const bytes = new Uint8Array(await reply.arrayBuffer());
    return { name, bytes, ...(ending ? { as: name + ending } : {}) };
  } catch {
    return { name };
  }
}
