import { expect, test } from "bun:test";
import { createHandler } from "@hawk2/rook";
import { hostedServer } from "./start.ts";

test("a quiet connection outlasts the minute the host's proxy keeps its own", () => {
  const server = hostedServer(createHandler({ webOrigins: [], routes: [], healthCheck: true }));
  expect(server.keepAliveTimeout).toBeGreaterThan(60_000);
});
