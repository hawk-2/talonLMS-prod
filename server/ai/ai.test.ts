import { describe, expect, test } from "bun:test";
import { createGatewayServer } from "@hawk2/rook";
import type { AddressInfo } from "node:net";
import { remoteAi } from "../live/remote.ts";
import { aiHandler, aiRoutes, type AiServices } from "./service.ts";

const rating = { complexity: 5, volume: 4, reason: "Six questions at the end of the chapter." };
const assignment = {
  title: "Titration reading",
  course: "Chemistry",
  type: "reading",
  instructions: "Read the chapter on titration and answer the six questions at the end.",
};

const fake = (calls: string[]): AiServices => ({
  rater: async () => (calls.push("rate"), rating),
  planCheck: async () => (calls.push("plan"), null),
  generate: async () => (calls.push("quiz"), []),
  findArticle: async () => (calls.push("article"), null),
  propose: async () => (calls.push("dates"), []),
  ask: async () => (calls.push("ask"), { change: "break", minutes: 10 }),
  checkHomework: async () => (calls.push("check"), { answer: "no", reason: "It is a game." }),
  report: async () => (calls.push("report"), null),
});

async function serve(ai: AiServices, origins: string[] = []) {
  const server = createGatewayServer(aiHandler(ai, origins));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { url, close: () => new Promise<void>((resolve) => server.close(() => resolve())) };
}

describe("model service", () => {
  test("answers estimates with no token, from any host name", async () => {
    const calls: string[] = [];
    const s = await serve(fake(calls));
    try {
      const reply = await fetch(`${s.url}/estimate`, {
        method: "POST",
        headers: { "content-type": "application/json", host: "talon-ai.fly.dev" },
        body: JSON.stringify(assignment),
      });
      expect(reply.status).toBe(200);
      expect(await reply.json()).toMatchObject({ ok: true, rating });
      expect((await fetch(`${s.url}/healthz`)).status).toBe(200);
    } finally {
      await s.close();
    }
  });

  test("mock data can't use up what students need", () => {
    const sample = { "x-talon-sample": "1" };
    const allowed = (perDay: number, headers = {}) => {
      const estimate = aiRoutes(fake([]), perDay).find((r) => r.path === "/estimate")!;
      const ask = (sent: object) => estimate.limiter!({ headers: { ...sent } });
      const count = (sent: object) => Array.from({ length: 40 }, () => ask(sent)).filter(Boolean);
      return [count(headers).length, count({}).length];
    };
    // 30 in a minute, then 40% of the day. Refused ones leave the rest to students.
    expect(allowed(1500, sample)[0]).toBe(30);
    expect(allowed(50, sample)).toEqual([20, 30]);
  });

  test("a local copy with no key reaches it through remoteAi", async () => {
    const calls: string[] = [];
    const s = await serve(fake(calls));
    try {
      const remote = remoteAi(`${s.url}/`);
      expect(await remote.rater(assignment)).toMatchObject(rating);
      expect(
        await remote.propose(
          {
            id: "a",
            course: "Chemistry",
            text: "Test on Friday",
            postedAt: "2026-12-21T15:00:00Z",
            where: "Announcements",
          },
          "America/New_York",
        ),
      ).toEqual([]);
      const empty = {
        otherBreaks: { count: 0, minutes: 0 },
        rating: null,
        quiz: [],
        tips: [],
        next: [],
      };
      const work = { title: "Titration reading", course: "Chemistry", kind: "reading" as const };
      const done = { planned: 30, worked: 30, finished: true, breaks: 0, breakMinutes: 0 };
      expect(await remote.report({ ...empty, work: [{ ...work, ...done }] })).toBeNull();
      expect(
        await remote.checkHomework({
          text: "A video on titration",
          titles: [],
          work: [{ id: "a", title: "Titration reading", course: "Chemistry", instructions: "" }],
        }),
      ).toEqual({ answer: "no", reason: "It is a game." });
      expect(calls).toEqual(["rate", "dates", "report", "check"]);
    } finally {
      await s.close();
    }
  });

  test("a plan check reaches the service from a copy with no key", async () => {
    const calls: string[] = [];
    const s = await serve(fake(calls));
    try {
      const block = { id: "b1", title: "Titration reading", course: "Chemistry" };
      const blocks = [{ ...block, start: 960, end: 990 }];
      const plan = { day: "2026-12-20", blocks, events: [], warnings: [] };
      expect(await remoteAi(s.url).planCheck(plan)).toBeNull();
      expect(calls).toEqual(["plan"]);
    } finally {
      await s.close();
    }
  });

  test("remoteAi answers like a missing model when the service is down", async () => {
    const remote = remoteAi("http://127.0.0.1:1");
    expect(await remote.rater(assignment)).toBeNull();
    expect(await remote.propose({} as never, "UTC")).toBeNull();
    expect(await remote.generate({} as never)).toEqual([]);
    expect(await remote.findArticle({ ...assignment, id: "a" })).toBeNull();
  });
});
