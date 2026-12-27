// Starts the model service. MODEL_KEY is the provider key; AI_ORIGINS lists the sites that use it.
import { createAsker } from "../ask/ask.ts";
import { createRater, DEFAULT_ESTIMATE_MODEL } from "../estimates/rate.ts";
import { createHomeworkChecker } from "../homework-check/check.ts";
import { createQuestionGenerator, DEFAULT_QUIZ_MODEL } from "../quiz/generate.ts";
import { createResearcher } from "../quiz/research.ts";
import { createReportWriter } from "../report/report.ts";
import { createPlanChecker } from "../plan-check/check.ts";
import { startHosted } from "../start.ts";
import { createProposer } from "../test-dates/propose.ts";
import { aiHandler } from "./service.ts";

const apiKey = process.env.MODEL_KEY;
if (!apiKey) throw new Error("MODEL_KEY is not set.");
startHosted(
  aiHandler(
    {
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
      propose: createProposer({ apiKey, model: process.env.TEST_DATE_MODEL }),
      ask: createAsker({ apiKey, model: process.env.ASK_MODEL }),
      checkHomework: createHomeworkChecker({ apiKey, model: process.env.CHECK_MODEL }),
      report: createReportWriter({ apiKey, model: process.env.REPORT_MODEL }),
      planCheck: createPlanChecker({ apiKey, model: process.env.PLAN_CHECK_MODEL }),
    },
    (process.env.AI_ORIGINS ?? "").split(",").filter(Boolean),
  ),
  Number(process.env.PORT) || 8080,
  "Model service",
);
