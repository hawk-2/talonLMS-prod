// Runs Talon on your own homework. Settings come from the environment:
// TALON_GATEWAY and TALON_TEAM_CODE for Blackbaud, MERLIN_BIN and GOOGLE_CLIENT_FILE for Google
// Classroom, and MODEL_KEY for estimates and quizzes. Without MODEL_KEY, TALON_AI names a model
// service to use instead. All are optional.
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { createPlanChecker } from "../plan-check/check.ts";
import { createRater, DEFAULT_ESTIMATE_MODEL } from "../estimates/rate.ts";
import { createQuestionGenerator, DEFAULT_QUIZ_MODEL } from "../quiz/generate.ts";
import { createAsker } from "../ask/ask.ts";
import { createHomeworkChecker } from "../homework-check/check.ts";
import { createResearcher } from "../quiz/research.ts";
import { createReportWriter } from "../report/report.ts";
import { createProposer } from "../test-dates/propose.ts";
import { chromeSignIn } from "./chrome.ts";
import { merlinClassroom } from "./google.ts";
import { remoteAi } from "./remote.ts";
import { fileSession, startLiveServer } from "./server.ts";

const folder = process.env.TALON_DATA ?? join(homedir(), ".talon");
const apiKey = process.env.MODEL_KEY;
const server = await startLiveServer({
  port: Number(process.env.PORT) || 4190,
  gateway: process.env.TALON_GATEWAY?.replace(/\/+$/, ""),
  teamCode: process.env.TALON_TEAM_CODE,
  session: fileSession(folder),
  openSignIn: chromeSignIn({ profile: join(folder, "chrome") }),
  ...(process.env.MERLIN_BIN
    ? {
        classroom: merlinClassroom({
          bin: resolve(process.env.MERLIN_BIN),
          folder,
          clientFile: process.env.GOOGLE_CLIENT_FILE ?? join(homedir(), ".merlin", "client.json"),
        }),
      }
    : {}),
  webRoot: resolve(import.meta.dirname, "../../web/dist"),
  ...(apiKey
    ? {
        ai: {
          rater: createRater({
            apiKey,
            model: process.env.ESTIMATE_MODEL ?? DEFAULT_ESTIMATE_MODEL,
          }),
          generate: createQuestionGenerator({
            apiKey,
            model: process.env.QUIZ_MODEL ?? DEFAULT_QUIZ_MODEL,
          }),
          findArticle: createResearcher({
            apiKey,
            model: process.env.QUIZ_MODEL ?? DEFAULT_QUIZ_MODEL,
          }),
          planCheck: createPlanChecker({ apiKey, model: process.env.PLAN_CHECK_MODEL }),
          propose: createProposer({ apiKey, model: process.env.TEST_DATE_MODEL }),
          ask: createAsker({ apiKey, model: process.env.ASK_MODEL }),
          checkHomework: createHomeworkChecker({ apiKey, model: process.env.CHECK_MODEL }),
          report: createReportWriter({ apiKey, model: process.env.REPORT_MODEL }),
        },
      }
    : process.env.TALON_AI
      ? // No key here: the hosted model service answers instead.
        { ai: remoteAi(process.env.TALON_AI) }
      : {}),
});
// The address only. Never a key, a session or a student's work.
console.log(`Talon is running at ${server.url}/`);
// Leaving through `exit` also stops the Classroom reader this started.
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const)
  process.on(signal, () => process.exit(0));
