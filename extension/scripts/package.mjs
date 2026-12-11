/**
 * Builds, verifies and zips the extension for the store.
 *
 *   node scripts/package.mjs 
 *
 * Writes release/contalegal-extensao-<version>.zip, with manifest.json at the root.
 * Stops without writing the zip if verify.mjs finds any problem.
 */
import { execFileSync } from "child_process";
import { mkdirSync, readFileSync, writeFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { crc32, deflateRawSync } from "zlib";
import { listFiles, verify } from "./verify.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
const dist = join(ROOT, "dist");

execFileSync(process.execPath, [join(ROOT, "scripts/build.mjs")], { stdio: "inherit" });

const problems = verify(dist, pkg.version);
if (problems.length) {
  console.error("Package check failed:\n- " + problems.join("\n- "));
  process.exit(1);
}

/** Minimal ZIP writer (deflate), enough for the Chrome Web Store and Firefox AMO. */
function zip(entries) {
  const local = [];
  const central = [];
  let offset = 0;
  // Fixed timestamp so the same input gives the same zip: 1 Jan 2026, 00:00.
  const dosTime = 0, dosDate = ((2026 - 1980) << 9) | (1 << 5) | 1;
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, "utf8");
    const comp = deflateRawSync(data, { level: 9 });
    const crc = crc32(data);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0); header.writeUInt16LE(20, 4); header.writeUInt16LE(0x0800, 6);
    header.writeUInt16LE(8, 8); header.writeUInt16LE(dosTime, 10); header.writeUInt16LE(dosDate, 12);
    header.writeUInt32LE(crc, 14); header.writeUInt32LE(comp.length, 18); header.writeUInt32LE(data.length, 22);
    header.writeUInt16LE(nameBuf.length, 26); header.writeUInt16LE(0, 28);
    local.push(header, nameBuf, comp);
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(20, 4); cd.writeUInt16LE(20, 6); cd.writeUInt16LE(0x0800, 8);
    cd.writeUInt16LE(8, 10); cd.writeUInt16LE(dosTime, 12); cd.writeUInt16LE(dosDate, 14);
    cd.writeUInt32LE(crc, 16); cd.writeUInt32LE(comp.length, 20); cd.writeUInt32LE(data.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28); cd.writeUInt32LE(offset, 42);
    central.push(cd, nameBuf);
    offset += header.length + nameBuf.length + comp.length;
  }
  const cdBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cdBuf.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, cdBuf, end]);
}

const entries = listFiles(dist).sort().map((name) => ({ name, data: readFileSync(join(dist, name)) }));
mkdirSync(join(ROOT, "release"), { recursive: true });
const out = join(ROOT, "release", `contalegal-extensao-${pkg.version}.zip`);
writeFileSync(out, zip(entries));
console.log(`Package ready → ${out} (${entries.length} files)`);
