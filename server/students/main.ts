// Starts the student service. STUDENT_SECRET scrambles ids, so changing it cuts everyone off from their data.
import { Database } from "bun:sqlite";
import { quiet, startHosted } from "../start.ts";
import { sendDue, webPushSender } from "./alerts.ts";
import { canvasIdentity } from "./canvas.ts";
import { googleIdentity } from "./google.ts";
import { schoolIdentity, studentsHandler } from "./service.ts";
import { createStore } from "./store.ts";

const { SCHOOL_SERVER, STUDENT_SECRET, STUDENT_DB, STUDENT_ORIGINS, PORT } = process.env;
const { GOOGLE_CLIENT, STOP_WHEN_IDLE } = process.env;
const { ALERT_PUBLIC_KEY, ALERT_PRIVATE_KEY, ALERT_SITE } = process.env;
if (!SCHOOL_SERVER || !STUDENT_SECRET || !STUDENT_DB)
  throw new Error("Set SCHOOL_SERVER, STUDENT_SECRET and STUDENT_DB.");
/** An open Talon asks every 30 seconds, so this long without a request means nobody has it open. */
const IDLE_MS = 5 * 60_000;
const store = createStore(new Database(STUDENT_DB));
const { handler, isQuiet } = quiet(
  studentsHandler({
    store,
    alertKey: ALERT_PRIVATE_KEY && ALERT_SITE ? ALERT_PUBLIC_KEY : undefined,
    identify: schoolIdentity(SCHOOL_SERVER, STUDENT_SECRET),
    identifyGoogle: GOOGLE_CLIENT ? googleIdentity(GOOGLE_CLIENT, STUDENT_SECRET) : undefined,
    identifyCanvas: canvasIdentity(STUDENT_SECRET),
    origins: (STUDENT_ORIGINS ?? "").split(",").filter(Boolean),
  }),
  IDLE_MS,
);
const stop = startHosted(handler, Number(PORT) || 8080, "Student service");
/** Rounds of alerts still on their way. */
let sending = 0;
if (ALERT_PUBLIC_KEY && ALERT_PRIVATE_KEY && ALERT_SITE) {
  const send = webPushSender(ALERT_SITE, ALERT_PUBLIC_KEY, ALERT_PRIVATE_KEY);
  setInterval(() => {
    sending++;
    void sendDue(store, send)
      .catch(() => console.error("Alerts failed."))
      .finally(() => sending--);
  }, 2000);
}
// Off by default. Where the host starts the service again for the next request, it can stop when
// nobody has Talon open and every alert has gone out.
if (STOP_WHEN_IDLE === "true") {
  const check = setInterval(() => {
    if (!isQuiet() || sending || store.alertWaiting()) return;
    clearInterval(check);
    console.log("Nothing to do. Stopping until the next request.");
    stop();
  }, 10_000);
}
