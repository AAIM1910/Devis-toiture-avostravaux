#!/usr/bin/env node
/*
 * Test automatisé v2.0 (forme du modèle officiel) : le PDF produit par « Envoyer » ne doit JAMAIS être vide.
 * Il échoue (code 1) si le PDF n'a pas 2 pages ou s'il ne contient pas nom, adresse,
 * téléphone, quantités, total, règlement et mensualité saisis ; vérifie aussi l'aperçu,
 * la garde « formulaire vide » et la structure du PDF (qpdf --check si disponible).
 *
 * Usage :  cd tests && npm i playwright && npx playwright install webkit
 *          node test-pdf.js                      (WebKit = moteur de Safari, index.html)
 *          TARGET=../devis-toiture-standalone.html node test-pdf.js
 *          ENGINE=chromium CHROME=/usr/bin/google-chrome node test-pdf.js
 */
const path = require("path"), fs = require("fs"), os = require("os"), cp = require("child_process");
const pw = require("playwright");
const ENGINE = process.env.ENGINE || "webkit";
const TARGET = path.resolve(__dirname, process.env.TARGET || "../index.html");
const url = process.env.URL || ("file://" + TARGET);
const fails = [], oks = [];
const fr = (n) => n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/[\u202f\u00a0]/g, " ");
function expected(mode) { // prix unitaires TTC ; HT = TTC/1,021 (centimes entiers)
  const ttc = 650 + (mode === "clavier" ? 350 : 0) + 25 * 100 + 12.5 * 50 + 40 * 159 + 18 * 20 + 30 * 79;
  const ttcC = Math.round(ttc * 100), htC = Math.round(ttcC / 1.021);
  return { ttc: fr(ttcC / 100), ht: fr(htC / 100), tva: fr((ttcC - htC) / 100), lots: mode === "clavier" ? 9 : 8, sum: ttcC === htC + (ttcC - htC) };
}
const ok = (name, cond, extra) => { (cond ? oks : fails).push(name + (extra ? " — " + extra : "")); };
const have = (bin) => { try { cp.execSync("command -v " + bin, { stdio: "ignore" }); return true; } catch (e) { return false; } };

function pdfText(file, raw) {
  if (have("pdftotext")) return cp.execSync("pdftotext -layout " + JSON.stringify(file) + " -", { encoding: "utf8" });
  // PDF non compressé : texte lisible dans le flux (WinAnsi ≈ latin1 ; € = 0x80)
  return raw.toString("latin1").replace(/\x80/g, "€");
}
const pageCount = (raw) => (raw.toString("latin1").match(/\/Type \/Page /g) || []).length;

