#!/usr/bin/env python3
"""WJ Screens publisher.

Encrypts the Hub data with this month's password and writes data.enc
(and assets.enc when --assets is given). Nothing readable is ever
written to the repository.

  python3 tools/publish.py --snapshot snap.json            # hourly data
  python3 tools/publish.py --assets DIR                    # one-off images
  python3 tools/publish.py --password [YYYY-MM]            # show a month's password

The master secret comes from the WJ_MASTER environment variable.
"""
import argparse, base64, datetime, hashlib, hmac, json, os, sys
from zoneinfo import ZoneInfo

try:
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
except ImportError:  # scheduled sessions may lack it
    os.system(f"{sys.executable} -m pip install -q --break-system-packages cryptography")
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ITER = 250_000
WORDS = """amber anchor apple arrow atlas autumn badger banjo barley beacon bison blossom bonfire bramble breeze bridge bronze
buffalo button cactus camel canyon captain carbon castle cedar cherry chestnut cinder citrus clover cobalt comet copper coral
cosmos cotton crane cricket crystal cyclone daisy dolphin dragon drift eagle easel ember engine falcon feather fern ferry
fiddle flint forest fossil fox galaxy garnet ginger glacier granite gravel griffin harbour harvest hazel heron hickory hornet
husky igloo indigo island ivory jasper jigsaw jungle kestrel kettle kingfisher lagoon lantern lemon leopard lilac lion
lobster magnet mango maple marble meadow meteor mint mosaic nectar needle nutmeg oak oasis ocean olive onyx orbit orchid
otter oyster paddle panther parrot pebble pepper pilot pine planet plum polar poppy puffin quartz quill rabbit radar
raven reef ribbon river robin rocket ruby saddle saffron salmon sapphire scarlet shadow shamrock sierra silver sparrow
spruce squirrel stallion summit sunset swallow tango thistle thunder tiger timber topaz tornado tractor trumpet tulip
tundra turbo velvet violet voyage walnut walrus willow winter wizard yacht zebra zephyr""".split()


def master():
    m = os.environ.get("WJ_MASTER", "").strip()
    if len(m) < 32:
        sys.exit("WJ_MASTER is missing")
    return bytes.fromhex(m)


def month_now():
    return datetime.datetime.now(ZoneInfo("Europe/London")).strftime("%Y-%m")


def next_month(m):
    y, mo = map(int, m.split("-"))
    return f"{y + (mo == 12)}-{mo % 12 + 1:02d}"


def password(m):
    d = hmac.new(master(), b"wj-screens-password:" + m.encode(), hashlib.sha256).digest()
    w = [WORDS[int.from_bytes(d[i * 2:i * 2 + 2], "big") % len(WORDS)] for i in range(3)]
    return f"{w[0]}-{w[1]}-{w[2]}-{d[6] % 90 + 10}"


def asset_key():
    return hmac.new(master(), b"wj-screens-assets", hashlib.sha256).digest()


def seal_with_key(key, plain):
    iv = os.urandom(12)
    ct = AESGCM(key).encrypt(iv, plain, None)
    return {"iv": base64.b64encode(iv).decode(), "ct": base64.b64encode(ct).decode()}


def seal_with_password(pw, plain, m):
    salt = os.urandom(16)
    key = hashlib.pbkdf2_hmac("sha256", pw.encode(), salt, ITER, 32)
    return {"v": 1, "month": m, "kdf": "pbkdf2-sha256", "iter": ITER,
            "salt": base64.b64encode(salt).decode(), **seal_with_key(key, plain)}


def write(name, obj):
    with open(os.path.join(ROOT, name), "w") as f:
        json.dump(obj, f, separators=(",", ":"))


def do_snapshot(path, extra_docs=()):
    snap = json.load(open(path))
    if not isinstance(snap, dict) or "docs" not in snap:
        sys.exit("snapshot must be {docs:{path:data}, cols:{name:[{id,...}]}}")
    snap.setdefault("cols", {})
    for spec in extra_docs:  # --doc feeds/board=/tmp/board.json
        p, f = spec.split("=", 1)
        snap["docs"][p] = json.load(open(f))
    if "feeds/board" not in snap["docs"]:
        sys.exit("feeds/board is missing from the snapshot; refusing to publish an empty board")
    m = month_now()
    body = {"snap": snap, "assetKey": base64.b64encode(asset_key()).decode(),
            "builtAt": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")}
    day = int(datetime.datetime.now(ZoneInfo("Europe/London")).strftime("%d"))
    if day >= 22:  # screens that are open roll over to next month's password by themselves
        body["next"] = {"month": next_month(m), "password": password(next_month(m))}
    write("data.enc", seal_with_password(password(m), json.dumps(body).encode(), m))
    print(f"data.enc written for {m} ({len(json.dumps(snap))} bytes of data)")


def do_assets(folder):
    files = {}
    for fn in sorted(os.listdir(folder)):
        stem, ext = os.path.splitext(fn)
        mime = {".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".mp4": "video/mp4", ".webm": "video/webm"}.get(ext.lower())
        if mime:
            files[stem] = {"type": mime, "b64": base64.b64encode(open(os.path.join(folder, fn), "rb").read()).decode()}
    write("assets.enc", {"v": 1, **seal_with_key(asset_key(), json.dumps(files).encode())})
    print(f"assets.enc written ({len(files)} files)")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--snapshot")
    ap.add_argument("--doc", action="append", default=[])
    ap.add_argument("--assets")
    ap.add_argument("--password", nargs="?", const="now")
    a = ap.parse_args()
    if a.password:
        print(password(month_now() if a.password == "now" else a.password))
    if a.assets:
        do_assets(a.assets)
    if a.snapshot:
        do_snapshot(a.snapshot, a.doc)
