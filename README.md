# EspressoShot — version macOS (Gestion café, 100 % hors ligne)

Copie du projet `espressoshotDesktop` préparée pour **macOS** (elle reste aussi utilisable sur Windows).
Electron + React (JavaScript), caisse, catégories/produits (CRUD + images), commandes avec ticket imprimé,
rapport de caisse journalier, interface Français / Arabe (RTL). Aucune API, aucun CDN, aucun compte.

> Le code est compatible Windows et macOS : les données sont stockées via `app.getPath('userData')`, donc
> `%APPDATA%\EspressoShot\` sur Windows et `~/Library/Application Support/EspressoShot/` sur Mac.

## Démarrage (développement)

Sur macOS ou Windows :

```bash
npm install
npm run dev
```

> Si le binaire Electron n’a pas été téléchargé lors de `npm install` :
> `node node_modules/electron/install.js`

## Construire l’installateur macOS (.dmg / .zip)

⚠️ **À faire sur un Mac** (macOS 11+). electron-builder utilise `hdiutil` pour créer le `.dmg` :
il n’est pas possible de générer un vrai `.dmg` depuis Windows. Depuis Windows tu peux seulement
`npm run dev` / `npm run build` (fichiers JS), pas l’installateur Mac.

```bash
npm install
npm run build:mac
```

Résultats dans `dist/` :

- `EspressoShot-1.0.0-x64.dmg` — Mac Intel
- `EspressoShot-1.0.0-arm64.dmg` — Mac Apple Silicon (M1/M2/M3/M4)
- les mêmes versions en `.zip` (application prête à glisser dans *Applications*)

Le plus simple : copie tout le dossier `espressoshotMac` sur ton Mac, puis **double-clique sur
`build-mac.command`** (si macOS refuse : `chmod +x build-mac.command` dans le Terminal, ou
`bash build-mac.command`). Le script installe les dépendances, build et ouvre le dossier `dist/`.

Variantes :

```bash
npm run build:mac:dmg   # seulement les .dmg
npm run build:mac:zip   # seulement les .zip
npm run build:win       # installer Windows (si besoin depuis cette copie)
```

### Installer sur Mac

1. Ouvre le `.dmg` correspondant à ton Mac (Apple Silicon → `arm64`, Intel → `x64`).
2. Glisse **EspressoShot.app** dans *Applications*.
3. Première ouverture : clic droit sur l’app → **Ouvrir** (l’app est signée *ad-hoc*, sans certificat
   Apple Developer — c’est normal). Si macOS bloque : *Réglages système → Confidentialité et sécurité → Ouvrir quand même*.

> Pas de Mac sous la main ? Le fichier `.github/workflows/build-mac.yml` permet de construire les
> installateurs sur un Mac GitHub Actions : pousse le dossier sur GitHub, puis *Actions →
> Build macOS installer → Run workflow* et télécharge les artifacts `.dmg` / `.zip`.

> Pour une distribution sans avertissement Gatekeeper, il faut un certificat **Developer ID Application**
> et la notarisation Apple. Dans ce cas remplace `"identity": "-"` par ton identité dans `package.json`
> et ajoute les variables `CSC_LINK` / `CSC_KEY_PASSWORD` puis `APPLE_ID`, `APPLE_PASSWORD`, `APPLE_TEAM_ID`.

## Données

Tout est stocké localement, hors ligne :

- **macOS :** `~/Library/Application Support/EspressoShot/`
- **Windows :** `%APPDATA%\EspressoShot\`

Contenu : `database.sqlite` (catégories, produits, commandes, réglages), `images/`
(photos produits, icônes catégories, logo), `backups/` (7 dernières sauvegardes automatiques).

Le bouton **Paramètres → Sauvegarder / Exporter** copie toutes les données dans un dossier choisi.
**Restaurer** recharge une sauvegarde et redémarre l’application. Le chemin réel est affiché dans
*Paramètres → Données locales*.

## Impression

1. Ajoute l’imprimante dans **Réglages système → Imprimantes et scanners** (macOS) ou installe son
   pilote (Windows). Elle doit apparaître dans la liste CUPS / *Périphériques et imprimantes*.
2. Dans **Paramètres → Imprimante**, clique sur *Actualiser la liste*, choisis l’imprimante puis *Tester*.
3. Règle la largeur du papier (80 mm ou 58 mm) selon ton rouleau.

Le ticket est imprimé automatiquement après chaque commande via le système d’impression (CUPS sur Mac).
En cas d’échec silencieux, une fenêtre d’impression s’ouvre pour choisir l’imprimante. La commande est
toujours enregistrée et peut être réimprimée depuis **Commandes**. Le mode `ESC/POS (USB direct)`
n’est pas disponible dans cette version.

## Structure

```
src/main/      processus Electron : SQLite (node:sqlite), IPC, impression, sauvegardes
src/preload/   API sécurisée exposée à React (window.api)
src/renderer/  interface React, pages, i18n FR/AR, styles
assets/        icon.png (Windows) et icon-mac.png (1024px, converti en .icns par electron-builder)
```
