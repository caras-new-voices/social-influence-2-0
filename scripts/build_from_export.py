"""Turn the supplier's full database export into rows the app can import, one folder per industry.

  python3 -I scripts/build_from_export.py <export-dir> <out-dir> [--industry id]

<export-dir> holds segments.json, posts.json, comments.json and influencers.json as the supplier
writes them: each file is one JSON object whose single key is the SQL that produced it and whose
value is the list of rows. The files run to gigabytes, so they are read as a stream.

Rows are mapped onto what the site already holds, so nothing is duplicated and existing labels stay:
  - a segment is matched to a brand of data/seed/catalog.json by its name, and takes the segment id
    that brand has in its seed pack;
  - a post already in a pack keeps the id it has there (it is found by its link), so it is updated
    in place and keeps its theme and paid labels; a new post gets a hash of platform and platform
    post id, as scripts/build_packs.py does;
  - a creator gets the pack's id the same way (creators are read first, so posts can point at them);
    a comment keeps the supplier's id.
Comments carry the supplier's analysis in the columns scripts/build_seed.py uses.

Written to <out-dir>/<industry>/{posts,comments,influencers}.jsonl.gz (one row per line), with a
summary in <out-dir>/summary.json. Load an industry with scripts/load-export.ts or send it with scripts/send_export.py. This script names
no brand: the catalog does.
"""
import gzip, hashlib, json, os, re, sys, time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SEED = os.path.join(ROOT, "data", "seed")
SRC, OUT = sys.argv[1], sys.argv[2]
ONLY = sys.argv[sys.argv.index("--industry") + 1] if "--industry" in sys.argv else None
CODE = {"instagram": "ig", "tiktok": "tt", "youtube": "yt"}

def hid(*parts):
    """The stable 52-bit id build_packs.py uses for ids that are strings in the export."""
    return int(hashlib.sha1(":".join(parts).encode()).hexdigest()[:13], 16)

def stream(name):
    """The rows of one export file, one at a time. A file that is cut short or holds a row that is not JSON stops the run with an error: it never ends quietly with rows missing."""
    path = os.path.join(SRC, name + ".json")
    with open(path, encoding="utf-8") as f:
        buf = f.read(1 << 20)
        while '": [' not in buf:
            more = f.read(1 << 20)
            if not more or len(buf) > (1 << 26): sys.exit(f"{path}: not the supplier's layout (an object whose one key is the SQL and whose value is the list of rows)")
            buf += more
        pos = buf.index('": [') + 4
        dec = json.JSONDecoder()
        while True:
            while pos < len(buf) and buf[pos] in " \n\t\r,": pos += 1
            if pos >= len(buf):
                more = f.read(1 << 24)
                if not more: sys.exit(f"{path}: the file ends before its list of rows is closed (cut short?)")
                buf = more; pos = 0
                continue
            if buf[pos] == "]": return
            try:
                obj, pos = dec.raw_decode(buf, pos)
            except json.JSONDecodeError as e:
                more = f.read(1 << 24)
                # With nothing left to read, or a row larger than any real one, this is a bad row and not a row split across two reads.
                if not more or len(buf) - pos > (1 << 27): sys.exit(f"{path}: a row that is not valid JSON ({e.msg}) near: {buf[pos:pos + 120]!r}")
                buf = buf[pos:] + more; pos = 0
                continue
            yield obj
            if pos > (1 << 24): buf = buf[pos:]; pos = 0

def num(v):
    if v is None or v == "": return None
    try:
        x = float(v)
        return x if x == x and abs(x) != float("inf") else None
    except (TypeError, ValueError): return None
def txt(v, n):
    return None if v is None or v == "" else str(v)[:n]
def jload(v):
    if not v: return {}
    if isinstance(v, (dict, list)): return v
    try: return json.loads(v)
    except Exception: return {}
def g(d, k):
    return d.get(k) if isinstance(d, dict) else None
def tier(f):
    if f is None: return None
    return "nano" if f < 5_000 else "micro" if f < 50_000 else "mid" if f < 250_000 else "macro" if f < 1_000_000 else "mega"

# ---------------------------------------------------------------- which export segment is which brand
norm = lambda s: "".join(ch for ch in s.lower() if ch.isalnum())
catalog = json.load(open(os.path.join(SEED, "catalog.json"), encoding="utf-8"))
brands = {}   # normalised name -> (industry, brand, pack segment id)
packs = {}    # industry -> {post id: is_paid} for posts already in the pack
by_url = {}   # (segment, url) -> the id a post already has in a pack
def post_id(sid, platform, pk, url):
    """The id a post has on the site: the one it already has when it is in a pack (found by its link, since one platform's ids differ between exports), else a hash of platform and platform post id."""
    return by_url.get((sid, url)) or hid(CODE.get(platform, platform), str(pk))