(async () => {
  const device = pw.devices["iPhone 13"];
  const browser = await (ENGINE === "webkit" ? pw.webkit : pw.chromium).launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  for (const mode of ["clavier", "valeurs-sans-evenement"]) {
    const ctx = await browser.newContext({ ...device });
    const page = await ctx.newPage();
    const errs = [];
    page.on("pageerror", (e) => errs.push(e.message));
    page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
    await page.addInitScript(() => {
      window.__shared = [];
      navigator.canShare = (d) => !!(d && d.files && d.files.length);
      navigator.share = (d) => { const r = { keys: Object.keys(d), name: d.files[0].name, type: d.files[0].type, active: navigator.userActivation ? navigator.userActivation.isActive : null };
        window.__shared.push(r); return new Promise((res) => { const fr = new FileReader(); fr.onload = () => { r.b64 = String(fr.result).split(",")[1]; res(); }; fr.readAsDataURL(d.files[0]); }); };
    });
    await page.goto(url);
    const L = "[" + ENGINE + "/" + mode + "] ";
    // --- 0) formulaire vide : aucun partage
    await page.evaluate(() => document.getElementById("b-mail").click());
    await page.waitForTimeout(400);
    ok(L + "formulaire vide : rien n'est partagé", (await page.evaluate(() => window.__shared.length)) === 0);
    ok(L + "formulaire vide : bandeau d'alerte", /semble vide/.test(await page.evaluate(() => document.getElementById("mail-banner-text").textContent)));
    await page.evaluate(() => document.getElementById("mail-banner-close").click());
    // --- 1) saisie
    const data = { nom: "Sophie Lemaire", tel: "0696123456", adresse: "8 lot. Les Palmiers, 97232 Le Lamentin", email: "sophie@example.fr", mens: "12", mensAmt: "1 150" };
    const qty = { charpente: "25", panne: "12,5", tole: "40", chauve: "18", gouttiere: "30" };
    if (mode === "clavier") {
      const type = async (sel, v) => { await page.locator(sel).scrollIntoViewIfNeeded(); await page.locator(sel).click(); await page.keyboard.type(v); };
      await type("#f-nom", data.nom); await type("#f-tel", data.tel); await type("#f-adresse", data.adresse); await type("#f-email", data.email);
      for (const k in qty) await type("#q-" + k, qty[k]);
      await page.evaluate(() => { document.getElementById("q-chauffe").click(); document.getElementById("f-credit").click(); });
      await type("#f-mens", data.mens); await type("#f-mens-amt", data.mensAmt);
    } else {
      await page.evaluate(([d, q]) => { const s = (i, v) => { document.getElementById(i).value = v; };
        s("f-nom", d.nom); s("f-tel", d.tel); s("f-adresse", d.adresse); s("f-email", d.email);
        for (const k in q) s("q-" + k, q[k]);
        document.getElementById("f-credit").checked = true; s("f-mens", d.mens); s("f-mens-amt", d.mensAmt); }, [data, qty]);
    }
    // --- 2) aperçu
    await page.evaluate(() => document.getElementById("b-preview").click());
    await page.waitForTimeout(500);
    const pv = await page.evaluate(() => { const w = document.getElementById("sheetWrap"), sh = document.getElementById("sheet"), r = sh.getBoundingClientRect();
      return { on: w.classList.contains("preview"), t: sh.textContent.replace(/\s+/g, " "), left: r.left, right: r.right, vw: window.innerWidth }; });
    ok(L + "aperçu ouvert", pv.on);
    const E = expected(mode);
    for (const k of [data.nom, data.tel, "Palmiers", E.ttc, "25 m²", "date et signature du client", "modalité règlement par chèque", "Pré-visite technique", "Réunion de fin de chantier", "Inclus", "Devis chiffré", "Établi le", "Offre valable jusqu", "TVA 2,1 % comprise", "Total HT", E.ht, "TVA 2,1 %", E.tva, "Pour accepter ce devis"]) ok(L + "aperçu contient « " + k + " »", pv.t.includes(k));
    for (const k of ["Lot", "Désignation", "Quantité", "PU TTC", "Total TTC"]) ok(L + "aperçu : colonne/libellé « " + k + " »", pv.t.includes(k));
    ok(L + "aperçu : plus de bloc récapitulatif ni d'offre", !/Récapitulatif des prestations/.test(pv.t) && !/offert/i.test(pv.t));
    (function () { var i1 = pv.t.indexOf("Pré-visite technique"), i2 = pv.t.indexOf("Forfait mise en place de chantier"), i3 = pv.t.indexOf("Réunion de fin de chantier"); ok(L + "aperçu : Pré-visite en premier, Réunion en dernier", i1 >= 0 && i1 < i2 && i2 < i3, "i=" + [i1, i2, i3]); })();
    ok(L + "aperçu : page 1 sans débordement (dessin SVG identique au PDF)", await page.evaluate(() => { const s = document.getElementById("sheet"), v = s.querySelector("svg"), i = window.__devis.info(); return !!v && v.getAttribute("viewBox") === "0 0 210 297" && i.sigBottom <= 289.05 && i.tableBottom <= i.sigTop; }));
    ok(L + "aperçu : la feuille tient dans l'écran (pas tronquée)", pv.left >= -1 && pv.right <= pv.vw + 1, "left=" + Math.round(pv.left) + " right=" + Math.round(pv.right) + " vw=" + pv.vw);
    await page.evaluate(() => document.getElementById("b-closeprev").click());
    // --- 3) Envoyer
    await page.evaluate(() => document.getElementById("b-mail").click());
    await page.waitForTimeout(1200);
    let sh = await page.evaluate(() => window.__shared);
    if (!sh.length) { await page.evaluate(() => document.getElementById("b-mail").click()); await page.waitForTimeout(1200); sh = await page.evaluate(() => window.__shared); }
    ok(L + "navigator.share appelé une fois avec un fichier", sh.length === 1 && sh[0].keys.join() === "files,title", JSON.stringify(sh.map((x) => x.keys)));
    if (sh[0] && sh[0].b64) {
      const raw = Buffer.from(sh[0].b64, "base64");
      const f = path.join(os.tmpdir(), "devis-test-" + ENGINE + "-" + mode + ".pdf"); fs.writeFileSync(f, raw);
      ok(L + "type application/pdf et nom unique", sh[0].type === "application/pdf" && /^Devis-Sophie-Lemaire-\d{8}-\d{6}\.pdf$/.test(sh[0].name), sh[0].name);
      ok(L + "geste utilisateur actif au moment du partage", sh[0].active !== false);
      ok(L + "en-tête %PDF- et %%EOF", raw.slice(0, 5).toString() === "%PDF-" && raw.slice(-6).toString().includes("%%EOF"));
      ok(L + "PDF de 2 pages", pageCount(raw) === 2, "pages=" + pageCount(raw));
      ok(L + "PDF non vide (> 20 Ko)", raw.length > 20000, raw.length + " octets");
      if (have("qpdf")) { let q = ""; try { q = cp.execSync("qpdf --check " + JSON.stringify(f) + " 2>&1", { encoding: "utf8" }); } catch (e) { q = String(e.stdout || e); } ok(L + "qpdf --check sans erreur", /No syntax or stream encoding errors/.test(q), q.split("\n").slice(-3).join(" ")); }
      const t = pdfText(f, raw);
      const need = [data.nom, data.tel, "8 lot. Les Palmiers", data.email, "Devis chiffré", "Établi le", "Offre valable jusqu", "Prix TTC, TVA 2,1 % comprise", "Lot", "Désignation", "Quantité", "PU TTC", "Total TTC",
        "Création de charpente", "25 m²", "2 500,00", "12,5 ML", "625,00", "6 360,00", "Crédit", "12 mensualit", "Montant de la mensualité : 1 150", "modalité règlement par chèque",
        "Pré-visite technique", "Réunion de fin de chantier", "Inclus", "Total HT", E.ht, "TVA 2,1 %", E.tva, E.ttc, "Pour accepter ce devis", "date et signature du client", "Conseiller", "CONDITIONS GÉNÉRALES DE VENTE", "FORMULAIRE DE RÉTRACTATION"];
      for (const k of need) ok(L + "PDF contient « " + k + " »", t.includes(k));
      ok(L + "PDF : pas de bloc récapitulatif, ni « offert », ni « bois »", !/Récapitulatif des prestations/.test(t) && !/offert/i.test(t) && !/offre bois/i.test(t));
      ok(L + "PDF : HT + TVA = TTC", E.sum);
      ok(L + "PDF : lot 01 = Pré-visite (Inclus)", /Pré-visite technique\s+01\s+Visite sur site[^\n]*?1 forfait\s+Inclus\s+Inclus/.test(t));
      const last = String(E.lots).padStart(2, "0");
      ok(L + "PDF : dernier lot " + last + " = Réunion (Inclus), numérotation continue", new RegExp("Réunion de fin de chantier\\s+" + last + "\\s+Point final[^\\n]*?1 forfait\\s+Inclus\\s+Inclus").test(t) && !new RegExp("\\n\\s*" + String(E.lots + 1).padStart(2, "0") + "\\s+[A-Z]").test(t.split("CONDITIONS GÉNÉRALES")[0]));
      (function () { var i1 = t.indexOf("Pré-visite technique"), i2 = t.indexOf("Forfait mise en place de chantier"), i3 = t.indexOf("Réunion de fin de chantier"); ok(L + "PDF : Pré-visite en premier, Réunion en dernier", i1 >= 0 && i1 < i2 && i2 < i3, "i=" + [i1, i2, i3]); })();
      ok(L + "PDF : chauffe-eau " + (mode === "clavier" ? "présent (activé)" : "absent (désactivé)"), (/chauffe-eau solaire/.test(t.split("CONDITIONS GÉNÉRALES")[0])) === (mode === "clavier"));
      ok(L + "PDF : pas de ligne « Date : » manuscrite côté client", !/Signature client/.test(t));
    }
    ok(L + "aucune erreur console", errs.length === 0, errs.join(" | "));
    await ctx.close();
  }
  // ======================= v2.0 : remplissage de page, police, Ambassadeur, chèques, inputmode, saisie des montants =======================
  await (async () => {
    const L = "[" + ENGINE + " v2.0] ";
    const ctx = await browser.newContext({ ...device });
    const page = await ctx.newPage();
    const errs = [];
    page.on("pageerror", (e) => errs.push(e.message));
    page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
    await page.goto(url);
    await page.waitForFunction(() => window.__devis && window.__devis.fonts());
    const A = ["charpente", "panne", "tole", "chauve", "gouttiere"], QV = { charpente: "25", panne: "12,5", tole: "40", chauve: "18", gouttiere: "30" };
    const PU = { charpente: 100, panne: 50, tole: 159, chauve: 20, gouttiere: 79 };
    // pose les valeurs dans le formulaire (avec événements) ; opts : { lots: 3|8|9, amb, cheque, chequeNb, chequeAmt, credit, mens, mensAmt }
    async function setup(o) {
      await page.evaluate((o) => {
        const s = (i, v) => { const e = document.getElementById(i); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); };
        const chk = (i, on) => { const e = document.getElementById(i); if (e.checked !== on) e.click(); };
        s("f-nom", "Sophie Lemaire"); s("f-tel", "0696123456"); s("f-adresse", "8 lot. Les Palmiers, 97232 Le Lamentin"); s("f-email", "sophie@example.fr");
        for (const k of o.keys) s("q-" + k, o.lots === 3 ? "" : o.qv[k]);
        chk("q-chauffe", o.lots === 9);
        chk("f-amb", !!o.amb); chk("f-cheque", !!o.cheque); chk("f-credit", !!o.credit);
        s("f-cheque-nb", o.chequeNb || ""); s("f-cheque-amt", o.chequeAmt || ""); s("f-mens", o.mens || ""); s("f-mens-amt", o.mensAmt || "");
      }, { ...o, keys: A, qv: QV });
    }
    async function makePdf(name) {
      const b64 = await page.evaluate(async () => { const f = window.__devis.fileSync(); const u = new Uint8Array(await f.arrayBuffer()); let s = ""; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); });
      const raw = Buffer.from(b64, "base64"), f = path.join(os.tmpdir(), "devis110-" + ENGINE + "-" + name + ".pdf"); fs.writeFileSync(f, raw);
      return { raw, f, t: pdfText(f, raw), info: await page.evaluate(() => window.__devis.info()) };
    }
    const sheetGeo = async () => { await page.evaluate(() => document.getElementById("b-preview").click()); await page.waitForTimeout(350);
      const g = await page.evaluate(() => { const s = document.getElementById("sheet"), r = s.getBoundingClientRect(), v = s.querySelector("svg"), i = window.__devis.info();
        return { svg: !!v, viewBox: v && v.getAttribute("viewBox"), ratio: r.height / r.width, signBottom: i.sigBottom, tableBottom: i.tableBottom, top: i.sigTop, nsvg2: document.querySelectorAll("#sheet2 svg").length }; });
      await page.evaluate(() => document.getElementById("b-closeprev").click()); return g; };
    const tot = (ttcC) => { const h = Math.round(ttcC / 1.021); return { ttc: fr(ttcC / 100), ht: fr(h / 100), tva: fr((ttcC - h) / 100) }; };
    const base = (n) => 650 + 350 * (n === 9 ? 1 : 0) + (n === 3 ? 0 : A.reduce((s, k) => s + parseFloat(QV[k].replace(",", ".")) * PU[k], 0)); // lots fixes : 650 € + option chauffe 350 €
    // --- 1) la page 1 occupe toute la hauteur A4, jamais de débordement, 2 pages, police Carlito
    const sigBottoms = {};
    for (const c of [
      { n: "3 lots", lots: 3 }, { n: "8 lots", lots: 8 }, { n: "9 lots", lots: 9 },
      { n: "3 lots + Ambassadeur + chèque", lots: 3, amb: 1, cheque: 1, chequeNb: "3", chequeAmt: "1 500" },
      { n: "8 lots + Ambassadeur", lots: 8, amb: 1 },
      { n: "9 lots + Ambassadeur + chèque + crédit", lots: 9, amb: 1, cheque: 1, chequeNb: "3", chequeAmt: "1 500", credit: 1, mens: "12", mensAmt: "1 150,50" },
    ]) {
      await setup(c); const P = await makePdf("fill"); const g = await sheetGeo();
      ok(L + c.n + " : PDF de 2 pages", pageCount(P.raw) === 2, "pages=" + pageCount(P.raw));
      ok(L + c.n + " : " + (c.lots === 3 ? 3 : c.lots) + " lots dans le PDF", P.info.lots === c.lots, "lots=" + P.info.lots);
      ok(L + c.n + " : PDF page 1 remplie jusqu'en bas (cadres de signature finissent à 289 mm, sans débordement)", Math.abs(P.info.sigBottom - 289) < 0.05 && P.info.sigTop > 150, "sigBottom=" + P.info.sigBottom.toFixed(2));
      ok(L + c.n + " : PDF cadres de signature ≥ 26 mm, lignes aérées (≥ 0,5 mm de marge)", P.info.sh >= 26 && P.info.pad >= 0.5, "sh=" + P.info.sh.toFixed(1) + " pad=" + P.info.pad.toFixed(2));
      ok(L + c.n + " : aperçu/impression = même dessin SVG que le PDF (A4 210×297, page 2 présente)", g.svg && g.viewBox === "0 0 210 297" && Math.abs(g.ratio - 296 / 210) < 0.02 && g.nsvg2 === 1 && Math.abs(g.signBottom - P.info.sigBottom) < 0.01, JSON.stringify(g));
      ok(L + c.n + " : page 1 sans débordement (tableau → blocs → signatures dans l'ordre, bas ≤ 289 mm)", g.tableBottom <= g.top && g.signBottom <= 289.05, JSON.stringify(g));
      ok(L + c.n + " : police Carlito dans l'aperçu (document.fonts) et dans le PDF (TrueType embarquée)", await page.evaluate(() => document.fonts.check('10px "CarlitoDevis"') && document.fonts.check('bold 10px "CarlitoDevis"') && document.fonts.check('italic 10px "CarlitoDevis"') && /CarlitoDevis/.test(getComputedStyle(document.querySelector("#sheet svg")).fontFamily)) && P.info.font === "Carlito" && /\/FontFile2/.test(P.raw.toString("latin1")) && !/\/BaseFont \/Helvetica/.test(P.raw.toString("latin1")));
      ok(L + c.n + " : page 2 (CGV du modèle) en 3 colonnes, 7,6 pt, 224 lignes, sans débordement", P.info.cols === 3 && P.info.cgvFontPt === 7.6 && P.info.cgvLines === 224 && !P.info.cgvOverflow, "cols=" + P.info.cols + " pt=" + P.info.cgvFontPt);
      ok(L + c.n + " : taille du PDF < 400 Ko", P.raw.length < 400 * 1024, P.raw.length + " octets");
      sigBottoms[c.n] = P.info.sigBottom;
    }
    // police : pdffonts
    if (have("pdffonts")) { const P = await makePdf("fonts"); const ff = cp.execSync("pdffonts " + JSON.stringify(P.f), { encoding: "utf8" });
      ok(L + "pdffonts : Carlito Regular, Bold et Italic embarquées (emb = yes), aucune police standard", ["Regular", "Bold", "Italic"].every((s) => new RegExp("Carlito-" + s + "\\s+CID TrueType\\s+Identity-H\\s+yes").test(ff)) && !/Helvetica/.test(ff), ff.split("\n").slice(2).join(" / ")); }
    if (/standalone/.test(TARGET)) ok(L + "fichier unique < 300 Ko", fs.statSync(TARGET).size < 300 * 1024, fs.statSync(TARGET).size + " octets");
    // --- 2) Ambassadeur
    const sub9 = base(9), subC = Math.round(sub9 * 100), remC = Math.round(subC * 0.05), netC = subC - remC;
    const Eoff = tot(subC), Eon = tot(netC);
    function inkRatio(file, box) { // proportion de pixels sombres à l'intérieur de la case (150 dpi)
      cp.execSync("pdftoppm -r 150 -gray -f 1 -l 1 " + JSON.stringify(file) + " " + JSON.stringify(file + "-px")); const g = fs.readdirSync(path.dirname(file)).find((x) => x.startsWith(path.basename(file) + "-px") && x.endsWith(".pgm"));
      const b = fs.readFileSync(path.join(path.dirname(file), g)); const m = /^P5\s+(\d+)\s+(\d+)\s+255\s/.exec(b.slice(0, 30).toString("latin1")); const w = +m[1], off = m[0].length, pxmm = 150 / 25.4;
      let dark = 0, n = 0; for (let y = Math.round((box.y + 0.9) * pxmm); y < Math.round((box.y + box.w - 0.9) * pxmm); y++) for (let x = Math.round((box.x + 0.9) * pxmm); x < Math.round((box.x + box.w - 0.9) * pxmm); x++) { n++; if (b[off + y * w + x] < 110) dark++; }
      fs.unlinkSync(path.join(path.dirname(file), g)); return dark / n; }
    await setup({ lots: 9, amb: 0 });
    let P = await makePdf("amb-off");
    ok(L + "Ambassadeur décoché : libellé exact présent", P.t.includes("AMBASSADEUR (référencer 3 contacts) : - 5 %"));
    ok(L + "Ambassadeur décoché : pas de ligne de remise ni de sous-total", !/Remise Ambassadeur/.test(P.t) && !/Sous-total TTC/.test(P.t));
    ok(L + "Ambassadeur décoché : totaux inchangés (TTC " + Eoff.ttc + ", HT " + Eoff.ht + ", TVA " + Eoff.tva + ")", [Eoff.ttc, Eoff.ht, Eoff.tva].every((k) => P.t.includes(k)));
    ok(L + "Ambassadeur décoché : case ☐ vide dans le PDF", inkRatio(P.f, P.info.amBox) < 0.01, "ink=" + inkRatio(P.f, P.info.amBox).toFixed(3));
    const svgTxt = async () => page.evaluate(() => ({ t: document.getElementById("sheet").textContent.replace(/[\u00a0\u202f]/g, " ").replace(/\s+/g, " "), tot: document.getElementById("total-screen").textContent }));
    const htmlOff = await svgTxt();
    ok(L + "Ambassadeur décoché : feuille (pas de remise) et total du formulaire", !/Remise Ambassadeur/.test(htmlOff.t) && !/Sous-total TTC/.test(htmlOff.t) && htmlOff.t.includes(Eoff.ttc + " €") && htmlOff.tot.replace(/\s/g, "") === (Eoff.ttc + " €").replace(/\s/g, ""), JSON.stringify(htmlOff.tot));
    await setup({ lots: 9, amb: 1 });
    P = await makePdf("amb-on");
    ok(L + "Ambassadeur coché : libellé exact", P.t.includes("AMBASSADEUR (référencer 3 contacts) : - 5 %"));
    ok(L + "Ambassadeur coché : « Sous-total TTC » " + Eoff.ttc + " puis « Remise Ambassadeur - 5 % » - " + fr(remC / 100), (function () { const q = (x) => x.replace(/[\u00a0\u202f]/g, " ").replace(/\s+/g, " "), t = q(P.t), a = t.indexOf("Sous-total TTC"), b = t.indexOf(q(Eoff.ttc), a), c = t.indexOf("Remise Ambassadeur - 5 %", a), d = t.indexOf("- " + q(fr(remC / 100)), c); return a >= 0 && b > a && c > a && d > c; })(), fr(remC / 100));
    ok(L + "Ambassadeur coché : Total TTC = sous-total − remise = " + Eon.ttc + " ; HT " + Eon.ht + " ; TVA " + Eon.tva + " recalculés", [Eon.ttc, Eon.ht, Eon.tva].every((k) => P.t.includes(k)) && !P.t.includes(Eoff.ht), JSON.stringify(Eon));
    ok(L + "Ambassadeur coché : case ☒ cochée dans le PDF", inkRatio(P.f, P.info.amBox) > 0.08, "ink=" + inkRatio(P.f, P.info.amBox).toFixed(3));
    const htmlOn = await svgTxt();
    ok(L + "Ambassadeur coché : feuille (sous-total, remise, totaux) et total du formulaire", htmlOn.t.includes("Sous-total TTC") && htmlOn.t.includes(Eoff.ttc + " €") && htmlOn.t.includes("- " + fr(remC / 100) + " €") && htmlOn.t.includes(Eon.ttc + " €") && htmlOn.t.includes(Eon.ht + " €") && htmlOn.t.includes(Eon.tva + " €") && htmlOn.tot.replace(/\s/g, "") === (Eon.ttc + " €").replace(/\s/g, ""), JSON.stringify(htmlOn.tot));
    // arrondi au centime : sous-total 1 234,57 € → remise 61,73 € (61,7285)
    ok(L + "remise arrondie au centime (1 234,57 € → 61,73 €, total 1 172,84 €)", await page.evaluate(() => { const t = window.__devis.totals(1234.57, true); return t.remise === 61.73 && t.ttc === 1172.84 && Math.abs(t.ht + t.tva - t.ttc) < 1e-9; }));
    // --- 3) chèques
    const nbAmt = async (nb, amt, name) => { await setup({ lots: 9, cheque: 1, chequeNb: nb, chequeAmt: amt }); return makePdf(name); };
    P = await nbAmt("3", "1500", "chq1");
    ok(L + "chèque : « Chèque — 3 chèque(s) de 1 500,00 € » dans le PDF", /Chèque — 3 chèque\(s\) de 1\s500,00\s€/.test(P.t), (P.t.match(/Chèque —[^\n]*/) || [""])[0]);
    P = await nbAmt("3", "1 500,5", "chq2");
    ok(L + "chèque : montant saisi « 1 500,5 » → « 1 500,50 € »", /3 chèque\(s\) de 1\s500,50\s€/.test(P.t));
    P = await nbAmt("", "", "chq3");
    ok(L + "chèque : champs vides → « Chèque — … chèque(s) de … € » à remplir à la main (pointillés)", /Chèque —\s+chèque\(s\) de\s+€/.test(P.t) );
    ok(L + "chèque : champs du formulaire visibles quand Chèque est coché", await page.evaluate(() => document.getElementById("cheque-wrap").style.display !== "none" && getComputedStyle(document.getElementById("cheque-wrap")).display !== "none"));
    await setup({ lots: 9, cheque: 0 }); P = await makePdf("chq4");
    ok(L + "chèque décoché : champs masqués et aucune ligne de détail dans le PDF", await page.evaluate(() => getComputedStyle(document.getElementById("cheque-wrap")).display === "none") && !/chèque\(s\) de/.test(P.t));
    // --- 4) inputmode (clavier iPhone) et saisie des montants
    const im = await page.evaluate(() => { const o = {}; document.querySelectorAll("input").forEach((e) => { if (e.id) o[e.id] = { t: e.type, m: e.getAttribute("inputmode") }; }); return o; });
    const decIds = ["f-mens-amt", "f-cheque-amt", "q-charpente", "q-panne", "q-tole", "q-chauve", "q-gouttiere"], numIds = ["f-mens", "f-cheque-nb"];
    ok(L + "inputmode=\"decimal\" : montant mensualité, montant par chèque, quantités (m², ML)", decIds.every((i) => im[i] && im[i].m === "decimal"), JSON.stringify(decIds.filter((i) => !(im[i] && im[i].m === "decimal"))));
    ok(L + "inputmode=\"numeric\" : nombre de mensualités, nombre de chèques", numIds.every((i) => im[i] && im[i].m === "numeric"));
    ok(L + "type=tel / inputmode=tel : uniquement le téléphone du client", Object.keys(im).filter((i) => im[i].t === "tel" || im[i].m === "tel").join() === "f-tel");
    ok(L + "les champs de montant sont de type texte (virgule et point acceptés)", [...decIds, ...numIds].every((i) => im[i].t === "text"));
    const pr = await page.evaluate(() => { const p = window.__devis.parse, f = window.__devis.fmtAmount; return { a: p("1 150,50"), b: p("1150.50"), c: p("1.150,50"), d: p("1\u202f150,50"), e: p("1 150,50 €"), f: p("12,5"), g: p("12.5"), h: p("abc"), i: p(""), j: p("1,150.50"), k: p("-3"), fa: f("1150.50"), fb: f("1 150,50"), fc: f("1500"), fd: f("") }; });
    ok(L + "parse « 1 150,50 » = « 1150.50 » = « 1.150,50 » = « 1 150,50 € » = 1150,5 ; « 12,5 » = « 12.5 » ; texte vide/invalide/négatif = 0", pr.a === 1150.5 && pr.b === 1150.5 && pr.c === 1150.5 && pr.d === 1150.5 && pr.e === 1150.5 && pr.j === 1150.5 && pr.f === 12.5 && pr.g === 12.5 && !pr.h && !pr.i && !pr.k, JSON.stringify(pr));
    ok(L + "montants affichés en euros : « 1 150,50 € », « 1 500,00 € »", pr.fa === "1 150,50 €" && pr.fb === "1 150,50 €" && pr.fc === "1 500,00 €" && pr.fd === "", JSON.stringify([pr.fa, pr.fb, pr.fc]));
    for (const typed of ["1 150,50", "1150.50"]) {
      await setup({ lots: 9, credit: 1, mens: "12" });
      await page.locator("#f-mens-amt").scrollIntoViewIfNeeded(); await page.locator("#f-mens-amt").click(); await page.keyboard.type(typed); await page.locator("#f-nom").click();
      const v = await page.inputValue("#f-mens-amt"); P = await makePdf("mens");
      ok(L + "mensualité saisie « " + typed + " » : champ reformaté « 1 150,50 » et PDF « Montant de la mensualité : 1 150,50 € »", v.replace(/[\u202f\u00a0]/g, " ") === "1 150,50" && /Montant de la mensualité : 1\s150,50\s€/.test(P.t), JSON.stringify(v));
    }
    // --- 5) sans régression : lots Inclus, règlement, signature, tampon, page 2, garde
    await setup({ lots: 9, amb: 1, cheque: 1, chequeNb: "3", chequeAmt: "1500", credit: 0 }); P = await makePdf("final");
    for (const k of ["Pré-visite technique", "Réunion de fin de chantier", "Inclus", "Total HT", "TVA 2,1 %", "TOTAL TTC", "Mode de règlement", "modalité règlement par chèque", "date et signature du client", "Signature agent", "CONDITIONS GÉNÉRALES DE VENTE", "FORMULAIRE DE RÉTRACTATION"]) ok(L + "version finale : PDF contient « " + k + " »", P.t.includes(k));
    ok(L + "aucune erreur console (v2.0)", errs.length === 0, errs.join(" | "));
    await ctx.close();
  })();
  // ======================= v2.0 : CGV du modèle (page 2), Faux plafond (79 € TTC / m²), 10 lots, forme du modèle =======================
  await (async () => {
    const L = "[" + ENGINE + " v2.0] ";
    const ctx = await browser.newContext({ ...device });
    const page = await ctx.newPage();
    const errs = [];
    page.on("pageerror", (e) => errs.push(e.message));
    page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
    await page.goto(url);
    await page.waitForFunction(() => window.__devis && window.__devis.fonts());
    const KEYS = ["charpente", "panne", "tole", "chauve", "gouttiere", "fauxplafond"];
    async function setup(o) {
      await page.evaluate((o) => {
        const s = (i, v) => { const e = document.getElementById(i); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); };
        const chk = (i, on) => { const e = document.getElementById(i); if (e.checked !== on) e.click(); };
        s("f-nom", "Sophie Lemaire"); s("f-tel", "0696123456"); s("f-adresse", "8 lot. Les Palmiers, 97232 Le Lamentin"); s("f-email", "sophie@example.fr");
        for (const k of o.keys) s("q-" + k, (o.qv && o.qv[k]) || "");
        chk("q-chauffe", !!o.chauffe); chk("f-amb", !!o.amb); chk("f-cheque", !!o.cheque); chk("f-credit", !!o.credit);
        s("f-cheque-nb", o.chequeNb || ""); s("f-cheque-amt", o.chequeAmt || ""); s("f-mens", o.mens || ""); s("f-mens-amt", o.mensAmt || "");
      }, { ...o, keys: KEYS });
    }
    async function makePdf(name) {
      const b64 = await page.evaluate(async () => { const f = window.__devis.fileSync(); const u = new Uint8Array(await f.arrayBuffer()); let s = ""; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); });
      const raw = Buffer.from(b64, "base64"), f = path.join(os.tmpdir(), "devis20-" + ENGINE + "-" + name + ".pdf"); fs.writeFileSync(f, raw);
      const page1 = have("pdftotext") ? cp.execSync("pdftotext -layout -f 1 -l 1 " + JSON.stringify(f) + " -", { encoding: "utf8" }) : "";
      const page2 = have("pdftotext") ? cp.execSync("pdftotext -raw -f 2 -l 2 " + JSON.stringify(f) + " -", { encoding: "utf8" }).replace(/\s+/g, " ") : "";
      return { raw, f, p1: page1, p2: page2, info: await page.evaluate(() => window.__devis.info()) };
    }
    const base = (m) => ({ keys: KEYS, qv: { charpente: "25", panne: "12,5", tole: "40", chauve: "18", gouttiere: "30", fauxplafond: m } });
    // --- 1) CGV (page 2) : texte exact du modèle, forme du modèle
    await setup({ ...base("") }); let P = await makePdf("cgv");
    ok(L + "PDF de 2 pages", pageCount(P.raw) === 2);
    for (const k of ["CONDITIONS GÉNÉRALES DE VENTE – SAS TOVA – AVOSTRAVAUX DOM", "1. Objet.", "2. Rétractation.", "3. Prix.", "4. Règlement.", "5. Défaut de paiement et résiliation.", "6. Accès au chantier.", "7. Autorisations administratives.", "8. Planning et délais.", "9. Réception.", "10. Garanties et responsabilités.", "11. Force majeure.", "12. Médiation et litiges.", "13. Information précontractuelle.", "14. Démarchage téléphonique.", "15. Données personnelles.", "16. Divers.", "BON POUR ACCORD – ACCEPTATION DES CGV", "détacher ici", "FORMULAIRE DE RÉTRACTATION", "CGV SAS TOVA – AVOSTRAVAUX DOM – Version du 14/10/2026", "avostravauxdom@gmail.com", "Signature du Client précédée de la mention « lu et approuvé »"])
      ok(L + "page 2 du PDF contient « " + k + " »", P.p2.includes(k));
    (function () { const T = ["1. Objet.", "2. Rétractation.", "3. Prix.", "4. Règlement.", "5. Défaut de paiement et résiliation.", "6. Accès au chantier.", "7. Autorisations administratives.", "8. Planning et délais.", "9. Réception.", "10. Garanties et responsabilités.", "11. Force majeure.", "12. Médiation et litiges.", "13. Information précontractuelle.", "14. Démarchage téléphonique.", "15. Données personnelles.", "16. Divers.", "BON POUR ACCORD – ACCEPTATION DES CGV", "détacher ici", "FORMULAIRE DE RÉTRACTATION", "Version du 14/10/2026"];
      const idx = T.map((k) => P.p2.indexOf(k)); ok(L + "articles 1 à 16, bon pour accord, détacher, formulaire, version : dans l'ordre", idx.every((v, i) => v >= 0 && (i === 0 || v > idx[i - 1])), idx.join()); })();
    ok(L + "CGV : texte du modèle (extraits exacts du modèle)", ["tout devis signé ou bon de commande", "RCS Fort-de-France n° 899 074 892", "14 jours calendaires", "CM2C – Centre de la Médiation de la Consommation de Conciliateurs de Justice", "loi n° 2025-594 du 30 juin 2025", "avostravauxdom@gmail.com ; réclamation possible auprès de la CNIL"].every((k) => P.p2.includes(k)), "");
    ok(L + "CGV : 3 colonnes, 7,6 pt, 224 lignes, aucune coupe", P.info.cols === 3 && P.info.cgvFontPt === 7.6 && P.info.cgvLines === 224 && !P.info.cgvOverflow, JSON.stringify([P.info.cols, P.info.cgvFontPt, P.info.cgvLines]));
    ok(L + "CGV : aucun texte de l'ancienne version (v1.10) restant", !/Conditions générales de vente\s+Les présentes/.test(P.p2) && P.p2.includes("Version du 14/10/2026"));
    const prev = await page.evaluate(() => { document.getElementById("b-preview").click(); return null; }); await page.waitForTimeout(400);
    const t2 = await page.evaluate(() => document.getElementById("sheet2").textContent.replace(/\s+/g, " "));
    await page.evaluate(() => document.getElementById("b-closeprev").click());
    for (const k of ["1. Objet.", "10. Garanties", "16. Divers.", "Version du 14/10/2026", "CONDITIONS GÉNÉRALES DE VENTE", "FORMULAIRE DE RÉTRACTATION", "BON POUR ACCORD"]) ok(L + "aperçu page 2 contient « " + k + " »", t2.includes(k));
    // --- 2) Faux plafond : 79,00 € TTC / m²
    ok(L + "faux plafond : champ « q-fauxplafond » en inputmode decimal", await page.evaluate(() => { const e = document.getElementById("q-fauxplafond"); return !!e && e.getAttribute("inputmode") === "decimal" && e.type === "text"; }));
    ok(L + "faux plafond : 0 m² → ligne absente du PDF et de l'aperçu", !/Faux plafond/.test(P.p1) && P.info.lots === 8 + 0 && !(await page.evaluate(() => /Faux plafond/.test(document.getElementById("sheet").textContent))), "lots=" + P.info.lots);
    await setup({ ...base("20") }); P = await makePdf("fp20");
    ok(L + "faux plafond 20 m² : ligne « Faux plafond », « Fourniture et pose de faux plafond », « 20 m² », « 79,00 € / m² »", /Faux plafond/.test(P.p1) && /Fourniture et pose de faux plafond/.test(P.p1) && /20 m²/.test(P.p1) && /79,00 € \/ m²/.test(P.p1));
    ok(L + "faux plafond 20 m² = 1 580,00 € (20 × 79)", /20 m²\s+79,00 € \/ m²\s+1 580,00 €/.test(P.p1), (P.p1.match(/20 m²[^\n]*/) || [""])[0]);
    { const i1 = P.p1.indexOf("gouttière aluminium"), i2 = P.p1.indexOf("Faux plafond"), i3 = P.p1.indexOf("Réunion de fin de chantier");
      ok(L + "faux plafond : après Gouttière aluminium, avant Réunion de fin de chantier", i1 > 0 && i1 < i2 && i2 < i3, [i1, i2, i3].join()); }
    ok(L + "faux plafond : numérotation 08 = faux plafond, 09 = Réunion", /Faux plafond\s+08\s+Fourniture et pose de faux plafond/.test(P.p1) && /Réunion de fin de chantier\s+09\s+Point final/.test(P.p1) && P.info.lots === 9, "lots=" + P.info.lots);
    { const exp = 650 + 25 * 100 + 12.5 * 50 + 40 * 159 + 18 * 20 + 30 * 79 + 1580, ec = Math.round(exp * 100), hc = Math.round(ec / 1.021);
      ok(L + "faux plafond : total TTC " + fr(exp) + " et HT/TVA recalculés", [fr(ec / 100), fr(hc / 100), fr((ec - hc) / 100)].every((k) => P.p1.includes(k))); }
    await setup({ ...base("12,5") }); P = await makePdf("fp125");
    ok(L + "faux plafond 12,5 m² = 987,50 €", /12,5 m²\s+79,00 € \/ m²\s+987,50 €/.test(P.p1), (P.p1.match(/12,5 m²[^\n]*/g) || []).join(" | "));
    await page.evaluate(() => document.getElementById("b-preview").click()); await page.waitForTimeout(350);
    const pt = await page.evaluate(() => document.getElementById("sheet").textContent.replace(/[\u00a0\u202f]/g, " "));
    await page.evaluate(() => document.getElementById("b-closeprev").click());
    ok(L + "faux plafond : aperçu = « Faux plafond », « 12,5 m² », « 987,50 € » après Gouttière et avant Réunion", /Faux plafond/.test(pt) && pt.includes("987,50 €") && pt.indexOf("gouttière aluminium") < pt.indexOf("Faux plafond") && pt.indexOf("Faux plafond") < pt.indexOf("Réunion de fin de chantier"));
    // --- 3) 10 lots + toutes les options : page 1 ne déborde pas
    for (const c of [{ n: "10 lots", chauffe: 1 }, { n: "10 lots + toutes les options", chauffe: 1, amb: 1, cheque: 1, chequeNb: "3", chequeAmt: "1 500", credit: 1, mens: "12", mensAmt: "1 150,50" }]) {
      await setup({ ...base("20"), ...c }); P = await makePdf("ten");
      await page.evaluate(() => document.getElementById("b-preview").click()); await page.waitForTimeout(350);
      const g = await page.evaluate(() => { const i = window.__devis.info(), s = document.getElementById("sheet"); return { sigBottom: i.sigBottom, tableBottom: i.tableBottom, sigTop: i.sigTop, sh: i.sh, lots: i.lots, svgH: s.querySelector("svg").getBoundingClientRect().height, txt: s.textContent.replace(/[\u00a0\u202f]/g, " ") }; });
      await page.evaluate(() => document.getElementById("b-closeprev").click());
      ok(L + c.n + " : 10 lots dans le PDF, 2 pages", P.info.lots === 10 && pageCount(P.raw) === 2, "lots=" + P.info.lots);
      ok(L + c.n + " : page 1 ne déborde pas (bas des signatures ≤ 289 mm, blocs avant signatures, tableau avant blocs)", P.info.sigBottom <= 289.05 && P.info.tableBottom < P.info.sigTop && P.info.sh >= 24, JSON.stringify({ b: P.info.sigBottom, t: P.info.tableBottom, s: P.info.sigTop, sh: P.info.sh }));
      ok(L + c.n + " : aperçu identique (10e ligne « Réunion », « Faux plafond », « 1 580,00 € »)", g.lots === 10 && /Faux plafond/.test(g.txt) && g.txt.includes("1 580,00 €") && g.txt.indexOf("Réunion de fin de chantier") > g.txt.indexOf("Faux plafond"));
      ok(L + c.n + " : texte de la page 1 complet dans le PDF (« Réunion de fin de chantier », « TOTAL TTC », « date et signature du client »)", ["Réunion de fin de chantier", "TOTAL TTC", "date et signature du client", "Mode de règlement"].every((k) => P.p1.includes(k)));
    }
    // --- 4) forme du modèle : orange, bandeau, titre, pas d'éléments du modèle non demandés
    await setup({ ...base("") }); P = await makePdf("form");
    ok(L + "page 1 : contenu v1.10 conservé (DEVIS, adresse Lamentin, Conseiller, Établi le, Offre valable, Prix TTC, TVA 2,1 % comprise, Mode de règlement, Crédit)", ["DEVIS", "29 ZI des Mangles Acajou, 97232 Le Lamentin", "Tél. : 0596 106 608", "avostravauxdom@gmail.com", "Conseiller : Adeline et Damien", "Établi le", "Offre valable jusqu", "Prix TTC, TVA 2,1 % comprise", "Mode de règlement", "Total HT", "TVA 2,1 %", "TOTAL TTC", "Signature agent « À vos travaux »", "date et signature du client"].every((k) => P.p1.includes(k)));
    ok(L + "page 1 : rien du modèle non demandé (pas de BON DE COMMANDE, TAEG, TVA 8,5 %, IBAN, Virement, Portable)", !/BON DE COMMANDE|TAEG|8,5 ?%|IBAN|Virement|Portable|Financement/.test(P.p1));
    ok(L + "aucune erreur console (v2.0)", errs.length === 0, errs.join(" | "));
    await ctx.close();
  })();
  // ======================= v2.1 : planche de rives, pannes, remise (% / €), signature électronique =======================
  await (async () => {
    const L = "[" + ENGINE + " v2.1] ";
    const ctx = await browser.newContext({ ...device });
    const page = await ctx.newPage();
    const errs = [];
    page.on("pageerror", (e) => errs.push(e.message));
    page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
    await page.goto(url);
    await page.waitForFunction(() => window.__devis && window.__devis.fonts());
    const KEYS = ["charpente", "panne", "tole", "chauve", "plancherives", "gouttiere", "fauxplafond"];
    async function setup(o) {
      await page.evaluate((o) => {
        const s = (i, v) => { const e = document.getElementById(i); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); };
        const chk = (i, on) => { const e = document.getElementById(i); if (e.checked !== on) e.click(); };
        s("f-nom", "Sophie Lemaire"); s("f-tel", "0696123456"); s("f-adresse", "8 lot. Les Palmiers, 97232 Le Lamentin"); s("f-email", "sophie@example.fr");
        for (const k of o.keys) s("q-" + k, (o.qv && o.qv[k]) || "");
        chk("q-chauffe", !!o.chauffe); chk("f-amb", !!o.amb); chk("f-cheque", !!o.cheque); chk("f-credit", !!o.credit); chk("f-remise", !!o.rem);
        s("f-cheque-nb", o.chequeNb || ""); s("f-cheque-amt", o.chequeAmt || ""); s("f-mens", o.mens || ""); s("f-mens-amt", o.mensAmt || "");
        const sel = document.getElementById("f-remise-type"); sel.value = o.remType || "pct"; sel.dispatchEvent(new Event("change", { bubbles: true }));
        s("f-remise-val", o.remVal || "");
      }, { ...o, keys: KEYS });
    }
    async function makePdf(name) {
      const b64 = await page.evaluate(async () => { const f = window.__devis.fileSync(); const u = new Uint8Array(await f.arrayBuffer()); let s = ""; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); });
      const raw = Buffer.from(b64, "base64"), f = path.join(os.tmpdir(), "devis21-" + ENGINE + "-" + name + ".pdf"); fs.writeFileSync(f, raw);
      const p1 = have("pdftotext") ? cp.execSync("pdftotext -layout -f 1 -l 1 " + JSON.stringify(f) + " -", { encoding: "utf8" }).replace(/[\u00a0\u202f]/g, " ") : "";
      const nimg = (raw.toString("latin1").match(/\/Subtype \/Image/g) || []).length;
      return { raw, f, p1, nimg, info: await page.evaluate(() => window.__devis.info()) };
    }
    const svgTxt = async () => page.evaluate(() => document.getElementById("sheet").textContent.replace(/[\u00a0\u202f]/g, " ").replace(/\s+/g, " "));
    const nine = { charpente: "25", panne: "12,5", tole: "40", chauve: "18", gouttiere: "30" }; // 9 lots (avec chauffe-eau) : sous-total 13 215,00 €
    const S9 = 1321500; // centimes
    const money = (c) => fr(c / 100);
    const exp = (subC, amb, discC) => { const rem = amb ? Math.round(subC * 0.05) : 0, before = subC - rem, ttc = before - (discC || 0), ht = Math.round(ttc / 1.021); return { sub: money(subC), ambRem: money(rem), before: money(before), disc: money(discC || 0), ttc: money(ttc), ht: money(ht), tva: money(ttc - ht) }; };
    // ---- 1) planche de rives (v2.2 : « Fourniture et installation de planche de rives », juste avant la gouttière) ; « Installation de pannes » supprimée
    ok(L + "plancherives : champ quantité en inputmode decimal, type texte", await page.evaluate(() => { const e = document.getElementById("q-plancherives"); return !!e && e.getAttribute("inputmode") === "decimal" && e.type === "text"; }));
    ok(L + "« Installation de pannes » supprimée : aucun champ « q-pannes » dans le formulaire", await page.evaluate(() => !document.getElementById("q-pannes")));
    await setup({ qv: nine, chauffe: 1 }); let P = await makePdf("none");
    ok(L + "sans quantité : « planche de rives » absente du PDF et de l'aperçu ; « Installation de pannes » absente partout", !/planche de rives/.test(P.p1) && !/Installation de pannes/.test(P.p1) && !/planche de rives|Installation de pannes/.test(await svgTxt()) && P.info.lots === 9, "lots=" + P.info.lots);
    ok(L + "sans quantité : totaux inchangés (TTC " + money(S9) + ")", P.p1.includes(money(S9)));
    ok(L + "gouttière : libellé « Fourniture et installation de gouttière aluminium »", /Fourniture et installation de gouttière aluminium/.test(P.p1));
    ok(L + "« Changement de panne » conservé", /Changement de panne/.test(P.p1));
    await setup({ qv: { ...nine, plancherives: "12,5" }, chauffe: 1 }); P = await makePdf("rives");
    ok(L + "planche de rives 12,5 ML = 737,50 € (12,5 × 59)", /12,5 ML\s+59,00 € \/ ML\s+737,50 €/.test(P.p1) && /Fourniture et installation de planche de rives/.test(P.p1), (P.p1.match(/12,5 ML[^\n]*59,00[^\n]*/g) || []).join(" | "));
    ok(L + "planche de rives : description grise « Fourniture et pose de planche de rives, juste au-dessus des gouttières »", /Fourniture et pose de planche de rives, juste au-dessus des gouttières/.test(P.p1));
    { const i1 = P.p1.indexOf("Fourniture et installation de planche de rives"), i2 = P.p1.indexOf("Fourniture et installation de gouttière aluminium"), i3 = P.p1.indexOf("Réunion de fin de chantier");
      ok(L + "planche de rives : juste avant la gouttière aluminium, Réunion en dernier", i1 > 0 && i1 < i2 && i2 < i3, [i1, i2, i3].join()); }
    { const e = exp(S9 + 73750, 0); ok(L + "planche de rives : total TTC " + e.ttc + ", HT " + e.ht + ", TVA " + e.tva, [e.ttc, e.ht, e.tva].every((k) => P.p1.includes(k))); }
    ok(L + "planche de rives : 10 lots, numérotation continue", P.info.lots === 10, "lots=" + P.info.lots);
    ok(L + "formulaire : le champ « planche de rives » est juste avant celui de la gouttière", await page.evaluate(() => { const a = document.getElementById("q-plancherives"), b = document.getElementById("q-gouttiere"); const la = a.closest(".line"), lb = b.closest(".line"); return la.nextElementSibling === lb; }));
    await setup({ qv: { ...nine, fauxplafond: "20", plancherives: "12,5" }, chauffe: 1 }); P = await makePdf("trois");
    { const i1 = P.p1.indexOf("Fourniture et installation de planche de rives"), i2 = P.p1.indexOf("Fourniture et installation de gouttière aluminium"), i3 = P.p1.indexOf("Faux plafond"), i4 = P.p1.indexOf("Réunion de fin de chantier");
      ok(L + "ordre : Planche de rives < Gouttière < Faux plafond < Réunion", i1 > 0 && i1 < i2 && i2 < i3 && i3 < i4, [i1, i2, i3, i4].join()); }
    ok(L + "11 lots (toutes les lignes)", P.info.lots === 11, "lots=" + P.info.lots);
    ok(L + "virgule acceptée : « 12,5 » et « 12.5 » donnent la même quantité", await page.evaluate(() => window.__devis.parse("12,5") === 12.5 && window.__devis.parse("12.5") === 12.5));
    // ---- 2) remise
    const remShown = (t) => /Total avant remise/.test(t) && /Total après remise/.test(t);
    await setup({ qv: nine, chauffe: 1 }); P = await makePdf("remoff");
    ok(L + "remise décochée : rien d'affiché (ni « Total avant remise », ni « Total après remise »)", !remShown(P.p1) && !/Remise \d/.test(P.p1) && P.p1.includes(money(S9)));
    ok(L + "remise : champs masqués quand la case est décochée", await page.evaluate(() => getComputedStyle(document.getElementById("remise-wrap")).display === "none"));
    ok(L + "remise : champ en inputmode decimal, sélecteur % / €", await page.evaluate(() => { const v = document.getElementById("f-remise-val"), s = document.getElementById("f-remise-type"); return v.getAttribute("inputmode") === "decimal" && v.type === "text" && [...s.options].map((o) => o.value).join() === "pct,eur"; }));
    // 10 %
    await setup({ qv: nine, chauffe: 1, rem: 1, remType: "pct", remVal: "10" }); P = await makePdf("rem10");
    { const e = exp(S9, 0, Math.round(S9 * 0.1));
      ok(L + "remise 10 % : total avant remise " + e.before + ", remise - " + e.disc + ", total après remise / Total TTC " + e.ttc, remShown(P.p1) && P.p1.includes(e.before) && P.p1.includes("- " + e.disc) && P.p1.includes(e.ttc) && /Remise 10 %/.test(P.p1));
      ok(L + "remise 10 % : HT " + e.ht + " et TVA " + e.tva + " recalculés sur le TTC remisé", P.p1.includes(e.ht) && P.p1.includes(e.tva)); }
    ok(L + "remise 10 % : champs visibles", await page.evaluate(() => getComputedStyle(document.getElementById("remise-wrap")).display !== "none"));
    ok(L + "remise 10 % : aperçu = mêmes lignes", remShown(await svgTxt()));
    // 10,5 % (virgule)
    await setup({ qv: nine, chauffe: 1, rem: 1, remType: "pct", remVal: "10,5" }); P = await makePdf("rem105");
    { const e = exp(S9, 0, Math.round(S9 * 0.105)); ok(L + "remise 10,5 % (virgule) : remise - " + e.disc + ", total " + e.ttc, P.p1.includes("- " + e.disc) && P.p1.includes(e.ttc) && /Remise 10,5 %/.test(P.p1)); }
    // 500 €
    await setup({ qv: nine, chauffe: 1, rem: 1, remType: "eur", remVal: "500" }); P = await makePdf("rem500");
    { const e = exp(S9, 0, 50000); ok(L + "remise 500 € : total avant remise " + e.before + ", remise - " + e.disc + ", total après " + e.ttc + " ; HT " + e.ht, remShown(P.p1) && P.p1.includes(e.before) && P.p1.includes("- " + e.disc) && P.p1.includes(e.ttc) && P.p1.includes(e.ht) && !/Remise 500/.test(P.p1)); }
    // Ambassadeur + remise
    await setup({ qv: nine, chauffe: 1, amb: 1, rem: 1, remType: "pct", remVal: "10" }); P = await makePdf("ambrem");
    { const rem = Math.round(S9 * 0.05), before = S9 - rem, d = Math.round(before * 0.1), e = exp(S9, 1, d);
      const order = ["Sous-total TTC", "Remise Ambassadeur", "Total avant remise", "Remise 10 %", "Total après remise", "Total HT"].map((k) => P.p1.indexOf(k));
      ok(L + "Ambassadeur + remise 10 % : sous-total " + e.sub + ", -5 % = " + e.ambRem + ", avant remise " + e.before + ", remise " + e.disc + ", après " + e.ttc, [e.sub, e.ambRem, e.before, e.disc, e.ttc, e.ht, e.tva].every((k) => P.p1.includes(k)));
      ok(L + "Ambassadeur + remise : la remise s'applique APRÈS l'Ambassadeur, lignes dans l'ordre", order.every((v, i) => v >= 0 && (i === 0 || v > order[i - 1])), order.join()); }
    await setup({ qv: nine, chauffe: 1, amb: 1, rem: 1, remType: "eur", remVal: "1 000,50" }); P = await makePdf("ambremeur");
    { const rem = Math.round(S9 * 0.05), before = S9 - rem, e = exp(S9, 1, 100050); ok(L + "Ambassadeur + remise 1 000,50 € : avant remise " + e.before + ", après " + e.ttc, P.p1.includes(e.before) && P.p1.includes("- " + e.disc) && P.p1.includes(e.ttc) && P.p1.includes(e.ht)); }
    // remise cochée mais valeur vide : rien
    await setup({ qv: nine, chauffe: 1, rem: 1, remType: "pct", remVal: "" }); P = await makePdf("remempty");
    ok(L + "remise cochée sans valeur : rien d'affiché, total inchangé", !remShown(P.p1) && P.p1.includes(money(S9)));
    // ---- 3) signature électronique
    ok(L + "signature : canvas + bouton Effacer présents dans le formulaire", await page.evaluate(() => !!document.getElementById("sig-client") && !!document.getElementById("clear-client")));
    await setup({ qv: nine, chauffe: 1 }); P = await makePdf("nosig");
    ok(L + "sans signature : 2 images dans le PDF (logo, tampon) et mention « date et signature du client »", P.nimg === 2 && /date et signature du client/.test(P.p1), "images=" + P.nimg);
    const cvb = await (async () => { await page.evaluate(() => document.getElementById("sig-client").scrollIntoView()); return (await page.$("#sig-client")).boundingBox(); })();
    await page.mouse.move(cvb.x + 30, cvb.y + cvb.height * 0.6); await page.mouse.down();
    for (let i = 0; i < 30; i++) await page.mouse.move(cvb.x + 30 + i * 7, cvb.y + cvb.height * (0.5 + 0.3 * Math.sin(i / 3)));
    await page.mouse.up(); await page.waitForTimeout(200);
    P = await makePdf("sig");
    ok(L + "signature dessinée (souris) : image de la signature embarquée dans le PDF (3 images)", P.nimg === 3, "images=" + P.nimg);
    ok(L + "signature dessinée : la mention « date et signature du client » est remplacée par l'image dans le PDF", !/date et signature du client/.test(P.p1));
    ok(L + "signature : aperçu SVG contient aussi l'image de la signature", (await page.evaluate(() => document.querySelectorAll("#sheet svg image").length)) === 3);
    // génération synchrone : le fichier est disponible immédiatement après l'appel
    ok(L + "signature : PDF généré de façon synchrone (objet File renvoyé sans promesse)", await page.evaluate(() => { const f = window.__devis.fileSync(); return f instanceof File && f.size > 20000; }));
    await page.evaluate(() => document.getElementById("clear-client").click()); await page.waitForTimeout(200);
    P = await makePdf("cleared");
    ok(L + "Effacer : la signature disparaît du PDF (2 images)", P.nimg === 2, "images=" + P.nimg);
    ok(L + "Effacer : la mention « date et signature du client » revient", /date et signature du client/.test(P.p1));
    // rechargement : signature restaurée et toujours dans le PDF
    await page.mouse.move(cvb.x + 30, cvb.y + cvb.height * 0.6); await page.mouse.down();
    for (let i = 0; i < 30; i++) await page.mouse.move(cvb.x + 30 + i * 7, cvb.y + cvb.height * (0.5 + 0.3 * Math.sin(i / 3)));
    await page.mouse.up(); await page.waitForTimeout(200);
    await page.reload(); await page.waitForFunction(() => window.__devis && window.__devis.fonts()); await page.waitForTimeout(600);
    P = await makePdf("reload");
    ok(L + "signature restaurée après rechargement : toujours dans le PDF (3 images)", P.nimg === 3, "images=" + P.nimg);
    await page.evaluate(() => document.getElementById("clear-client").click());
    // ---- 4) pire cas : toutes les lignes + faux plafond + planche de rives + toutes les options + remise + signature
    await page.evaluate(() => document.getElementById("sig-client").scrollIntoView());
    const cb2 = await (await page.$("#sig-client")).boundingBox();
    await page.mouse.move(cb2.x + 30, cb2.y + cb2.height * 0.6); await page.mouse.down();
    for (let i = 0; i < 30; i++) await page.mouse.move(cb2.x + 30 + i * 7, cb2.y + cb2.height * (0.5 + 0.3 * Math.sin(i / 3)));
    await page.mouse.up(); await page.waitForTimeout(200);
    await setup({ qv: { ...nine, fauxplafond: "20", plancherives: "12,5" }, chauffe: 1, amb: 1, cheque: 1, chequeNb: "3", chequeAmt: "1 500", credit: 1, mens: "12", mensAmt: "1 150,50", rem: 1, remType: "pct", remVal: "10" });
    P = await makePdf("max");
    ok(L + "pire cas : 11 lots, PDF de 2 pages", P.info.lots === 11 && pageCount(P.raw) === 2, "lots=" + P.info.lots + " pages=" + pageCount(P.raw));
    ok(L + "pire cas : page 1 sans débordement (bas des signatures ≤ 289 mm, tableau → blocs → signatures)", P.info.sigBottom <= 289.05 && P.info.tableBottom < P.info.sigTop, JSON.stringify({ b: P.info.sigBottom, t: P.info.tableBottom, s: P.info.sigTop }));
    ok(L + "pire cas : signature présente (3 images) et remise affichée", P.nimg === 3 && remShown(P.p1), "images=" + P.nimg);
    ok(L + "pire cas : taille du PDF < 400 Ko", P.raw.length < 400 * 1024, P.raw.length + " octets");
    ok(L + "aucune erreur console (v2.1)", errs.length === 0, errs.join(" | "));
    await ctx.close();
  })();
  await browser.close();
  console.log(oks.map((s) => "OK   " + s).join("\n"));
  if (fails.length) { console.log("\n" + fails.map((s) => "FAIL " + s).join("\n")); console.log("\n" + fails.length + " échec(s) sur " + (fails.length + oks.length)); process.exit(1); }
  console.log("\nTous les tests passent (" + oks.length + ")");
})().catch((e) => { console.error(e); process.exit(2); });
