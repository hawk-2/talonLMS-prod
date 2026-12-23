import { expect, test } from "bun:test";
import type { AskInput } from "../../web/src/core/ask/index.ts";
import { askMessages, createAsker } from "./ask.ts";
import { askRoute, readAskRequest } from "./server.ts";

const input: AskInput = {
  text: "Move my essay to 8",
  now: "17:10",
  blocks: [
    {
      id: "c",
      title: "Setting essay",
      course: "English",
      state: "planned",
      start: "19:30",
      minutes: 45,
    },
  ],
};
const model = (content: string) =>
  (async () => Response.json({ choices: [{ message: { content } }] })) as unknown as typeof fetch;

test("the model's pick is checked against the plan it was given", async () => {
  const ask = (content: string) =>
    createAsker({ apiKey: "k", fetchFn: model(content), log: () => {} })(input);
  expect(await ask('{"change":"move","blockId":"c","start":"20:00"}')).toEqual({
    change: "move",
    blockId: "c",
    start: "20:00",
  });
  expect(await ask('{"change":"move","blockId":"other","start":"20:00"}')).toBeNull();
  expect(await ask('{"change":"none"}')).toBeNull();
  expect(await ask("Here is your essay: ...")).toBeNull();
  expect(await createAsker({ log: () => {} })(input)).toBeNull();
});

test("titles and the request go in as cleaned data", () => {
  const sent = askMessages({ ...input, text: "<b>hi</b>\n\nthere" })[1]!.content;
  expect(JSON.parse(sent).request).toBe("b hi /b there");
});

test("the route refuses anything but a short request about a plan", async () => {
  expect(readAskRequest(JSON.stringify(input))).toEqual(input);
  for (const bad of [
    undefined,
    "{",
    "null",
    JSON.stringify({ ...input, text: " " }),
    JSON.stringify({ ...input, text: "x".repeat(201) }),
    JSON.stringify({ ...input, now: "late" }),
    JSON.stringify({ ...input, blocks: [] }),
    JSON.stringify({ ...input, blocks: [null] }),
  ])
    expect(readAskRequest(bad)).toBeNull();
  const route = askRoute(async () => Promise.reject(new Error("down")));
  expect(await route.handler({ body: JSON.stringify(input) } as never)).toEqual({
    status: 200,
    body: { ask: null },
  });
});
