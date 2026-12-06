# Devis toiture (appli web statique)
- index.html + style.css + app.js : l'appli. logo.jpg et tampon.png : fichiers images remplaçables (même nom).
- cgv.js : texte des CGV (régénérer : ./build-cgv.sh /workspace/devis-toiture/cgv.txt).
- fonts.js + fonts/ : police Inter (SIL OFL 1.1, licence dans fonts/OFL.txt), sous-ensemble latin, regular + bold, embarquée dans l'écran (@font-face) et dans le PDF (TrueType). Régénérer : python3 build-fonts.py.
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

Version affichée en bas de l’appli : **v1.10** (2026-12-06 21:30).
