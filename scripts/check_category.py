"""Does a dashboard for a category speak that category's language and sort by its dimensions?

  python3 -I scripts/check_category.py [--base http://localhost:3000] [--industry id]

The number check recomputes hair removal's figures and cannot see a mistake in another category.
This builds the default dashboard for each industry (or one) on a running app, runs every box, and
fails when:
  - a box fails, or its query is too long to save;
  - a box has no stable name (tkey), or text still holds an unfilled {token};
  - the template's text uses a word the category replaces (brand, product, buy) or leaves one of
    another category's dimension labels in a title or description;
  - a row is labelled with a dimension that is not in the category's profile, or with none at all;
  - a kind of harm shown is not one of the profile's.
Empty boxes are listed, not failed: a box can be empty for lack of data.
"""
import json, os, re, sys, urllib.request, urllib.error

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SEED = os.path.join(ROOT, "data", "seed")
def arg(name, default=None):
    return sys.argv[sys.argv.index(name) + 1] if name in sys.argv else default
BASE = arg("--base", os.environ.get("SI_BASE", "http://localhost:3000"))
ONLY = arg("--industry")

def call(path, body=None, method=None):
    req = urllib.request.Request(BASE + path, data=json.dumps(body).encode() if body is not None else None, headers={"Content-Type": "application/json", "User-Agent": "qa-check"}, method=method or ("POST" if body is not None else "GET"))
    try: return json.loads(urllib.request.urlopen(req, timeout=300).read().decode())
    except urllib.error.HTTPError as e:
        try: return {"error": json.loads(e.read().decode()).get("error", f"HTTP {e.code}")}
        except Exception: return {"error": f"HTTP {e.code}"}

catalog = json.load(open(os.path.join(SEED, "catalog.json"), encoding="utf-8"))
profiles = {}
for f in os.listdir(os.path.join(SEED, "profiles")):
    p = json.load(open(os.path.join(SEED, "profiles", f), encoding="utf-8")); profiles[p["industry"]] = p
label = lambda d: d["label"]
all_labels = {i: {label(d).lower() for d in p["dimensions"]} for i, p in profiles.items()}
strip = lambda h: re.sub(r"<[^>]+>", " ", h or "")
bad = 0
for ind in catalog["industries"]:
    if ONLY and ind["id"] != ONLY: continue
    prof = profiles.get(ind["id"])
    if not prof: print(f"{ind['id']}: no profile of its own, on the general list"); continue
    names = [b["name"] for b in ind["brands"]]; focal = ind.get("suggestedFocal") or names[0]
    scope = {"industry": ind["id"], "focal": focal, "competitors": [n for n in names if n != focal]}
    d = call("/api/dashboards", {"name": "QA category (safe to delete)", "template": "tom8", "scope": scope})
    if "dashboard" not in d: print(f"{ind['id']}: could not build a dashboard: {d.get('error')}"); bad += 1; continue
    d = d["dashboard"]; call(f"/api/dashboards/{d['id']}", None, "DELETE")
    t = prof["terms"]; mine = all_labels[ind["id"]]; harms = {k["label"].lower() for k in prof["harm"]["kinds"]} | {"another harm"}
    others = set().union(*(v for k, v in all_labels.items() if k != ind["id"])) - mine
    replaced = [(r"\bbrands?\b(?![ -]safety|-owned)", "brand", t["entity"] != "brand"), (r"\bproducts?\b", "product", t["offer"] != "product"), (r"\bbuy(?:ing|s)?\b|\bbought\b", "buy", t["commit"] != "buy")]
    problems, empty = [], []
    for w in d["widgets"]:
        if not w.get("tkey"): problems.append(f"{w['title']}: no stable name")
        prose = " \n ".join(strip(w.get(f)) for f in ("title", "subtitle", "rationale", "content", "unit"))
        if re.search(r"\{(dimensions|entity|offers?|commit(?:ted)?)\}", prose): problems.append(f"{w['title']}: an unfilled token")
        for rx, word, on in replaced:
            if on and re.search(rx, prose, re.I): problems.append(f"{w['title']}: still says \"{word}\"")
        for o in others:
            if re.search(r"\b" + re.escape(o) + r"\b", prose, re.I): problems.append(f"{w['title']}: names another category's dimension \"{o}\"")
        if not w.get("sql"): continue
        if len(w["sql"]) > 20000: problems.append(f"{w['title']}: query too long to save ({len(w['sql'])})")
        r = call("/api/widgets/data", {"sql": w["sql"], "scope": scope})
        if r.get("error"): problems.append(f"{w['title']}: {r['error'][:120]}"); continue
        rows = r.get("rows", [])
        if not rows and w["type"] != "insight": empty.append(w.get("tkey") or w["title"])
        for row in rows:
            if "attribute" in row:
                v = row["attribute"]
                if v is None: problems.append(f"{w['title']}: a row with no dimension label"); break
                if str(v).lower() not in mine | {"other"}: problems.append(f"{w['title']}: \"{v}\" is not one of this category's dimensions"); break
            if "kind" in row and (w.get("tkey") or "").startswith("What kind of harm") and str(row["kind"]).lower() not in harms: problems.append(f"{w['title']}: \"{row['kind']}\" is not one of this category's kinds of harm"); break
        body = " ".join(strip(str(row.get("body", ""))) for row in rows[:1])
        for o in others:
            if body and re.search(r"<strong>\s*" + re.escape(o), " ".join(str(row.get("body", "")) for row in rows[:1]), re.I): problems.append(f"{w['title']}: a written answer names another category's dimension \"{o}\""); break
    bad += len(problems)
    print(f"{ind['id']} ({focal}): {len(d['widgets'])} boxes, {len(problems)} problems, {len(empty)} empty" + (f" ({'; '.join(empty[:6])})" if empty else ""))
    for p in sorted(set(problems))[:25]: print("   ", p)
print("PASS" if not bad else f"FAIL: {bad} problems")
raise SystemExit(1 if bad else 0)
