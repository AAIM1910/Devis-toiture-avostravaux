(function () {
  "use strict";
  // ===== Configuration (modifiable) =====
  var COMPANY = {
    nom: "aVosTravauxDom - TOVA",
    adresse1: "29 ZI des Mangles Acajou",
    adresse2: "97232 Le Lamentin",
    tel: "0596 106 608",
    email: "avostravauxdom@gmail.com",
    conseiller: "Adeline et Damien"
  };

  // Aucune TVA n'est appliquée ni affichée : un seul « Total » (HT/TTC non précisé).
  var AMB_RATE = 0.05; // remise « Ambassadeur » (référencer 3 contacts)
  var AMB_LABEL = "AMBASSADEUR (référencer 3 contacts) : - 5 %";
  var TVA_RATE = 0.021; // taux de TVA (les prix unitaires saisis sont des prix TTC)
  var VALID_DAYS = 14;  // validité de l'offre
  var PRIX_FAUX_PLAFOND = 79; // € TTC le m² (faux plafond) : valeur à modifier ici
  var PRIX_PLANCHE_RIVES = 59; // € TTC le ML (installation de planche de rives) : valeur à modifier ici
  var PRIX_PANNES = 59; // € TTC le ML (installation de pannes) : valeur à modifier ici
  var LINES = [
    { id: "chantier", label: "Forfait mise en place de chantier", type: "fixe", pu: 650, desc: "Installation et sécurisation du chantier, protection des abords" },
    { id: "chauffe", label: "Forfait dépose-repose chauffe-eau solaire", type: "toggle", pu: 350, desc: "Dépose avant travaux, puis repose et raccordement en fin de chantier" },
    { id: "charpente", label: "Création de charpente", type: "qty", unit: "m²", pu: 100, desc: "Fourniture et pose des bois de structure, fixations incluses, selon relevé" },
    { id: "panne", label: "Changement de panne", type: "qty", unit: "ML", pu: 50, desc: "Dépose de la panne existante, fourniture et pose d’une panne neuve" },
    { id: "tole", label: "Fourniture et mise en place de tôle 75/100 ondulée", type: "qty", unit: "m²", pu: 159, desc: "Tôles ondulées 75/100 fournies et posées, visserie et finitions de rive" },
    { id: "chauve", label: "Protection anti-chauve-souris", type: "qty", unit: "ML", pu: 20, desc: "Fourniture et pose d’une protection contre l’intrusion des chauves-souris" },
    { id: "gouttiere", label: "Gouttière aluminium", type: "qty", unit: "ML", pu: 79, desc: "Fourniture et pose de gouttière aluminium, fixée en rive de toiture" },
    { id: "fauxplafond", label: "Faux plafond", type: "qty", unit: "m²", pu: PRIX_FAUX_PLAFOND, desc: "Fourniture et pose de faux plafond" },
    { id: "plancherives", label: "Installation de planche de rives", type: "qty", unit: "ML", pu: PRIX_PLANCHE_RIVES, desc: "Installation de planche de rives" },
    { id: "pannes", label: "Installation de pannes", type: "qty", unit: "ML", pu: PRIX_PANNES, desc: "Installation de pannes" }
  ];
  var LOT_FIRST = { label: "Pré-visite technique", desc: "Visite sur site avant travaux : relevé des mesures et état de la toiture" };
  var LOT_LAST = { label: "Réunion de fin de chantier", desc: "Point final avec le client : contrôle des travaux et remise du chantier" };
  var RECAP = ["Mise en place du chantier", "Fourniture", "Livraison", "Pose", "Nettoyage", "Évacuation", "Assurance multirisques", "Assurance décennale"];
  // Toujours affichées, sans prix, hors total : première et dernière lignes du récapitulatif
  var RECAP_FIRST = "Pré-visite technique", RECAP_LAST = "Réunion de fin de chantier";
  function recapItems() {
    return [{ label: RECAP_FIRST, inclus: true }].concat(RECAP.map(function (r) { return { label: r, inclus: false }; })).concat([{ label: RECAP_LAST, inclus: true }]);
  }
  function recapText(it) { return it.inclus ? it.label + " (Inclus)" : it.label; }
  function recapJoined() { return recapItems().map(recapText).join(" · "); }
  var KEY = "devis-toiture-v1";
  

  var $ = function (id) { return document.getElementById(id); };
  var eur = function (n) { return n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/[\u202f\u00a0]/g, " ") + " €"; };
  var numFmt = function (n) { return n.toLocaleString("fr-FR", { maximumFractionDigits: 2 }).replace(/[\u202f\u00a0]/g, " "); };
  // Nombre saisi : accepte virgule ou point décimal, espaces / espaces insécables comme séparateurs de milliers, « € » ignoré
  // « 1 150,50 » → 1150.5 ; « 1150.50 » → 1150.5 ; « 1.150,50 » → 1150.5 ; « 12,5 » → 12.5
  var parse = function (s) {
    var t = String(s == null ? "" : s).replace(/[\s\u00a0\u202f€]/g, "");
    var lc = t.lastIndexOf(","), ld = t.lastIndexOf(".");
    if (lc >= 0 && ld >= 0) { var dec = Math.max(lc, ld); t = t.slice(0, dec).replace(/[.,]/g, "") + "." + t.slice(dec + 1); }
    else if (lc >= 0) t = t.replace(/,/g, (t.split(",").length > 2) ? "" : ".");
    else if (ld >= 0 && t.split(".").length > 2) t = t.replace(/\./g, "");
    var v = parseFloat(t); return isNaN(v) || v < 0 ? 0 : v;
  };
  var fmtAmount = function (s) { var n = parse(s); return n > 0 ? eur(n) : ""; }; // affichage en euros : « 1 150,50 € »
  var fmtAmountInput = function (s) { var n = parse(s); return n > 0 ? eur(n).replace(/ €$/, "") : String(s || ""); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var todayISO = function () { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  var frDate = function (iso) { if (!iso) return ""; var p = iso.split("-"); return p.length === 3 ? p[2] + "/" + p[1] + "/" + p[0] : iso; };

  var state = { nom: "", tel: "", adresse: "", email: "", date: todayISO(), ref: "", hidezero: true, qty: {}, chauffe: false, sig: "", sigClient: "", sigClientC: "", cheque: false, credit: false, mens: "", mensAmt: "", chequeNb: "", chequeAmt: "", ambassadeur: false, remiseOn: false, remiseType: "pct", remiseVal: "" };
  try { var saved = JSON.parse(localStorage.getItem(KEY) || "null"); if (saved) Object.assign(state, saved); } catch (e) {}
  var save = function () { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} };

  var BUILD = "2026-12-08 11:35 · v2.1";
  function formIsEmpty() {
    syncFromForm();
    var anyQty = LINES.some(function (l) { return l.type === "qty" && parse(state.qty[l.id]) > 0; });
    return !String(state.nom).trim() && !String(state.adresse).trim() && !anyQty;
  }
  // true = on bloque (formulaire vide) ; "force" permet de continuer volontairement
  function guardEmpty(label, again) {
    if (!formIsEmpty()) return false;
    showBanner("Le formulaire semble vide (aucun nom, adresse ni quantité détectés). Remplissez-le avant de " + label + ". [version " + BUILD + "]", "Continuer quand même", function () { $("mail-banner").style.display = "none"; again(); });
    return true;
  }

  function toast(msg, ms) { var t = $("toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove("on"); }, ms || 3500); }

  // Lots du devis : pré-visite (Inclus) + lignes saisies (> 0 / activées) + réunion de fin de chantier (Inclus). Numérotation continue.
  function lots() {
    var out = [{ label: LOT_FIRST.label, desc: LOT_FIRST.desc, qte: "1 forfait", pu: null, total: null, inclus: true }];
    compute().forEach(function (r) {
      var l = r.l;
      if (l.type === "qty" && !(r.q > 0)) return;
      if (l.type === "toggle" && !state.chauffe) return;
      out.push({ label: l.label, desc: l.desc, qte: l.type === "qty" ? numFmt(r.q) + " " + l.unit : "1 forfait", pu: l.type === "qty" ? eur(l.pu) + " / " + l.unit : eur(l.pu), total: r.total, inclus: false });
    });
    out.push({ label: LOT_LAST.label, desc: LOT_LAST.desc, qte: "1 forfait", pu: null, total: null, inclus: true });
    out.forEach(function (o, i) { o.n = String(i + 1).padStart(2, "0"); });
    return out;
  }
  // HT = TTC / (1 + taux), TVA = TTC - HT, calculés en centimes entiers (cohérents : HT + TVA = TTC)
  // Remise Ambassadeur (si cochée) : appliquée au sous-total TTC, arrondie au centime ; HT et TVA recalculés sur le TTC remisé
  // spécification de la remise saisie : { on, type: "pct" | "eur", val }
  function remiseSpec() { return { on: !!state.remiseOn, type: state.remiseType === "eur" ? "eur" : "pct", val: Math.max(0, parse(state.remiseVal)) }; }
  var pctTxt = function (v) { return String(+v.toFixed(2)).replace(".", ","); };
  function totalsTTC(sub, amb) {
    var subC = Math.round(sub * 100), remC = amb ? Math.round(subC * AMB_RATE) : 0, beforeC = subC - remC; // TTC après Ambassadeur = « total avant remise »
    // Remise (option) : en % du « total avant remise » ou en montant € fixe, appliquée APRÈS l'Ambassadeur ; plafonnée au total avant remise
    var d = remiseSpec(), dC = 0;
    if (d.on && d.val > 0) dC = d.type === "eur" ? Math.round(d.val * 100) : Math.round(beforeC * d.val / 100);
    if (dC > beforeC) dC = beforeC;
    var ttcC = beforeC - dC;
    var htC = Math.round(ttcC / (1 + TVA_RATE)), tvaC = ttcC - htC;
    return { sub: subC / 100, remise: remC / 100, amb: !!amb, before: beforeC / 100, disc: dC / 100, discOn: d.on && dC > 0, discType: d.type, discVal: d.val, ttc: ttcC / 100, ht: htC / 100, tva: tvaC / 100 };
  }
  var tvaLabel = function () { return "TVA " + String(+(TVA_RATE * 100).toFixed(2)).replace(".", ",") + " %"; };
  function addDaysISO(iso, n) {
    var p = String(iso || todayISO()).split("-"); if (p.length !== 3) p = todayISO().split("-");
    var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n));
    return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0") + "-" + String(d.getUTCDate()).padStart(2, "0");
  }
  function devisSubtitle() {
    var d = state.date || todayISO();
    return "Établi le " + frDate(d) + " · Offre valable jusqu’au " + frDate(addDaysISO(d, VALID_DAYS)) + " · Prix TTC, " + tvaLabel() + " comprise";
  }
  function devisTitle() { return "Devis chiffré" + (String(state.ref || "").trim() ? " n° " + String(state.ref).trim() : ""); }

  // ===== Calcul =====
  function compute() {
    return LINES.map(function (l) {
      var q = l.type === "qty" ? parse(state.qty[l.id]) : (l.type === "toggle" ? (state.chauffe ? 1 : 0) : 1);
      return { l: l, q: q, total: l.type === "qty" ? q * l.pu : (l.type === "toggle" ? (state.chauffe ? l.pu : 0) : l.pu) };
    });
  }

  // ===== Construction de l'écran =====
  function buildScreen() {
    $("company-line").textContent = COMPANY.nom + " · " + COMPANY.tel;
    var html = "";
    LINES.forEach(function (l) {
      var puTxt = l.type === "fixe" ? "Forfait" : (l.type === "toggle" ? "+ " + eur(l.pu) + " si activé" : eur(l.pu) + " / " + l.unit);
      var ctrl;
      if (l.type === "fixe") ctrl = '<span class="pu">Prix fixe</span>';
      else if (l.type === "toggle") ctrl = '<label class="toggle"><input type="checkbox" id="q-chauffe" role="switch"><span class="sw"></span><span class="tl" id="tl-chauffe">Non</span></label>';
      else ctrl = '<span class="qty"><input type="text" inputmode="decimal" autocomplete="off" id="q-' + l.id + '" placeholder="0" aria-label="Quantité ' + esc(l.label) + '"><span>' + l.unit + '</span></span>';
      html += '<div class="line"><div><div class="name">' + esc(l.label) + '</div><div class="pu">' + puTxt + '</div></div>' +
        '<div class="right">' + ctrl + '<div class="lt" id="lt-' + l.id + '">0,00 €</div></div></div>';
    });
    $("lines").innerHTML = html;
    $("recap-screen").innerHTML = recapItems().map(function (it) {
      return "<li>" + esc(it.label) + (it.inclus ? ' <span class="inclus">Inclus</span>' : "") + "</li>";
    }).join("");
  }

  function fillInputs() {
    $("f-nom").value = state.nom; $("f-tel").value = state.tel; $("f-adresse").value = state.adresse;
    $("f-email").value = state.email; $("f-date").value = state.date; $("f-ref").value = state.ref;
    $("f-hidezero").checked = !!state.hidezero;
    $("q-chauffe").checked = !!state.chauffe;
    $("f-cheque").checked = !!state.cheque; $("f-credit").checked = !!state.credit; $("f-mens").value = state.mens || ""; $("f-mens-amt").value = state.mensAmt || "";
    $("f-cheque-nb").value = state.chequeNb || ""; $("f-cheque-amt").value = state.chequeAmt || ""; $("f-amb").checked = !!state.ambassadeur;
    $("f-remise").checked = !!state.remiseOn; $("f-remise-type").value = state.remiseType === "eur" ? "eur" : "pct"; $("f-remise-val").value = state.remiseVal || "";
    LINES.forEach(function (l) { if (l.type === "qty") $("q-" + l.id).value = state.qty[l.id] || ""; });
  }

  // Relit TOUS les champs du formulaire dans state (autofill iOS, collage, etc. peuvent manquer l'événement input)
  function syncFromForm() {
    state.nom = $("f-nom").value; state.tel = $("f-tel").value;
    state.adresse = $("f-adresse").value; state.email = $("f-email").value;
    state.date = $("f-date").value; state.ref = $("f-ref").value;
    state.hidezero = $("f-hidezero").checked; state.chauffe = $("q-chauffe").checked;
    state.cheque = $("f-cheque").checked; state.credit = $("f-credit").checked;
    state.mens = $("f-mens").value; state.mensAmt = $("f-mens-amt").value;
    state.chequeNb = $("f-cheque-nb").value; state.chequeAmt = $("f-cheque-amt").value; state.ambassadeur = $("f-amb").checked;
    state.remiseOn = $("f-remise").checked; state.remiseType = $("f-remise-type").value === "eur" ? "eur" : "pct"; state.remiseVal = $("f-remise-val").value;
    LINES.forEach(function (l) { if (l.type === "qty") state.qty[l.id] = $("q-" + l.id).value; });
    save();
  }

  // ===== Mise à jour =====
  function render() {
    var rows = compute(), total = 0;
    rows.forEach(function (r) { total += r.total; $("lt-" + r.l.id).textContent = eur(r.total); });
    $("tl-chauffe").textContent = state.chauffe ? "Oui" : "Non";
    var tt = totalsTTC(total, state.ambassadeur);
    $("total-screen").textContent = eur(tt.ttc);
    $("total-sticky").textContent = eur(tt.ttc);
    $("amb-note").textContent = state.ambassadeur ? "Remise Ambassadeur : - " + eur(tt.remise) + " (sous-total " + eur(tt.sub) + ")" : "";
    $("remise-wrap").style.display = state.remiseOn ? "" : "none";
    $("remise-note").textContent = tt.discOn ? "Remise : - " + eur(tt.disc) + " (total avant remise " + eur(tt.before) + ", après remise " + eur(tt.ttc) + ")" : "";

    $("mens-wrap").style.display = state.credit ? "" : "none";
    $("mens-amount-wrap").style.display = state.credit && !state.cheque ? "" : "none";
    $("cheque-wrap").style.display = state.cheque ? "" : "none";
    var sg = $("s-sig-client"); if (state.sigClientC) { if (sg.getAttribute("src") !== state.sigClientC) sg.src = state.sigClientC; } else sg.removeAttribute("src");
    drawSheets(total);
    renderCGV();
    decodeSig();
  }
  // Aperçu et impression : le MÊME dessin que le PDF (SVG). La page 2 (CGV) ne change pas : mise en cache.
  var cache2 = { key: "", svg: "" };
  function drawSheets(total) {
    var doc = new window.MiniSVG(); doc.useFonts(window.CARLITO); doc.addPage(); doc.addPage();
    drawPage1(doc, total, assets.logo, assets.stamp, assets.sig);
    $("sheet").innerHTML = doc.svg(0);
    var key = String(fontsReady) + (window.CGV_TEXT || "").length;
    if (cache2.key !== key) { drawPage2(doc); cache2 = { key: key, svg: doc.svg(1) }; }
    $("sheet2").innerHTML = cache2.svg;
  }

  // ===== CGV : le texte (cgv.js) est mis en page par drawPage2 (3 colonnes, forme du modèle) =====
  function renderCGV() {
    var ok = !!String(window.CGV_TEXT || "").trim();
    $("cgv-status").innerHTML = ok ? "CGV (version du 14/10/2026), bon pour accord et formulaire de rétractation sur la page 2 du devis." : '<span class="warn"><b>Emplacement CGV vide.</b></span> Le texte se place dans <code>cgv.js</code> (constante <code>CGV_TEXT</code>).';
  }

  // ===== Saisie =====
  function bind(id, key) { var fn = function (e) { state[key] = e.target.value; save(); render(); }; $(id).addEventListener("input", fn); $(id).addEventListener("change", fn); }
  function bindAll() {
    bind("f-nom", "nom"); bind("f-tel", "tel"); bind("f-adresse", "adresse"); bind("f-email", "email"); bind("f-date", "date"); bind("f-ref", "ref");
    $("f-hidezero").addEventListener("change", function (e) { state.hidezero = e.target.checked; save(); render(); });
    bind("f-mens", "mens"); bind("f-mens-amt", "mensAmt"); bind("f-cheque-nb", "chequeNb"); bind("f-cheque-amt", "chequeAmt");
    // montants saisis à la main : mise en forme « 1 150,50 » à la sortie du champ (le calcul reste manuel)
    ["f-mens-amt", "f-cheque-amt"].forEach(function (id) { $(id).addEventListener("blur", function (e) { e.target.value = fmtAmountInput(e.target.value); syncFromForm(); render(); }); });
    $("f-amb").addEventListener("change", function (e) { state.ambassadeur = e.target.checked; save(); render(); });
    $("f-remise").addEventListener("change", function (e) { state.remiseOn = e.target.checked; save(); render(); });
    bind("f-remise-val", "remiseVal");
    $("f-remise-type").addEventListener("change", function (e) { state.remiseType = e.target.value === "eur" ? "eur" : "pct"; save(); render(); });
    $("f-cheque").addEventListener("change", function (e) { state.cheque = e.target.checked; save(); render(); });
    $("f-credit").addEventListener("change", function (e) { state.credit = e.target.checked; save(); render(); });
    $("q-chauffe").addEventListener("change", function (e) { state.chauffe = e.target.checked; save(); render(); });
    LINES.forEach(function (l) { if (l.type === "qty") { var el = $("q-" + l.id), fn = function (e) { state.qty[l.id] = e.target.value; save(); render(); }; el.addEventListener("input", fn); el.addEventListener("change", fn); } });
    $("b-reset").addEventListener("click", function () {
      if (!confirm("Effacer ce devis et en commencer un nouveau ?")) return;
      state = { nom: "", tel: "", adresse: "", email: "", date: todayISO(), ref: "", hidezero: true, qty: {}, chauffe: false, sig: "", sigClient: "", sigClientC: "", cheque: false, credit: false, mens: "", mensAmt: "", chequeNb: "", chequeAmt: "", ambassadeur: false, remiseOn: false, remiseType: "pct", remiseVal: "" };
      save(); fillInputs(); pads.forEach(function (p) { p.clear(true); }); render(); window.scrollTo(0, 0);
    });
    $("b-preview").addEventListener("click", function () { openPreview(); });
    $("b-closeprev").addEventListener("click", closePreview);
    $("b-prev-print").addEventListener("click", printVisibleDevis);
    $("b-print").addEventListener("click", function () { doPrint(); });
    $("b-pdf").addEventListener("click", function pdfClick(ev) { if (ev !== "force" && guardEmpty("le télécharger", function () { pdfClick("force"); })) return; try { var f = freshFileSync(); download(f, f.name); showBanner("PDF téléchargé : " + f.name + ". C’est ce fichier (nom et heure ci-dessus) qu’il faut choisir pour l’envoyer."); } catch (e) { console.error(e); showBanner("Erreur PDF : " + (e && e.name) + " — " + (e && e.message) + ". " + diag() + " Utilisez « Imprimer » puis « Enregistrer en PDF »."); } });
    $("b-mail").addEventListener("click", function () { withBusy($("b-mail"), sendMail); });
  }

  // ===== Signatures (2 pads : agent + client) =====
  var pads = [];
  function makePad(canvasId, hintId, clearId, key) {
    var cv = $(canvasId), ctx = cv.getContext("2d"), hint = $(hintId), drawing = false, last = null;
    var styleCtx = function () { ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#111"; ctx.fillStyle = "#111"; ctx.lineWidth = 6 * cv.width / 900; };
    styleCtx();
    // haute définition (écrans Retina / iPhone) : résolution interne = taille affichée × densité de pixels (max 3)
    (function () { var r = cv.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 3); if (r.width > 0 && dpr > 1) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); styleCtx(); } })();
    if (state[key]) { var im = new Image(); im.onload = function () { ctx.drawImage(im, 0, 0, cv.width, cv.height); hint.style.display = "none"; }; im.src = state[key]; }
    var pos = function (e) { var r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height }; };
    var bbox = function () { var w = cv.width, h = cv.height, d = ctx.getImageData(0, 0, w, h).data, x0 = w, y0 = h, x1 = -1, y1 = -1; for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }; };
    var cropJpeg = function (b) { var pad = 8, c = document.createElement("canvas"); c.width = b.w + 2 * pad; c.height = b.h + 2 * pad; var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(cv, b.x, b.y, b.w, b.h, pad, pad, b.w, b.h); return { data: c.toDataURL("image/jpeg", 0.9), ratio: c.width / c.height }; };
    var crop = function () { var b = bbox(); if (!b) { assets.sigJ = null; assets.sigJSrc = ""; return ""; } assets.sigJ = cropJpeg(b); var pad = 8, c = document.createElement("canvas"); c.width = b.w + 2 * pad; c.height = b.h + 2 * pad; c.getContext("2d").drawImage(cv, b.x, b.y, b.w, b.h, pad, pad, b.w, b.h); return c.toDataURL("image/png"); };
    cv.addEventListener("pointerdown", function (e) { e.preventDefault(); drawing = true; last = pos(e); try { cv.setPointerCapture(e.pointerId); } catch (x) {} hint.style.display = "none"; ctx.beginPath(); ctx.arc(last.x, last.y, 2, 0, 7); ctx.fill(); });
    cv.addEventListener("touchmove", function (e) { if (drawing && e.cancelable) e.preventDefault(); }, { passive: false });
    cv.addEventListener("pointermove", function (e) { if (!drawing) return; e.preventDefault(); var p = pos(e); ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke(); last = p; });
    var end = function () { if (!drawing) return; drawing = false; var cr = crop(); state[key] = cr ? cv.toDataURL("image/png") : ""; state[key + "C"] = cr; assets.sigJSrc = cr; if (!cr) hint.style.display = ""; save(); render(); };
    cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end);
    var pad = { clear: function (silent) { ctx.clearRect(0, 0, cv.width, cv.height); assets.sigJ = null; assets.sigJSrc = ""; state[key] = ""; state[key + "C"] = ""; hint.style.display = ""; save(); if (!silent) render(); } };
    $(clearId).addEventListener("click", function () { pad.clear(false); });
    pads.push(pad);
  }
  function sigInit() { makePad("sig-client", "hint-client", "clear-client", "sigClient"); }

  // ===== Aperçu / impression =====
  var previewScrollY = 0;
  function layoutPreview() {
    var stage = $("previewStage"), fit = $("previewFit"), scaleEl = $("previewScale");
    if (!stage || !fit || !scaleEl) return;
    scaleEl.style.transform = "none";
    fit.style.width = ""; fit.style.height = "";
    var pageW = 794, pages = scaleEl.querySelectorAll(".sheet"), gap = 14;
    var pageH = pages[0] ? pages[0].offsetHeight : 1123;
    var n = pages.length || 2;
    var avail = stage.clientWidth - 16;
    var scale = Math.max(0.2, Math.min(1, avail / pageW));
    var w = Math.round(pageW * scale), h = Math.round((pageH * n + gap * Math.max(0, n - 1)) * scale);
    fit.style.width = w + "px";
    fit.style.height = h + "px";
    scaleEl.style.transform = "scale(" + scale + ")";
    stage.scrollTop = 0; stage.scrollLeft = 0;
  }
  function openPreview() {
    syncFromForm();
    render();
    if (formIsEmpty()) showBanner("Le formulaire semble vide : l’aperçu montre un devis sans valeurs. Fermez l’aperçu et remplissez le formulaire. [version " + BUILD + "]");
    previewScrollY = window.scrollY || window.pageYOffset || 0;
    var w = $("sheetWrap");
    w.classList.add("preview");
    w.setAttribute("aria-hidden", "false");
    document.body.classList.add("preview-open");
    document.body.style.top = "-" + previewScrollY + "px";
    document.body.style.position = "fixed";
    document.body.style.left = "0";
    document.body.style.right = "0";
    layoutPreview();
    requestAnimationFrame(layoutPreview);
  }
  function closePreview() {
    var w = $("sheetWrap");
    w.classList.remove("preview");
    w.setAttribute("aria-hidden", "true");
    var scaleEl = $("previewScale"), fit = $("previewFit");
    if (scaleEl) scaleEl.style.transform = "";
    if (fit) { fit.style.width = ""; fit.style.height = ""; }
    document.body.classList.remove("preview-open");
    document.body.style.position = "";
    document.body.style.top = "";
    document.body.style.left = "";
    document.body.style.right = "";
    window.scrollTo(0, previewScrollY);
    var t = $("preview-bar-title");
    if (t) t.textContent = "Aperçu du devis";
  }
  function isIosLike() {
    var ua = navigator.userAgent || "";
    return /iP(hone|ad|od)/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }
  // Imprimer : d'abord AFFICHER le devis à jour (nouvel onglet PDF, ou aperçu sur iPhone). Jamais d'impression à l'aveugle.
  function doPrint(force) {
    if (force !== true && guardEmpty("l’imprimer", function () { doPrint(true); })) return;
    var w = null;
    if (!isIosLike()) {
      try { w = window.open("about:blank", "_blank"); } catch (e) { w = null; }
    }
    try {
      var file = freshFileSync();
      if (w && !w.closed) {
        var url = URL.createObjectURL(file);
        try { w.location.replace(url); } catch (e2) { w.location.href = url; }
        showBanner("Le devis à jour (« " + file.name + " ») s’ouvre dans un nouvel onglet. Pour l’imprimer, utilisez Imprimer dans le lecteur PDF.");
        return;
      }
    } catch (e) { try { if (w && !w.closed) w.close(); } catch (x) {} }
    try { if (w && !w.closed) w.close(); } catch (x) {}
    openPreview();
    var t = $("preview-bar-title");
    if (t) t.textContent = "Aperçu du devis — touchez Imprimer pour lancer l’impression";
  }
  function printVisibleDevis() {
    syncFromForm();
    render();
    window.print();
  }
  window.addEventListener("beforeprint", function () { syncFromForm(); render(); });

  // ===== PDF =====
  // Nom unique (client + date + heure + secondes) pour que WhatsApp / iOS ne réutilisent pas un ancien fichier
  function fileName() {
    var n = (state.nom || "Client").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "") || "Client";
    var d = new Date(), p = function (x) { return String(x).padStart(2, "0"); };
    return "Devis-" + n + "-" + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + "-" + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()) + ".pdf";
  }

  // ===== PDF vectoriel (léger, texte net) =====
  var NAVY = [58, 42, 34], ORANGE = [226, 105, 31], DARK = [20, 20, 20];
  function san(s) { return String(s == null ? "" : s).replace(/\u2011/g, "-").replace(/[\u202f\u00a0]/g, " ").replace(/✕|✂/g, ""); }
  function loadImg(src) { return new Promise(function (res) { if (!src) return res(null); var i = new Image(); i.onload = function () { res(i); }; i.onerror = function () { res(null); }; i.src = src; }); }
  function toJpeg(img, maxW, q) {
    try {
      if (!img || !img.naturalWidth) return null; var w = Math.min(img.naturalWidth, maxW), h = Math.round(img.naturalHeight * w / img.naturalWidth);
      var c = document.createElement("canvas"); c.width = w; c.height = h; var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0, w, h);
      return { data: c.toDataURL("image/jpeg", q || 0.88), ratio: img.naturalWidth / img.naturalHeight };
    } catch (e) { return null; }
  }
  // Images décodées à l'avance : la génération du PDF doit être 100 % synchrone (geste utilisateur valide pour navigator.share sur iPhone)
  var assets = { logo: null, stamp: null, sig: null, sigSrc: "", sigJ: null, sigJSrc: "" };
  // signature restaurée (rechargement de la page) : JPEG à fond blanc calculé de façon synchrone depuis l'image cachée (déjà décodée)
  function sigJpegSync() {
    var im = $("s-sig-client"); if (!im || !im.complete || !im.naturalWidth || im.getAttribute("src") !== state.sigClientC) return null;
    var c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight; var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0);
    return { data: c.toDataURL("image/jpeg", 0.9), ratio: c.width / c.height };
  }
  function prepAssets() {
    loadImg($("s-logo").src).then(function (i) { assets.logo = toJpeg(i, 600, 0.9); render(); });
    loadImg($("s-sigimg-stamp").src).then(function (i) { assets.stamp = toJpeg(i, 733, 0.85); render(); });
    decodeSig();
  }
  function decodeSig() {
    var src = state.sigClientC;
    if (!src) { assets.sig = null; assets.sigSrc = ""; return; }
    if (assets.sigSrc === src) return;
    loadImg(src).then(function (i) { if (state.sigClientC === src) { assets.sig = toJpeg(i, 700, 0.9); assets.sigSrc = src; render(); } });
  }
  function makePdfSync() {
    syncFromForm();
    render();
    var rows = compute(), total = rows.reduce(function (s, r) { return s + r.total; }, 0);
    var logo = assets.logo || toJpeg($("s-logo"), 600, 0.9);
    var stamp = assets.stamp || toJpeg($("s-sigimg-stamp"), 733, 0.85);
    var sig = null;
    if (state.sigClientC) sig = (assets.sigJ && assets.sigJSrc === state.sigClientC) ? assets.sigJ : (sigJpegSync() || (assets.sigSrc === state.sigClientC && assets.sig) || toJpeg($("s-sig-client"), 700, 0.9));
    var doc = new window.MiniPDF(); doc.useFonts(window.CARLITO); doc.title = "Devis toiture" + (state.nom ? " - " + state.nom : ""); drawPdf(doc, rows, total, logo, stamp, sig); return doc.output();
  }
  function makePdf() { return Promise.resolve(makePdfSync()); }
  // ===== Dessin des 2 pages (UNE seule description pour le PDF, l'aperçu et l'impression : MiniPDF et MiniSVG ont la même API) =====
  var fontsReady = false, pdfInfo = {};
  var KMM = 72 / 25.4;
  var OR = [232, 100, 44], ORD = [184, 70, 15], CREAM = [255, 243, 236], INK = [34, 34, 34], GREY = [119, 119, 119], FRAME = [189, 189, 189], DOT = [138, 138, 138], NAVY2 = [31, 42, 68];
  function mkHelpers(doc) {
    var T = function (s, x, y, o) {
      o = o || {}; doc.setFont("carlito", o.bold ? "bold" : (o.ital ? "italic" : "normal")); doc.setFontSize(o.size || 10); doc.setTextColor.apply(doc, o.color || INK);
      var t = san(s), w = o.align === "center" ? doc.getTextWidth(t) / 2 : 0;
      doc.text(t, x - w, y, { align: o.align === "right" ? "right" : "left", ws: o.ws, cs: o.cs });
    };
    var tw = function (s, size, bold, ital) { doc.setFont("carlito", bold ? "bold" : (ital ? "italic" : "normal")); doc.setFontSize(size); return doc.getTextWidth(san(s)); };
    var fillC = function (c) { doc.setFillColor.apply(doc, c); }, drawC = function (c) { doc.setDrawColor.apply(doc, c); };
    var dash = function (a) { doc.setLineDashPattern(a || [], 0); };
    var dotted = function (x1, x2, y, c) { drawC(c || DOT); doc.setLineWidth(0.5 / KMM); dash([0.6 / KMM, 1.4 / KMM]); doc.line(x1, y, x2, y); dash(); };
    var cb = function (x, y, on, sz) { sz = sz || 3.4; drawC(INK); doc.setLineWidth(0.7 / KMM); dash(); doc.rect(x, y, sz, sz); if (on) { doc.setLineWidth(0.5); drawC(ORD); doc.line(x + 0.6, y + 0.6, x + sz - 0.6, y + sz - 0.6); doc.line(x + sz - 0.6, y + 0.6, x + 0.6, y + sz - 0.6); } };
    return { T: T, tw: tw, fillC: fillC, drawC: drawC, dash: dash, dotted: dotted, cb: cb };
  }

  // Page 1 : devis. Géométrie en mm (origine en haut à gauche) ; proportions et formes du modèle officiel.
  function drawPage1(doc, total, logo, stamp, sig) {
    var h = mkHelpers(doc), T = h.T, tw = h.tw, fillC = h.fillC, drawC = h.drawC, dotted = h.dotted, cb = h.cb;
    var L = 10, R = 200, W = 190, BOT = 289;
    var LT = lots(), tt = totalsTTC(total, state.ambassadeur), n = LT.length;
    doc.setPage(1);
    // --- mesures des lots (désignation + descriptif), colonnes : LOT | DÉSIGNATION | QUANTITÉ | PU TTC | TOTAL TTC
    var X = { lot: L, des: 20, qty: 110, pu: 130, tot: 162 }, desW = X.qty - X.des - 5, NLH = 3.7, DLH = 3.0;
    var prep = LT.map(function (o) {
      doc.setFont("carlito", "bold"); doc.setFontSize(9.2); var nm = doc.splitTextToSize(san(o.label), desW);
      doc.setFont("carlito", "normal"); doc.setFontSize(7); var ds = doc.splitTextToSize(san(o.desc), desW);
      return { o: o, nm: nm, ds: ds, need: nm.length * NLH + ds.length * DLH + 0.6 };
    });
    // --- répartition de la hauteur : la page est toujours pleine, sans jamais déborder
    var G = [4, 3, 2.5, 4, 4], CLH = 19.6, TH = 10.5, HDR = 6.4, LBL = 5, SH = 36, PADMIN = 1.2, RHPREF = 11.5, EPITCH = 6.07;
    var BH = 37;
    var top = function () { return 34 + G[0] + CLH + G[1] + TH + G[2] + HDR; };
    var needSum = function (pad) { return prep.reduce(function (s, r) { return s + r.need + 2 * pad; }, 0); };
    var availBody = function () { return BOT - top() - (G[3] + BH + G[4] + LBL + SH); };
    var guard = 0, pad = PADMIN;
    while (availBody() < needSum(pad) && guard++ < 400) {
      if (pad > 0.6) pad -= 0.1; else if (SH > 26) SH -= 0.5; else if (G[3] > 1.5) { G = G.map(function (v) { return Math.max(1.5, v - 0.1); }); } else break;
    }
    var avail = availBody(), rowH = prep.map(function (r) { return Math.max(RHPREF, r.need + 2 * pad); });
    var rowsSum = rowH.reduce(function (s, v) { return s + v; }, 0);
    if (rowsSum > avail) { var sc = avail / rowsSum; rowH = prep.map(function (r, i) { return Math.max(r.need + 2 * pad, rowH[i] * sc); }); rowsSum = rowH.reduce(function (s, v) { return s + v; }, 0); }
    var left = Math.max(0, avail - rowsSum), kE = Math.floor(left / EPITCH), pitchE = EPITCH;
    if (kE > 0) pitchE = left / kE; else if (left > 0) { rowH = rowH.map(function (v) { return v + left / n; }); }
    var bodyH = rowH.reduce(function (s, v) { return s + v; }, 0) + kE * pitchE;
    var sy = BOT - SH;
    pdfInfo = { lots: n, sh: SH, pad: pad, emptyRows: kE, sigTop: sy, sigBottom: sy + SH, amb: tt.amb, font: doc.ft ? "Carlito" : "Helvetica" };
    // --- bandeau crème : logo, titre, société, N° et date
    fillC(CREAM); doc.roundedRect(L, 9, W, 25, 2, "F");
    if (logo) { var lh = 19.6, lw = lh * logo.ratio; doc.addImage(logo.data, "JPEG", 14, 9 + (25 - lh) / 2, lw, lh); }
    var tx = 14 + (logo ? 19.6 * logo.ratio : 28) + 6;
    T("DEVIS", tx, 18.8, { bold: true, size: 24, color: OR });
    T(COMPANY.nom, tx, 24.4, { bold: true, size: 12, color: INK });
    T(COMPANY.adresse1 + ", " + COMPANY.adresse2, tx, 28.4, { size: 8.6, color: ORD });
    T("Tél. : " + COMPANY.tel + " · " + COMPANY.email, tx, 31.5, { size: 8.6, color: ORD });
    var ref = String(state.ref || "").trim();
    T(ref ? "N° " + ref : "N° …", R - 4, 19.2, { bold: true, size: 15, color: INK, align: "right" });
    T("Date : " + frDate(state.date), R - 4, 25.2, { size: 10, color: INK, align: "right" });
    // --- champs client sur lignes pointillées (libellés orange)
    var cy = 34 + G[0], CP = 6.2;
    var field = function (label, val, x, x2, row, valSize) {
      var by = cy + 4.4 + row * CP, lw2 = tw(label + " ", 8, true);
      T(label, x, by, { bold: true, size: 8, color: ORD }); dotted(x + lw2, x2, by + 0.9);
      doc.setFont("carlito", "normal"); doc.setFontSize(valSize || 9.5);
      var v = doc.splitTextToSize(san(val), x2 - x - lw2 - 1)[0] || ""; if (v) T(v, x + lw2 + 0.8, by, { size: valSize || 9.5 });
    };
    field("Client :", state.nom, L, 102, 0); field("Téléphone :", state.tel, 108, R, 0);
    field("Adresse du chantier :", state.adresse, L, R, 1);
    field("E-mail :", state.email, L, 102, 2); field("Conseiller :", COMPANY.conseiller, 108, R, 2);
    // --- titre du devis
    var ty = cy + CLH + G[1];
    T(devisTitle(), L, ty + 5.4, { bold: true, size: 13.5, color: OR });
    T(devisSubtitle(), L, ty + 9.6, { size: 7.8, color: GREY });
    // --- tableau : bandeau orange, lignes réglées pointillées, séparateurs verticaux fins
    var y0 = ty + TH + G[2];
    fillC(OR); doc.roundedRect(L, y0, W, HDR + 1, 0.8, "F");
    var hy = y0 + 4.3, hdr = function (s, a, b) { T(s, (a + b) / 2, hy, { bold: true, size: 8.5, color: [255, 255, 255], align: "center" }); };
    hdr("Lot", X.lot, X.des); hdr("Désignation", X.des, X.qty); hdr("Quantité", X.qty, X.pu); hdr("PU TTC", X.pu, X.tot); hdr("Total TTC", X.tot, R);
    var by0 = y0 + HDR, yy = by0;
    prep.forEach(function (r, i) {
      var rh = rowH[i], mid = yy + rh / 2, o = r.o;
      T(o.n, (X.lot + X.des) / 2, mid + 1.5, { bold: true, size: 10.5, color: OR, align: "center" });
      var blockTop = yy + (rh - (r.nm.length * NLH + r.ds.length * DLH + 0.6)) / 2;
      r.nm.forEach(function (ln, k) { T(ln, X.des + 2.5, blockTop + 2.7 + k * NLH, { bold: true, size: 9.2 }); });
      r.ds.forEach(function (ln, k) { T(ln, X.des + 2.5, blockTop + r.nm.length * NLH + 2.3 + k * DLH, { size: 7, color: GREY }); });
      T(o.qte, (X.qty + X.pu) / 2, mid + 1.3, { size: 9.5, align: "center" });
      if (o.inclus) { T("Inclus", X.tot - 3, mid + 1.3, { bold: true, size: 9.5, color: ORD, align: "right" }); T("Inclus", R - 3, mid + 1.3, { bold: true, size: 9.5, color: ORD, align: "right" }); }
      else { T(o.pu, X.tot - 3, mid + 1.3, { size: 9.5, align: "right" }); T(eur(o.total), R - 3, mid + 1.3, { size: 9.5, align: "right" }); }
      yy += rh; if (i < prep.length - 1 || kE > 0) dotted(L, R, yy);
    });
    for (var e = 0; e < kE; e++) { yy += pitchE; if (e < kE - 1) dotted(L, R, yy); }
    var tbBottom = by0 + bodyH;
    drawC(FRAME); doc.setLineWidth(0.6 / KMM); doc.line(X.des, by0, X.des, tbBottom); doc.line(X.qty, by0, X.qty, tbBottom); doc.line(X.pu, by0, X.pu, tbBottom); doc.line(X.tot, by0, X.tot, tbBottom);
    doc.rect(L, by0 - 0.3, W, bodyH + 0.3);
    pdfInfo.tableBottom = tbBottom;
    // --- rangée de blocs arrondis : règlement | Ambassadeur et totaux | TOTAL TTC
    var by = tbBottom + G[3], A = { x: L, w: 62 }, B = { x: 76, w: 70 }, C = { x: 150, w: 50 };
    drawC(FRAME); doc.setLineWidth(0.6 / KMM); h.dash();
    doc.roundedRect(A.x, by, A.w, BH, 1.2); doc.roundedRect(B.x, by, B.w, BH, 1.2);
    // A : mode de règlement
    var ax = A.x + 3.5, showAmt = state.credit && !state.cheque, amtTxt = String(state.mensAmt || "").replace(/€/g, "").trim();
    T("Mode de règlement", ax, by + 5.2, { bold: true, size: 8, color: ORD });
    cb(ax, by + 7.9, state.cheque); T("Chèque", ax + 5.2, by + 10.6, { bold: true, size: 9.5 });
    T("modalité règlement par chèque", ax + 5.2, by + 14.2, { size: 6.8, color: GREY });
    if (state.cheque) {
      var cxp = ax + 5.2, cyp = by + 18.6, nbT = String(state.chequeNb || "").trim(), amT = fmtAmount(state.chequeAmt);
      var seg = function (s, bold) { T(s, cxp, cyp, { size: 8.2, bold: !!bold, color: bold ? ORD : INK }); cxp += tw(s, 8.2, !!bold); };
      var dots = function (wd) { dotted(cxp, cxp + wd, cyp + 0.7, ORD); cxp += wd + 1; };
      seg("Chèque — "); if (nbT) seg(nbT, true); else dots(6); seg(" chèque(s) de "); if (amT) seg(amT, true); else { dots(13); seg("€"); }
    }
    cb(ax, by + 21.8, state.credit); T("Crédit" + (state.credit ? " — " + (state.mens || "…") + " mensualité(s)" : ""), ax + 5.2, by + 24.5, { bold: true, size: 9.5 });
    if (showAmt) {
      var lbl = "Montant de la mensualité : ", amF = fmtAmount(amtTxt) || (amtTxt ? amtTxt + " €" : "");
      T(lbl + amF, ax + 5.2, by + 30.6, { bold: true, size: 8.4, color: ORD });
      if (!amF) { var lx = ax + 5.2 + tw(lbl, 8.4, true); dotted(lx, lx + 16, by + 31.3, ORD); T("€", lx + 17, by + 30.6, { bold: true, size: 8.4, color: ORD }); }
    }
    pdfInfo.cbCheque = { x: ax, y: by + 7.9, w: 3.4 }; pdfInfo.cbCredit = { x: ax, y: by + 21.8, w: 3.4 };
    // B : case Ambassadeur, sous-total / remise, (remise optionnelle), HT et TVA
    var bx = B.x + 3.5, bxr = B.x + B.w - 3.5;
    var rowsB = []; // [libellé, montant, style]  style : "" gris | "amb" remise ambassadeur | "disc" remise | "tot" total après remise
    if (tt.amb) { rowsB.push(["Sous-total TTC", eur(tt.sub), ""]); rowsB.push(["Remise Ambassadeur - " + String(+(AMB_RATE * 100).toFixed(2)).replace(".", ",") + " %", "- " + eur(tt.remise), "amb"]); }
    if (tt.discOn) {
      rowsB.push(["Total avant remise", eur(tt.before), ""]);
      rowsB.push(["Remise" + (tt.discType === "pct" ? " " + pctTxt(tt.discVal) + " %" : ""), "- " + eur(tt.disc), "disc"]);
      rowsB.push(["Total après remise", eur(tt.ttc), "tot"]);
    }
    rowsB.push(null); // séparateur pointillé
    rowsB.push(["Total HT", eur(tt.ht), ""]); rowsB.push([tvaLabel(), eur(tt.tva), ""]);
    var unitsB = rowsB.length + 1; rowsB.forEach(function (r) { if (!r) unitsB += 0; }); // +1 = ligne de la case Ambassadeur ; le séparateur compte 1
    var topB = 5.2, availB = BH - topB - 2.2, PB = Math.min(6.2, availB / unitsB), fsB = PB < 4.6 ? 8.2 : 9, fsBv = PB < 4.6 ? 8.6 : 9.5;
    var ry = by + topB + PB * 0.6;
    var asz = 7.4; while (tw(AMB_LABEL, asz, true) > B.w - 7 - 5.8 && asz > 5.6) asz -= 0.2;
    cb(bx, ry - 3, state.ambassadeur); T(AMB_LABEL, bx + 5.2, ry - 0.2, { bold: true, size: asz, color: INK });
    pdfInfo.amBox = { x: bx, y: ry - 3, w: 3.4 };
    rowsB.forEach(function (r) {
      if (!r) { ry += PB * 0.55; dotted(bx, bxr, ry - PB * 0.62, FRAME); ry += PB * 0.45; return; }
      ry += PB;
      var st = r[2];
      T(r[0], bx, ry, { size: fsB, color: st === "tot" ? INK : GREY, bold: st === "tot" });
      T(r[1], bxr, ry, { size: fsBv, bold: st === "amb" || st === "disc" || st === "tot", color: (st === "amb" || st === "disc") ? ORD : INK, align: "right" });
    });
    // C : TOTAL TTC dans un cadre orange arrondi
    T("TOTAL TTC", C.x, by + 4.2, { bold: true, size: 8.4, color: ORD });
    drawC(OR); fillC([255, 255, 255]); doc.setLineWidth(1.4 / KMM); doc.roundedRect(C.x, by + 6.2, C.w, 15, 1.4, "FD");
    var asz2 = 19; while (tw(eur(tt.ttc), asz2, true) > C.w - 6 && asz2 > 10) asz2 -= 0.5;
    T(eur(tt.ttc), C.x + C.w - 3.2, by + 6.2 + 9.9, { bold: true, size: asz2, color: INK, align: "right" });
    doc.setFont("carlito", "normal"); doc.setFontSize(6.6);
    doc.splitTextToSize(san("Pour accepter ce devis, signez-le avec ses conditions générales de vente en fin de document."), C.w).forEach(function (ln, i) { T(ln, C.x, by + 25.4 + i * 2.7, { size: 6.6, color: GREY }); });
    // --- signatures : cadres arrondis à fins contours, libellé orange au-dessus
    var sw = 90, sx = [L, R - sw];
    // signature électronique du client : si elle existe, son image prend la place de la mention « date et signature du client » ; sinon la mention reste
    [["Signature agent « À vos travaux »", stamp, true], [sig ? "" : "date et signature du client", sig, false]].forEach(function (b, i) {
      if (b[0]) T(b[0], sx[i], sy - 2, { bold: true, size: 8.2, color: ORD });
      drawC(FRAME); doc.setLineWidth(0.8 / KMM); h.dash(); doc.roundedRect(sx[i], sy, sw, SH, 1.2);
      var dateH = b[2] ? 8 : 3;
      if (b[1]) {
        var aw = sw - 8, ah = SH - 6 - dateH, w2 = ah * b[1].ratio, h2 = ah; if (b[2]) { h2 = Math.min(26, ah); w2 = h2 * b[1].ratio; } if (w2 > aw) { w2 = aw; h2 = w2 / b[1].ratio; }
        doc.addImage(b[1].data, "JPEG", sx[i] + (sw - w2) / 2, sy + 3 + (ah - h2) / 2, w2, h2);
      }
      if (b[2]) { dotted(sx[i] + 4, sx[i] + sw - 4, sy + SH - 6.4); T("Date :", sx[i] + 4, sy + SH - 2.4, { size: 7.2, color: GREY }); }
    });
  }

  // Page 2 : CGV (version du 14/10/2026) en 3 colonnes, bon pour accord, pointillé « détacher ici », formulaire de rétractation. Forme du modèle.
  var P2 = { K: 72 / 25.4, X: function (pt) { return pt / (72 / 25.4); }, Y: function (pt) { return (841.89 - pt) / (72 / 25.4); } };
  // markup : <b>gras</b>, <i>italique ; atomes = mots (suites de morceaux stylés) séparés par des espaces
  function cgvAtoms(par) {
    var atoms = [], cur = null, st = "reg", re = /<(\/?)([bi])>|([^<]+)/g, m;
    var flush = function () { if (cur && cur.p.length) atoms.push(cur); cur = null; };
    while ((m = re.exec(par))) {
      if (m[2]) { st = m[1] ? "reg" : (m[2] === "b" ? "bold" : "ital"); continue; }
      m[3].split(/( +)/).forEach(function (part) {
        if (!part) return;
        if (/^ +$/.test(part)) { flush(); atoms.push({ sp: true, st: st }); }
        else { if (!cur) cur = { p: [] }; cur.p.push({ t: part, st: st }); }
      });
    }
    flush(); return atoms;
  }
  var cgvCache = null, cgvInfo = {};
  function cgvLayout(doc, fs) {
    var w = function (t, st) { doc.setFont("carlito", st === "bold" ? "bold" : (st === "ital" ? "italic" : "normal")); doc.setFontSize(fs); return doc.getTextWidth(t); };
    var colW = P2.X(180), lead = P2.X(fs * 8.36 / 7.6), gap = P2.X(1.68 * fs / 7.6), top = P2.Y(788.94), yMax = P2.Y(160), xs = [P2.X(17), P2.X(207), P2.X(397)];
    var TOL = P2.X(1.7); // le modèle admet jusqu'à ~1,7 pt de dépassement avant césure (espaces resserrés d'autant)
    var paras = String(window.CGV_TEXT || "").split(/\n\s*\n/).filter(Boolean), col = 0, y = top, lines = [], overflow = false;
    paras.forEach(function (par) {
      var atoms = cgvAtoms(par), ls = [], cur = [], cw = 0, pendSp = null, nsp = 0;
      atoms.forEach(function (a) {
        if (a.sp) { pendSp = a; return; }
        var aw = a.p.reduce(function (s, p) { return s + w(p.t, p.st); }, 0), sw = pendSp && cur.length ? w(" ", pendSp.st) : 0;
        if (cur.length && cw + sw + aw > colW + TOL) { ls.push({ items: cur, w: cw, nsp: nsp }); cur = []; cw = 0; nsp = 0; sw = 0; }
        if (cur.length) { cur.push({ sp: true, st: pendSp.st }); cw += sw; nsp++; }
        cur.push(a); cw += aw; pendSp = null;
      });
      if (cur.length) ls.push({ items: cur, w: cw, nsp: nsp, last: true });
      ls.forEach(function (ln) {
        if (y > yMax) { col++; y = top; }
        if (col > 2) { overflow = true; col = 2; }
        ln.col = col; ln.y = y; ln.x = xs[col]; ln.extra = (!ln.last && ln.nsp) ? (colW - ln.w) / ln.nsp : 0; lines.push(ln); y += lead;
      });
      y += gap - 0; // espace entre articles
      // un article qui commence tout en haut d'une colonne n'a pas d'espace en trop : géré par y = top au changement
    });
    return { lines: lines, overflow: overflow, lead: lead };
  }
  function drawPage2(doc) {
    var h = mkHelpers(doc), T = h.T, tw = h.tw, fillC = h.fillC, drawC = h.drawC, X = P2.X, Y = P2.Y;
    doc.setPage(2);
    var NAVYC = NAVY2;
    // bandeau titre
    fillC(NAVYC); doc.rect(X(17), Y(824.88), X(561.26), X(24.09), "F");
    T("CONDITIONS GÉNÉRALES DE VENTE – SAS TOVA – AVOSTRAVAUX DOM", X(297.64), Y(808.7), { bold: true, size: 9.6, color: [255, 255, 255], align: "center" });
    // CGV : 3 colonnes justifiées, 7,6 pt (réduit seulement si le texte ne tenait pas)
    var fs = 7.6, L = cgvLayout(doc, fs);
    while (L.overflow && fs > 5) { fs -= 0.1; L = cgvLayout(doc, fs); }
    L.lines.forEach(function (ln) {
      var x = ln.x, runs = [], cur = null;
      ln.items.forEach(function (it) {
        var pieces = it.sp ? [{ t: " ", st: it.st }] : it.p;
        pieces.forEach(function (p) { if (cur && cur.st === p.st) cur.t += p.t; else { cur = { t: p.t, st: p.st }; runs.push(cur); } });
      });
      runs.forEach(function (r) {
        var ns = (r.t.match(/ /g) || []).length, ws = ln.extra * P2.K;
        T(r.t, x, ln.y, { size: fs, bold: r.st === "bold", ital: r.st === "ital", color: [0, 0, 0], ws: ns && ln.extra ? ws : 0 });
        x += tw(r.t, fs, r.st === "bold", r.st === "ital") + ns * ln.extra;
      });
    });
    cgvInfo = { cgvFontPt: Math.round(fs * 10) / 10, cols: L.lines.reduce(function (m, l) { return Math.max(m, l.col + 1); }, 1), cgvLines: L.lines.length, cgvOverflow: L.overflow };
    // bon pour accord
    drawC([0, 0, 0]); doc.setLineWidth(0.6 / P2.K); h.dash();
    doc.rect(X(17), Y(156.2), X(561.26), X(34));
    doc.setLineWidth(0.4 / P2.K); doc.line(X(252.7), Y(156.2), X(252.7), Y(122.2)); doc.line(X(421.1), Y(156.2), X(421.1), Y(122.2));
    var S = { size: 7.4, color: [0, 0, 0] };
    T("BON POUR ACCORD – ACCEPTATION DES CGV.", X(20), Y(146.8), { bold: true, size: 7.4, color: [0, 0, 0] });
    T(" Je reconnais avoir reçu un", X(20) + tw("BON POUR ACCORD – ACCEPTATION DES CGV.", 7.4, true), Y(146.8), S);
    T("exemplaire des présentes CGV et de la Commande, en avoir pris", X(20), Y(137.6), S);
    T("connaissance et les accepter.", X(20), Y(128.4), S);
    T("Nom et prénom : ................................................", X(255.7), Y(146.8), S);
    T("Fait à : ...................................... Le : ....../....../20......", X(255.7), Y(137.6), S);
    T("Signature du Client précédée de la mention « lu et", X(424.1), Y(146.8), S);
    T("approuvé » :", X(424.1), Y(137.6), S);
    // pointillé « détacher ici »
    drawC([0, 0, 0]); doc.setLineWidth(0.5 / P2.K); doc.setLineDashPattern([2 / P2.K, 2 / P2.K], 0); doc.line(X(17), Y(112.3), X(578.3), Y(112.3)); h.dash();
    T("- - - - détacher ici - - - -", X(19), Y(113.5), { size: 6.5, color: NAVYC });
    // formulaire de rétractation (cadre en pointillés)
    drawC([0, 0, 0]); doc.setLineWidth(0.6 / P2.K); doc.setLineDashPattern([3 / P2.K, 2 / P2.K], 0); doc.rect(X(17), Y(110.8), X(561.26), X(93.8)); h.dash();
    var fx = X(21), fy = [84.1, 74.9, 65.7, 56.5, 47.3, 38.1], r = function (s, b) { return { s: s, b: !!b }; };
    var FL = [
      [r("FORMULAIRE DE RÉTRACTATION", 1), r(" – à détacher et à envoyer par courrier (de préférence en LRAR) ou par e-mail dans les 14 jours suivant la conclusion du contrat. Son usage est")],
      [r("facultatif.")],
      [r("À l’attention de", 1), r(" SAS TOVA – AVOSTRAVAUX DOM, 29 ZI des Mangles Acajou, 97232 Le Lamentin – e-mail : "), r("avostravauxdom@gmail.com", 1), r(".")],
      [r("Je vous notifie par la présente ma rétractation du contrat portant sur la prestation de services (Travaux) ci-dessous.")],
      [r("Commande n° ............................ signée le ....../....../20......  "), r("  Nom du client : ................................................................")],
      [r("Adresse : ................................................................................................................  "), r("  Date : ....../....../20......  "), r("  Signature (uniquement en cas d’envoi papier) : ..............................................")]
    ];
    FL.forEach(function (runs, i) { var x = fx; runs.forEach(function (q) { T(q.s, x, Y(fy[i]), { size: 7.4, bold: q.b, color: [0, 0, 0] }); x += tw(q.s, 7.4, q.b); }); });
    T("CGV SAS TOVA – AVOSTRAVAUX DOM – Version du 14/10/2026", X(423.3), Y(9.1), { size: 6, color: NAVYC });
  }
  function drawPdf(doc, rows, total, logo, stamp, sig) {
    doc.addPage(); doc.addPage();
    drawPage1(doc, total, logo, stamp, sig);
    drawPage2(doc);
  }

  // Le PDF est construit à chaque clic, de façon SYNCHRONE, à partir des données actuelles (aucun cache, aucune attente) ; nom unique horodaté
  function freshFileSync() { syncFromForm(); var name = fileName(); return new File([makePdfSync()], name, { type: "application/pdf" }); }
  function freshPdf() { return Promise.resolve(freshFileSync()); }
  function download(blob, name) {
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }
  function withBusy(btn, fn) {
    try { fn(); } catch (e) { console.error(e); showBanner("Erreur : " + (e && e.name) + " — " + (e && e.message || e)); }
  }

  // ===== Partage / e-mail =====
  function showBanner(msg, actionLabel, action) {
    $("mail-banner-text").textContent = msg;
    var btn = $("mail-banner-action");
    if (actionLabel) { btn.textContent = actionLabel; btn.onclick = action; btn.style.display = ""; } else { btn.style.display = "none"; btn.onclick = null; }
    $("mail-banner").style.display = "flex";
  }
  function dummyFile() { try { return new File(["%PDF"], "devis.pdf", { type: "application/pdf" }); } catch (e) { return null; } }
  // N'envoie JAMAIS la page, l'URL ou une impression : uniquement le fichier PDF du devis (2 pages)
  function canShareFile(file) { try { return !!(navigator.share && navigator.canShare && navigator.canShare({ files: [file] })); } catch (e) { return false; } }
  function diag() { return "[version " + BUILD + " · " + location.protocol + " · contexte sécurisé : " + (window.isSecureContext ? "oui" : "non") + " · share : " + (navigator.share ? "oui" : "non") + " · canShare : " + (navigator.canShare ? "oui" : "non") + "]"; }
  function subjectLine() { return "Devis toiture" + (state.nom ? " – " + state.nom : "") + (state.ref ? " (" + state.ref + ")" : ""); }
  function openMail(file, emailOk, email) {
    var body = "Bonjour" + (state.nom ? " " + state.nom : "") + ",\n\nVeuillez trouver ci-joint votre devis de rénovation de toiture.\n\nCordialement,\n" + COMPANY.nom + "\nTél. " + COMPANY.tel + "\n" + COMPANY.email;
    window.location.href = "mailto:" + (emailOk ? email : "") + "?subject=" + encodeURIComponent(subjectLine()) + "&body=" + encodeURIComponent(body + "\n\n(Pièce jointe à ajouter : " + file.name + ")");
  }
  function updateShareStatus() {
    var el = $("share-status"); if (!el) return;
    var d = dummyFile(), ok = d && canShareFile(d);
    el.innerHTML = ok ? "Partage direct (WhatsApp, Mail…) : <b>disponible ✓</b>" : "Partage direct : <b>non disponible ici</b> (ouvre l’application depuis son lien web https, ou utilise « Télécharger le PDF » puis partage le fichier depuis l’app Fichiers).";
  }
  var warnedEmail = null;
  function sendMail(force) {
    if (force !== true && guardEmpty("l’envoyer", function () { sendMail(true); })) return;
    var email = (state.email || "").trim(), emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
    if (!emailOk && warnedEmail !== email) {
      warnedEmail = email;
      showBanner("L’adresse e-mail du client est " + (email ? "invalide" : "vide") + ". Touchez une 2e fois « Envoyer » pour continuer sans adresse (ou corrigez-la d’abord).");
      return;
    }
    // PDF construit ICI, de façon synchrone : le geste de l'utilisateur est encore valide quand on appelle navigator.share (exigence iPhone)
    var file = freshFileSync();
    if (canShareFile(file)) {
      var pr;
      try { pr = navigator.share({ files: [file], title: subjectLine() }); } catch (e) { return shareFailed(e, file, emailOk, email); }
      return Promise.resolve(pr).catch(function (e) { if (e && e.name === "AbortError") return; shareFailed(e, file, emailOk, email); });
    }
    download(file, file.name);
    showBanner("Le partage direct n’est pas disponible ici (fichier ouvert hors du web, visionneuse intégrée ou ordinateur). Le PDF « " + file.name + " » a été téléchargé : partagez-le depuis l’app Fichiers, ou ouvrez cette application depuis son lien web (https) pour un envoi direct. " + diag(), "Ouvrir un e-mail", function () { openMail(file, emailOk, email); });
  }
  function shareFailed(e, file, emailOk, email) {
    download(file, file.name);
    showBanner("Le partage a échoué : " + (e && e.name) + " — " + (e && e.message) + ". Le PDF « " + file.name + " » a été téléchargé : partagez-le depuis l’app Fichiers. " + diag(), "Ouvrir un e-mail", function () { openMail(file, emailOk, email); });
  }
  $("mail-banner-close").addEventListener("click", function () { $("mail-banner").style.display = "none"; });

  // ===== Init =====
  // Police Inter (OFL) embarquée : même fichier TTF pour l'écran/l'impression (@font-face) et pour le PDF (FontFile2)
  (function () {
    var F = window.CARLITO; if (!F) return;
    var st = document.createElement("style");
    st.textContent = ["reg:400:normal", "bold:700:normal", "ital:400:italic"].map(function (p) { p = p.split(":"); return '@font-face{font-family:"CarlitoDevis";font-style:' + p[2] + ';font-weight:' + p[1] + ';src:url(data:font/ttf;base64,' + F[p[0]].b64 + ') format("truetype")}'; }).join("");
    document.head.appendChild(st);
    if (document.fonts && document.fonts.load) Promise.all([document.fonts.load('400 10px "CarlitoDevis"'), document.fonts.load('700 10px "CarlitoDevis"'), document.fonts.load('italic 400 10px "CarlitoDevis"')]).then(function () { fontsReady = true; render(); }, function () {});
  })();
  buildScreen(); fillInputs(); bindAll(); sigInit(); render(); prepAssets(); updateShareStatus();
  (function () { var w = $("nojs-warning"); if (w) w.style.display = "none"; var v = $("app-version"); if (v) v.textContent = "Version " + BUILD; })();
  document.addEventListener("focusout", function () { syncFromForm(); render(); });
  window.addEventListener("load", render);
  window.addEventListener("resize", function () { if ($("sheetWrap").classList.contains("preview")) layoutPreview(); });
  window.__devis = { build: BUILD, fileSync: freshFileSync, fresh: freshPdf, render: render, state: state, parse: parse, fmtAmount: fmtAmount, totals: totalsTTC, fonts: function () { return fontsReady; }, makePdf: makePdf, info: function () { var o = {}, k; for (k in pdfInfo) o[k] = pdfInfo[k]; for (k in cgvInfo) o[k] = cgvInfo[k]; return o; },
    cgvLines: function (fs) { var d = new window.MiniPDF(); d.useFonts(window.CARLITO); d.addPage(); return cgvLayout(d, fs).lines.map(function (l) { return { col: l.col, w: l.w, t: l.items.map(function (i) { return i.sp ? " " : i.p.map(function (p) { return p.t; }).join(""); }).join("") }; }); } };
})();
