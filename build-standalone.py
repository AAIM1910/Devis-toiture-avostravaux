#!/usr/bin/env python3
# Génère devis-toiture-standalone.html (1 seul fichier, minifié). Outils : npm i terser clean-css-cli html-minifier-terser (dans /tmp/afm)
import base64, re, subprocess, os, sys
BIN = os.environ.get("MINBIN", "/tmp/afm/node_modules/.bin")
def run(cmd, inp):
    return subprocess.run(cmd, input=inp, capture_output=True, text=True, check=True).stdout
h = open("index.html").read()
b64 = lambda f, m: "data:%s;base64,%s" % (m, base64.b64encode(open(f, "rb").read()).decode())
css = run([BIN + "/cleancss"], open("style.css").read())
style = "<style>" + css + "</style>"
h, ncss = re.subn(r'<link rel="stylesheet" href="style\.css(?:\?v=[^"]*)?">', lambda _: style, h, count=1)
if ncss != 1:
    sys.exit("CSS link not replaced")
for f, m in [("logo.jpg", "image/jpeg"), ("tampon.jpg", "image/jpeg")]:
    h = h.replace('src="%s"' % f, 'src="%s"' % b64(f, m))
for s in ["fonts.js", "mini-pdf.js", "cgv.js", "app.js"]:
    js = open(s).read() if s == "fonts.js" else (run([BIN + "/terser", "--compress", "--mangle"], open(s).read()) if s != "cgv.js" else open(s).read().split("\n", 1)[-1])
    tag = "<script>" + js.replace("</script>", "<\\/script>") + "</script>"
    h, n = re.subn(r'<script src="%s(?:\?v=[^"]*)?"></script>' % re.escape(s), lambda _, t=tag: t, h, count=1)
    if n != 1:
        sys.exit("script %s not inlined" % s)
out = run([BIN + "/html-minifier-terser", "--collapse-whitespace", "--remove-comments"], h)
open("devis-toiture-standalone.html", "w").write(out)
print(os.path.getsize("devis-toiture-standalone.html"))
if re.search(r'<script src=|<link rel="stylesheet" href="style', out):
    sys.exit("standalone still has external refs")
