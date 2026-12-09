# Devis toiture (appli web statique)
- index.html + style.css + app.js : l'appli. logo.jpg et tampon.png : fichiers images remplaçables (même nom).
- cgv.js : texte des CGV du modèle (version du 14/10/2026), avec balises <b>/<i> ; mis en page en 3 colonnes par app.js (page 2).
- fonts.js + fonts/ : police Carlito (SIL OFL 1.1, métriquement identique à la police du modèle officiel, licence dans fonts/OFL.txt), sous-ensemble latin, regular + bold + italique, embarquée dans l'écran (@font-face) et dans le PDF (TrueType). Régénérer : python3 build-fonts.py.
- mini-pdf.js : mini générateur PDF vectoriel (sans dépendance). build-standalone.py : génère devis-toiture-standalone.html minifié.
- devis-toiture-standalone.html : même appli en UN seul fichier (tout embarqué), hébergeable n'importe où.
Hébergement Render (Static Site) : Build command `echo ok`, Publish directory `.`

## Test automatisé du PDF (anti « devis vide »)

`tests/test-pdf.js` ouvre l'appli avec **WebKit (le moteur de Safari/iPhone, appareil « iPhone 13 »)**, saisit un devis
(au clavier, puis en posant les valeurs sans événement), ouvre l'aperçu, appuie sur « Envoyer » (intercepte
`navigator.share`) et vérifie le PDF partagé : 2 pages, structure valide (`qpdf --check` si installé) et présence du nom,
de l'adresse, du téléphone, des quantités, du total, du règlement, de la mensualité, de « date et signature du client »
et de « modalité règlement par chèque ». Il vérifie aussi la garde « formulaire vide » et que l'aperçu tient dans l'écran.
Il retourne un code ≠ 0 au moindre échec.

    cd tests && npm i && npx playwright install --with-deps webkit
    node test-pdf.js                                           # index.html
    TARGET=../devis-toiture-standalone.html node test-pdf.js   # fichier unique
    URL=http://localhost:8765/index.html node test-pdf.js      # depuis un serveur
    ENGINE=chromium CHROME=/usr/bin/google-chrome node test-pdf.js

Version affichée en bas de l’appli : **v2.2** (2026-12-09 07:20, heure de la Martinique).

## v2.0 : forme du modèle officiel
Page 1 = même contenu que v1.10, avec la forme du modèle (bandeau crème arrondi + logo, palette orange, tableau à lignes pointillées, blocs arrondis, cadres de signature arrondis).
Page 2 = CGV du modèle (articles 1 à 16), bon pour accord, « détacher ici », formulaire de rétractation, version du 14/10/2026.
L'aperçu, l'impression et le PDF utilisent **le même dessin** (app.js `drawPage1`/`drawPage2` : MiniPDF pour le PDF, MiniSVG pour l'écran).
Prix du faux plafond : constante `PRIX_FAUX_PLAFOND` (79 € TTC / m²) en haut de la liste `LINES` dans app.js.

## v2.1
- Nouvelles lignes « Installation de planche de rives » et « Installation de pannes » (ML, 59 € TTC / ML), constantes `PRIX_PLANCHE_RIVES` et `PRIX_PANNES` dans app.js ; affichées seulement si une quantité > 0 est saisie ; placées avant « Réunion de fin de chantier ».
- Option « Remise » (case à cocher dans le formulaire, sous les totaux) : % ou € (sélecteur), appliquée au TTC après l'Ambassadeur. Le devis montre « Total avant remise », « Remise », « Total après remise » ; le cadre TOTAL TTC montre le total remisé.
- Signature du client : pavé tactile existant (pointer events, haute définition) ; l'image est intégrée au PDF de façon synchrone.

## v2.2
- « Fourniture et installation de planche de rives » (description : « Fourniture et pose de planche de rives, juste au-dessus des gouttières »), 59 € TTC / ML, placée juste avant la gouttière ; masquée sans quantité.
- Gouttière : libellé « Fourniture et installation de gouttière aluminium ».
- Ligne « Installation de pannes » supprimée (« Changement de panne » conservé).
