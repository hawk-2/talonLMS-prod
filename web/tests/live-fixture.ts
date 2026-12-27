// The live helper with pretend school accounts, sign-in windows and model, for the browser test.
import { resolve } from "node:path";
import { startLiveServer, type SessionStore } from "../../server/live/server.ts";

const FACT = "An acid gives away a proton when it reacts with a base.";
const TEXT = `Read this page and take notes on it. ${FACT} ${"The class will go over each example together on the board after everyone has read it. ".repeat(12)}`;
const homework = [
  ["corvus:1", "Acids reading", "Chemistry", "2026-12-22", "08:00", TEXT],
  ["corvus:2", "Map quiz practice", "History", "2026-12-23", "08:00", "Label the rivers."],
  [
    "corvus:4",
    "Goggles form",
    "Chemistry",
    "2026-12-21",
    "23:59",
    "Get it signed.\nForm: https://example.com/form.",
  ],
  ["corvus:3", "Late worksheet", "Mathematics", "2026-12-20", "08:00", "Finish page 4."],
];
/** The school's list leaves out the instructions, so each one has to be asked for. */
const listed = homework.map(([id, title, course, date, time]) => ({
  id: id!,
  title: title!,
  course: course!,
  source: "corvus",
  status: "open",
  due: { date: date!, time: time! },
}));

const PRACTICE = [
  "BEGIN:VEVENT",
  "UID:practice",
  "SUMMARY:Swim practice",
  "DTSTART:20261201T000000Z",
  "DTEND:20261201T010000Z",
  "RRULE:FREQ=DAILY",
  "END:VEVENT",
];
let phoneReads = 0;

let google = false;
let saved: Awaited<ReturnType<SessionStore["read"]>>;
const server = await startLiveServer({
  port: Number(process.env.PORT),
  gateway: "https://school.test",
  teamCode: "code",
  session: {
    read: async () => saved,
    save: async (v) => void (saved = v),
    clear: async () => void (saved = undefined),
  },
  openSignIn: () => ({
    result: Bun.sleep(300).then(() => ({ kind: "callback", url: "https://callback.test" })),
    close() {},
  }),
  classroom: {
    ready: async () => true,
    linked: async () => google,
    signIn: () => ({ done: Bun.sleep(300).then(() => (google = true)), cancel() {} }),
    read: async () => ({
      assignments: [
        {
          id: "merlin:1",
          title: "Vocabulary list",
          course: "Latin",
          source: "Google Classroom",
          status: "open",
          due: { date: "2026-12-22", time: "08:00" },
        },
      ],
      announcements: [],
      materials: [],
    }),
    signOut: async () => void (google = false),
  },
  fetchFn: async (input, init) => {
    // An iPhone calendar that shares practice with the Google one, and stops working after one read.
    if (input.startsWith("https://p01-caldav.icloud.com/"))
      return phoneReads++
        ? new Response("", { status: 404 })
        : new Response(
            [
              "BEGIN:VCALENDAR",
              "X-WR-CALNAME:Family",
              ...PRACTICE,
              "BEGIN:VEVENT",
              "UID:dentist",
              "SUMMARY:Dentist",
              "DTSTART:20261222T200000Z",
              "DTEND:20261222T210000Z",
              "END:VEVENT",
              "END:VCALENDAR",
            ].join("\r\n"),
          );
    if (input.startsWith("https://calendar.google.com/"))
      return input.includes("/gone/")
        ? new Response("", { status: 404 })
        : new Response(
            [
              "BEGIN:VCALENDAR",
              ...PRACTICE.flatMap((line) =>
                line === "UID:practice" && input.includes("/away/")
                  ? [line, "LOCATION:Kellerman Pool\\n12 Lake St\\, Newton"]
                  : [line],
              ),
              "END:VCALENDAR",
            ].join("\r\n"),
          );
    if (input.endsWith("/assignment")) {
      const { id } = JSON.parse(String(init?.body)) as { id: string };
      return Response.json({ instructions: homework.find((x) => x[0] === id)?.[5] });
    }
    if (input.endsWith("/start")) return Response.json({ url: "https://login.test", attempt: "a" });
    if (input.endsWith("/finish"))
      return Response.json({ session: "session", renewal: "renewal", instance: "school" });
    return Response.json({
      sources: [{ id: "corvus", name: "Blackbaud", ok: true }],
      assignments: listed,
      announcements: [],
      materials: [{ id: "m1", course: "Studio Art", title: "Color wheel" }],
    });
  },
  ai: {
    rater: async () => null,
    propose: async () => [],
    report: async ({ work }) => ({
      summary: `You planned ${work.reduce((n, w) => n + w.planned, 0)} minutes.`,
      worked: `You finished ${work[0]!.title}.`,
      today: [
        `Leave ${work[0]!.worked} minutes for work like ${work[0]!.title}.`,
        `Compare that with the ${work[0]!.planned} minutes you planned.`,
      ],
    }),
    generate: async ({ source }) => [
      {
        id: "q1",
        topic: "acids",
        sourceId: source.id,
        sourceSentence: FACT,
        question: "What leaves an acid in this kind of reaction?",
        choices: ["A proton", "A neutron", "A crystal", "A magnet"],
        rightChoice: 0,
        explanation: "The acid is the proton donor.",
      },
    ],
  },
  webRoot: resolve(import.meta.dirname, "../dist"),
});
console.log(server.url);
