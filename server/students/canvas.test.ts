import { expect, test } from "bun:test";
import { canvasIdentity } from "./canvas.ts";

const HOST = "school.instructure.com";
const TOKEN = "1234~madeUpTokenForTests";

function setUp(reply: () => Response = () => Response.json({ id: "9", name: "A Student" })) {
  const asked: { url: string; init: RequestInit }[] = [];
  const world = { now: 0 };
  const ask = (async (url: string, init: RequestInit) => {
    asked.push({ url, init });
    return reply();
  }) as unknown as typeof fetch;
  return { asked, world, identify: canvasIdentity("secret", ask, () => world.now) };
}

test("asks Canvas once whose token it is, and gives back a scrambled id", async () => {
  const { asked, identify } = setUp();
  const id = await identify(HOST, TOKEN);
  expect(id).toMatch(/^[0-9a-f]{64}$/);
  expect(asked).toHaveLength(1);
  expect(asked[0]!.url).toBe(`https://${HOST}/api/v1/users/self`);
  expect(asked[0]!.init.redirect).toBe("error");
  expect(asked[0]!.init.headers).toEqual({
    accept: "application/json+canvas-string-ids",
    authorization: `Bearer ${TOKEN}`,
  });
  // A new token for the same student is still that student.
  expect(await identify(`https://${HOST}/profile`, "1234~anotherMadeUpToken")).toBe(id);
});

test("students with the same number at two schools are two students", async () => {
  const { identify } = setUp();
  expect(await identify("other.instructure.com", TOKEN)).not.toBe(await identify(HOST, TOKEN));
});

test("never sends a token anywhere but Canvas, or one that isn't whole", async () => {
  const { asked, identify } = setUp();
  for (const address of [
    "http://school.instructure.com",
    "https://school.instructure.com.evil.test",
    "https://evil.test/.instructure.com",
    "https://me:pw@school.instructure.com",
    "https://school.instructure.com:8443",
    "127.0.0.1",
    "",
  ])
    expect(await identify(address, TOKEN)).toBeNull();
  for (const token of ["", "short", `${TOKEN}\r\nx-more: 1`, "a".repeat(301)])
    expect(await identify(HOST, token)).toBeNull();
  expect(asked).toEqual([]);
});

test("a token Canvas refuses is nobody's, and any other trouble isn't an answer", async () => {
  expect(await setUp(() => new Response("{}", { status: 401 })).identify(HOST, TOKEN)).toBeNull();
  const troubles = [
    () => new Response("{}", { status: 403 }),
    () => new Response("{}", { status: 500 }),
    () => new Response("<p>Down</p>"),
    () => Response.json(null),
    () => Response.json({ name: "A Student" }),
    // Rounded on the way in, so it could be someone else's.
    () => new Response('{"id": 10000000000001235}'),
  ];
  for (const trouble of troubles)
    await expect(setUp(trouble).identify(HOST, TOKEN)).rejects.toThrow();
});

test("stops asking when far too many tokens come in", async () => {
  const { asked, world, identify } = setUp();
  for (let i = 0; i < 300; i++) await identify(HOST, TOKEN);
  await expect(identify(HOST, TOKEN)).rejects.toThrow();
  expect(asked).toHaveLength(300);
  world.now = 60_000;
  expect(await identify(HOST, TOKEN)).toBeString();
});
