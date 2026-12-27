// The model routes the hosted site uses: estimates, quizzes, test dates, changes to a
// plan, homework checks and written reports, behind one key.
// The site reaches them through its own address, so a browser never talks to this server directly.
import { randomUUID } from "node:crypto";
import { createHandler, limiter, type GatewayHandler, type Route } from "@hawk2/rook";
import type { PlanChecker } from "../../web/src/core/plan-check/index.ts";
import { planCheckRoute } from "../plan-check/server.ts";
import type { FindArticle, GenerateQuestions } from "../../web/src/core/learning/index.ts";
import type { Proposer } from "../../web/src/core/test-dates/index.ts";
import type { Asker } from "../../web/src/core/ask/index.ts";
import type { HomeworkChecker } from "../../web/src/core/homework-check/index.ts";
import type { ReportAsker } from "../../web/src/core/written-report/index.ts";
import { askRoute } from "../ask/server.ts";
import { estimateRoute } from "../estimates/server.ts";
import type { Rater } from "../estimates/rating.ts";
import { homeworkCheckRoute } from "../homework-check/server.ts";
import { articleRoute, quizRoute } from "../quiz/server.ts";
import { reportRoute } from "../report/server.ts";
import { testDatesRoute } from "../test-dates/server.ts";

export interface AiServices {
  planCheck: PlanChecker;
  rater: Rater;
  generate: GenerateQuestions;
  findArticle: FindArticle;
  propose: Proposer;
  ask: Asker;
  checkHomework: HomeworkChecker;
  report: ReportAsker;
}

/** Mock data's part of the daily budget, and what it may ask in a minute. Students keep the rest. */
const SAMPLE_SHARE = 0.4;
const SAMPLE_PER_MINUTE = 30;

/** Every route is open to anyone who can reach it, so all of them share one daily budget. */
export function aiRoutes(ai: AiServices, perDay = 1500, now = Date.now): Route[] {
  const today = limiter({ max: perDay, windowMs: 86_400_000, now });
  const sampleToday = limiter({ max: perDay * SAMPLE_SHARE, windowMs: 86_400_000, now });
  const sampleMinute = limiter({ max: SAMPLE_PER_MINUTE, windowMs: 60_000, now });
  // Checked first, so a refused look around uses up nothing a student needs.
  const sampleFits = () => sampleMinute() && sampleToday();
  return [
    planCheckRoute(ai.planCheck),
    estimateRoute(ai.rater),
    quizRoute(ai.generate),
    articleRoute(ai.findArticle),
    testDatesRoute(ai.propose),
    askRoute(ai.ask),
    homeworkCheckRoute(ai.checkHomework),
    reportRoute(ai.report),
  ].map((route) => ({
    ...route,
    public: true,
    limiter: (context) =>
      (context.headers["x-talon-sample"] === undefined || sampleFits()) &&
      (route.limiter ? route.limiter(context) : true) &&
      today(),
  }));
}

export function aiHandler(ai: AiServices, webOrigins: readonly string[]): GatewayHandler {
  // Hosted mode skips the localhost-only checks. The routes are public, so this token is never asked for.
  return createHandler({
    teamToken: randomUUID(),
    webOrigins,
    routes: aiRoutes(ai),
    healthCheck: true,
  });
}
