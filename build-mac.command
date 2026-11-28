#!/bin/bash
# Double-clique ce fichier sur macOS pour générer l'installateur .dmg.
# Si macOS refuse de l'ouvrir : dans le Terminal, tape :
#   chmod +x build-mac.command
# puis double-clique à nouveau (ou lance : bash build-mac.command)

set -e
cd "$(dirname "$0")"

echo "=========================================="
echo " EspressoShot - build installateur macOS"
echo "=========================================="

if ! command -v node >/dev/null 2>&1; then
  echo "ERREUR : Node.js 24 n'est pas installé."
  echo "Télécharge-le sur https://nodejs.org puis relance ce fichier."
  read -r -p "Appuie sur Entree pour fermer..." _
  exit 1
fi

echo "Node : $(node -v)"

if [ ! -d node_modules ]; then
  echo "Installation des dependances (premiere fois)..."
  npm install
fi

echo "Build des .dmg et .zip (x64 + arm64)..."
npm run build:mac

echo ""
echo "TERMINE ! Les installateurs sont dans :"
echo "  $(pwd)/dist"
echo ""
ls -lh dist/*.dmg dist/*.zip 2>/dev/null || true

open dist 2>/dev/null || true
read -r -p "Appuie sur Entree pour fermer..." _
