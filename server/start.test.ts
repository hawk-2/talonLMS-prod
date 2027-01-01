import { expect, test } from "bun:test";
import { createHandler } from "@hawk2/rook";
import { hostedServer, quiet } from "./start.ts";

test("a quiet connection stays open for more than a minute", () => {
  const server = hostedServer(createHandler({ webOrigins: [], routes: [], healthCheck: true }));
  expect(server.keepAliveTimeout).toBeGreaterThan(60_000);
});

test("a service is quiet once nobody asks, and health checks don't count as asking", async () => {
  let now = 0;
  let finish = () => {};
  const waiting = new Promise<void>((resolve) => (finish = resolve));
  const { handler, isQuiet } = quiet(
    async (request) => (request.url === "/slow" ? waiting : undefined),
    1000,
    () => now,
  );
  const ask = (url: string) => handler({ url } as never, {} as never);
  now = 999;
  expect(isQuiet()).toBe(false);
  await ask("/students/plan");
  now = 1998;
  await ask("/healthz");
  expect(isQuiet()).toBe(false);
  now = 1999;
  expect(isQuiet()).toBe(true);
  // One that's still being answered isn't cut off, however long it takes.
  const slow = ask("/slow");
  now = 9000;
  expect(isQuiet()).toBe(false);
  finish();
  await slow;
  expect(isQuiet()).toBe(false);
  now = 10_000;
  expect(isQuiet()).toBe(true);
});
