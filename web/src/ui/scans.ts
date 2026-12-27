// Reads the words in pictures of pages, on the student's own device, so no picture is sent anywhere.
// The reader is about 4 MB to download, so it loads only when there's a picture to read. It knows
// printed English. Handwriting comes back as nonsense, which its own confidence gives away.
import { createWorker, type Worker } from "tesseract.js";
import workerUrl from "tesseract.js/dist/worker.min.js?url";
import coreUrl from "tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url";
import englishUrl from "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url";
import { joinLines } from "../core/files/index.ts";

/** Out of 100. Clear print scores above 85, and handwriting mostly below 50. */
const SURE = 60;
const START_MS = 60_000;

/** The reader didn't load, so the file is worth another try later. */
export class ReaderMissing extends Error {
  override readonly name = "ReaderMissing";
}
export type ReadPicture = (picture: HTMLCanvasElement) => Promise<string>;

const start = (): Promise<Worker> =>
  createWorker("eng", 1, {
    workerPath: workerUrl,
    corePath: coreUrl,
    // The reader adds "/eng.traineddata.gz" to this. As a query, that leaves the file's real,
    // built name alone, so the browser keeps its copy.
    langPath: `${new URL(englishUrl, location.href)}?`,
    workerBlobURL: false,
    cacheMethod: "none",
    errorHandler: () => {},
  });

let worker: Promise<Worker> | undefined;
let waiting = 0;
let last: Promise<unknown> = Promise.resolve();

/** Lends out the reader. Files take turns, because a phone hasn't the memory for two at once. */
export async function withReader<T>(job: (read: ReadPicture) => Promise<T>): Promise<T> {
  waiting++;
  const mine = last.then(async () => {
    worker ??= start();
    let reader: Worker;
    try {
      reader = await Promise.race([
        worker,
        new Promise<never>((_, late) => setTimeout(() => late(new Error("Too slow")), START_MS)),
      ]);
    } catch (error) {
      worker = undefined;
      throw new ReaderMissing(String(error));
    }
    return job(async (picture) => {
      const { data } = await reader.recognize(picture);
      return data.confidence >= SURE ? joinLines(data.text.split("\n")) : "";
    });
  });
  last = mine.catch(() => {});
  try {
    return await mine;
  } finally {
    // It holds a lot of memory, so it goes once nothing else is waiting for it.
    if (!--waiting) {
      void worker?.then((reader) => reader.terminate()).catch(() => {});
      worker = undefined;
    }
  }
}
