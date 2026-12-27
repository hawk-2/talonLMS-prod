import { expect, test } from "bun:test";
import { generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import { googleIdentity } from "./google.ts";

const NOW = Date.parse("2026-12-27T17:00:00Z");
const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const stranger = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;
const claims = {
  iss: "https://accounts.google.com",
  aud: "talon-client",
  sub: "1234567890",
  exp: NOW / 1000 + 3600,
};
const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
function note(more: object = {}, key: KeyObject = privateKey, head: object = {}) {
  const text = `${part({ alg: "RS256", kid: "one", ...head })}.${part({ ...claims, ...more })}`;
  return `${text}.${sign("RSA-SHA256", Buffer.from(text), key).toString("base64url")}`;
}
function setUp() {
  const world = { now: NOW, asked: 0, status: 200, kid: "one" };
  const ask = (async (url: string) => {
    expect(url).toBe("https://www.googleapis.com/oauth2/v3/certs");
    world.asked++;
    const keys = [{ ...publicKey.export({ format: "jwk" }), kid: world.kid, alg: "RS256" }];
    return Response.json({ keys }, { status: world.status });
  }) as unknown as typeof fetch;
  return { world, identify: googleIdentity("talon-client", "secret", ask, () => world.now) };
}

test("a note Google signed for this site names one student, scrambled", async () => {
  const { identify, world } = setUp();
  const id = await identify(note());
  expect(id).toMatch(/^[0-9a-f]{64}$/);
  expect(await identify(note({ exp: claims.exp + 5, nonce: "other" }))).toBe(id!);
  expect(await identify(note({ sub: "2" }))).not.toBe(id);
  expect(world.asked).toBe(1);
});

test("refuses a note that's forged, changed, old or for another site", async () => {
  const { identify } = setUp();
  const [head, , signature] = note().split(".");
  const refused = {
    "signed by someone else": note({}, stranger),
    "changed after signing": `${head}.${part({ ...claims, sub: "2" })}.${signature}`,
    "not signed": `${part({ alg: "none", kid: "one" })}.${part(claims)}.`,
    "a weaker kind of signature": note({}, privateKey, { alg: "HS256" }),
    "for another site": note({ aud: "someone-else" }),
    "for several sites": note({ aud: ["talon-client", "someone-else"] }),
    "from someone else": note({ iss: "https://accounts.example.com" }),
    old: note({ exp: NOW / 1000 - 61 }),
    "without an end": note({ exp: undefined }),
    "about nobody": note({ sub: "" }),
    "an access token": "ya29.pretend",
    nothing: "..",
    "not an object": `${part(null)}.${part(null)}.x`,
  };
  for (const [why, text] of Object.entries(refused))
    expect([why, await identify(text)]).toEqual([why, null]);
});

test("asks for new keys when Google changes them, but not on every unknown one", async () => {
  const { identify, world } = setUp();
  expect(await identify(note())).toBeString();
  world.kid = "two";
  const next = note({}, privateKey, { kid: "two" });
  expect(await identify(next)).toBeNull();
  expect(world.asked).toBe(1);
  world.now += 61_000;
  expect(await identify(next)).toBeString();
  expect(world.asked).toBe(2);
  // A key Google dropped stops working.
  expect(await identify(note())).toBeNull();
});

test("says so when Google can't be reached, instead of refusing the student", async () => {
  const { identify, world } = setUp();
  world.status = 503;
  expect(identify(note())).rejects.toThrow();
  world.status = 200;
  expect(await identify(note())).toBeString();
});
