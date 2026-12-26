import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { version } from "../../package.json";

test("the newest version in the changelog is the one in package.json", () => {
  const changelog = readFileSync(join(import.meta.dirname, "../../CHANGELOG.md"), "utf8");
  expect(changelog.match(/^## (\d+\.\d+\.\d+) \(/m)?.[1]).toBe(version);
});
