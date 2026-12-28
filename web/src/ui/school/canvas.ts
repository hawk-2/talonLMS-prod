// Reads Canvas with an access token the student makes there. The token and the school's address
// are kept in this browser: they're never logged and never part of the plan. Talon's student service
// gets the token only to ask Canvas whose it is, and doesn't keep it.
import type { SchoolHomework } from "../../core/live/index.ts";
import { openRelay, type Send } from "../relay.ts";
import { zone } from "../time.ts";
import { CanvasClient, CanvasError, canvasHost } from "./canvas-client.ts";
import { announcementOf, assignmentOf, filesOf, plainText } from "./canvas-map.ts";
import type { SchoolReader } from "./reader.ts";

export const CANVAS_KEY = "talon-canvas";
const SOURCE = { id: "canvas", name: "Canvas" };
const DAY = 86_400_000;
/** Classes read at once. Canvas slows down someone who asks for more. */
const AT_ONCE = 4;
/** How many classes fit in one request for announcements. */
const ASKED_TOGETHER = 10;

export const CANVAS_STOPPED = "Canvas stopped accepting your access token. Link Canvas again.";
const LINK_FIRST = "Link Canvas first.";

/** An empty token is one that stopped working. The address is kept so it's filled in next time. */
interface Saved {
  address: string;
  token: string;
  /** Linked since the page began to say that Talon's server checks the token. Older ones never go there. */
  vouches?: boolean;
}
interface Options {
  /** Opens the way to Canvas. Tests put their own here. */
  connect: () => Promise<Send>;
  storage: () => Pick<Storage, "getItem" | "setItem" | "removeItem">;
  now?: () => Date;
  timeZone?: string;
}
export interface CanvasReader extends SchoolReader {
  /** Checks the token with Canvas, then keeps it. Throws a message the student can read. */
  link(address: string, token: string, signal?: AbortSignal): Promise<void>;
  /** The school's address, kept after a token stops working. */
  address(): string;
  /** A token was linked and Canvas no longer takes it. */
  stopped(): boolean;
  /** What Talon's server needs to ask Canvas who linked. */
  proof(): { address: string; token: string } | undefined;
}

const failure = (message: string): SchoolHomework => ({
  sources: [{ ...SOURCE, ok: false, message }],
  assignments: [],
  announcements: [],
});

/** Runs a few at a time and gives the results in order. */
async function each<T, R>(items: T[], work: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  let next = 0;
  const run = async () => {
    for (let i = next++; i < items.length; i = next++) results[i] = await work(items[i]!);
  };
  await Promise.all(Array.from({ length: AT_ONCE }, run));
  return results;
}

