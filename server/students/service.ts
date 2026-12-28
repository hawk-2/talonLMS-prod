// What the site can ask of the student store. A school session says who is asking.
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import {
  createHandler,
  limiter,
  type GatewayHandler,
  type Reply,
  type RequestContext,
} from "@hawk2/rook";
import { isWorkProfile } from "../../web/src/core/flock/index.ts";
import { pushAddress } from "./alerts.ts";
import type { IdentifyCanvas } from "./canvas.ts";
import type { FlockEntry, LogRow, Store } from "./store.ts";

/** The student a session belongs to, or null when it's no longer good. Throws if the school can't be reached. */
export type Identify = (session: string) => Promise<string | null>;

const REMEMBER_MS = 10 * 60_000;
const MAX_REMEMBERED = 2000;

/** Asks the school server, scrambles the answer, and remembers it for ten minutes under a hash of the session. */
export function schoolIdentity(
  school: string,
  secret: string,
  ask: typeof fetch = fetch,
  now = Date.now,
): Identify {
  const known = new Map<string, { student: string; until: number }>();
  // Talon asks for several things as it opens, and they share one question to the school.
  const asking = new Map<string, Promise<string | null>>();
  const askSchool = async (session: string, key: string) => {
    const reply = await ask(`${school}/api/student-id`, {
      headers: { "x-talon-blackbaud-session": session },
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    if (reply.status === 401) return null;
    if (!reply.ok) throw new Error("The school server didn't answer.");
    const { student } = (await reply.json()) as { student?: unknown };
    if (typeof student !== "string" || !student) throw new Error("No student in the reply.");
    const scrambled = createHmac("sha256", secret).update(student).digest("hex");
    if (known.size >= MAX_REMEMBERED) known.delete(known.keys().next().value!);
    known.set(key, { student: scrambled, until: now() + REMEMBER_MS });
    return scrambled;
  };
  return async (session) => {
    const key = createHash("sha256").update(session).digest("hex");
    const hit = known.get(key);
    if (hit && hit.until > now()) return hit.student;
    known.delete(key);
    let answer = asking.get(key);
    if (!answer) {
      answer = askSchool(session, key).finally(() => asking.delete(key));
      asking.set(key, answer);
    }
    return answer;
  };
}

const text = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max;
const count = (v: unknown, max: number): v is number =>
  Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max;
const isRow = (v: unknown): v is LogRow => {
  const r = v as LogRow | null;
  return (
    !!r &&
    count(r.seq, 1e9) &&
    text(r.at, 40) &&
    text(r.what, 80) &&
    text(r.work, 400) &&
    text(r.detail, 4000)
  );
};
/** Letters, digits, spaces and simple marks, so a name can't hide or imitate another with odd characters. */
const NAME = /^[\p{L}\p{N}][\p{L}\p{N} .'_-]{0,18}[\p{L}\p{N}.]$/u;

function flockEntry(v: unknown): FlockEntry | string {
  const e = v as Record<string, unknown> | null;
  const name =
    typeof e?.name === "string" ? e.name.normalize("NFKC").trim().replace(/ +/g, " ") : "";
  if (!NAME.test(name)) return "Use 2 to 20 letters or numbers for your Flock name.";
  if (
    typeof e?.shown !== "boolean" ||
    !count(e.done, 100) ||
    !count(e.planned, 100) ||
    (e.state !== undefined && e.state !== "flying" && e.state !== "landed") ||
    (e.rating !== undefined && !count(e.rating, 10_000)) ||
    (e.look !== undefined && !(typeof e.look === "string" && /^[a-z]{3,12}$/.test(e.look))) ||
    (e.work !== undefined && !isWorkProfile(e.work))
  )
    return "Talon sent something Flock couldn't read.";
  return {
    name,
    shown: e.shown,
    state: e.state,
    done: e.done,
    planned: e.planned,
    rating: e.rating as number | undefined,
    look: e.look as string | undefined,
    work: e.work,
  };
}

/** Marks a device's own login, so it's never mistaken for a school session or sent to the school. */
const DEVICE = "talon_";

const bad = (error = "invalid"): Reply => ({ status: 400, body: { error } });
const parse = (body = ""): unknown => {
  try {
    return JSON.parse(body);
  } catch {
    return undefined;
  }
};

export interface StudentsOptions {
  store: Store;
  identify: Identify;
  /** Who a note signed by Google is about. Without it, Google can't vouch for a student. */
  identifyGoogle?: Identify;
  /** Whose Canvas token this is. Without it, Canvas can't vouch for a student. */
  identifyCanvas?: IdentifyCanvas;
  origins: readonly string[];
  /** The public half of the key that signs alerts. Without it, alerts are off. */
  alertKey?: string;
  now?: () => number;
}

export function studentsHandler({
  store,
  identify,
  identifyGoogle,
  identifyCanvas,
  origins,
  alertKey,
  now = Date.now,
}: StudentsOptions): GatewayHandler {
  const everyone = limiter({ max: 3000, windowMs: 60_000, now });
  const each = new Map<string, () => boolean>();
  const mayAsk = (student: string) => {
    if (each.size > 5000) each.clear();
    let mine = each.get(student);
    if (!mine) each.set(student, (mine = limiter({ max: 90, windowMs: 60_000, now })));
    return mine();
  };
  const who = async (login?: string) =>
    !login ? null : login.startsWith(DEVICE) ? store.deviceStudent(login) : school(login);
  const school = async (session: string) => {
    const account = await identify(session);
    return account && store.studentOf(account);
  };
  const signedIn =
    (run: (student: string, c: RequestContext) => Reply) =>
    async (c: RequestContext): Promise<Reply> => {
      const student = await who(c.session);
      if (!student) return { status: 401, body: { error: "Link your school first." } };
      if (!mayAsk(student)) return { status: 429, body: { error: "Too many requests." } };
      return run(student, c);
    };
  const route = (
    method: string,
    path: string,
    handler: (c: RequestContext) => Promise<Reply>,
    bodyLimit?: number,
  ) => ({ method, path, handler, bodyLimit, public: true, limiter: () => everyone() });

  return createHandler({
    // Hosted mode without a token of its own: every route checks the school session instead.
    teamToken: randomUUID(),
    webOrigins: origins,
    sessionHeader: "x-talon-blackbaud-session",
    healthCheck: true,
    now,
    routes: [
      route(
        "POST",
        "/students/device",
        async (c) => {
          const v = (parse(c.body) ?? {}) as {
            google?: unknown;
            canvas?: { address?: unknown; token?: unknown } | null;
            before?: unknown;
            others?: unknown;
            join?: unknown;
          };
          // Only a school account can vouch for a new device.
          if (c.session?.startsWith(DEVICE)) return bad();
          const account = text(v.google, 4096)
            ? ((await identifyGoogle?.(v.google)) ?? null)
            : text(v.canvas?.address, 300) && text(v.canvas.token, 300)
              ? ((await identifyCanvas?.(v.canvas.address, v.canvas.token)) ?? null)
            : c.session
              ? await identify(c.session)
              : null;
          if (!account) return { status: 401, body: { error: "Link your school first." } };
          if (!mayAsk(account)) return { status: 429, body: { error: "Too many requests." } };
          const before = text(v.before, 200) && v.before.startsWith(DEVICE) ? v.before : undefined;
          const token = DEVICE + randomBytes(32).toString("hex");
          const how = store.linkDevice(account, token, before, {
            join: v.join === true,
            ask: v.others === true && v.join === undefined,
          });
          if (how === "ask") return { status: 200, body: { ask: true } };
          return { status: 200, body: { token: how === "same" ? before : token, how } };
        },
        8192,
      ),
      route("DELETE", "/students/device", async (c) => {
        if (c.session?.startsWith(DEVICE)) store.removeDevice(c.session);
        return { status: 200, body: { ok: true } };
      }),
      route("GET", "/students/alerts", async () => ({
        status: 200,
        body: { key: alertKey ?? null },
      })),
      route(
        "PUT",
        "/students/alerts",
        signedIn((_, c) => {
          const address = pushAddress(parse(c.body));
          if (!alertKey || !address || !c.session!.startsWith(DEVICE)) return bad();
          store.setPush(c.session!, address);
          return { status: 200, body: { ok: true } };
        }),
        4096,
      ),
      route(
        "POST",
        "/students/log",
        signedIn((student, c) => {
          const v = parse(c.body) as { device?: unknown; rows?: unknown } | undefined;
          if (!text(v?.device, 40) || !v.device || !Array.isArray(v.rows) || v.rows.length > 500)
            return bad();
          if (!v.rows.every(isRow)) return bad();
          return store.addLog(student, v.device, v.rows)
            ? { status: 200, body: { ok: true } }
            : { status: 507, body: { error: "This log is full." } };
        }),
        1024 * 1024,
      ),
      route(
        "DELETE",
        "/students/log",
        signedIn((student) => (store.deleteLog(student), { status: 200, body: { ok: true } })),
      ),
      route(
        "GET",
        "/students/plan",
        signedIn((student, c) => {
          const have = Number(new URLSearchParams(c.query).get("have") || NaN);
          // A device that already has this one only needs to know that nothing changed.
          if (have === store.planRevision(student))
            return { status: 200, body: { owner: student, revision: have } };
          const plan = store.readPlan(student) ?? { revision: 0, data: null };
          return { status: 200, body: { owner: student, ...plan } };
        }),
      ),
      route(
        "PUT",
        "/students/plan",
        signedIn((student, c) => {
          const v = parse(c.body) as
            { base?: unknown; data?: unknown; owner?: unknown } | undefined;
          if (!count(v?.base, 1e9) || !v.data || typeof v.data !== "object") return bad();
          // The plan on this device was made by someone else.
          if (v.owner !== student) return { status: 403, body: { error: "not yours" } };
          const result = store.savePlan(student, v.base, v.data);
          return result.saved
            ? { status: 200, body: { owner: student, revision: result.revision } }
            : { status: 409, body: { owner: student, ...result.plan } };
        }),
        2 * 1024 * 1024,
      ),
      route("GET", "/students/flock", async (c) => {
        const student = await who(c.session).catch(() => null);
        return { status: 200, body: store.readFlock(student ?? undefined) };
      }),
      route(
        "PUT",
        "/students/flock",
        signedIn((student, c) => {
          const entry = flockEntry(parse(c.body));
          if (typeof entry === "string") return bad(entry);
          return store.setFlock(student, entry)
            ? { status: 200, body: store.readFlock(student) }
            : { status: 409, body: { error: "Someone already has that name. Pick another." } };
        }),
        4096,
      ),
    ],
  });
}
