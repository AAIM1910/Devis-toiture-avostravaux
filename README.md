# Devis toiture (appli web statique)
- index.html + style.css + app.js : l'appli. logo.jpg et tampon.png : fichiers images remplaçables (même nom).
- cgv.js : texte des CGV (régénérer : ./build-cgv.sh /workspace/devis-toiture/cgv.txt).
- mini-pdf.js : mini générateur PDF vectoriel (sans dépendance). build-standalone.py : génère devis-toiture-standalone.html minifié.
- devis-toiture-standalone.html : même appli en UN seul fichier (tout embarqué), hébergeable n'importe où.
Hébergement Render (Static Site) : Build command `echo ok`, Publish directory `.`