for ind in catalog["industries"]:
    if not ind.get("pack"): continue
    pack = json.load(gzip.open(os.path.join(SEED, "packs", ind["pack"] + ".json.gz"), "rt", encoding="utf-8"))
    seg_of = {s["brand"]: s["id"] for s in pack["segments"]}
    packs[ind["id"]] = {(p["segment_id"], p["post_id"]): bool(p.get("is_paid")) for p in pack["posts"]}
    for p in pack["posts"]:
        if p.get("url"): by_url[(p["segment_id"], p["url"])] = p["post_id"]
    for b in ind["brands"]:
        for n in {b["name"], b.get("source") or b["name"]}: brands[norm(n)] = (ind["id"], b["name"], seg_of[b["name"]])
seg = {}      # export segment id -> (industry, brand, pack segment id)
unmatched, bracketed = [], []
for r in next(iter(json.load(open(os.path.join(SRC, "segments.json"), encoding="utf-8")).values())):
    n = norm(r["segment_name"])
    # By its exact name, or by its name without a note in brackets at the end ("Name (region)"). Never by a loose prefix:
    # that would file a different brand whose name merely starts the same way.
    plain = norm(re.sub(r"\s*\([^)]*\)\s*$", "", r["segment_name"]))
    hit = brands.get(n) or (brands.get(plain) if plain != n else None)
    if hit and not brands.get(n): bracketed.append(f"{r['segment_name']} -> {hit[1]}")
    if hit: seg[int(r["segment_id"])] = hit
    else: unmatched.append(r["segment_name"])
if unmatched: print("segments with no brand in the catalog, left out:", unmatched)
if bracketed: print("segments matched after dropping a note in brackets, check them:", bracketed)
# Two export segments that are one brand on the site: the same comment can then arrive under each, and is kept once.
_targets = [v[2] for v in seg.values()]
shared = {t for t in _targets if _targets.count(t) > 1}
if shared: print(f"{len(shared)} brands are fed by more than one export segment: their comments are checked for repeats")

