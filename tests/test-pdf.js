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
        document.getElementById("q-chauffe").checked = true; document.getElementById("f-credit").checked = true; s("f-mens", d.mens); s("f-mens-amt", d.mensAmt); }, [data, qty]);
    }
    // --- 2) aperçu
    await page.evaluate(() => document.getElementById("b-preview").click());
    await page.waitForTimeout(500);
    const pv = await page.evaluate(() => { const w = document.getElementById("sheetWrap"), sh = document.getElementById("sheet"), r = sh.getBoundingClientRect();
      return { on: w.classList.contains("preview"), t: sh.innerText.replace(/\s+/g, " "), left: r.left, right: r.right, vw: window.innerWidth }; });
    ok(L + "aperçu ouvert", pv.on);
    for (const k of [data.nom, data.tel, "Palmiers", "13 215,00", "25 m²", "date et signature du client", "modalité règlement par chèque", "Pré-visite technique", "Réunion de fin de chantier", "Inclus"]) ok(L + "aperçu contient « " + k + " »", pv.t.includes(k));
    (function () { var i1 = pv.t.indexOf("Pré-visite technique"), i2 = pv.t.indexOf("Mise en place du chantier"), i3 = pv.t.indexOf("Réunion de fin de chantier"); ok(L + "aperçu : Pré-visite en premier, Réunion en dernier dans le récap", i1 >= 0 && i1 < i2 && i2 < i3, "i=" + [i1, i2, i3]); })();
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
      const need = [data.nom, data.tel, "8 lot. Les Palmiers", data.email, "Création de charpente", "25 m²", "2 500,00", "12,5 ML", "625,00", "6 360,00", "13 215,00", "Crédit", "12 mensualit", "Montant de la mensualité : 1 150", "date et signature du client", "modalité règlement par chèque", "Conseiller", "Conditions générales de vente", "FORMULAIRE DE R", "Pré-visite technique", "Réunion de fin de chantier", "Inclus"];
      for (const k of need) ok(L + "PDF contient « " + k + " »", t.includes(k));
      (function () { var i1 = t.indexOf("Pré-visite technique"), i2 = t.indexOf("Mise en place du chantier"), i3 = t.indexOf("Réunion de fin de chantier"); ok(L + "PDF : Pré-visite en premier, Réunion en dernier dans le récap", i1 >= 0 && i1 < i2 && i2 < i3, "i=" + [i1, i2, i3]); })();
      ok(L + "PDF : pas de ligne « Date : » manuscrite côté client", !/Signature client/.test(t));
    }
    ok(L + "aucune erreur console", errs.length === 0, errs.join(" | "));
    await ctx.close();
  }
  await browser.close();
  console.log(oks.map((s) => "OK   " + s).join("\n"));
  if (fails.length) { console.log("\n" + fails.map((s) => "FAIL " + s).join("\n")); console.log("\n" + fails.length + " échec(s) sur " + (fails.length + oks.length)); process.exit(1); }
  console.log("\nTous les tests passent (" + oks.length + ")");
})().catch((e) => { console.error(e); process.exit(2); });
