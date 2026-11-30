"""Send one industry written by scripts/build_from_export.py to a running site, through its import address.

  python3 -I scripts/send_export.py <dir> --base https://the-site [--pause 1.5]

For a site whose database cannot be reached directly. The rows of <dir>/posts.jsonl.gz,
comments.jsonl.gz and influencers.jsonl.gz are sent in pieces small enough for one request
(under 3.5 MB). Every piece but the last is marked as one of several, so the site labels the
posts and announces the new data once, at the end. Sending twice changes nothing. Set IMPORT_TOKEN
in the environment when the site asks for one. Pieces are sent one at a time with a pause between
them, and a piece that fails is tried again.
"""
import gzip, json, os, sys, time, urllib.request, urllib.error

DIR = sys.argv[1]
def arg(name, default=None):
    return sys.argv[sys.argv.index(name) + 1] if name in sys.argv else default
BASE = arg("--base")
PAUSE = float(arg("--pause", "1.5"))
LIMIT = 3_500_000
if not BASE: sys.exit("--base is required")

def post(body):
    headers = {"Content-Type": "application/json", "User-Agent": "export-sender"}
    if os.environ.get("IMPORT_TOKEN"): headers["Authorization"] = "Bearer " + os.environ["IMPORT_TOKEN"]
    data = json.dumps(body, ensure_ascii=False, separators=(",", ":")).encode()
    for attempt in range(6):
        try:
            return json.loads(urllib.request.urlopen(urllib.request.Request(BASE + "/api/imports", data=data, headers=headers), timeout=280).read().decode())
        except urllib.error.HTTPError as e:
            msg = e.read().decode()[:200]
            if e.code in (408, 425, 429, 500, 502, 503, 504) and attempt < 5: time.sleep(5 * (attempt + 1)); continue
            sys.exit(f"the site refused a piece: HTTP {e.code} {msg}")
        except (urllib.error.URLError, OSError) as e:
            if attempt < 5: time.sleep(5 * (attempt + 1)); continue
            sys.exit(f"could not reach the site: {e}")

def pieces():
    """(table, rows) pieces under the size limit, in the order posts, comments, creators."""
    for table in ("posts", "comments", "influencers"):
        path = os.path.join(DIR, table + ".jsonl.gz")
        if not os.path.exists(path): continue
        rows, size = [], 0
        for line in gzip.open(path, "rt", encoding="utf-8"):
            n = len(line.encode())
            if rows and size + n > LIMIT: yield table, rows; rows, size = [], 0
            rows.append(json.loads(line)); size += n
        if rows: yield table, rows

todo = list(pieces())
name = os.path.basename(os.path.normpath(DIR))
started = time.time()
sent = {"posts": 0, "comments": 0, "influencers": 0}
for n, (table, rows) in enumerate(todo, 1):
    last = n == len(todo)
    r = post({"source": f"export: {name} ({n} of {len(todo)})", table: rows, **({} if last else {"more": True})})
    sent[table] += len(rows)
    print(f"  {n}/{len(todo)} {table}: {len(rows):,} rows, {r['import']['notes']} ({int(time.time() - started)}s)", flush=True)
    if not last: time.sleep(PAUSE)
print(f"sent {name}: {sent['posts']:,} posts, {sent['comments']:,} comments, {sent['influencers']:,} creators in {len(todo)} pieces, {int(time.time() - started)}s")
