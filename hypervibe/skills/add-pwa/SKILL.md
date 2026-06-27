<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: add-pwa
description: Transforme une app Next.js en PWA (Progressive Web App) installable sur mobile et desktop. Ajoute le manifest, un service worker (Serwist) avec cache hors-ligne minimal, les icônes générées depuis le favicon du projet, les meta iOS, et une petite fenêtre invitant l'utilisateur à installer l'app (prompt natif Android, instructions "Ajouter à l'écran d'accueil" sur iOS). Prérequis de /add-push-notification. Peut être appelée par /bootstrap ou en standalone.
argument-hint: ""
---

# Add PWA : app installable (Serwist)

Tu transformes l'app Next.js du projet courant en **PWA** : installable sur l'écran d'accueil, lançable en plein écran, avec un service worker qui sert un cache de secours hors-ligne. Tu poses aussi une petite fenêtre qui invite l'utilisateur à installer l'app et lui explique comment faire sur mobile. Tu parles en français.

## Communication de progression

Au démarrage, affiche une checklist en langage naturel. Pendant l'exécution, annonce avec `↳ …` puis marque `✅`. **Jamais** "Step N" / "Étape N" interne dans tes messages utilisateur. **Jamais** les noms de skills internes préfixées `_` : décris en langage simple.

## Public non-tech : règles de langage

Zéro jargon gratuit. Explique un terme une fois en passant (PWA = "une app web qu'on installe comme une vraie app, depuis le navigateur, sans passer par un store"). Pas de commandes à taper par l'utilisateur.

---

## Step 0 : Re-run ? (idempotence)

Détecter si la PWA est déjà posée : marker `hypervibe:pwa` en tête de `<WEB_DIR>/src/app/manifest.ts`.

```bash
test -f "<WEB_DIR>/src/app/manifest.ts" && grep -q "hypervibe:pwa" "<WEB_DIR>/src/app/manifest.ts" && echo present || echo absent
```

- **absent** → installation initiale, continuer au Step 1.
- **present** → afficher un menu : (1) régénérer les icônes, (2) changer le nom / les couleurs du manifest, (3) réinstaller le service worker, (4) réinstaller la fenêtre d'installation, (5) tout refaire. Ne traiter que ce qui est demandé, puis sauter au résumé.

---

## Step 1 : Prérequis

