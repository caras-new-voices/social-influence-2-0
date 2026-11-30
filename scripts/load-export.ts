/**
 * CLI: npx tsx scripts/load-export.ts <dir> [--source name]
 *
 * Loads one industry written by scripts/build_from_export.py: <dir>/posts.jsonl.gz,
 * comments.jsonl.gz and influencers.jsonl.gz, one row per line. The files are read as a stream and
 * loaded a few thousand rows at a time, as one import. Uses DATABASE_URL when set, otherwise the
 * local embedded database (stop `next dev` first). Loading twice changes nothing.
 */
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import zlib from "node:zlib";
import type { Row } from "../src/lib/db";
import { importLarge, type DatasetTable } from "../src/lib/imports";

const CHUNK = 2000;

async function main() {
  const dir = process.argv[2];
  if (!dir || !fs.existsSync(dir)) throw new Error("Usage: npx tsx scripts/load-export.ts <dir> [--source name]");
  const at = process.argv.indexOf("--source");
  const source = at > 0 ? process.argv[at + 1] : `export: ${path.basename(dir)}`;
  const started = Date.now();
  const result = await importLarge(source, async (push) => {
    for (const table of ["posts", "comments", "influencers"] as DatasetTable[]) {
      const file = path.join(dir, `${table}.jsonl.gz`);
      if (!fs.existsSync(file)) continue;
      const lines = readline.createInterface({ input: fs.createReadStream(file).pipe(zlib.createGunzip()), crlfDelay: Infinity });
      let rows: Row[] = [];
      let n = 0;
      for await (const line of lines) {
        if (!line) continue;
        rows.push(JSON.parse(line) as Row);
        if (rows.length >= CHUNK) {
          await push(table, rows);
          n += rows.length;
          rows = [];
          if (n % 50000 === 0) console.log(`  ${table}: ${n.toLocaleString()} rows, ${Math.round((Date.now() - started) / 1000)}s`);
        }
      }
      if (rows.length) { await push(table, rows); n += rows.length; }
      console.log(`${table}: ${n.toLocaleString()} rows`);
    }
  }, (m) => console.log(m));
  console.log(`import ${result.import.id}: ${result.import.status}. ${result.import.notes ?? ""} (${Math.round((Date.now() - started) / 1000)}s)`);
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
