#!/usr/bin/env python3
# Génère fonts.js (Carlito Regular + Bold + Italic, sous-ensemble latin, licence OFL 1.1) : la police du modèle officiel (dérivée de Lato).
# Usage : python3 build-fonts.py [dossier contenant Carlito-Regular.ttf, Carlito-Bold.ttf, Carlito-Italic.ttf]
#   pip install fonttools ; police : github.com/googlefonts/carlito (ou paquet fonts-crosextra-carlito)
import sys, os, json, base64, io, urllib.request
from fontTools.ttLib import TTFont
from fontTools import subset
d = sys.argv[1] if len(sys.argv) > 1 else "/usr/share/fonts/truetype/sand-box/google/Carlito"
FACES = (("reg", "Carlito-Regular"), ("bold", "Carlito-Bold"), ("ital", "Carlito-Italic"))
def path(n):
    p = os.path.join(d, n + ".ttf")
    if not os.path.exists(p):
        p = "/tmp/" + n + ".ttf"
        if not os.path.exists(p): urllib.request.urlretrieve("https://github.com/googlefonts/carlito/raw/main/fonts/ttf/" + n + ".ttf", p)
    return p
uni = list(range(0x20, 0x7f)) + list(range(0xa0, 0x100)) + [0x152, 0x153, 0x160, 0x161, 0x178, 0x17d, 0x17e, 0x2013, 0x2014, 0x2018, 0x2019, 0x201a, 0x201c, 0x201d, 0x201e, 0x2020, 0x2021, 0x2022, 0x2026, 0x2030, 0x2039, 0x203a, 0x20ac, 0x2122, 0x2212, 0x2192]
out = {}
for key, n in FACES:
    f = TTFont(path(n))
    opts = subset.Options(); opts.layout_features = []; opts.hinting = False; opts.glyph_names = False; opts.notdef_outline = True
    opts.name_IDs = [0, 1, 2, 4, 6, 13, 14]; opts.legacy_cmap = False; opts.drop_tables += ["GSUB", "GPOS", "GDEF", "kern", "STAT", "gasp", "DSIG", "hdmx", "LTSH", "VDMX", "prep", "fpgm", "cvt "]
    s = subset.Subsetter(opts); s.populate(unicodes=uni); s.subset(f)
    buf = io.BytesIO(); f.save(buf); data = buf.getvalue()
    open("fonts/%s-subset.ttf" % n, "wb").write(data)
    t = TTFont(io.BytesIO(data)); cm = t.getBestCmap(); go = t.getGlyphOrder(); hm = t["hmtx"]
    out[key] = {"b64": base64.b64encode(data).decode(), "map": {str(cp): [go.index(g), hm[g][0]] for cp, g in cm.items()}}
    out["upm"] = t["head"].unitsPerEm; out["asc"] = t["hhea"].ascent; out["desc"] = t["hhea"].descent
    out["cap"] = t["OS/2"].sCapHeight; out["bbox"] = [t["head"].xMin, t["head"].yMin, t["head"].xMax, t["head"].yMax]
open("fonts.js", "w").write("/* Carlito (SIL OFL 1.1, dérivée de Lato), sous-ensemble latin - voir fonts/OFL.txt */\nwindow.CARLITO=" + json.dumps(out, separators=(",", ":")) + ";\n")
print("fonts.js", os.path.getsize("fonts.js"))
