// The real student service with made-up students. A session like "alice.phone" belongs to alice.
// "lapsed" is a session that ran out.
import { Database } from "bun:sqlite";
import { createGatewayServer } from "../../packages/rook/src/index.ts";
import { studentsHandler } from "../../server/students/service.ts";
import { createStore } from "../../server/students/store.ts";

const db = new Database(":memory:");
const handler = studentsHandler({
  store: createStore(db),
  identify: async (session) => (session === "lapsed" ? null : session.split(".")[0]!),
  origins: [],
});
createGatewayServer((request, response) => {
  if (request.url !== "/test/log") return handler(request, response);
  response.writeHead(200, { "content-type": "application/json" });
  response.end(JSON.stringify(db.query("SELECT student, seq, what, detail FROM log").all()));
}).listen(Number(process.env.PORT), "127.0.0.1", () => console.log("ready"));
