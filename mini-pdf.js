/* Mini générateur PDF (texte Helvetica, traits, images JPEG) - sans dépendance. */
(function () {
  var WH = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584, 556, 556, 556, 222, 556, 333, 1000, 556, 556, 333, 1000, 667, 333, 1000, 556, 611, 556, 556, 222, 222, 333, 333, 350, 556, 1000, 333, 1000, 500, 333, 944, 556, 500, 667, 556, 333, 556, 556, 556, 556, 260, 556, 333, 737, 370, 556, 584, 556, 737, 333, 400, 584, 556, 556, 333, 556, 537, 278, 333, 556, 365, 556, 834, 834, 834, 611, 667, 667, 667, 667, 667, 667, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 500, 556, 556, 556, 556, 278, 278, 278, 278, 556, 556, 556, 556, 556, 556, 556, 584, 611, 556, 556, 556, 556, 500, 556, 500], WB = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584, 611, 556, 611, 278, 556, 500, 1000, 556, 556, 333, 1000, 667, 333, 1000, 611, 611, 611, 611, 278, 278, 500, 500, 350, 556, 1000, 333, 1000, 556, 333, 944, 611, 500, 667, 611, 333, 556, 556, 556, 556, 280, 556, 333, 737, 370, 556, 584, 611, 737, 333, 400, 584, 611, 611, 333, 611, 556, 278, 333, 611, 365, 556, 834, 834, 834, 611, 722, 722, 722, 722, 722, 722, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 556, 556, 556, 556, 556, 278, 278, 278, 278, 611, 611, 611, 611, 611, 611, 611, 584, 611, 611, 611, 611, 611, 556, 611, 556], SP = {"8364": 128, "8218": 130, "402": 131, "8222": 132, "8230": 133, "8224": 134, "8225": 135, "710": 136, "8240": 137, "352": 138, "8249": 139, "338": 140, "381": 142, "8216": 145, "8217": 146, "8220": 147, "8221": 148, "8226": 149, "8211": 150, "8212": 151, "732": 152, "8482": 153, "353": 154, "8250": 155, "339": 156, "382": 158, "376": 159};
  var K = 72 / 25.4;
  function code(c) { var n = c.charCodeAt(0); if (n < 128 || (n >= 160 && n <= 255)) return n; return SP[n] || 63; }
  function enc(s) { var o = ""; for (var i = 0; i < s.length; i++) o += String.fromCharCode(code(s.charAt(i))); return o; }
  function esc(s) { return s.replace(/([\\()])/g, "\\$1"); }
  function f(n) { return (Math.round(n * 100) / 100).toString(); }
  function MiniPDF() { this.pages = []; this.cur = null; this.bold = false; this.size = 10; this.tc = [0, 0, 0]; this.fc = [0, 0, 0]; this.dc = [0, 0, 0]; this.lw = 0.2; this.dash = ""; this.imgs = []; this.ft = null; this.used = { reg: {}, bold: {}, ital: {} }; this.fk = "reg"; }
  var P = MiniPDF.prototype;
  P.addPage = function () { this.pages.push([]); this.cur = this.pages.length - 1; };
  P.setPage = function (n) { this.cur = n - 1; };
  P.setFont = function (name, style) { this.bold = /bold/i.test(style || ""); this.fk = this.bold ? "bold" : (/ital/i.test(style || "") ? "ital" : "reg"); };
  P.setFontSize = function (s) { this.size = s; };
  P.setTextColor = function (r, g, b) { this.tc = [r, g, b]; };
  P.setFillColor = function (r, g, b) { this.fc = [r, g, b]; };
  P.setDrawColor = function (r, g, b) { this.dc = [r, g, b]; };
  P.setLineWidth = function (w) { this.lw = w; };
  P.setLineDashPattern = function (a) { this.dashArr = a && a.length ? a : null; this.dash = a && a.length ? "[" + a.map(function (v) { return f(v * K); }).join(" ") + "] 0 d" : "[] 0 d"; };
  // Polices TrueType embarquées (Carlito, sous-ensemble) : F = window.CARLITO ; sinon retour à Helvetica standard
  P.useFonts = function (F) { this.ft = F && F.reg && F.bold ? F : null; };
  P._fk = function () { return this.ft && this.ft[this.fk] ? this.fk : (this.bold ? "bold" : "reg"); };
  var FR = { reg: "F1", bold: "F2", ital: "F3" };
  P._g = function (ch) { var m = this.ft[this._fk()].map, e = m[ch.charCodeAt(0)]; return e || m[63] || [0, 0]; };
  P.getTextWidth = function (s) {
    if (this.ft) { var u = 0; for (var k = 0; k < s.length; k++) u += this._g(s.charAt(k))[1]; return u / this.ft.upm * this.size / K; }
    var t = this.bold ? WB : WH, w = 0; for (var i = 0; i < s.length; i++) { var c = code(s.charAt(i)); w += (c >= 32 ? t[c - 32] : 0); } return w * this.size / 1000 / K; };
  P.splitTextToSize = function (s, maxw) {
    var words = s.split(/\s+/).filter(Boolean), lines = [], cur = "", self = this;
    words.forEach(function (w) { var t = cur ? cur + " " + w : w; if (cur && self.getTextWidth(t) > maxw) { lines.push(cur); cur = w; } else cur = t; });
    if (cur) lines.push(cur); return lines;
  };
  var rg = function (c) { return f(c[0] / 255) + " " + f(c[1] / 255) + " " + f(c[2] / 255); };
  P._o = function (s) { this.pages[this.cur].push(s); };
  P.text = function (s, x, y, o) {
    var w = (o && o.align === "right") ? this.getTextWidth(s) : 0, cs = (o && o.cs) || 0, ws = (o && o.ws) || 0, head, body, fs = f(this.size);
    if (cs && w) w += (s.length - 1) * cs / K;
    if (this.ft) {
      var self = this, used = this.used[this._fk()], hex = function (t) { var h = ""; for (var i = 0; i < t.length; i++) { var g = self._g(t.charAt(i)), n = g[0], c = t.charCodeAt(i); used[n] = c; h += ("0000" + n.toString(16)).slice(-4); } return "<" + h + ">"; };
      if (ws && s.indexOf(" ") >= 0) { // Tw ne s'applique pas aux polices à codes 16 bits : ajustement des espaces via TJ
        var parts = s.split(" "), adj = f(-ws * 1000 / this.size), arr = [];
        parts.forEach(function (p, i) { if (i) arr.push(hex(" ")); if (p) arr.push(hex(p)); if (i < parts.length - 1) arr.push(adj); });
        body = "[" + arr.join(" ") + "] TJ";
      } else body = hex(s) + " Tj";
      head = "BT /" + FR[this._fk()] + " " + fs + " Tf " + rg(this.tc) + " rg " + f(cs) + " Tc " + f((x - w) * K) + " " + f(841.89 - y * K) + " Td ";
      this._o(head + body + " ET");
      return;
    }
    this._o("BT /" + FR[this.fk] + " " + fs + " Tf " + rg(this.tc) + " rg " + f(ws) + " Tw " + f(cs) + " Tc " + f((x - w) * K) + " " + f(841.89 - y * K) + " Td (" + esc(enc(s)) + ") Tj ET");
  };
  P._stroke = function () { return f(this.lw * K) + " w " + rg(this.dc) + " RG " + (this.dash || "[] 0 d"); };
  P.line = function (x1, y1, x2, y2) { this._o(this._stroke() + " " + f(x1 * K) + " " + f(841.89 - y1 * K) + " m " + f(x2 * K) + " " + f(841.89 - y2 * K) + " l S"); };
  P.rect = function (x, y, w, h, st) {
    var p = f(x * K) + " " + f(841.89 - (y + h) * K) + " " + f(w * K) + " " + f(h * K) + " re";
    if (st === "F") this._o(rg(this.fc) + " rg " + p + " f"); else if (st === "FD") this._o(rg(this.fc) + " rg " + this._stroke() + " " + p + " B"); else this._o(this._stroke() + " " + p + " S");
  };
  P.roundedRect = function (x, y, w, h, r, st) {
    var X = x * K, Y = 841.89 - (y + h) * K, W = w * K, H = h * K, R = r * K, c = R * 0.5523;
    this._o((st === "F" ? rg(this.fc) + " rg " : (st === "FD" ? rg(this.fc) + " rg " + this._stroke() + " " : this._stroke() + " ")) + [f(X + R), f(Y), "m", f(X + W - R), f(Y), "l", f(X + W - R + c), f(Y), f(X + W), f(Y + R - c), f(X + W), f(Y + R), "c", f(X + W), f(Y + H - R), "l",
      f(X + W), f(Y + H - R + c), f(X + W - R + c), f(Y + H), f(X + W - R), f(Y + H), "c", f(X + R), f(Y + H), "l", f(X + R - c), f(Y + H), f(X), f(Y + H - R + c), f(X), f(Y + H - R), "c",
      f(X), f(Y + R), "l", f(X), f(Y + R - c), f(X + R - c), f(Y), f(X + R), f(Y), "c " + (st === "F" ? "f" : (st === "FD" ? "B" : "S"))].join(" "));
  };
  P.addImage = function (dataUrl, fmt, x, y, w, h) {
    var bin = atob(dataUrl.split(",")[1]), n = bin.length, i = 2, W = 0, H = 0, comp = 3;
    while (i < n) {
      if (bin.charCodeAt(i) !== 0xFF) { i++; continue; }
      var m = bin.charCodeAt(i + 1);
      if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) { H = bin.charCodeAt(i + 5) * 256 + bin.charCodeAt(i + 6); W = bin.charCodeAt(i + 7) * 256 + bin.charCodeAt(i + 8); comp = bin.charCodeAt(i + 9); break; }
      i += 2 + bin.charCodeAt(i + 2) * 256 + bin.charCodeAt(i + 3);
    }
    this.imgs.push({ bin: bin, W: W, H: H, comp: comp }); var id = this.imgs.length;
    this._o("q " + f(w * K) + " 0 0 " + f(h * K) + " " + f(x * K) + " " + f(841.89 - (y + h) * K) + " cm /Im" + id + " Do Q");
  };
  function bytes(s) { var u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; }
  // Sortie SYNCHRONE (aucune attente : indispensable pour appeler navigator.share dans le geste de l'utilisateur sur iPhone)
  function b64bytes(b) { var bin = atob(b), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
  P.output = function () {
    var self = this, parts = [], offs = [], len = 0, ft = this.ft;
    var push = function (s) { var u = typeof s === "string" ? bytes(s) : s; parts.push(u); len += u.length; };
    var obj = function (n, body) { offs[n] = len; push(n + " 0 obj\n"); push(body); push("\nendobj\n"); };
    var np = this.pages.length, ni = this.imgs.length, imgBase = 6 + 2 * np, kids = [], xo = "", p, i;
    push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
    for (i = 0; i < ni; i++) xo += "/Im" + (i + 1) + " " + (imgBase + i) + " 0 R ";
    var infoN = imgBase + ni, nxt = infoN + 1, fontObjs = [];
    obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
    for (p = 0; p < np; p++) kids.push((6 + 2 * p) + " 0 R");
    obj(2, "<< /Type /Pages /Kids [" + kids.join(" ") + "] /Count " + np + " >>");
    if (ft) {
      ["reg", "bold", "ital"].forEach(function (k, idx) {
        var base = nxt; nxt += 4; // CIDFont, FontDescriptor, FontFile2, ToUnicode
        var name = "Carlito-" + (k === "reg" ? "Regular" : (k === "bold" ? "Bold" : "Italic")), sc = 1000 / ft.upm, used = self.used[k], gids = Object.keys(used).map(Number).sort(function (a, b) { return a - b; });
        var adv = {}; Object.keys(ft[k].map).forEach(function (cp) { adv[ft[k].map[cp][0]] = ft[k].map[cp][1]; });
        obj(3 + idx, "<< /Type /Font /Subtype /Type0 /BaseFont /" + name + " /Encoding /Identity-H /DescendantFonts [" + base + " 0 R] /ToUnicode " + (base + 3) + " 0 R >>");
        obj(base, "<< /Type /Font /Subtype /CIDFontType2 /BaseFont /" + name + " /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor " + (base + 1) + " 0 R /DW 600 /W [" + gids.map(function (g) { return g + " [" + Math.round((adv[g] || 0) * sc) + "]"; }).join(" ") + "] /CIDToGIDMap /Identity >>");
        obj(base + 1, "<< /Type /FontDescriptor /FontName /" + name + " /Flags 32 /FontBBox [" + ft.bbox.map(function (v) { return Math.round(v * sc); }).join(" ") + "] /ItalicAngle " + (k === "ital" ? -10 : 0) + " /Ascent " + Math.round(ft.asc * sc) + " /Descent " + Math.round(ft.desc * sc) + " /CapHeight " + Math.round(ft.cap * sc) + " /StemV " + (k === "reg" ? 80 : 130) + " /FontFile2 " + (base + 2) + " 0 R >>");
        var raw = b64bytes(ft[k].b64);
        offs[base + 2] = len; push((base + 2) + " 0 obj\n<< /Length " + raw.length + " /Length1 " + raw.length + " >>\nstream\n"); push(raw); push("\nendstream\nendobj\n");
        var chunks = [], cur = [];
        gids.forEach(function (g) { var cp = used[g]; cur.push("<" + ("0000" + g.toString(16)).slice(-4) + "> <" + ("0000" + cp.toString(16)).slice(-4) + ">"); if (cur.length === 100) { chunks.push(cur); cur = []; } });
        if (cur.length) chunks.push(cur);
        var cm = "/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n" +
          chunks.map(function (c) { return c.length + " beginbfchar\n" + c.join("\n") + "\nendbfchar\n"; }).join("") + "endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend";
        obj(base + 3, "<< /Length " + cm.length + " >>\nstream\n" + cm + "\nendstream");
      });
    } else {
      obj(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
      obj(4, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
      obj(5, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>");
    }
    for (p = 0; p < np; p++) {
      obj(6 + 2 * p, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /CropBox [0 0 595.28 841.89] /Rotate 0 /Resources << /ProcSet [/PDF /Text /ImageC] /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> /XObject << " + xo + ">> >> /Contents " + (7 + 2 * p) + " 0 R >>");
      var data = bytes(this.pages[p].join("\n"));
      offs[7 + 2 * p] = len; push((7 + 2 * p) + " 0 obj\n<< /Length " + data.length + " >>\nstream\n"); push(data); push("\nendstream\nendobj\n");
    }
    this.imgs.forEach(function (im, k) {
      var n = imgBase + k; offs[n] = len;
      push(n + " 0 obj\n<< /Type /XObject /Subtype /Image /Width " + im.W + " /Height " + im.H + " /ColorSpace /" + (im.comp === 1 ? "DeviceGray" : "DeviceRGB") + " /BitsPerComponent 8 /Filter /DCTDecode /Length " + im.bin.length + " >>\nstream\n"); push(bytes(im.bin)); push("\nendstream\nendobj\n");
    });
    var pdfStr = function (t) { return "(" + String(t || "").replace(/[^\x20-\x7e]/g, "").replace(/([()\\])/g, "\\$1") + ")"; };
    obj(infoN, "<< /Title " + pdfStr(this.title || "Devis toiture") + " /Producer (Devis toiture) /Creator (Devis toiture) >>");
    var total = nxt, xref = len, idh = ""; for (var h = 0; h < 32; h++) idh += "0123456789abcdef".charAt(Math.floor(Math.random() * 16));
    push("xref\n0 " + total + "\n0000000000 65535 f \n");
    for (var q = 1; q < total; q++) push(String(offs[q]).padStart(10, "0") + " 00000 n \n");
    push("trailer\n<< /Size " + total + " /Root 1 0 R /Info " + infoN + " 0 R /ID [<" + idh + "> <" + idh + ">] >>\nstartxref\n" + xref + "\n%%EOF");
    return new Blob(parts, { type: "application/pdf" });
  };

  // ===== MiniSVG : même API que MiniPDF, mais produit du SVG (aperçu / impression identiques au PDF). Unités : mm, viewBox 210 x 297 =====
  function MiniSVG() { MiniPDF.call(this); }
  MiniSVG.prototype = Object.create(P);
  MiniSVG.prototype.constructor = MiniSVG;
  var S = MiniSVG.prototype;
  var f3 = function (n) { return (Math.round(n * 1000) / 1000).toString(); };
  var hx = function (c) { return "#" + [0, 1, 2].map(function (i) { return ("0" + Math.max(0, Math.min(255, Math.round(c[i]))).toString(16)).slice(-2); }).join(""); };
  var xe = function (t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); };
  S.text = function (s, x, y, o) {
    o = o || {};
    var cs = o.cs || 0, ws = o.ws || 0, w = o.align === "right" ? this.getTextWidth(s) : 0, fk = this._fk();
    if (cs && w) w += (s.length - 1) * cs / K;
    var X = x - w, a = ' font-size="' + f3(this.size / K) + '"' + (fk === "bold" ? ' font-weight="700"' : "") + (fk === "ital" ? ' font-style="italic"' : "") + ' fill="' + hx(this.tc) + '"' + (cs ? ' letter-spacing="' + f3(cs / K) + '"' : "");
    if (ws && s.indexOf(" ") >= 0) {
      var parts = s.split(" "), sp = this.getTextWidth(" ") + ws / K, cx = X, self = this, t = "";
      parts.forEach(function (p, i) { t += '<tspan x="' + f3(cx) + '">' + xe(p) + (i < parts.length - 1 ? " " : "") + "</tspan>"; cx += self.getTextWidth(p) + sp; });
      this.pages[this.cur].push('<text y="' + f3(y) + '"' + a + ">" + t + "</text>");
    } else this.pages[this.cur].push('<text x="' + f3(X) + '" y="' + f3(y) + '"' + a + ">" + xe(s) + "</text>");
  };
  S._sa = function () { return ' stroke="' + hx(this.dc) + '" stroke-width="' + f3(this.lw) + '"' + (this.dashArr ? ' stroke-dasharray="' + this.dashArr.map(f3).join(" ") + '"' : ""); };
  S.line = function (x1, y1, x2, y2) { this.pages[this.cur].push('<line x1="' + f3(x1) + '" y1="' + f3(y1) + '" x2="' + f3(x2) + '" y2="' + f3(y2) + '"' + this._sa() + "/>"); };
  S._shape = function (tag, g, st) {
    var a = st === "F" ? ' fill="' + hx(this.fc) + '"' : (st === "FD" ? ' fill="' + hx(this.fc) + '"' + this._sa() : ' fill="none"' + this._sa());
    this.pages[this.cur].push("<" + tag + g + a + "/>");
  };
  S.rect = function (x, y, w, h, st) { this._shape("rect", ' x="' + f3(x) + '" y="' + f3(y) + '" width="' + f3(w) + '" height="' + f3(h) + '"', st); };
  S.roundedRect = function (x, y, w, h, r, st) { this._shape("rect", ' x="' + f3(x) + '" y="' + f3(y) + '" width="' + f3(w) + '" height="' + f3(h) + '" rx="' + f3(r) + '"', st); };
  S.addImage = function (dataUrl, fmt, x, y, w, h) { this.pages[this.cur].push('<image href="' + dataUrl + '" x="' + f3(x) + '" y="' + f3(y) + '" width="' + f3(w) + '" height="' + f3(h) + '" preserveAspectRatio="none"/>'); };
  S.svg = function (i) { return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 297" preserveAspectRatio="xMidYMin meet" xml:space="preserve" text-rendering="geometricPrecision" font-family="CarlitoDevis,Carlito,Arial,sans-serif" width="100%" height="100%">' + this.pages[i].join("") + "</svg>"; };
  window.MiniSVG = MiniSVG;
  window.MiniPDF = MiniPDF;
})();
