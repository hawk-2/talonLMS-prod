import { expect, test } from "bun:test";
import { download } from "./google-picker.ts";

const reply = (body: BodyInit, init?: ResponseInit) => {
  const asked: { url: string; init?: RequestInit }[] = [];
  const fetchFn = async (url: string, options?: RequestInit) => {
    asked.push({ url, init: options });
    return new Response(body, init);
  };
  return { asked, fetchFn };
};

test("Google's own documents come as text, and other files as they are", async () => {
  const doc = reply("Label both cells.");
  const kind = "application/vnd.google-apps.";
  const found = await download(
    { id: "a/b", name: "Notes", mimeType: `${kind}document` },
    "t",
    doc.fetchFn,
  );
  expect(found.as).toBe("Notes.txt");
  expect(new TextDecoder().decode(found.bytes)).toBe("Label both cells.");
  expect(doc.asked[0]!.url).toBe(
    "https://www.googleapis.com/drive/v3/files/a%2Fb/export?mimeType=text%2Fplain",
  );
  expect(new Headers(doc.asked[0]!.init!.headers).get("authorization")).toBe("Bearer t");
  const pdf = reply("%PDF");
  const file = { id: "c", name: "Lab.pdf", mimeType: "application/pdf" };
  expect((await download(file, "t", pdf.fetchFn)).as).toBeUndefined();
  expect(pdf.asked[0]!.url).toContain("/files/c?alt=media");
});

test("a file Google won't send, or one that's too big, comes back empty", async () => {
  const file = { id: "c", name: "Lab.pdf", mimeType: "application/pdf" };
  const refused = reply("", { status: 403 });
  expect(await download(file, "t", refused.fetchFn)).toEqual({ name: "Lab.pdf" });
  const huge = reply("x", { headers: { "content-length": String(40 * 1024 * 1024) } });
  expect(await download(file, "t", huge.fetchFn)).toEqual({ name: "Lab.pdf" });
  const lost = async () => Promise.reject(new Error("offline"));
  expect(await download(file, "t", lost)).toEqual({ name: "Lab.pdf" });
});
