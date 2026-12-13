"""Monthly refresh: fetch the newest IMAI export from a shared Google Drive folder and load it into the site.

  python3 -I scripts/refresh_from_drive.py [--dry-run] [--force]

Environment:
  GDRIVE_SA_JSON    the JSON key of a Google service account the Drive folder is shared with (viewer)
  DRIVE_FOLDER_ID   the folder to watch; subfolders are searched too
  SITE_URL          e.g. https://social-influence-2-0.vercel.app
  IMPORT_TOKEN      the site's import token, when it has one (optional)

What it does:
  1. Lists the folder and its subfolders and looks for the newest set of the four exports: files whose
     names contain segments, posts, comments and influencers, in the same folder. The set's time is
     the newest modified time among them.
  2. Asks the site (GET /api/imports) whether that set was loaded before: an import whose source names
     the posts file's Drive id. If so, nothing happens (use --force to load it again; loading is idempotent).
  3. Downloads the four CSVs, normalises them with scripts/build_seed.py, and sends them in pieces with
     scripts/send_seed_pieces.py, naming the Drive file id in the source so the next run can skip it.
Exit code 0 when nothing new or the load finished; 1 on failure.
"""
import json, os, re, shutil, subprocess, sys, tempfile, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
DRY = "--dry-run" in sys.argv
FORCE = "--force" in sys.argv
KINDS = ("segments", "posts", "comments", "influencers")


def env(name, required=True):
    v = os.environ.get(name, "").strip()
    if required and not v:
        sys.exit(f"{name} is not set")
    return v


def access_token(sa_json):
    try:
        from google.oauth2 import service_account
        from google.auth.transport.requests import Request
    except ImportError:
        sys.exit("pip install google-auth requests")
    creds = service_account.Credentials.from_service_account_info(json.loads(sa_json), scopes=["https://www.googleapis.com/auth/drive.readonly"])
    creds.refresh(Request())
    return creds.token


def drive_get(token, path, params=None, raw=False):
    url = "https://www.googleapis.com/drive/v3/" + path + ("?" + urllib.parse.urlencode(params) if params else "")
    req = urllib.request.Request(url, headers={"Authorization": "Bearer " + token})
    with urllib.request.urlopen(req, timeout=600) as r:
        return r.read() if raw else json.loads(r.read().decode())


def list_folder(token, folder_id, depth=0):
    """Every file under the folder (two levels deep), with the folder name it sits in."""
    out, page = [], None
    while True:
        params = {"q": f"'{folder_id}' in parents and trashed = false", "fields": "nextPageToken, files(id, name, mimeType, modifiedTime, size, parents)", "pageSize": 200, "supportsAllDrives": "true", "includeItemsFromAllDrives": "true"}
        if page:
            params["pageToken"] = page
        res = drive_get(token, "files", params)
        for f in res.get("files", []):
            if f["mimeType"] == "application/vnd.google-apps.folder":
                if depth < 2:
                    out += [dict(x, folder=f["name"]) for x in list_folder(token, f["id"], depth + 1)]
            else:
                out.append(dict(f, folder=""))
        page = res.get("nextPageToken")
        if not page:
            return out


def newest_set(files):
    """The newest folder that holds all four CSV kinds; None when no folder does."""
    by_folder = {}
    for f in files:
        if not f["name"].lower().endswith(".csv"):
            continue
        kind = next((k for k in KINDS if k in f["name"].lower()), None)
        if not kind:
            continue
        key = f["parents"][0] if f.get("parents") else "root"
        slot = by_folder.setdefault(key, {"folder": f["folder"], "files": {}})
        cur = slot["files"].get(kind)
        if not cur or f["modifiedTime"] > cur["modifiedTime"]:
            slot["files"][kind] = f
    complete = [s for s in by_folder.values() if all(k in s["files"] for k in KINDS)]
    if not complete:
        return None
    for s in complete:
        s["time"] = max(f["modifiedTime"] for f in s["files"].values())
    return max(complete, key=lambda s: s["time"])


def site_sources(base, token):
    req = urllib.request.Request(base + "/api/imports", headers={"Authorization": "Bearer " + token} if token else {})
    with urllib.request.urlopen(req, timeout=120) as r:
        return [i.get("source") or "" for i in json.loads(r.read().decode()).get("imports", [])]


def main():
    sa, folder, base = env("GDRIVE_SA_JSON"), env("DRIVE_FOLDER_ID"), env("SITE_URL").rstrip("/")
    import_token = env("IMPORT_TOKEN", required=False)
    token = access_token(sa)
    files = list_folder(token, folder)
    chosen = newest_set(files)
    if not chosen:
        print("no folder with all four exports found")
        return
    posts_id = chosen["files"]["posts"]["id"]
    label = f"drive:{posts_id} {chosen['folder'] or 'root'}"[:110]
    print(f"newest export: folder '{chosen['folder'] or 'root'}' modified {chosen['time']}")
    for k in KINDS:
        f = chosen["files"][k]
        print(f"  {k}: {f['name']} ({int(f.get('size', 0)) / 1e6:.1f} MB)")
    if not FORCE and any(label.split(" ")[0] in s for s in site_sources(base, import_token)):
        print("already loaded on the site; nothing to do")
        return
    if DRY:
        print("dry run: would download, normalise and send")
        return
    work = tempfile.mkdtemp(prefix="imai-refresh-")
    try:
        raw, seed = os.path.join(work, "raw"), os.path.join(work, "seed")
        os.makedirs(raw)
        for k in KINDS:
            f = chosen["files"][k]
            print(f"downloading {f['name']}…", flush=True)
            with open(os.path.join(raw, k + ".csv"), "wb") as out:
                out.write(drive_get(token, f"files/{f['id']}", {"alt": "media", "supportsAllDrives": "true"}, raw=True))
        subprocess.run([sys.executable, "-I", os.path.join(HERE, "build_seed.py"), raw, seed], check=True)
        cmd = [sys.executable, "-I", os.path.join(HERE, "send_seed_pieces.py"), seed, "--base", base, "--source", label]
        subprocess.run(cmd, check=True, env={**os.environ, "IMPORT_TOKEN": import_token})
        print("refresh finished")
    finally:
        shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    main()
