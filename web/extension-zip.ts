import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { crc32 } from "node:zlib";

const FOLDER = "talon-extension";
const SKIP = new Set(["test", "README.md", ".DS_Store"]);
/** January 1, 1980, the earliest a zip can hold. A fixed date keeps every build identical. */
const DATE = 0x21;

/** The extension as one uncompressed zip, holding a single folder to load. */
export function extensionZip(root: string): Buffer {
  const names = (at = ""): string[] =>
    readdirSync(join(root, at), { withFileTypes: true })
      .filter((entry) => !SKIP.has(entry.name))
      .flatMap((entry) =>
        entry.isDirectory() ? names(`${at}${entry.name}/`) : [`${at}${entry.name}`],
      )
      .sort();
  const parts: Buffer[] = [];
  const index: Buffer[] = [];
  let offset = 0;
  for (const name of names()) {
    const data = readFileSync(join(root, name));
    const path = Buffer.from(`${FOLDER}/${name}`);
    // The fields both headers share, from "version needed" to "extra length".
    const shared = Buffer.alloc(26);
    shared.writeUInt16LE(20, 0);
    shared.writeUInt16LE(DATE, 8);
    shared.writeUInt32LE(crc32(data), 10);
    shared.writeUInt32LE(data.length, 14);
    shared.writeUInt32LE(data.length, 18);
    shared.writeUInt16LE(path.length, 22);
    const place = Buffer.alloc(14);
    place.writeUInt32LE(offset, 10);
    const local = Buffer.concat([Buffer.from("PK\x03\x04"), shared, path, data]);
    parts.push(local);
    index.push(Buffer.concat([Buffer.from("PK\x01\x02\x14\x00"), shared, place, path]));
    offset += local.length;
  }
  const directory = Buffer.concat(index);
  const end = Buffer.alloc(22);
  end.write("PK\x05\x06", "latin1");
  end.writeUInt16LE(index.length, 8);
  end.writeUInt16LE(index.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, directory, end]);
}
