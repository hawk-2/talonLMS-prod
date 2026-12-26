import { expect, test } from "bun:test";
import { createHandler } from "@hawk2/rook";
import { hostedServer } from "./start.ts";

test("a quiet connection stays open for more than a minute", () => {
  const server = hostedServer(createHandler({ webOrigins: [], routes: [], healthCheck: true }));
  expect(server.keepAliveTimeout).toBeGreaterThan(60_000);
});
