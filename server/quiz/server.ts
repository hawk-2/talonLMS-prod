import { createGatewayServer, createHandler, limiter, type Route } from "@hawk2/rook";
import type { AddressInfo } from "node:net";
import type { FindArticle, GenerateQuestions } from "../../web/src/core/learning/index.ts";

export function quizRoute(generate: GenerateQuestions): Route {
  const allow = limiter({ max: 60, windowMs: 60_000 });
  return {
    method: "POST",
    path: "/quiz",
    bodyLimit: 64000,
    limiter: () => allow(),
    handler: async ({ body }) => {
      try {
        const value: unknown = JSON.parse(body ?? "");
        if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
        const v = value as Record<string, unknown>;
        const a = v.assignment as Record<string, unknown> | undefined;
        const s = v.source as Record<string, unknown> | undefined;
        if (
          !a ||
          !s ||
          typeof a.id !== "string" ||
          typeof a.instructions !== "string" ||
          typeof a.course !== "string" ||
          typeof a.type !== "string" ||
          typeof a.title !== "string" ||
          typeof s.id !== "string" ||
          typeof s.text !== "string" ||
          s.assignmentId !== a.id ||
          !["assignment", "pasted", "wikipedia"].includes(s.kind as string) ||
          !Array.isArray(v.avoid) ||
          !v.avoid.every((x) => typeof x === "string") ||
          !Array.isArray(v.previous) ||
          !Number.isInteger(v.count) ||
          (v.count as number) < 1 ||
          (v.count as number) > 3
        )
          throw new Error();
        const questions = await generate(value as Parameters<GenerateQuestions>[0]).catch(() => []);
        return { status: 200, body: { questions } };
      } catch {
        return { status: 400, body: { error: "Invalid quiz request" } };
      }
    },
  };
}
/** Looks up an article for finished work that has no study text of its own. */
export function articleRoute(find: FindArticle): Route {
  const allow = limiter({ max: 60, windowMs: 60_000 });
  return {
    method: "POST",
    path: "/quiz/article",
    bodyLimit: 64000,
    limiter: () => allow(),
    handler: async ({ body }) => {
      try {
        const value: unknown = JSON.parse(body ?? "");
        if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
        const { id, title, course, type, instructions } = value as Record<string, unknown>;
        if (
          typeof id !== "string" ||
          !id.trim() ||
          id.length > 200 ||
          typeof title !== "string" ||
          typeof course !== "string" ||
          typeof type !== "string" ||
          typeof instructions !== "string"
        )
          throw new Error();
        const source = await find({ id, title, course, type, instructions }).catch(() => null);
        return { status: 200, body: { source } };
      } catch {
        return { status: 400, body: { error: "Invalid article request" } };
      }
    },
  };
}
export function quizHandler(generate: GenerateQuestions, find: FindArticle) {
  return createHandler({
    webOrigins: [],
    routes: [quizRoute(generate), articleRoute(find)],
    healthCheck: true,
  });
}
export async function startQuizServer(options: {
  generate: GenerateQuestions;
  findArticle: FindArticle;
  port?: number;
}) {
  const server = createGatewayServer(quizHandler(options.generate, options.findArticle));
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(options.port ?? 4188, "127.0.0.1", () => resolve());
  });
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
