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
  var LINES = [
    { id: "chantier", label: "Forfait mise en place de chantier", type: "fixe", pu: 650, desc: "Installation et sécurisation du chantier, protection des abords" },
    { id: "chauffe", label: "Forfait dépose-repose chauffe-eau solaire", type: "toggle", pu: 350, desc: "Dépose avant travaux, puis repose et raccordement en fin de chantier" },
    { id: "charpente", label: "Création de charpente", type: "qty", unit: "m²", pu: 100, desc: "Fourniture et pose des bois de structure, fixations incluses, selon relevé" },
    { id: "panne", label: "Changement de panne", type: "qty", unit: "ML", pu: 50, desc: "Dépose de la panne existante, fourniture et pose d’une panne neuve" },
    { id: "tole", label: "Fourniture et mise en place de tôle 75/100 ondulée", type: "qty", unit: "m²", pu: 159, desc: "Tôles ondulées 75/100 fournies et posées, visserie et finitions de rive" },
    { id: "chauve", label: "Protection anti-chauve-souris", type: "qty", unit: "ML", pu: 20, desc: "Fourniture et pose d’une protection contre l’intrusion des chauves-souris" },
    { id: "gouttiere", label: "Gouttière aluminium", type: "qty", unit: "ML", pu: 79, desc: "Fourniture et pose de gouttière aluminium, fixée en rive de toiture" }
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

  var state = { nom: "", tel: "", adresse: "", email: "", date: todayISO(), ref: "", hidezero: true, qty: {}, chauffe: false, sig: "", sigClient: "", sigClientC: "", cheque: false, credit: false, mens: "", mensAmt: "", chequeNb: "", chequeAmt: "", ambassadeur: false };
  try { var saved = JSON.parse(localStorage.getItem(KEY) || "null"); if (saved) Object.assign(state, saved); } catch (e) {}
  var save = function () { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} };

  var BUILD = "2026-12-06 21:30 · v1.10";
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
  function totalsTTC(sub, amb) {
    var subC = Math.round(sub * 100), remC = amb ? Math.round(subC * AMB_RATE) : 0, ttcC = subC - remC;
    var htC = Math.round(ttcC / (1 + TVA_RATE)), tvaC = ttcC - htC;
    return { sub: subC / 100, remise: remC / 100, amb: !!amb, ttc: ttcC / 100, ht: htC / 100, tva: tvaC / 100 };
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
    $("s-conseiller").textContent = COMPANY.conseiller;
    $("s-company").innerHTML = "<b>" + esc(COMPANY.nom) + "</b><br>" + esc(COMPANY.adresse1) + ", " + esc(COMPANY.adresse2) + "<br>Tél. : " + esc(COMPANY.tel) + " · " + esc(COMPANY.email);
  }

  function fillInputs() {
    $("f-nom").value = state.nom; $("f-tel").value = state.tel; $("f-adresse").value = state.adresse;
    $("f-email").value = state.email; $("f-date").value = state.date; $("f-ref").value = state.ref;
    $("f-hidezero").checked = !!state.hidezero;
    $("q-chauffe").checked = !!state.chauffe;
    $("f-cheque").checked = !!state.cheque; $("f-credit").checked = !!state.credit; $("f-mens").value = state.mens || ""; $("f-mens-amt").value = state.mensAmt || "";
    $("f-cheque-nb").value = state.chequeNb || ""; $("f-cheque-amt").value = state.chequeAmt || ""; $("f-amb").checked = !!state.ambassadeur;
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

    // Feuille
    $("s-nom").textContent = state.nom; $("s-tel").textContent = state.tel;
    $("s-adresse").textContent = state.adresse; $("s-email").textContent = state.email;
    $("s-date").textContent = "Date : " + frDate(state.date);
    $("s-ref").textContent = state.ref ? "N° " + state.ref : "";
    $("s2-ref").textContent = (state.nom ? "Client : " + state.nom + " · " : "") + "Devis du " + frDate(state.date) + (state.ref ? " · N° " + state.ref : "");
    var body = "";
    lots().forEach(function (o) {
      body += '<tr><td class="c-lot">' + o.n + '</td><td class="l"><div class="dn">' + esc(o.label) + '</div><div class="dd">' + esc(o.desc) + '</div></td><td>' + esc(o.qte) + '</td>' +
        (o.inclus ? '<td><span class="incl">Inclus</span></td><td><span class="incl">Inclus</span></td>' : "<td>" + o.pu + "</td><td>" + eur(o.total) + "</td>") + "</tr>";
    });
    $("s-lines").innerHTML = body;
    $("s-total").textContent = eur(tt.ttc); $("s-ht").textContent = eur(tt.ht); $("s-tva").textContent = eur(tt.tva); $("s-tva-l").textContent = tvaLabel();
    $("s-amb-label").textContent = AMB_LABEL; $("s-cb-amb").classList.toggle("on", !!state.ambassadeur);
    $("s-remise").style.display = state.ambassadeur ? "" : "none";
    $("s-sub").textContent = eur(tt.sub); $("s-rem-l").textContent = "Remise Ambassadeur - " + String(+(AMB_RATE * 100).toFixed(2)).replace(".", ",") + " %"; $("s-rem").textContent = "- " + eur(tt.remise);
    $("s-dt1").textContent = devisTitle(); $("s-dt2").textContent = devisSubtitle();
    $("mens-wrap").style.display = state.credit ? "" : "none";
    $("s-cb-cheque").classList.toggle("on", !!state.cheque);
    $("s-cb-credit").classList.toggle("on", !!state.credit);
    var showAmt = state.credit && !state.cheque, amtTxt = String(state.mensAmt || "").replace(/€/g, "").trim();
    $("mens-amount-wrap").style.display = showAmt ? "" : "none";
    $("s-mens-amt").style.display = showAmt ? "" : "none";
    $("s-mens-amt").innerHTML = "Montant de la mensualité : " + (amtTxt ? esc(fmtAmount(amtTxt) || amtTxt + " €") : '<span class="blank-line"></span> €');
    $("cheque-wrap").style.display = state.cheque ? "" : "none";
    $("s-cheque-det").style.display = state.cheque ? "" : "none";
    $("s-cheque-det").innerHTML = "Chèque — " + (String(state.chequeNb || "").trim() ? "<b>" + esc(String(state.chequeNb).trim()) + "</b>" : '<span class="blank-line short"></span>') + " chèque(s) de " + (fmtAmount(state.chequeAmt) ? "<b>" + esc(fmtAmount(state.chequeAmt)) + "</b>" : '<span class="blank-line"></span> €');
    $("s-mens").innerHTML = state.credit ? "— <b>" + esc(state.mens || "…") + "</b> mensualité(s)" : "";
            [["s-sig-client", state.sigClientC]].forEach(function (p) { var img = $(p[0]); if (p[1]) { if (img.getAttribute("src") !== p[1]) img.src = p[1]; } else img.removeAttribute("src"); });
    renderCGV();
    fitCGV($("sheet2"));
    fitPage1();
    decodeSig();
  }

  // ===== CGV (petits caractères, même page) =====
  var cgvList = [], formList = [];
  function paragraphs(txt) {
    return /\n\s*\n/.test(txt) ? txt.split(/\n\s*\n/).map(function (p) { return p.replace(/\s*\n\s*/g, " "); }) : txt.split(/\n+/);
  }
  function renderCGV() {
    var txt = (window.CGV_TEXT || "").replace(/^CONDITIONS G[^\n]*\n+/i, "").trim();
    var wrap = $("s-cgv-wrap"), bord = $("s-bordereau");
    $("sheet2").style.display = txt ? "" : "none";
    if (!txt) {
      wrap.classList.add("empty"); bord.style.display = "none";
      $("cgv-status").innerHTML = '<span class="warn"><b>Emplacement CGV vide.</b></span> Le texte n’est pas encore intégré : il se place dans <code>cgv.js</code> (constante <code>CGV_TEXT</code>).';
      return;
    }
    wrap.classList.remove("empty");
    // Le formulaire de rétractation (fourni dans cgv.txt) est affiché à part, détachable ; le pied de page "CGV ... Version" reste dans les CGV.
    var paras = paragraphs(txt), cgvP = [], formP = [], inForm = false;
    paras.forEach(function (p) {
      if (/^FORMULAIRE DE R[ÉE]TRACTATION/i.test(p.trim())) inForm = true;
      else if (inForm && /^CGV\s/.test(p.trim())) { inForm = false; }
      (inForm ? formP : cgvP).push(p);
    });
    cgvList = cgvP; formList = formP;
    var html = cgvP.map(function (p) {
      var e = esc(p.trim());
      e = e.replace(/^(\d+(?:\.\d+)?\.?\s+[^.:]{2,70}[.:])/, "<b>$1</b>");
      return "<p>" + e + "</p>";
    }).join("");
    if ($("s-cgv").getAttribute("data-src") !== txt) {
      $("s-cgv").innerHTML = html; $("s-cgv").setAttribute("data-src", txt);
      if (formP.length) {
        $("s-bord-body").innerHTML = formP.map(function (p, i) {
          var e = esc(p.trim()).replace(/_{3,}/g, '<span class="blank"></span>').replace(/\s{2,}/g, " ");
          if (i === 0) e = e.replace(/^(FORMULAIRE DE R[ÉE]TRACTATION)/i, "<b>$1</b>");
          return "<p>" + e + "</p>";
        }).join("");
      }
    }
    bord.style.display = formP.length ? "" : "none";
  }
  function fitCGV(sheet) {
    var body = sheet.querySelector(".s-cgv-body");
    if (!body || sheet.querySelector(".s-cgv").classList.contains("empty")) return;
    var lo = 3.2, hi = 10.5, best = lo, overflow = true;
    var fits = function (s) { body.style.fontSize = s + "px"; return body.scrollWidth <= body.clientWidth + 1; };
    for (var i = 0; i < 12; i++) { var mid = (lo + hi) / 2; if (fits(mid)) { best = mid; lo = mid; overflow = false; } else hi = mid; }
    if (fits(best)) overflow = false; else { body.style.fontSize = "3.2px"; best = 3.2; }
    best = Math.floor(best * 10) / 10; fits(best);
    var pt = (best * 0.75).toFixed(1).replace(".", ",");
    if (sheet.id === "sheet2") $("cgv-status").innerHTML = "CGV + formulaire de rétractation sur la page 2 du devis (corps ≈ " + pt + " pt)." + (best < 5.5 ? ' <span class="warn">Très petit : peu de place sur la page.</span>' : "");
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
    $("f-cheque").addEventListener("change", function (e) { state.cheque = e.target.checked; save(); render(); });
    $("f-credit").addEventListener("change", function (e) { state.credit = e.target.checked; save(); render(); });
    $("q-chauffe").addEventListener("change", function (e) { state.chauffe = e.target.checked; save(); render(); });
    LINES.forEach(function (l) { if (l.type === "qty") { var el = $("q-" + l.id), fn = function (e) { state.qty[l.id] = e.target.value; save(); render(); }; el.addEventListener("input", fn); el.addEventListener("change", fn); } });
    $("b-reset").addEventListener("click", function () {
      if (!confirm("Effacer ce devis et en commencer un nouveau ?")) return;
      state = { nom: "", tel: "", adresse: "", email: "", date: todayISO(), ref: "", hidezero: true, qty: {}, chauffe: false, sig: "", sigClient: "", sigClientC: "", cheque: false, credit: false, mens: "", mensAmt: "", chequeNb: "", chequeAmt: "", ambassadeur: false };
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
    ctx.lineWidth = 6; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#111"; ctx.fillStyle = "#111";
    if (state[key]) { var im = new Image(); im.onload = function () { ctx.drawImage(im, 0, 0, cv.width, cv.height); hint.style.display = "none"; }; im.src = state[key]; }
    var pos = function (e) { var r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height }; };
    var bbox = function () { var w = cv.width, h = cv.height, d = ctx.getImageData(0, 0, w, h).data, x0 = w, y0 = h, x1 = -1, y1 = -1; for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }; };
    var crop = function () { var b = bbox(); if (!b) return ""; var pad = 8, c = document.createElement("canvas"); c.width = b.w + 2 * pad; c.height = b.h + 2 * pad; c.getContext("2d").drawImage(cv, b.x, b.y, b.w, b.h, pad, pad, b.w, b.h); return c.toDataURL("image/png"); };
    cv.addEventListener("pointerdown", function (e) { e.preventDefault(); drawing = true; last = pos(e); try { cv.setPointerCapture(e.pointerId); } catch (x) {} hint.style.display = "none"; ctx.beginPath(); ctx.arc(last.x, last.y, 2, 0, 7); ctx.fill(); });
    cv.addEventListener("pointermove", function (e) { if (!drawing) return; e.preventDefault(); var p = pos(e); ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke(); last = p; });
    var end = function () { if (!drawing) return; drawing = false; var cr = crop(); state[key] = cr ? cv.toDataURL("image/png") : ""; state[key + "C"] = cr; if (!cr) hint.style.display = ""; save(); render(); };
    cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end);
    var pad = { clear: function (silent) { ctx.clearRect(0, 0, cv.width, cv.height); state[key] = ""; state[key + "C"] = ""; hint.style.display = ""; save(); if (!silent) render(); } };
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
  var assets = { logo: null, stamp: null, sig: null, sigSrc: "" };
  function prepAssets() {
    loadImg($("s-logo").src).then(function (i) { assets.logo = toJpeg(i, 600, 0.9); });
    loadImg($("s-sigimg-stamp").src).then(function (i) { assets.stamp = toJpeg(i, 733, 0.85); });
    decodeSig();
  }
  function decodeSig() {
    var src = state.sigClientC;
    if (!src) { assets.sig = null; assets.sigSrc = ""; return; }
    if (assets.sigSrc === src) return;
    loadImg(src).then(function (i) { if (state.sigClientC === src) { assets.sig = toJpeg(i, 700, 0.9); assets.sigSrc = src; } });
  }
  function makePdfSync() {
    syncFromForm();
    render();
    var rows = compute(), total = rows.reduce(function (s, r) { return s + r.total; }, 0);
    var logo = assets.logo || toJpeg($("s-logo"), 600, 0.9);
    var stamp = assets.stamp || toJpeg($("s-sigimg-stamp"), 733, 0.85);
    var sig = null;
    if (state.sigClientC) sig = (assets.sigSrc === state.sigClientC && assets.sig) || toJpeg($("s-sig-client"), 700, 0.9);
    var doc = new window.MiniPDF(); doc.useFonts(window.INTER); doc.title = "Devis toiture" + (state.nom ? " - " + state.nom : ""); drawPdf(doc, rows, total, logo, stamp, sig); return doc.output();
  }
  function makePdf() { return Promise.resolve(makePdfSync()); }
  // Répartition verticale de la page 1 : minimum (lignes serrées, signatures 40 mm, espacements courts) puis le reste est
  // réparti sur le padding des lignes, la hauteur des signatures et les espacements entre blocs ; ne dépasse jamais la page.
  var BASE_PAD = 1.4, BASE_SH = 40, BASE_G = [4.5, 5, 2.5, 5, 5];
  function fillLayout(total, bottom, n) {
    var pad = BASE_PAD, sh = BASE_SH, g = BASE_G.slice(), guard = 0;
    // 1) trop haut ? on resserre (padding, puis signatures, puis espacements)
    while (total(pad, sh, g) > bottom + 0.01 && guard++ < 200) {
      if (pad > 0.5) pad = Math.max(0.5, pad - 0.1);
      else if (sh > 32) sh = Math.max(32, sh - 0.5);
      else g = g.map(function (v) { return Math.max(1.5, v - 0.1); });
    }
    var F = bottom - total(pad, sh, g);
    if (F > 0.01) {
      var padAdd = Math.min(4.2, F * 0.5 / (2 * n)); pad += padAdd; F -= padAdd * 2 * n;
      var shAdd = Math.min(24, F * 0.35); sh += shAdd; F -= shAdd;
      var gAdd = Math.min(12, F / 5); g = g.map(function (v) { return v + gAdd; }); F -= gAdd * 5;
      if (F > 0.01) { var more = Math.min(3, F * 0.5 / (2 * n)); pad += more; F -= more * 2 * n; var s2 = Math.min(30, F); sh += s2; F -= s2; g = g.map(function (v) { return v + F / 5; }); }
    }
    return { pad: pad, sh: sh, g: g };
  }
  // même répartition pour la feuille HTML (aperçu / impression) : mesures réelles en mm, variables CSS
  function fitPage1() {
    var sh = $("sheet"); if (!sh || !sh.firstElementChild) return;
    var mm = function (px) { return px * 25.4 / 96; };
    var setv = function (pad, shh, g) {
      sh.style.setProperty("--rp", pad + "mm"); sh.style.setProperty("--sh", shh + "mm");
      g.forEach(function (v, i) { sh.style.setProperty("--g" + (i + 1), v + "mm"); });
    };
    var cs = getComputedStyle(sh), inner = sh.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    var n = sh.querySelectorAll("#s-lines tr").length || 1;
    var measure = function () { var k = (sh.getBoundingClientRect().height / sh.offsetHeight) || 1; /* l'aperçu est réduit par transform : on mesure en pixels non réduits */ return mm((sh.lastElementChild.getBoundingClientRect().bottom - sh.firstElementChild.getBoundingClientRect().top) / k); };
    var cur = { pad: BASE_PAD, sh: BASE_SH, g: BASE_G.slice() };
    setv(cur.pad, cur.sh, cur.g);
    var h0 = measure(), top = mm(inner);
    var lay = fillLayout(function (pad, shh, g) { return h0 + 2 * n * (pad - BASE_PAD) + (shh - BASE_SH) + g.reduce(function (s, v, i) { return s + v - BASE_G[i]; }, 0); }, top, n);
    setv(lay.pad, lay.sh, lay.g);
    var guard = 0; // sécurité : arrondis de rendu
    while (measure() > top + 0.05 && guard++ < 40) { lay.pad = Math.max(0.3, lay.pad - 0.1); lay.sh = Math.max(30, lay.sh - 0.3); setv(lay.pad, lay.sh, lay.g); }
    sh.setAttribute("data-fill", lay.pad.toFixed(2) + "/" + lay.sh.toFixed(1));
  }
  var fontsReady = false, lastDoc = null;
  function drawPdf(doc, rows, total, logo, stamp, sig) {
    lastDoc = doc;
    doc.addPage(); doc.addPage();
    var L = 11, R = 199, W = R - L, K = 72 / 25.4;
    var dash = function (on) { if (doc.setLineDashPattern) doc.setLineDashPattern(on ? [0.8, 0.8] : [], 0); else if (doc.setLineDash) doc.setLineDash(on ? [0.8, 0.8] : [], 0); };
    var T = function (s, x, y, o) { o = o || {}; doc.setFont("helvetica", o.bold ? "bold" : "normal"); doc.setFontSize(o.size || 10); doc.setTextColor.apply(doc, o.color || DARK); doc.text(san(s), x, y, { align: o.align || "left", ws: o.ws, cs: o.cs }); };
    var tw = function (s, size, bold) { doc.setFont("helvetica", bold ? "bold" : "normal"); doc.setFontSize(size); return doc.getTextWidth(san(s)); };
    var fillC = function (c) { doc.setFillColor.apply(doc, c); }, drawC = function (c) { doc.setDrawColor.apply(doc, c); };
    // ---------- Page 1 ----------
    doc.setPage(1);
    var WHITE = [255, 255, 255], GREY = [119, 119, 119];
    // colonnes : LOT | DÉSIGNATION | QTÉ | PU TTC | TOTAL TTC
    var cDes = L + 11, cQ = cDes + 102 + 20 - 2.5, cP = cQ + 29, cT = R - 2.5, desW = 102 - 5;
    var DNS = 9.5, DDS = 7.2, dnLH = 4.1, ddLH = 3.0, THEAD = 9, CLIENT_H = 23, TITLE_H = 11.5, BOT = 289;
    var LT = lots(), tt = totalsTTC(total, state.ambassadeur);
    var prep = LT.map(function (o) {
      doc.setFont("helvetica", "bold"); doc.setFontSize(DNS);
      var dn = doc.splitTextToSize(san(o.label), desW);
      doc.setFont("helvetica", "normal"); doc.setFontSize(DDS);
      var dd = doc.splitTextToSize(san(o.desc), desW);
      return { o: o, dn: dn, dd: dd, ch: dn.length * dnLH + dd.length * ddLH };
    });
    var sumCH = prep.reduce(function (s, r) { return s + r.ch; }, 0), n = prep.length;
    var BLOCK_H = tt.amb ? 55.5 : 49.5;
    // répartition de la hauteur A4 : on part d'un minimum, le reste est réparti (lignes, signatures, espacements)
    var lay = fillLayout(function (pad, sh, g) { return 36.5 + g[0] + CLIENT_H + g[1] + TITLE_H + g[2] + THEAD + sumCH + 2 * pad * n + g[3] + BLOCK_H + g[4] + sh; }, BOT, n);
    var G = lay.g, SH = lay.sh, padV = lay.pad, sy = BOT - SH;
    pdfInfo = { lots: n, padV: padV, sh: SH, gaps: G, sigTop: sy, sigBottom: sy + SH, amb: tt.amb, font: doc.ft ? "Inter" : "Helvetica" };
    // en-tête
    if (logo) doc.addImage(logo.data, "JPEG", L, 9, 24 * logo.ratio, 24);
    var cx = L + 24 * (logo ? logo.ratio : 1.7) + 5;
    T(COMPANY.nom, cx, 15, { bold: true, size: 11, color: NAVY });
    T(COMPANY.adresse1 + ", " + COMPANY.adresse2, cx, 20, { size: 9 });
    T("Tél. : " + COMPANY.tel + " · " + COMPANY.email, cx, 24.5, { size: 9 });
    T("DEVIS", R, 20, { bold: true, size: 26, color: NAVY, align: "right" });
    if (state.ref) T("N° " + state.ref, R, 26, { size: 10, align: "right" });
    T("Date : " + frDate(state.date), R, state.ref ? 31 : 27, { size: 10, align: "right" });
    drawC(ORANGE); doc.setLineWidth(0.6); doc.line(L, 36.5, R, 36.5);
    // client
    var cy = 36.5 + G[0];
    drawC([170, 170, 170]); doc.setLineWidth(0.3); doc.roundedRect(L, cy, W, CLIENT_H, 1, 1);
    var cut = function (s, w, size) { doc.setFont("helvetica", "normal"); doc.setFontSize(size); var t = doc.splitTextToSize(san(s), w); return t[0] || ""; };
    T("Client :", L + 4, cy + 6.5, { bold: true, size: 10.5 }); T(cut(state.nom, 70, 10.5), L + 4 + tw("Client : ", 10.5, true), cy + 6.5, { size: 10.5 });
    T("Téléphone :", 105, cy + 6.5, { bold: true, size: 10.5 }); T(state.tel, 105 + tw("Téléphone : ", 10.5, true), cy + 6.5, { size: 10.5 });
    T("Adresse du chantier :", L + 4, cy + 13, { bold: true, size: 10.5 }); T(cut(state.adresse, 125, 10.5), L + 4 + tw("Adresse du chantier : ", 10.5, true), cy + 13, { size: 10.5 });
    T("E-mail :", L + 4, cy + 19.5, { bold: true, size: 10.5 }); T(cut(state.email, 85, 10.5), L + 4 + tw("E-mail : ", 10.5, true), cy + 19.5, { size: 10.5 });
    T("Conseiller :", 105, cy + 19.5, { bold: true, size: 10.5 }); T(COMPANY.conseiller, 105 + tw("Conseiller : ", 10.5, true), cy + 19.5, { size: 10.5 });
    // titre + sous-titre
    var ty = cy + CLIENT_H + G[1];
    T(devisTitle(), L, ty + 5.5, { bold: true, size: 15, color: NAVY });
    T(devisSubtitle(), L, ty + 10.6, { size: 8.5, color: GREY });
    // tableau des lots
    var y = ty + TITLE_H + G[2], hh = THEAD;
    fillC(NAVY); doc.rect(L, y, W, hh, "F");
    var spaced = function (s, x, yy, right) { var cs = 0.9, w = tw(s, 7.5, true) + (s.length - 1) * cs / K; T(s, right ? x - w : x, yy, { bold: true, size: 7.5, color: WHITE, cs: cs }); };
    spaced("LOT", L + 3, y + 5.8, false); spaced("DÉSIGNATION", cDes + 2.5, y + 5.8, false);
    spaced("QTÉ", cQ, y + 5.8, true); spaced("PU TTC", cP, y + 5.8, true); spaced("TOTAL TTC", cT, y + 5.8, true);
    y += hh;
    prep.forEach(function (r) {
      var rh = r.ch + 2 * padV, base = y + padV + 3.1;
      T(r.o.n, L + 3, base, { bold: true, size: 11, color: ORANGE });
      r.dn.forEach(function (ln, i) { T(ln, cDes + 2.5, base + i * dnLH, { bold: true, size: DNS }); });
      r.dd.forEach(function (ln, i) { T(ln, cDes + 2.5, base + r.dn.length * dnLH + i * ddLH - 0.3, { size: DDS, color: GREY }); });
      T(r.o.qte, cQ, base, { size: 10, align: "right" });
      if (r.o.inclus) { T("Inclus", cP, base, { bold: true, size: 10, color: ORANGE, align: "right" }); T("Inclus", cT, base, { bold: true, size: 10, color: ORANGE, align: "right" }); }
      else { T(r.o.pu, cP, base, { size: 10, align: "right" }); T(eur(r.o.total), cT, base, { size: 10, align: "right" }); }
      y += rh; drawC([224, 224, 224]); doc.setLineWidth(0.25); doc.line(L, y, R, y);
    });
    // bloc totaux : gauche = HT / TVA + règlement ; droite = case Ambassadeur, remise, TOTAL TTC, note
    var yb = y + G[3], cb = function (x, yy, on) { drawC(DARK); doc.setLineWidth(0.35); doc.rect(x, yy - 3.4, 4.2, 4.2); if (on) { doc.setLineWidth(0.6); doc.line(x + 0.7, yy - 2.7, x + 3.5, yy + 0.1); doc.line(x + 3.5, yy - 2.7, x + 0.7, yy + 0.1); } };
    T("Total HT", L + 2, yb + 4, { size: 10, color: [102, 102, 102] }); T(eur(tt.ht), L + 74, yb + 4, { size: 10, align: "right" });
    T(tvaLabel(), L + 2, yb + 9.2, { size: 10, color: [102, 102, 102] }); T(eur(tt.tva), L + 74, yb + 9.2, { size: 10, align: "right" });
    var py = yb + 12, showAmt = state.credit && !state.cheque, amtTxt = String(state.mensAmt || "").replace(/€/g, "").trim();
    var ph = 37; drawC(NAVY); doc.setLineWidth(0.4); doc.roundedRect(L, py, 74, ph, 1, 1);
    T("Mode de règlement", L + 4, py + 6, { bold: true, size: 10.5, color: NAVY });
    cb(L + 4, py + 12.5, state.cheque); T("Chèque", L + 10.5, py + 12.5, { size: 10.5 });
    T("modalité règlement par chèque", L + 10.5, py + 17, { size: 7.5, color: [60, 60, 60] });
    if (state.cheque) { // « Chèque — 3 chèque(s) de 1 500,00 € » ; pointillés à remplir à la main si vide
      var cxp = L + 10.5, cyp = py + 21.9, nbT = String(state.chequeNb || "").trim(), amT = fmtAmount(state.chequeAmt);
      var seg = function (s, bold) { T(s, cxp, cyp, { size: 8.5, bold: !!bold, color: bold ? NAVY : DARK }); cxp += tw(s, 8.5, !!bold); };
      var dots = function (wd) { drawC(NAVY); doc.setLineWidth(0.25); dash(true); doc.line(cxp, cyp + 0.4, cxp + wd, cyp + 0.4); dash(false); cxp += wd + 1; };
      seg("Chèque — "); if (nbT) seg(nbT, true); else dots(7); seg(" chèque(s) de "); if (amT) seg(amT, true); else { dots(15); seg("€"); }
    }
    cb(L + 4, py + 28.6, state.credit); T("Crédit" + (state.credit ? " — " + (state.mens || "…") + " mensualité(s)" : ""), L + 10.5, py + 28.6, { size: 10.5 });
    if (showAmt) {
      var lbl = "Montant de la mensualité : ", amF = fmtAmount(amtTxt) || (amtTxt ? amtTxt + " €" : ""); T(lbl + amF, L + 4, py + 34.4, { bold: true, size: 9.5, color: NAVY });
      if (!amF) { var lx = L + 4 + tw(lbl, 9.5, true); drawC(NAVY); doc.setLineWidth(0.25); doc.line(lx, py + 34.7, lx + 22, py + 34.7); T("€", lx + 23, py + 34.4, { bold: true, size: 9.5, color: NAVY }); }
    }
    var bx = R - 84, bw2 = 84, bhh = 28, ry = yb;
    fillC([251, 243, 236]); doc.roundedRect(bx, ry - 0.6, bw2, 7.8, 1.5, "F");
    cb(bx + 2.2, ry + 4.3, state.ambassadeur); T(AMB_LABEL, bx + 8.4, ry + 4.1, { bold: true, size: 7.6, color: NAVY });
    pdfInfo.amBox = { x: bx + 2.2, y: ry + 0.9, w: 4.2 };
    ry += 10.6;
    if (tt.amb) {
      T("Sous-total TTC", bx + 2, ry + 2.4, { size: 9.5, color: [102, 102, 102] }); T(eur(tt.sub), R, ry + 2.4, { size: 9.5, align: "right" });
      T("Remise Ambassadeur - " + String(+(AMB_RATE * 100).toFixed(2)).replace(".", ",") + " %", bx + 2, ry + 7.6, { size: 9.5, color: [102, 102, 102] }); T("- " + eur(tt.remise), R, ry + 7.6, { bold: true, size: 9.5, color: ORANGE, align: "right" });
      ry += 11.2;
    }
    fillC(NAVY); doc.roundedRect(bx, ry, bw2, bhh, 2.5, "F");
    drawC(ORANGE); doc.setLineWidth(0.9); doc.line(bx + 3, ry + 0.45, bx + bw2 - 3, ry + 0.45);
    var cs2 = 1.2, lab = "TOTAL TTC", lw = tw(lab, 8.5, true) + (lab.length - 1) * cs2 / K;
    T(lab, R - 6 - lw, ry + 9.5, { bold: true, size: 8.5, color: WHITE, cs: cs2 });
    T(eur(tt.ttc), R - 6, ry + 22.5, { bold: true, size: 24, color: WHITE, align: "right" });
    doc.setFont("helvetica", "normal"); doc.setFontSize(6.8);
    doc.splitTextToSize(san("Pour accepter ce devis, signez-le avec ses conditions générales de vente en fin de document."), bw2).forEach(function (ln, i) { T(ln, bx, ry + bhh + 4.6 + i * 3.1, { size: 6.8, color: [136, 136, 136] }); });
    // signatures (cadre client : mention imprimée, sans ligne « Date : » manuscrite)
    var bw = 92;
    [[L, "Signature agent « À vos travaux »", stamp, true, true], [R - bw, "date et signature du client", sig, false, false]].forEach(function (b) {
      drawC(NAVY); doc.setLineWidth(0.4); doc.roundedRect(b[0], sy, bw, SH, 1, 1);
      T(b[1], b[0] + 4, sy + 6, { bold: true, size: 9.5, color: NAVY });
      var dateH = b[4] ? 9.5 : 4;
      if (b[2]) {
        var aw = bw - 8, ah = SH - 9 - dateH, w2 = ah * b[2].ratio, h2 = ah; if (b[3]) { h2 = Math.min(26, ah); w2 = h2 * b[2].ratio; } if (w2 > aw) { w2 = aw; h2 = w2 / b[2].ratio; } else if (!b[3] && h2 * b[2].ratio > aw) { w2 = aw; h2 = w2 / b[2].ratio; }
        doc.addImage(b[2].data, "JPEG", b[0] + (bw - w2) / 2, sy + 9 + (ah - h2) / 2, w2, h2);
      }
      if (b[4]) {
        drawC([120, 120, 120]); doc.setLineWidth(0.2); dash(true); doc.line(b[0] + 4, sy + SH - 8.5, b[0] + bw - 4, sy + SH - 8.5); dash(false);
        T("Date :", b[0] + 4, sy + SH - 3.8, { size: 10 });
      }
    });
    // ---------- Page 2 ----------
    doc.setPage(2);
    if (logo) doc.addImage(logo.data, "JPEG", L, 9, 14 * logo.ratio, 14);
    var h2x = L + 14 * (logo ? logo.ratio : 1.7) + 5;
    T("Conditions générales de vente", h2x, 16.5, { bold: true, size: 15, color: NAVY });
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.5);
    T(doc.splitTextToSize(san($("s2-ref").textContent), R - h2x)[0] || "", h2x, 21.6, { size: 8.5, color: [90, 90, 90] });
    drawC(ORANGE); doc.setLineWidth(0.6); doc.line(L, 25, R, 25);
    // bordereau (mesure puis dessin)
    var BF = 7.2, BLH = 3.3, BW = W - 6, bwords = [];
    var fparas = formList.map(function (p, i) { return tokenize(p.trim().replace(/_{3,}/g, "____________"), i === 0 ? /^FORMULAIRE DE R[ÉE]TRACTATION/i : null); });
    var flines = fparas.map(function (ws) { return wrapWords(ws, BW, BF); });
    var bh = 4 + flines.reduce(function (s, ls) { return s + ls.length * BLH + 1.4; }, 0);
    var bBottom = 289, bTop = bBottom - bh, cutY = bTop - 4.5;
    // CGV colonnes
    var top = 29, bot = cutY - 3, H = bot - top, GAP = 5, CW = (W - 2 * GAP) / 3;
    var cparas = cgvList.map(function (p) { return tokenize(p.trim(), /^\d+(?:\.\d+)?\.?\s+[^.:]{2,70}[.:]/); });
    var best = null;
    for (var fs = 9.5; fs >= 3.4; fs -= 0.1) {
      var pl = placeCols(cparas, CW, fs, H); if (pl.cols <= 3) { best = { fs: fs, pl: pl }; break; }
    }
    if (!best) best = { fs: 3.4, pl: placeCols(cparas, CW, 3.4, H) };
    best.pl.items.forEach(function (it) {
      if (it.col > 2) return;
      var ws = it.words, sp = best.fs * 0.3528 * 0.28, gap = sp;
      if (it.justify && ws.length > 1) { var sum = ws.reduce(function (s, w) { return s + w.w * best.fs / 10; }, 0); gap = (CW - sum) / (ws.length - 1); if (gap > sp * 3) gap = sp; }
      drawRuns(T, ws, L + it.col * (CW + GAP), top + it.y, best.fs, gap);
    });
    // ligne de coupe + formulaire
    drawC([70, 70, 70]); doc.setLineWidth(0.35); dash(true); doc.line(L, cutY, R, cutY); dash(false);
    var lab = "8<  Détachez ce formulaire", lw = tw(lab, 7.5, true) + 4; fillC([255, 255, 255]); doc.rect(L + 6, cutY - 1.8, lw, 3.6, "F"); T(lab, L + 8, cutY + 1, { bold: true, size: 7.5, color: [50, 50, 50] });
    drawC([130, 130, 130]); doc.setLineWidth(0.25); doc.rect(L, bTop, W, bh);
    var yy = bTop + 4;
    flines.forEach(function (ls) { ls.forEach(function (ln) { drawRuns(T, ln.words, L + 3, yy, BF, BF * 0.3528 * 0.28); yy += BLH; }); yy += 1.4; });
    pdfInfo.cgvFontPt = Math.round(best.fs * 10) / 10; pdfInfo.cols = best.pl.cols;
  }
  var pdfInfo = {};
  // une seule opération texte par "série" de mots de même police (espacement des mots réglé par Tw)
  function drawRuns(T, ws, x, y, fs, gap) {
    var i = 0, K = 72 / 25.4;
    while (i < ws.length) {
      var j2 = i, b = ws[i].b, wsum = 0;
      while (j2 < ws.length && ws[j2].b === b) { wsum += ws[j2].w * fs / 10; j2++; }
      var n = j2 - i, txt = ws.slice(i, j2).map(function (w) { return w.t; }).join(" ");
      T(txt, x, y, { size: fs, bold: b, ws: n > 1 ? gap * K - (window.INTER ? window.INTER.reg.map[32][1] / window.INTER.upm : 0.278) * fs : 0 });
      x += wsum + gap * n; i = j2;
    }
  }
  function tokenize(text, boldRe) {
    var m = boldRe ? text.match(boldRe) : null, bold = m ? m[0] : "", rest = m ? text.slice(bold.length) : text, out = [];
    san(bold).split(/\s+/).filter(Boolean).forEach(function (t) { out.push({ t: t, b: true }); });
    san(rest).split(/\s+/).filter(Boolean).forEach(function (t) { out.push({ t: t, b: false }); });
    return out;
  }
  var _wc = {}, _doc = null;
  function wordW(w) { // largeur à 10 pt
    var k = (w.b ? "b" : "n") + w.t; if (_wc[k] != null) return _wc[k];
    lastDoc.setFont("helvetica", w.b ? "bold" : "normal"); lastDoc.setFontSize(10); return (_wc[k] = lastDoc.getTextWidth(w.t));
  }
  function wrapWords(ws, width, fs) {
    var lines = [], cur = [], curW = 0, sp = fs * 0.3528 * 0.28;
    ws.forEach(function (w) {
      w.w = wordW(w); var ww = w.w * fs / 10;
      if (cur.length && curW + sp + ww > width) { lines.push({ words: cur }); cur = []; curW = 0; }
      curW += (cur.length ? sp : 0) + ww; cur.push(w);
    });
    if (cur.length) lines.push({ words: cur });
    return lines;
  }
  function placeCols(paras, cw, fs, H) {
    var lh = fs * 0.3528 * 1.22, pg = 0.7, col = 0, y = lh * 0.85, items = [];
    paras.forEach(function (ws) {
      var ls = wrapWords(ws, cw, fs);
      ls.forEach(function (ln, i) {
        if (y > H) { col++; y = lh * 0.85; }
        items.push({ col: col, y: y, words: ln.words, justify: i < ls.length - 1 }); y += lh;
      });
      y += pg;
    });
    return { cols: col + 1, items: items };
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
    var F = window.INTER; if (!F) return;
    var st = document.createElement("style");
    st.textContent = ["reg:400", "bold:700"].map(function (p) { p = p.split(":"); return '@font-face{font-family:"InterDevis";font-style:normal;font-weight:' + p[1] + ';src:url(data:font/ttf;base64,' + F[p[0]].b64 + ') format("truetype")}'; }).join("");
    document.head.appendChild(st);
    if (document.fonts && document.fonts.load) Promise.all([document.fonts.load('400 10px "InterDevis"'), document.fonts.load('700 10px "InterDevis"')]).then(function () { fontsReady = true; render(); }, function () {});
  })();
  buildScreen(); fillInputs(); bindAll(); sigInit(); render(); prepAssets(); updateShareStatus();
  (function () { var w = $("nojs-warning"); if (w) w.style.display = "none"; var v = $("app-version"); if (v) v.textContent = "Version " + BUILD; })();
  document.addEventListener("focusout", function () { syncFromForm(); render(); });
  window.addEventListener("load", render);
  window.addEventListener("resize", function () { if ($("sheetWrap").classList.contains("preview")) layoutPreview(); });
  window.__devis = { build: BUILD, fileSync: freshFileSync, fresh: freshPdf, render: render, state: state, parse: parse, fmtAmount: fmtAmount, totals: totalsTTC, fonts: function () { return fontsReady; }, makePdf: makePdf, info: function () { return pdfInfo; } };
})();
