// The real student service with made-up students. A session like "alice.phone" belongs to alice.
// "lapsed" is a session that ran out.
import { Database } from "bun:sqlite";
import { createGatewayServer } from "../../packages/rook/src/index.ts";
import { studentsHandler } from "../../server/students/service.ts";
import { createStore } from "../../server/students/store.ts";

// The pages in these tests think it's this evening, so the service does too.
const ahead = Date.parse("2026-12-21T18:00:30-05:00") - Date.now();
const db = new Database(":memory:");
const handler = studentsHandler({
  alertKey: "BPkeyBPkeyBPkeyBPkey",
  store: createStore(db, () => Date.now() + ahead),
  identify: async (session) => (session === "lapsed" ? null : session.split(".")[0]!),
  origins: [],
});
createGatewayServer((request, response) => {
  const table = /^\/test\/(log|alert|push|flock|placement)$/.exec(request.url ?? "")?.[1];
  if (!table) return handler(request, response);
  response.writeHead(200, { "content-type": "application/json" });
  response.end(
    JSON.stringify(
      db
        .query(
          table === "log"
            ? "SELECT student, seq, what, detail FROM log"
            : `SELECT * FROM ${table} ORDER BY rowid`,
        )
        .all(),
    ),
  );
}).listen(Number(process.env.PORT), "127.0.0.1", () => console.log("ready"));
