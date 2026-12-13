"""Send a normalised export (the files scripts/build_seed.py writes) to a running site through POST /api/imports.

  python3 -I scripts/send_seed_pieces.py <dir> --base https://the-site [--source "imai export 2026-11-12"]
                                         [--from 2025-10-01 --to 2026-09-30] [--pause 1.5] [--dry-run]

<dir> holds any of segments, posts, comments, influencers as .json or .json.gz (JSON arrays).
Rows are sent in pieces under 3.5 MB each, segments first, then posts, comments and influencers.
Every piece but the last carries "more": true, so the site labels the new posts and announces the
new data once, at the end. Sending twice changes nothing: rows are upserted on their natural keys.
Set IMPORT_TOKEN in the environment when the site requires one.
"""
import gzip, json, os, sys, time, urllib.error, urllib.request

LIMIT = 3_500_000
TABLES = ("segments", "posts", "comments", "influencers")


def arg(name, default=None):
    return sys.argv[sys.argv.index(name) + 1] if name in sys.argv else default


def load(dir_, table):
    for ext in (".json", ".json.gz"):
        path = os.path.join(dir_, table + ext)
        if os.path.exists(path):
            opener = gzip.open if ext.endswith(".gz") else open
            with opener(path, "rt", encoding="utf-8") as f:
                rows = json.load(f)
            if not isinstance(rows, list):
                sys.exit(f"{path}: expected a JSON array")
            return rows
    return None


def pieces(dir_):
    """(table, rows) pieces under the size limit, in table order."""
    for table in TABLES:
        rows = load(dir_, table)
        if not rows:
            continue
        batch, size = [], 0
        for r in rows:
            n = len(json.dumps(r, ensure_ascii=False, separators=(",", ":")).encode()) + 1
            if batch and size + n > LIMIT:
                yield table, batch
                batch, size = [], 0
            batch.append(r)
            size += n
        if batch:
            yield table, batch


def main():
    dir_ = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("--") else None
    base = (arg("--base") or "").rstrip("/")
    if not dir_ or not base:
        sys.exit(__doc__)
    source = arg("--source", f"export: {os.path.basename(os.path.normpath(dir_))}")
    covers = {k: v for k, v in (("covers_from", arg("--from")), ("covers_to", arg("--to"))) if v}
    pause = float(arg("--pause", "1.5"))
    dry = "--dry-run" in sys.argv
    headers = {"Content-Type": "application/json", "User-Agent": "seed-sender"}
    if os.environ.get("IMPORT_TOKEN"):
        headers["Authorization"] = "Bearer " + os.environ["IMPORT_TOKEN"]

    def post(body):
        data = json.dumps(body, ensure_ascii=False, separators=(",", ":")).encode()
        for attempt in range(6):
            try:
                with urllib.request.urlopen(urllib.request.Request(base + "/api/imports", data=data, headers=headers), timeout=290) as r:
                    return json.loads(r.read().decode())
            except urllib.error.HTTPError as e:
                msg = e.read().decode()[:300]
                if e.code in (408, 425, 429, 500, 502, 503, 504) and attempt < 5:
                    time.sleep(5 * (attempt + 1))
                    continue
                sys.exit(f"the site refused a piece: HTTP {e.code} {msg}")
            except (urllib.error.URLError, OSError) as e:
                if attempt < 5:
                    time.sleep(5 * (attempt + 1))
                    continue
                sys.exit(f"could not reach the site: {e}")

    all_pieces = list(pieces(dir_))
    if not all_pieces:
        sys.exit("nothing to send")
    print(f"{len(all_pieces)} pieces to {base} as '{source}'" + (" (dry run)" if dry else ""), flush=True)
    started = time.time()
    sent = {t: 0 for t in TABLES}
    for i, (table, rows) in enumerate(all_pieces, 1):
        last = i == len(all_pieces)
        body = {"source": f"{source} (piece {i}/{len(all_pieces)})", table: rows, **covers, **({} if last else {"more": True})}
        if dry:
            print(f"  {i} {table}: {len(rows):,} rows ({len(json.dumps(body, separators=(',', ':')).encode()) / 1e6:.2f} MB)")
            continue
        r = post(body)
        imp = r.get("import", {})
        sent[table] += len(rows)
        print(f"  {i} {table}: {len(rows):,} rows -> import {imp.get('id')} {imp.get('status')}: {imp.get('notes')} ({int(time.time() - started)}s)", flush=True)
        if r.get("events"):
            for ev in r["events"]:
                print(f"     event: {ev.get('kind') or ev.get('type')} {ev.get('month', '')}")
        if not last:
            time.sleep(pause)
    print("sent:", {k: v for k, v in sent.items() if v})


if __name__ == "__main__":
    main()
