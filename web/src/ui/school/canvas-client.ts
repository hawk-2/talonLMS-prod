// Asks Canvas for things with the student's own access token. The token only ever goes to an
// https address on instructure.com, which is checked before every request.
import type { Send } from "../relay.ts";

/** A school's Canvas address, or a page on it, reduced to its host. */
export function canvasHost(text: string): string | undefined {
  try {
    const typed = text.trim();
    const url = new URL(/^[a-z]+:\/\//i.test(typed) ? typed : `https://${typed}`);
    return isCanvas(url) ? url.hostname : undefined;
  } catch {
    return undefined;
  }
}
const isCanvas = (url: URL) =>
  isPrivate(url) && /^(?:[a-z0-9-]+\.)+instructure\.com$/.test(url.hostname);
/** Encrypted, on the usual port, with no login in the address. */
const isPrivate = (url: URL) =>
  url.protocol === "https:" && !url.username && !url.password && !url.port;

/**
 * `rejected`: the token no longer works. `denied`: it works, but not for this. `unavailable`:
 * nothing useful came back, so it's worth another try.
 */
export class CanvasError extends Error {
  constructor(readonly kind: "rejected" | "denied" | "unavailable") {
    super(kind);
  }
}

const MAX_HOPS = 5;
/** A hundred things each. A class with more than this many pages is said to have failed. */
const MAX_PAGES = 10;
const MAX_JSON = 16 * 1024 * 1024;
export const MAX_FILE = 20 * 1024 * 1024;

async function bytesOf(body: ReadableStream<Uint8Array> | null, max: number, signal: AbortSignal) {
  const reader = body?.getReader();
  if (!reader) return new Uint8Array();
  const stop = () => void reader.cancel().catch(() => {});
  const late = new Promise<never>((_, reject) => {
    const end = () => {
      stop();
      reject(new CanvasError("unavailable"));
    };
    if (signal.aborted) end();
    else signal.addEventListener("abort", end, { once: true });
  });
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await Promise.race([reader.read(), late]);
    if (done) break;
    size += value.length;
    if (size > max) {
      stop();
      return undefined;
    }
    parts.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}

/** The address of the next page, from a Link header. */
const nextPage = (header: string | null) =>
  /<([^>]*)>\s*;[^,<]*\brel="?next\b/i.exec(header ?? "")?.[1];

export class CanvasClient {
  constructor(
    private host: string,
    private token: string,
    private send: Send,
    private signal: AbortSignal,
  ) {}

  /**
   * Follows redirects itself. A file is kept on another company's server, so those may leave
   * Canvas, and from then on the token stays behind.
   */
  private async open(address: string, leaves: boolean) {
    let url = new URL(address);
    let trusted = true;
    for (let hop = 0; hop < MAX_HOPS; hop++) {
      trusted &&= isCanvas(url);
      if (!trusted && !(leaves && isPrivate(url))) throw new CanvasError("unavailable");
      const headers: [string, string][] = trusted
        ? [
            // Some ids are too long for a JavaScript number, so they're asked for as text.
            ["accept", "application/json+canvas-string-ids"],
            ["authorization", `Bearer ${this.token}`],
          ]
        : [["accept", "*/*"]];
      const reply = await this.send(url.href, headers, this.signal);
      if (reply.status < 300 || reply.status >= 400) return { reply, url };
      await reply.body?.cancel();
      url = new URL(reply.headers.get("location") ?? "", url);
    }
    throw new CanvasError("unavailable");
  }

  private async page(address: string): Promise<{ value: unknown; next?: string }> {
    try {
      const { reply, url } = await this.open(address, false);
      const bytes = await bytesOf(reply.body, MAX_JSON, this.signal);
      const text = new TextDecoder().decode(bytes);
      if (reply.status === 401) throw new CanvasError("rejected");
      // Canvas also answers 403 to someone who asks too often.
      if (reply.status === 403 && /rate limit/i.test(text)) throw new CanvasError("unavailable");
      if (reply.status === 403 || reply.status === 404) throw new CanvasError("denied");
      if (reply.status !== 200 || !bytes) throw new CanvasError("unavailable");
      const next = nextPage(reply.headers.get("link"));
      return { value: JSON.parse(text), ...(next ? { next: new URL(next, url).href } : {}) };
    } catch (error) {
      throw error instanceof CanvasError ? error : new CanvasError("unavailable");
    }
  }

  private url = (path: string) => `https://${this.host}/api/v1/${path}`;

  /** Throws `rejected` when the token doesn't work. */
  async self(): Promise<void> {
    const { value } = await this.page(this.url("users/self"));
    if (!(value as { id?: unknown } | null)?.id) throw new CanvasError("unavailable");
  }

  /** Canvas gives the same answer to a dead token and to a page a student can't open. */
  private async tell<T>(work: Promise<T>): Promise<T> {
    try {
      return await work;
    } catch (error) {
      if (!(error instanceof CanvasError) || error.kind !== "rejected") throw error;
      await this.self();
      throw new CanvasError("denied");
    }
  }

  one = (path: string): Promise<unknown> =>
    this.tell(this.page(this.url(path)).then((p) => p.value));

  list = (path: string): Promise<unknown[]> => this.tell(this.pages(path));

  private async pages(path: string): Promise<unknown[]> {
    const all: unknown[] = [];
    let next: string | undefined = this.url(path);
    for (let n = 0; next; n++) {
      if (n === MAX_PAGES) throw new CanvasError("unavailable");
      const page: { value: unknown; next?: string } = await this.page(next);
      if (!Array.isArray(page.value)) throw new CanvasError("unavailable");
      all.push(...(page.value as unknown[]));
      next = page.next;
    }
    return all;
  }

  /** A file's bytes. Nothing if it's locked, gone or too big. */
  async file(id: string): Promise<Uint8Array | undefined> {
    let about: { url?: unknown; size?: unknown };
    try {
      about = ((await this.one(`files/${id}`)) ?? {}) as typeof about;
    } catch (error) {
      if (error instanceof CanvasError && error.kind === "denied") return undefined;
      throw error;
    }
    if (typeof about.url !== "string" || !about.url || Number(about.size) > MAX_FILE)
      return undefined;
    try {
      const { reply } = await this.open(about.url, true);
      if (reply.status === 200) return await bytesOf(reply.body, MAX_FILE, this.signal);
      await reply.body?.cancel();
      if (reply.status >= 400 && reply.status < 500 && reply.status !== 429) return undefined;
    } catch {
      // Said below.
    }
    throw new CanvasError("unavailable");
  }
}
