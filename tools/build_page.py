#!/usr/bin/env python3
"""Turn the claude.ai WJ Hub page into the standalone index.html.

  python3 tools/build_page.py path/to/hub.html

Re-run whenever the Hub artifact changes, then commit index.html.
"""
import os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = open(sys.argv[1], encoding="utf-8").read()
shim = open(os.path.join(ROOT, "tools", "shim.js"), encoding="utf-8").read()

# images and music come from the encrypted asset bundle
src, n = re.subn(r'"/_blob/"\s*\+\s*([A-Za-z_$][\w$.]*)', r"BLOB(\1)", src)
src, m = re.subn(r"url\(/_blob/\$\{([^}]+)\}\)", r"url(${BLOB(\1)})", src)
n += m
if n < 4 or "/_blob/" in src:
    sys.exit(f"asset links not all rewired ({n} done, leftovers: {src.count('/_blob/')})")

# keep the page out of search engines
src = src.replace("<head>", '<head>\n<meta name="robots" content="noindex,nofollow">', 1)

# the stand-in for claude.ai runs before the Hub's own script
marker = "<script>"
i = src.find(marker, src.find("</head>"))
if i < 0:
    sys.exit("main <script> not found")
src = src[:i] + "<script>\n" + shim + "\n</script>\n" + src[i:]

open(os.path.join(ROOT, "index.html"), "w", encoding="utf-8").write(src)
import hashlib, json
json.dump({"v": hashlib.sha256(src.encode()).hexdigest()[:16]}, open(os.path.join(ROOT, "version.json"), "w"))
print(f"index.html written ({len(src)//1024} KB, {n} asset links rewired)")