export function createCanvas({
  connect,
  storage,
  now = () => new Date(),
  timeZone = zone,
}: Options): CanvasReader {
  // Some cross-site frames can't use browser storage. The link then lasts until the page closes.
  let temporary: Saved | undefined;
  const saved = (): Saved | undefined => {
    if (temporary) return temporary;
    try {
      const value = JSON.parse(storage().getItem(CANVAS_KEY) ?? "null") as Partial<Saved> | null;
      return value && typeof value.token === "string" && canvasHost(value.address ?? "")
        ? {
            address: value.address!,
            token: value.token,
            ...(value.vouches === true ? { vouches: true } : {}),
          }
        : undefined;
    } catch {
      return undefined;
    }
  };
  const save = (value: Saved) => {
    try {
      storage().setItem(CANVAS_KEY, JSON.stringify(value));
      temporary = undefined;
    } catch {
      temporary = value;
    }
  };

  /** Asks with the saved token. One that stopped working is dropped, unless it was just replaced. */
  async function ask<T>(ms: number, work: (client: CanvasClient, host: string) => Promise<T>) {
    const account = saved();
    if (!account?.token) throw new Error(LINK_FIRST);
    const signal = AbortSignal.timeout(ms);
    try {
      const send = await connect();
      return await work(
        new CanvasClient(account.address, account.token, send, signal),
        account.address,
      );
    } catch (error) {
      if (error instanceof CanvasError && error.kind === "rejected") {
        if (saved()?.token === account.token) save({ address: account.address, token: "" });
        throw new Error(CANVAS_STOPPED);
      }
      throw new Error("Canvas couldn't be read. Try Refresh.");
    }
  }

  async function everything(client: CanvasClient): Promise<SchoolHomework> {
    const today = now();
    const listed = (await client.list(
      "courses?enrollment_type=student&enrollment_state=active&per_page=100",
    )) as Record<string, unknown>[];
    // Canvas lists a class that's closed to the student with only its id.
    const courses = listed.flatMap((c) =>
      c?.id && typeof c.name === "string" && c.name.trim() && !c.access_restricted_by_date
        ? [{ id: String(c.id), name: c.name.trim() }]
        : [],
    );
    const names = new Map(courses.map((c) => [c.id, c.name]));
    let missed = false;
    /** A class can turn a page off, which is an answer. Anything else is a failed read. */
    const optional = async (path: string): Promise<unknown[]> => {
      try {
        return await client.list(path);
      } catch (error) {
        if (!(error instanceof CanvasError) || error.kind === "rejected") throw error;
        if (error.kind === "unavailable") missed = true;
        return [];
      }
    };
    const assignments = await each(courses, async (course) =>
      (
        await optional(
          `courses/${course.id}/assignments?${new URLSearchParams({ "include[]": "submission", per_page: "100" })}`,
        )
      ).flatMap((a) => assignmentOf(a as object, course, today, timeZone) ?? []),
    );
    const groups = Array.from({ length: Math.ceil(courses.length / ASKED_TOGETHER) }, (_, i) =>
      courses.slice(i * ASKED_TOGETHER, (i + 1) * ASKED_TOGETHER),
    );
    const announcements = await each(groups, async (group) => {
      const query = new URLSearchParams({
        start_date: new Date(today.getTime() - 30 * DAY).toISOString(),
        end_date: today.toISOString(),
        active_only: "true",
        per_page: "100",
      });
      for (const c of group) query.append("context_codes[]", `course_${c.id}`);
      return (await optional(`announcements?${query}`)).flatMap((n) =>
        announcementOf(n as object, names),
      );
    });
    return {
      sources: [
        missed
          ? { ...SOURCE, ok: false, message: "Some of Canvas couldn't be read. Try Refresh." }
          : { ...SOURCE, ok: true },
      ],
      assignments: assignments.flat(),
      announcements: announcements.flat(),
      materials: courses.map((c) => ({ course: c.name })),
    };
  }

  return {
    source: SOURCE,
    ready: async () => true,
    linked: () => Boolean(saved()?.token),
    address: () => saved()?.address ?? "",
    stopped: () => saved()?.token === "",
    proof() {
      const account = saved();
      return account?.token && account.vouches
        ? { address: account.address, token: account.token }
        : undefined;
    },
    async link(address, token, signal) {
      const host = canvasHost(address);
      if (!host)
        throw new Error("Enter your school's Canvas address. It has to end in .instructure.com.");
      const typed = token.trim();
      if (!/^[\x21-\x7e]{10,300}$/.test(typed))
        throw new Error("That isn't a whole access token. Copy it from Canvas again.");
      const limit = AbortSignal.timeout(25_000);
      try {
        const send = await connect();
        await new CanvasClient(
          host,
          typed,
          send,
          signal ? AbortSignal.any([signal, limit]) : limit,
        ).self();
      } catch (error) {
        throw new Error(
          error instanceof CanvasError && error.kind === "rejected"
            ? "Canvas didn't accept that token. Copy it again, or make a new one."
            : "Talon couldn't reach Canvas. Check the address, then try again.",
        );
      }
      if (!signal?.aborted) save({ address: host, token: typed, vouches: true });
    },
    async unlink() {
      temporary = undefined;
      try {
        storage().removeItem(CANVAS_KEY);
      } catch {
        /* Nothing was stored. */
      }
    },
    async read() {
      try {
        return await ask(90_000, everything);
      } catch (error) {
        return failure((error as Error).message);
      }
    },
    async assignment(id) {
      const [, course, assignment] = /^canvas:(\d+):(\d+)$/.exec(id) ?? [];
      if (!course) throw new Error("That isn't from Canvas.");
      return ask(20_000, async (client, host) => {
        const a = (await client.one(`courses/${course}/assignments/${assignment}`)) as object;
        const files = filesOf(a, host);
        const instructions = plainText((a as { description?: unknown }).description);
        return {
          ...(instructions ? { instructions } : {}),
          resources: files.map((f) => f.name),
          files,
        };
      });
    },
    async file(id) {
      const file = /^canvas:file:(\d+(?:~\d+)?)$/.exec(id)?.[1];
      return file ? ask(45_000, (client) => client.file(file)) : undefined;
    },
  };
}

export const canvasReader = createCanvas({
  connect: () => openRelay("This copy of Talon can't read Canvas yet."),
  storage: () => localStorage,
});