os.makedirs(OUT, exist_ok=True)
files, counts = {}, {}
def write(industry, table, row):
    if ONLY and industry != ONLY: return
    key = (industry, table)
    if key not in files:
        os.makedirs(os.path.join(OUT, industry), exist_ok=True)
        files[key] = gzip.open(os.path.join(OUT, industry, table + ".jsonl.gz"), "wt", encoding="utf-8", compresslevel=5)
    files[key].write(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n")
    counts[key] = counts.get(key, 0) + 1

started = time.time()
def progress(name, n):
    if n % 100000 == 0: print(f"  {name}: {n:,} rows, {int(time.time() - started)}s", flush=True)

# ---------------------------------------------------------------- creators
creator_id, creators_seen = {}, set()   # the supplier's creator id -> the id used here
def top(lst, n=5):
    out = [{"name": it.get("name") or it.get("code"), "weight": it.get("weight")} for it in (lst or [])[:50] if isinstance(it, dict)]
    out = [o for o in out if o["weight"] is not None]
    out.sort(key=lambda o: -o["weight"])
    return out[:n]
for n, r in enumerate(stream("influencers"), 1):
    progress("influencers", n)
    s = seg.get(int(r["segment_id"]))
    if not s or (ONLY and s[0] != ONLY): continue
    industry, brand, sid = s
    rep = jload(r.get("report_json")) if r.get("report_json") and len(str(r["report_json"])) > 200 else {}
    if not rep and r.get("short_report_json"): rep = jload(r["short_report_json"])
    up = g(rep, "user_profile") or {}
    af = g(g(rep, "audience_followers"), "data") or {}
    genders = {str(it["code"]).lower(): it.get("weight") for it in (g(af, "audience_genders") or []) if isinstance(it, dict) and it.get("code")}
    ages = {str(it["code"]): it.get("weight") for it in (g(af, "audience_ages") or []) if isinstance(it, dict) and it.get("code")}
    geo = top(g(g(af, "audience_geo"), "countries"))
    score = jload(r.get("imai_score_json")) if isinstance(r.get("imai_score_json"), str) and r["imai_score_json"].startswith("{") else None
    first = lambda a, b: num(a) if num(a) is not None else num(b)
    summary = g(up, "ai_summary")
    # The pack's id for a creator (a hash of platform and platform user id), so posts already loaded still find their creator.
    iid = hid(CODE.get(r.get("platform"), r.get("platform") or ""), str(r["platform_user_id"])) if r.get("platform_user_id") else int(r["influencer_id"])
    creator_id[int(r["influencer_id"])] = iid
    if (sid, iid) in creators_seen: continue
    creators_seen.add((sid, iid))
    write(industry, "influencers", {
        "segment_id": sid, "brand": brand, "influencer_id": iid,
        "username": txt(r.get("username"), 120), "fullname": txt(r.get("fullname"), 160), "network": r.get("platform"),
        "url": txt(r.get("url"), 400) or g(up, "url"), "picture": txt(r.get("picture"), 600),
        "followers": first(r.get("followers"), g(up, "followers")), "engagements": first(r.get("engagements"), g(up, "engagements")),
        "engagement_rate": first(r.get("engagement_rate"), g(up, "engagement_rate")), "avg_views": first(r.get("avg_views"), g(up, "avg_views")),
        "is_verified": str(r.get("is_verified")).lower() == "true" if r.get("is_verified") is not None else None,
        "imai_score": num(g(score, "total_score")) if score else num(r.get("imai_score_json")),
        "country": g(g(g(up, "geo"), "country"), "name"), "language": g(g(up, "language"), "name"),
        "ai_summary": txt(summary if isinstance(summary, str) else None, 1500), "has_report": bool(rep),
        "audience_female": genders.get("female"), "audience_male": genders.get("male"),
        "audience_ages": ages or None, "audience_countries": geo or None,
        "audience_credibility": num(g(af, "audience_credibility")),
        "brand_safety_score": num(g(g(up, "brand_safety_analysis"), "brand_safety_score")),
        "avg_comment_sentiment": num(g(g(up, "comments_sentiment_analysis"), "avg_sentiment")),
    })

# ---------------------------------------------------------------- posts
seen = set()
in_pack = no_id = 0
site_post_ids = {}   # the same by the site's segment, for a comment filed under another export segment of the same brand
post_ids = {}   # the supplier's (segment, post id) -> the id used here, so a comment finds its post without working it out again
for n, r in enumerate(stream("posts"), 1):
    progress("posts", n)
    s = seg.get(int(r["segment_id"]))
    if not s or (ONLY and s[0] != ONLY): continue
    industry, brand, sid = s
    if r.get("platform_post_id") in (None, "") and not by_url.get((sid, r.get("url"))): no_id += 1; continue
    pid = post_id(sid, r["platform"], r["platform_post_id"], r.get("url"))
    post_ids[(int(r["segment_id"]), int(r["post_id"]))] = pid
    site_post_ids[(sid, int(r["post_id"]))] = pid
    if (sid, pid) in seen: continue
    seen.add((sid, pid))
    fol = num(r.get("author_followers"))
    likes, comments, shares, saves = num(r.get("likes")), num(r.get("comments")), num(r.get("shares")), num(r.get("saves"))
    views = num(r.get("views")) if num(r.get("views")) is not None else num(r.get("plays"))
    known = packs[industry].get((sid, pid))
    in_pack += known is not None
    cs = jload(r.get("computed_stats_json"))
    write(industry, "posts", {
        "post_id": pid, "segment_id": sid, "brand": brand,
        "influencer_id": creator_id.get(int(r["influencer_id"]), int(r["influencer_id"])) if r.get("influencer_id") is not None else None,
        "username": txt(r.get("author_username") or r.get("author_name"), 120), "platform": r["platform"], "post_type": r.get("type"),
        "url": txt(r.get("url"), 500), "title": txt(r.get("title"), 300), "text": txt(r.get("text"), 5000),
        "published_at": r.get("published_at"),
        "likes": likes, "comments": comments, "shares": shares, "views": views, "saves": saves,
        "engagement": sum(v or 0 for v in (likes, comments, shares, saves)),
        # The paid flag of a post already in the pack is kept: this export carries none for most posts.
        "is_paid": known if known is not None else bool(r.get("is_sponsored")),
        "tier": r.get("author_tier") or tier(fol), "country": r.get("country") or "Unknown", "language": r.get("language") or "unknown",
        "followers": fol, "emv": num(r.get("emv")), "sentiment": (r.get("sentiment") or None) and str(r["sentiment"]).lower(),
        "budget_min": num(cs.get("budget_min")) if isinstance(cs, dict) else None, "budget_max": num(cs.get("budget_max")) if isinstance(cs, dict) else None,
    })
post_keys = seen

# ---------------------------------------------------------------- comments
orphans = repeats = 0
comment_seen = set()
for n, r in enumerate(stream("comments"), 1):
    progress("comments", n)
    s = seg.get(int(r["segment_id"]))
    if not s or (ONLY and s[0] != ONLY): continue
    industry, brand, sid = s
    pid = post_ids.get((int(r["segment_id"]), int(r["post_id"]))) or site_post_ids.get((sid, int(r["post_id"])))
    if pid is None or (sid, pid) not in post_keys: orphans += 1; continue
    if sid in shared:
        k = (sid, r.get("platform_comment_id") or r["comment_id"])
        if k in comment_seen: repeats += 1; continue
        comment_seen.add(k)
    a = jload(r.get("analysis_json"))
    pi, ob, cm, lo, fq, fr = (g(a, k) or {} for k in ("purchase_intent", "objection", "competitor_mention", "loyalty", "faq_gap", "feature_request"))
    sc, cb, pp, ba, ea, uc = (g(a, k) or {} for k in ("safety_complaint", "crisis_backlash", "partnership_perception", "brand_affinity", "engagement_authenticity", "use_case"))
    sent = g(a, "sentiment") or r.get("sentiment")
    auto = g(a, "automated_response")
    write(industry, "comments", {
        "comment_id": int(r["comment_id"]), "segment_id": sid, "brand": brand, "post_id": pid,
        "username": txt(r.get("username"), 120), "text": txt(r.get("text"), 1000),
        "likes": num(r.get("likes")), "reply_count": num(r.get("reply_count")), "published_at": r.get("published_at"),
        "sentiment": sent.lower() if isinstance(sent, str) else None, "sentiment_score": num(g(a, "sentiment_score")),
        "emotion": g(a, "emotion"), "language": g(a, "language"),
        "topics": [str(t) for t in (g(a, "topics") or []) if t][:8], "keywords": [str(t) for t in (g(a, "keywords") or []) if t][:8],
        "toxicity": num(g(a, "toxicity")), "spam_rate": num(g(a, "spam_rate")), "moderation": g(a, "moderation") if isinstance(g(a, "moderation"), str) else None,
        "automated_response": bool(auto) if auto is not None else None,
        "authenticity_score": num(g(ea, "authenticity_score")), "authenticity_flag": g(ea, "flag_reason"),
        "purchase_intent_type": g(pi, "intent_type"), "purchase_intent_score": num(g(pi, "score")), "purchase_blocker": g(pi, "blocker"),
        "objection_category": g(ob, "category"), "objection_context": g(ob, "product_context"), "objection_phrase": g(ob, "verbatim_phrase"),
        "competitor_name": g(cm, "competitor_name"), "competitor_favored": g(cm, "favored_side"), "competitor_mention_type": g(cm, "mention_type"),
        "loyalty_type": g(lo, "loyalty_type"), "loyalty_phrase": g(lo, "verbatim_phrase"), "repeat_buyer": g(lo, "repeat_buyer_flag"),
        "faq_topic": g(fq, "topic"), "faq_phrase": g(fq, "representative_phrasing"),
        "feature_request_type": g(fr, "request_type"), "feature_request": g(fr, "specific_request"),
        "safety_complaint_type": g(sc, "complaint_type"), "safety_severity": g(sc, "severity"),
        "crisis_risk_type": g(cb, "risk_type"), "crisis_urgency": g(cb, "urgency"), "crisis_phrase": g(cb, "verbatim_phrase"),
        "partnership_perception": g(pp, "perception_type"), "partnership_intensity": g(pp, "intensity"),
        "brand_affinity_name": g(ba, "brand_name"), "brand_affinity_category": g(ba, "category_proximity"),
        "use_case": g(uc, "use_case"), "use_case_segment": g(uc, "segment_implied"),
        "caption_relevance": num(g(a, "caption_relevance")),
    })

for f in files.values(): f.close()
summary = {}
for (industry, table), n in sorted(counts.items()): summary.setdefault(industry, {})[table] = n
json.dump({"industries": summary, "posts_already_in_packs": in_pack, "comments_without_their_post": orphans, "posts_without_a_platform_id": no_id, "repeated_comments_left_out": repeats, "unmatched_segments": unmatched, "matched_without_a_note_in_brackets": bracketed}, open(os.path.join(OUT, "summary.json"), "w"), indent=1)
print(json.dumps(summary, indent=1)); print(f"posts already in the packs: {in_pack:,}; comments whose post is not in the export: {orphans:,}; posts with no platform id, left out: {no_id:,}; repeated comments left out: {repeats:,}; {int(time.time() - started)}s")
