#!/usr/bin/env node
/*
 * Test automatisé : le PDF produit par « Envoyer » ne doit JAMAIS être vide.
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
      return { on: w.classList.contains("preview"), t: sh.innerText.replace(/\s+/g, " "), left: r.left, right: r.right, vw: window.innerWidth }; });
    ok(L + "aperçu ouvert", pv.on);
    const E = expected(mode);
    for (const k of [data.nom, data.tel, "Palmiers", E.ttc, "25 m²", "date et signature du client", "modalité règlement par chèque", "Pré-visite technique", "Réunion de fin de chantier", "Inclus", "Devis chiffré", "Établi le", "Offre valable jusqu", "TVA 2,1 % comprise", "Total HT", E.ht, "TVA 2,1 %", E.tva, "Pour accepter ce devis"]) ok(L + "aperçu contient « " + k + " »", pv.t.includes(k));
    for (const k of ["LOT", "DÉSIGNATION", "QTÉ", "PU TTC", "TOTAL TTC"]) ok(L + "aperçu : colonne/libellé « " + k + " »", pv.t.toUpperCase().includes(k));
    ok(L + "aperçu : plus de bloc récapitulatif ni d'offre", !/Récapitulatif des prestations/.test(pv.t) && !/offert/i.test(pv.t));
    (function () { var i1 = pv.t.indexOf("Pré-visite technique"), i2 = pv.t.indexOf("Forfait mise en place de chantier"), i3 = pv.t.indexOf("Réunion de fin de chantier"); ok(L + "aperçu : Pré-visite en premier, Réunion en dernier", i1 >= 0 && i1 < i2 && i2 < i3, "i=" + [i1, i2, i3]); })();
    ok(L + "aperçu : page 1 sans débordement", await page.evaluate(() => { const s = document.getElementById("sheet"), g = s.querySelector(".s-signs").getBoundingClientRect(), r = s.getBoundingClientRect(); return g.bottom <= r.bottom + 1 && s.querySelector(".s-bottom").getBoundingClientRect().bottom <= g.top; }));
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
      const need = [data.nom, data.tel, "8 lot. Les Palmiers", data.email, "Devis chiffré", "Établi le", "Offre valable jusqu", "Prix TTC, TVA 2,1 % comprise", "LOT", "DÉSIGNATION", "QTÉ", "PU TTC", "TOTAL TTC",
        "Création de charpente", "25 m²", "2 500,00", "12,5 ML", "625,00", "6 360,00", "Crédit", "12 mensualit", "Montant de la mensualité : 1 150", "modalité règlement par chèque",
        "Pré-visite technique", "Réunion de fin de chantier", "Inclus", "Total HT", E.ht, "TVA 2,1 %", E.tva, E.ttc, "Pour accepter ce devis", "date et signature du client", "Conseiller", "Conditions générales de vente", "FORMULAIRE DE R"];
      for (const k of need) ok(L + "PDF contient « " + k + " »", t.includes(k));
      ok(L + "PDF : pas de bloc récapitulatif, ni « offert », ni « bois »", !/Récapitulatif des prestations/.test(t) && !/offert/i.test(t) && !/offre bois/i.test(t));
      ok(L + "PDF : HT + TVA = TTC", E.sum);
      ok(L + "PDF : lot 01 = Pré-visite (Inclus)", /01\s+Pré-visite technique\s+1 forfait\s+Inclus\s+Inclus/.test(t));
      const last = String(E.lots).padStart(2, "0");
      ok(L + "PDF : dernier lot " + last + " = Réunion (Inclus), numérotation continue", new RegExp(last + "\\s+Réunion de fin de chantier\\s+1 forfait\\s+Inclus\\s+Inclus").test(t) && !new RegExp(String(E.lots + 1).padStart(2, "0") + "\\s+[A-Z]").test(t.split("Conditions générales")[0]));
      (function () { var i1 = t.indexOf("Pré-visite technique"), i2 = t.indexOf("Forfait mise en place de chantier"), i3 = t.indexOf("Réunion de fin de chantier"); ok(L + "PDF : Pré-visite en premier, Réunion en dernier", i1 >= 0 && i1 < i2 && i2 < i3, "i=" + [i1, i2, i3]); })();
      ok(L + "PDF : chauffe-eau " + (mode === "clavier" ? "présent (activé)" : "absent (désactivé)"), (/chauffe-eau solaire/.test(t.split("Conditions générales")[0])) === (mode === "clavier"));
      ok(L + "PDF : pas de ligne « Date : » manuscrite côté client", !/Signature client/.test(t));
    }
    ok(L + "aucune erreur console", errs.length === 0, errs.join(" | "));
    await ctx.close();
  }
  // ======================= v1.10 : remplissage de page, police, Ambassadeur, chèques, inputmode, saisie des montants =======================
  await (async () => {
    const L = "[" + ENGINE + " v1.10] ";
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
      const g = await page.evaluate(() => { const s = document.getElementById("sheet"), r = s.getBoundingClientRect(), k = r.height / s.offsetHeight, mm = (x) => x / k * 25.4 / 96, sg = s.querySelector(".s-signs").getBoundingClientRect(), bt = s.querySelector(".s-bottom").getBoundingClientRect(), tb = s.querySelector(".s-lots").getBoundingClientRect(), sgs = [...s.querySelectorAll(".s-sign")].map((e) => e.getBoundingClientRect().height);
        return { top: mm(sg.top - r.top), signBottom: mm(sg.bottom - r.top), h: mm(r.height), scroll: s.scrollHeight * 25.4 / 96, client: s.clientHeight * 25.4 / 96, tableBottom: mm(tb.bottom - r.top), bottomTop: mm(bt.top - r.top), bottomBottom: mm(bt.bottom - r.top), sign: mm(sgs[0]), sheet2h: mm(document.getElementById("sheet2").getBoundingClientRect().height) }; });
      await page.evaluate(() => document.getElementById("b-closeprev").click()); return g; };
    const tot = (ttcC) => { const h = Math.round(ttcC / 1.021); return { ttc: fr(ttcC / 100), ht: fr(h / 100), tva: fr((ttcC - h) / 100) }; };
    const base = (n) => 650 + 350 * (n === 9 ? 1 : 0) + (n === 3 ? 0 : A.reduce((s, k) => s + parseFloat(QV[k].replace(",", ".")) * PU[k], 0)); // lots fixes : 650 € + option chauffe 350 €
    // --- 1) la page 1 occupe toute la hauteur A4, jamais de débordement, 2 pages, police Inter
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
      ok(L + c.n + " : PDF signatures plus hautes (≥ 32 mm), lignes aérées (≥ 0,5 mm de marge)", P.info.sh >= 32 && P.info.padV >= 0.5, "sh=" + P.info.sh.toFixed(1) + " pad=" + P.info.padV.toFixed(2));
      ok(L + c.n + " : aperçu/impression page 1 remplie (bas des signatures entre 286,5 et 288,2 mm)", g.signBottom >= 286.5 && g.signBottom <= 288.2, "signBottom=" + g.signBottom.toFixed(1));
      ok(L + c.n + " : aperçu sans débordement (contenu ≤ hauteur de la feuille ; tableau → totaux → signatures dans l'ordre)", g.scroll <= g.h + 0.3 && g.tableBottom <= g.bottomTop + 0.1 && g.bottomBottom <= g.top + 0.1, JSON.stringify(g));
      ok(L + c.n + " : police Inter dans l'aperçu (document.fonts) et dans le PDF (TrueType embarquée)", await page.evaluate(() => document.fonts.check('10px "InterDevis"') && document.fonts.check('bold 10px "InterDevis"') && /InterDevis/.test(getComputedStyle(document.getElementById("sheet")).fontFamily)) && P.info.font === "Inter" && /\/FontFile2/.test(P.raw.toString("latin1")) && !/\/BaseFont \/Helvetica/.test(P.raw.toString("latin1")));
      ok(L + c.n + " : page 2 (CGV) en 3 colonnes, police ≥ 5,5 pt", P.info.cols === 3 && P.info.cgvFontPt >= 5.5, "cols=" + P.info.cols + " pt=" + P.info.cgvFontPt);
      ok(L + c.n + " : taille du PDF < 400 Ko", P.raw.length < 400 * 1024, P.raw.length + " octets");
      sigBottoms[c.n] = P.info.sigBottom;
    }
    // police : pdffonts
    if (have("pdffonts")) { const P = await makePdf("fonts"); const ff = cp.execSync("pdffonts " + JSON.stringify(P.f), { encoding: "utf8" });
      ok(L + "pdffonts : Inter-Regular et Inter-Bold embarquées (emb = yes), aucune police standard", /Inter-Regular\s+CID TrueType\s+Identity-H\s+yes/.test(ff) && /Inter-Bold\s+CID TrueType\s+Identity-H\s+yes/.test(ff) && !/Helvetica/.test(ff), ff.split("\n").slice(2).join(" / ")); }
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
    const htmlOff = await page.evaluate(() => ({ cb: document.getElementById("s-cb-amb").classList.contains("on"), rem: getComputedStyle(document.getElementById("s-remise")).display, tot: document.getElementById("total-screen").textContent }));
    ok(L + "Ambassadeur décoché : feuille (case vide, pas de remise) et total du formulaire", !htmlOff.cb && htmlOff.rem === "none" && htmlOff.tot.replace(/\s/g, "") === (Eoff.ttc + " €").replace(/\s/g, ""), JSON.stringify(htmlOff));
    await setup({ lots: 9, amb: 1 });
    P = await makePdf("amb-on");
    ok(L + "Ambassadeur coché : libellé exact", P.t.includes("AMBASSADEUR (référencer 3 contacts) : - 5 %"));
    ok(L + "Ambassadeur coché : « Sous-total TTC » " + Eoff.ttc + " puis « Remise Ambassadeur - 5 % » - " + fr(remC / 100), new RegExp("Sous-total TTC\\s+" + Eoff.ttc.replace(/ /g, "\\s") + "\\s[\\s\\S]*Remise Ambassadeur - 5 %\\s+- " + fr(remC / 100).replace(/ /g, "\\s")).test(P.t), fr(remC / 100));
    ok(L + "Ambassadeur coché : Total TTC = sous-total − remise = " + Eon.ttc + " ; HT " + Eon.ht + " ; TVA " + Eon.tva + " recalculés", [Eon.ttc, Eon.ht, Eon.tva].every((k) => P.t.includes(k)) && !P.t.includes(Eoff.ht), JSON.stringify(Eon));
    ok(L + "Ambassadeur coché : case ☒ cochée dans le PDF", inkRatio(P.f, P.info.amBox) > 0.08, "ink=" + inkRatio(P.f, P.info.amBox).toFixed(3));
    const htmlOn = await page.evaluate(() => ({ cb: document.getElementById("s-cb-amb").classList.contains("on"), rem: getComputedStyle(document.getElementById("s-remise")).display, rt: document.getElementById("s-remise").textContent.replace(/\s+/g, " "), tot: document.getElementById("total-screen").textContent, ht: document.getElementById("s-ht").textContent, tva: document.getElementById("s-tva").textContent, st: document.getElementById("s-total").textContent }));
    ok(L + "Ambassadeur coché : feuille (☒, sous-total, remise, totaux) et total du formulaire", htmlOn.cb && htmlOn.rem !== "none" && htmlOn.rt.includes(Eoff.ttc) && htmlOn.rt.includes("- " + fr(remC / 100)) && [htmlOn.tot, htmlOn.st].every((x) => x.replace(/\s/g, "") === (Eon.ttc + " €").replace(/\s/g, "")) && htmlOn.ht.replace(/\s/g, "") === (Eon.ht + " €").replace(/\s/g, "") && htmlOn.tva.replace(/\s/g, "") === (Eon.tva + " €").replace(/\s/g, ""), JSON.stringify(htmlOn));
    // arrondi au centime : sous-total 1 234,57 € → remise 61,73 € (61,7285)
    ok(L + "remise arrondie au centime (1 234,57 € → 61,73 €, total 1 172,84 €)", await page.evaluate(() => { const t = window.__devis.totals(1234.57, true); return t.remise === 61.73 && t.ttc === 1172.84 && Math.abs(t.ht + t.tva - t.ttc) < 1e-9; }));
    // --- 3) chèques
    const nbAmt = async (nb, amt, name) => { await setup({ lots: 9, cheque: 1, chequeNb: nb, chequeAmt: amt }); return makePdf(name); };
    P = await nbAmt("3", "1500", "chq1");
    ok(L + "chèque : « Chèque — 3 chèque(s) de 1 500,00 € » dans le PDF", /Chèque — 3 chèque\(s\) de 1\s500,00\s€/.test(P.t), (P.t.match(/Chèque —[^\n]*/) || [""])[0]);
    P = await nbAmt("3", "1 500,5", "chq2");
    ok(L + "chèque : montant saisi « 1 500,5 » → « 1 500,50 € »", /3 chèque\(s\) de 1\s500,50\s€/.test(P.t));
    P = await nbAmt("", "", "chq3");
    ok(L + "chèque : champs vides → « Chèque — … chèque(s) de … € » à remplir à la main (pointillés)", /Chèque —\s+chèque\(s\) de\s+€/.test(P.t) && (await page.evaluate(() => document.querySelectorAll("#s-cheque-det .blank-line").length)) === 2);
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
    for (const k of ["Pré-visite technique", "Réunion de fin de chantier", "Inclus", "Total HT", "TVA 2,1 %", "TOTAL TTC", "Mode de règlement", "modalité règlement par chèque", "date et signature du client", "Signature agent", "Conditions générales de vente", "FORMULAIRE DE R"]) ok(L + "version finale : PDF contient « " + k + " »", P.t.includes(k));
    ok(L + "aucune erreur console (v1.10)", errs.length === 0, errs.join(" | "));
    await ctx.close();
  })();
  await browser.close();
  console.log(oks.map((s) => "OK   " + s).join("\n"));
  if (fails.length) { console.log("\n" + fails.map((s) => "FAIL " + s).join("\n")); console.log("\n" + fails.length + " échec(s) sur " + (fails.length + oks.length)); process.exit(1); }
  console.log("\nTous les tests passent (" + oks.length + ")");
})().catch((e) => { console.error(e); process.exit(2); });