1. **Detect project root** : invoke `_detect-project-root` → `WEB_DIR`, `IS_MONOREPO`, `PROJECT_NAME`, `IS_NEXTJS`. **Abort si pas Next.js** (la PWA repose sur l'App Router de Next).
2. **Favicon source** : vérifier que `<WEB_DIR>/src/app/icon.svg` existe (généré par `/bootstrap`). S'il manque, le créer d'abord (carré arrondi avec l'initiale du projet, palette de `globals.css`) ou demander un logo carré, car les icônes PWA en dérivent.

Le chemin des templates et scripts : `${CLAUDE_SKILL_DIR}/../../templates/pwa/` et `${CLAUDE_SKILL_DIR}/../../scripts/`.

---

## Step 2 : Installer Serwist

```bash
pnpm add @serwist/next serwist
pnpm add -D sharp
```

(`sharp` sert uniquement à générer les icônes au Step 4, c'est une dépendance de dev.)

⚠️ Avec pnpm 10, l'installation de sharp peut afficher `Ignored build scripts: sharp` : c'est **bénin** (les binaires précompilés arrivent par dépendances optionnelles, le build script n'est qu'un fallback). Ne pas lancer `pnpm approve-builds`, ne pas chercher à "corriger" : vérifié en conditions réelles, sharp fonctionne tel quel.

---

## Step 3 : Manifest

1. Copier `templates/pwa/manifest.ts` vers `<WEB_DIR>/src/app/manifest.ts` (Next sert alors `/manifest.webmanifest` et injecte automatiquement `<link rel="manifest">`).
2. Remplacer les placeholders à partir du contexte projet :
   - `__APP_NAME__` / `__SHORT_NAME__` : depuis le `CLAUDE.md` du projet ou `package.json`. Short name court (12 car. max, contrainte d'affichage sous l'icône).
   - `__APP_DESCRIPTION__` : une phrase.
   - `__THEME_COLOR__` / `__BG_COLOR__` : lire la couleur de fond et d'accent dans `globals.css` (variables de palette). Le `theme_color` colore la barre d'état une fois installé.
   - `__LANG__` : la locale par défaut du projet (`fr` en général ; lire `i18n/routing.ts` si i18n).
3. **Ne PAS retirer** le commentaire `// hypervibe:pwa` (c'est le marker que `/add-push-notification` détecte).

---

## Step 4 : Service worker (Serwist) + icônes

### 4a. Service worker

1. Copier `templates/pwa/sw-base.ts` vers `<WEB_DIR>/src/app/sw.ts` (cache hors-ligne minimal : NetworkFirst, contenu frais dès qu'il y a du réseau, secours hors-ligne sinon). Conserver le marker `// hypervibe:push-handlers` (point d'insertion pour `/add-push-notification`).
2. Envelopper la config Next avec Serwist. Lire `<WEB_DIR>/next.config.*` et ajouter en tête :
   ```ts
   import withSerwistInit from "@serwist/next";
   const withSerwist = withSerwistInit({
     swSrc: "src/app/sw.ts",
     swDest: "public/sw.js",
     disable: process.env.NODE_ENV === "development", // évite les soucis de cache en dev
   });
   ```
   et exporter `withSerwist(config)` au lieu de `config` (adapter à la forme existante du fichier, CJS ou ESM).
3. Ajouter à `.gitignore` les artefacts générés du SW :
   ```
   public/sw.js
   public/swe-worker-*.js
   ```
4. **Exclure le SW généré du tsconfig (CRITIQUE, vérifié en conditions réelles)** : le tsconfig T3 a `checkJs: true`, donc sans cette exclusion le `next build` échoue en typecheckant le `public/sw.js` minifié (« implicitly has type 'any' »). Dans `tsconfig.json`, ajouter à `exclude` :
   ```json
   "exclude": ["node_modules", "generated", "public/sw.js", "public/swe-worker-*.js"]
   ```
   (fusionner avec les entrées existantes, ne pas les remplacer).

### 4b. Icônes

Générer les PNG du manifest depuis le favicon SVG, avec la couleur de fond du thème. **Impératif : lancer avec le cwd à la racine du projet** (`cd "<WEB_DIR>"`), car le script résout `sharp` depuis le projet courant :

```bash
cd "<WEB_DIR>" && node "${CLAUDE_SKILL_DIR}/../../scripts/generate-pwa-icons.mjs" \
  --svg "<WEB_DIR>/src/app/icon.svg" --out "<WEB_DIR>/public/icons" --bg "<THEME_COLOR_HEX>"
```

`--bg` attend un **hex** (`#RRGGBB`) : si la palette de `globals.css` est en `oklch()`/`hsl()`, convertir la couleur en hex avant l'appel. Produit `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` (fond plein + zone de sécurité) et `apple-touch-icon.png`.

---

## Step 5 : Meta iOS + fenêtre d'installation

1. Copier `templates/pwa/ios-share-icon.tsx` et `templates/pwa/install-prompt.tsx` vers `<WEB_DIR>/src/components/`.
2. Dans `install-prompt.tsx` : remplacer `__APP_NAME__` et `__LOGO_LETTER__` (initiale du projet), et adapter les classes de couleur (`bg-foreground`/`bg-background`/`border-border`) à la palette réelle si les tokens diffèrent (lire `globals.css`).
3. Monter `<InstallPrompt />` dans le **layout racine** (`<WEB_DIR>/src/app/layout.tsx`, ou `[locale]/layout.tsx` si i18n), juste avant `</body>`.
4. Meta iOS dans le `metadata` / `viewport` du layout racine (Next 15) :
   ```ts
   export const metadata: Metadata = {
     // ...existant...
     appleWebApp: { capable: true, statusBarStyle: "default", title: "<SHORT_NAME>" },
     icons: { apple: "/icons/apple-touch-icon.png" },
   };
   export const viewport: Viewport = { themeColor: "<THEME_COLOR_HEX>" };
   ```
   (Fusionner avec un `metadata`/`viewport` existant plutôt que de le dupliquer.)

La fenêtre s'affiche uniquement sur mobile/tablette, pas si l'app est déjà installée, et se ré-affiche 3 jours après un "Plus tard".

---

## Step 6 : CLAUDE.md

Invoke `_update-claude-md` avec :
- `stack` : `- **PWA** : Serwist (service worker, manifest, installable) ; icônes dans \`public/icons/\``
- `conventions` : `- PWA : le service worker est \`src/app/sw.ts\` (compilé en \`public/sw.js\` au build, désactivé en dev). Pour ajouter des notifications push, lancer \`/add-push-notification\` (qui étend ce service worker).`

---

## Step 7 : Vérification + résumé

```bash
cd "<WEB_DIR>" && pnpm tsc --noEmit && pnpm lint
```

Ne **jamais** lancer `pnpm build` ni le dev server pour "voir" la PWA. Le service worker n'est actif qu'en build/prod (désactivé en dev) ; l'installabilité se vérifie après déploiement.

Résumé pour l'utilisateur :
- L'app est maintenant **installable** (écran d'accueil, plein écran).
- Une fenêtre invite à l'installation sur mobile (bouton natif sur Android, instructions "Ajouter à l'écran d'accueil" sur iOS).
- Cache hors-ligne minimal en place.
- **À tester après déploiement** : ouvrir le site sur mobile, vérifier l'invitation et l'installation.
- Suite possible : `/add-push-notification` pour envoyer des notifications push (a besoin de cette PWA).
