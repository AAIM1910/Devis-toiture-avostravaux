#!/bin/bash
# Usage: ./build-cgv.sh [fichier.txt]  -> écrit cgv.js (un paragraphe par ligne)
SRC="${1:-/workspace/devis-toiture/cgv.txt}"
node -e '
const fs=require("fs");
const t=fs.readFileSync(process.argv[1],"utf8").trim();
fs.writeFileSync("cgv.js","// Généré par build-cgv.sh depuis "+process.argv[1]+"\nwindow.CGV_TEXT = "+JSON.stringify(t)+";\n");
console.log("cgv.js écrit,",t.length,"caractères");
' "$SRC"
