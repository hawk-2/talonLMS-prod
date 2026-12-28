// Starts the student service. STUDENT_SECRET scrambles ids, so changing it cuts everyone off from their data.
import { Database } from "bun:sqlite";
import { startHosted } from "../start.ts";
import { sendDue, webPushSender } from "./alerts.ts";
import { canvasIdentity } from "./canvas.ts";
import { googleIdentity } from "./google.ts";
import { schoolIdentity, studentsHandler } from "./service.ts";
import { createStore } from "./store.ts";

const { SCHOOL_SERVER, STUDENT_SECRET, STUDENT_DB, STUDENT_ORIGINS, PORT } = process.env;
const { GOOGLE_CLIENT } = process.env;
const { ALERT_PUBLIC_KEY, ALERT_PRIVATE_KEY, ALERT_SITE } = process.env;
if (!SCHOOL_SERVER || !STUDENT_SECRET || !STUDENT_DB)
  throw new Error("Set SCHOOL_SERVER, STUDENT_SECRET and STUDENT_DB.");
const store = createStore(new Database(STUDENT_DB));
startHosted(
  studentsHandler({
    store,
    alertKey: ALERT_PRIVATE_KEY && ALERT_SITE ? ALERT_PUBLIC_KEY : undefined,
    identify: schoolIdentity(SCHOOL_SERVER, STUDENT_SECRET),
    identifyGoogle: GOOGLE_CLIENT ? googleIdentity(GOOGLE_CLIENT, STUDENT_SECRET) : undefined,
    identifyCanvas: canvasIdentity(STUDENT_SECRET),
    origins: (STUDENT_ORIGINS ?? "").split(",").filter(Boolean),
  }),
  Number(PORT) || 8080,
  "Student service",
);
if (ALERT_PUBLIC_KEY && ALERT_PRIVATE_KEY && ALERT_SITE) {
  const send = webPushSender(ALERT_SITE, ALERT_PUBLIC_KEY, ALERT_PRIVATE_KEY);
  setInterval(() => void sendDue(store, send).catch(() => console.error("Alerts failed.")), 2000);
}
