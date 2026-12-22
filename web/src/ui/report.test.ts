import { expect, test } from "bun:test";
import { bugReportUrl } from "./report.ts";

test("opens a new public issue with only device facts filled in", () => {
  const url = new URL(
    bugReportUrl({
      userAgent: "Test/1.0 (a & b #1)",
      screen: "390x844",
      window: "390x700",
      installed: true,
    }),
  );
  expect(url.origin + url.pathname).toBe("https://github.com/hawk-2/talonLMS-prod/issues/new");
  expect([...url.searchParams.keys()]).toEqual(["template", "body"]);
  expect(url.searchParams.get("template")).toBe("bug_report.md");
  const body = url.searchParams.get("body")!;
  expect(body).toContain("Leave names, grades and other personal details out");
  expect(body).toContain("- Browser: Test/1.0 (a & b #1)");
  expect(body).toContain("- Screen: 390x844");
  expect(body).toContain("- Installed app: yes");
});
