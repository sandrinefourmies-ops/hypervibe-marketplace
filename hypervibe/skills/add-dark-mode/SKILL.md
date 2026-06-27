<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: add-dark-mode
description: Add dark mode support (light / dark / system) to an existing Next.js + Tailwind v4 project using next-themes. Configures the dark variant in globals.css, audits existing colors and proposes dark-mode tokens, mounts ThemeProvider in the root layout (and in the [locale] layout if i18n is detected), and creates a 3-state ThemeToggle component ready to drop in the header / navbar / footer.
argument-hint: ""
---

# Add Dark Mode - next-themes + Tailwind v4

Adds dark mode support to the current Next.js project with `next-themes` (the standard for Next.js dark mode). 3 states (light / dark / system, default `system`), zero flash on load, persisted in `localStorage`. Configures the Tailwind v4 dark variant in `globals.css`, audits existing colors and proposes dark variants, creates `ThemeProvider` and `ThemeToggle` components, and mounts the provider in the root layout. Can be called by `/bootstrap` or standalone on an existing project.

## Communication de progression

Au démarrage, affiche une checklist en langage naturel. Pendant l'exécution, annonce avec `↳ …` puis marque `✅`. **Jamais** "Step N" / "Étape N" interne dans tes messages utilisateur. **Jamais** les noms de skills internes préfixées `_` - décris en langage simple.

---

## Step 0 - Préflight : dark mode déjà configuré ?

**Avant toute chose**, invoke `_check-deps dark-mode` pour détecter si `next-themes` est déjà en place :

```bash
result=$(node "${CLAUDE_SKILL_DIR}/../../scripts/check-deps.mjs" dark-mode)
dm_ok=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8'))['dark-mode'].ok)")
layout_file=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8'))['dark-mode'].layoutFile || '')")
css_file=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8'))['dark-mode'].cssFile || '')")
dark_variant=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8'))['dark-mode'].darkVariantConfigured)")
```

### Si `dm_ok = true` → mode re-configuration

`next-themes` est déjà installé et le ThemeProvider est monté (layout : `$layout_file`). Ne PAS recréer le provider ni réécrire le layout. Afficher un menu :

> ## 🌗 Le dark mode est déjà en place sur ton projet
>
> ThemeProvider monté dans `$layout_file`. Qu'est-ce que tu veux faire ?
>
> 1. **Changer le mode par défaut** (system / light / dark - celui qui s'applique quand un visiteur arrive sans préférence enregistrée)
> 2. **Réinstaller le bouton de bascule (ThemeToggle)** - si le composant a été supprimé ou est cassé
> 3. **Refaire l'audit des couleurs** - je relis ton `globals.css` et te propose des variantes dark pour les tokens qui n'en ont pas, ou pour réajuster celles qui rendent mal
> 4. **Aider à placer le bouton dans l'UI** - je détecte tes header/navbar/footer existants et je te propose où insérer `<ThemeToggle />`
> 5. **Désinstaller le dark mode** - retire `next-themes`, le provider, le toggle et restaure le `<html>` sans `suppressHydrationWarning` (ne touche PAS aux variantes `dark:` déjà écrites dans tes composants - à toi de les nettoyer si tu veux)
> 6. **Autre chose** - dis-moi ce que tu veux

Attends la réponse.

**Selon la réponse** :

| Choix | Action |
|---|---|
| 1 (default mode) | Demander : `system` / `light` / `dark`. Modifier le prop `defaultTheme` du `ThemeProvider` dans `$layout_file`. Rappeler que les visiteurs avec une préférence déjà stockée dans `localStorage` ne sont PAS impactés (seuls les nouveaux visiteurs). |
| 2 (réinstaller toggle) | Re-exécuter uniquement la section "Create ThemeToggle component" (Step 6 du flow nominal). |
| 3 (audit couleurs) | Re-exécuter uniquement la section "Audit existing colors + propose dark variants" (Step 4 du flow nominal). |
| 4 (placement bouton) | Sauter directement au **Step 9** (placement guidé du toggle dans header/navbar/footer). |
| 5 (désinstaller) | Demander confirmation explicite. Puis : `pnpm remove next-themes` (dans `WEB_DIR`), retirer `<ThemeProvider>` du layout, retirer `suppressHydrationWarning` de `<html>`, supprimer `ThemeProvider.tsx` et `ThemeToggle.tsx`, retirer `@custom-variant dark` du `globals.css`, retirer la section dark mode du `CLAUDE.md`. **Ne PAS** purger les `dark:*` des composants - c'est trop invasif et l'user veut peut-être garder le travail. Lui dire de le faire à la main avec un grep s'il veut. |
| 6 (autre chose) | Demander précisions. Ne pas lancer le flow complet par défaut. |

**Si `dark_variant = false` mais `dm_ok = true`** : avant le menu ci-dessus, alerte l'utilisateur que le ThemeProvider est monté MAIS que le `@custom-variant dark` manque dans `globals.css` (cas où Tailwind v4 ne reconnaîtra pas les classes `dark:*`). Propose de le rajouter automatiquement avant de continuer (Step 3 ci-dessous).

**À la fin**, saute directement au **résumé final**.

### Si `dm_ok = false` (pas encore configuré)

Continuer normalement au Step 1. C'est le flow d'installation initial.

---

## Step 1 - Détecter la structure du projet

Invoke the `_detect-project-root` internal skill to get `PROJECT_NAME`, `WEB_DIR`, `IS_NEXTJS`, `IS_MONOREPO`. Abort if `IS_NEXTJS=no` :

> Le dark mode via `/add-dark-mode` est conçu pour Next.js (App Router) + Tailwind v4. Ton projet n'est pas détecté comme Next.js - opération annulée. Si c'est une erreur, dis-le moi.

Puis vérifier que c'est bien Tailwind v4 :

```bash
cd "$WEB_DIR" && node -e "const p=require('./package.json'); const v=p.dependencies?.tailwindcss||p.devDependencies?.tailwindcss||''; process.stdout.write(v)"
```

Si la version commence par `^3.` ou `~3.` → afficher :

> Ton projet utilise Tailwind v3 (pas v4). La syntaxe pour activer le dark mode est différente (config JS via `darkMode: 'class'` au lieu de `@custom-variant dark` dans le CSS). Cette skill est calibrée pour Tailwind v4. Tu veux que je continue quand même en adaptant pour v3, ou tu préfères d'abord migrer vers Tailwind v4 ?

Attendre la réponse. Si l'user dit de continuer en v3 : adapter le Step 3 (modifier `tailwind.config.js`/`.ts` pour ajouter `darkMode: 'class'` au lieu de toucher au CSS) et garder tout le reste identique. Si l'user veut migrer d'abord : abort et lui dire de le faire à la main (pas de skill `/migrate-tailwind` dispo pour le moment).

Si tailwindcss absent du `package.json` → abort :

> Tailwind n'est pas détecté dans ton projet. Cette skill suppose un setup Tailwind. Installe Tailwind d'abord (ou check pourquoi il n'est pas dans tes deps) puis relance.

## Step 2 - Installer next-themes

`cd` dans `$WEB_DIR` avant tout - sinon `pnpm add` crée un `package.json` orphelin.

```bash
cd "$WEB_DIR"
pnpm add next-themes
```

## Step 3 - Activer le dark variant dans globals.css (Tailwind v4)

Localiser `globals.css`. Emplacements typiques :
- `src/app/globals.css`
- `src/styles/globals.css`
- `app/globals.css`
- (avec préfixe `apps/web/` en monorepo)

Lire le fichier. Ajouter (juste après l'`@import "tailwindcss";`, avant les `@theme` blocks) :

```css
@custom-variant dark (&:where(.dark, .dark *));
```

**Pourquoi cette syntaxe spécifique :** Tailwind v4 ne lit plus `darkMode: 'class'` depuis un config JS (qui n'existe plus en v4). Le `@custom-variant dark` doit cibler `.dark` ET tous ses descendants pour que `dark:bg-foo` marche sur n'importe quel élément sous le `<html class="dark">`. La forme `(&:where(.dark, .dark *))` a une spécificité 0-0-0 grâce à `:where()`, ce qui évite les conflits avec d'autres styles.

Si la directive est déjà présente (cas du re-run), ne PAS la dupliquer.

## Step 4 - Auditer les couleurs existantes et proposer des variantes dark

C'est l'étape la plus contextuelle - chaque projet a sa propre palette. Faire deux passes :

### 4.a - Lire les tokens définis dans globals.css

Extraire les variables CSS du `@theme` block (ou des autres `:root` blocks) :

```bash
grep -E "^\s*--color-|^\s*--background|^\s*--foreground" "$globals_css" || true
```

Identifier les tokens "sémantiques" (background, foreground, border, muted, accent, primary, etc.) - ceux pour lesquels une variante dark a du sens. Ignorer les tokens "bruts" qui sont juste des couleurs (ex: `--color-blue-500`) - ils n'ont pas besoin de variante.

**Si le projet utilise déjà un pattern shadcn/ui** (variables comme `--background`, `--foreground`, `--card`, `--card-foreground`, `--primary`, `--primary-foreground`, etc.) : super, c'est le cas standard, on va juste ajouter un block `.dark { ... }` avec les overrides.

**Si le projet utilise des couleurs custom hardcodées** (ex: `bg-[#05060F]` partout dans les composants) : afficher à l'user :

> Ton projet utilise pas mal de couleurs en dur (ex: `bg-[#05060F]`, `text-[#F5F2EB]`, ...) plutôt que des tokens. Pour que le dark mode fonctionne proprement, l'idéal serait de remplacer ces valeurs par des variables CSS qu'on peut overrider en dark.
>
> Tu veux que je :
> 1. **Liste juste les couleurs en dur trouvées** (je te laisse les remplacer à la main, fichier par fichier)
> 2. **Crée des tokens sémantiques** (`--background`, `--foreground`, etc.) avec tes couleurs actuelles, puis te liste les remplacements à faire dans tes composants (tu valides chaque remplacement)
> 3. **On skip cette partie pour l'instant** - j'installe juste le mécanisme dark mode (provider + toggle) et tu géreras les couleurs plus tard

Attendre la réponse, traiter selon le choix.

### 4.b - Proposer le block .dark

Pour les tokens identifiés (cas shadcn/ui ou cas custom après remplacement), proposer un block `.dark` avec des valeurs cohérentes. Règles de proposition :

- `--background` light blanc/crème → dark proche de `oklch(0.15 0.02 250)` ou un gris très foncé
- `--foreground` light noir/sombre → dark proche de `oklch(0.95 0.01 250)` ou blanc cassé
- Couleurs accent : conserver la teinte mais ajuster la luminosité si nécessaire (les accents très saturés brûlent les yeux en dark)
- `--border` : passer à un gris foncé subtle (ex: `oklch(0.25 0.01 250)`)

Présenter les propositions à l'user, lui demander de valider / ajuster :

> Voici ce que je propose pour ton block `.dark` (à coller juste après ton `@theme` ou ton `:root` actuel) :
>
> ```css
> .dark {
>   --background: oklch(0.14 0.02 250);
>   --foreground: oklch(0.96 0.01 250);
>   --card: oklch(0.18 0.02 250);
>   ...
> }
> ```
>
> Tu valides, tu veux ajuster certaines couleurs, ou tu préfères les définir toi-même ?

Une fois validé, l'écrire dans `globals.css`.

## Step 5 - Créer le ThemeProvider wrapper

Créer `$WEB_DIR/src/components/ThemeProvider.tsx` (ou `app/components/ThemeProvider.tsx` selon la convention du projet - détecter la convention en regardant où sont les autres composants partagés) :

```tsx
"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import type { ComponentProps } from "react";

export function ThemeProvider({
  children,
  ...props
}: ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      {...props}
    >
      {children}
    </NextThemesProvider>
  );
}
```

**Pourquoi ces props :**
- `attribute="class"` → `next-themes` ajoute/retire la classe `.dark` sur `<html>`, ce que Tailwind v4 cible via le `@custom-variant`
- `defaultTheme="system"` → suit la préférence OS du visiteur tant qu'il n'a pas cliqué le toggle
- `enableSystem` → expose la valeur `"system"` comme un mode à part (utile pour le toggle 3-états)
- `disableTransitionOnChange` → évite que les `transition: colors` des composants ne s'animent pendant le switch (ça flashe)

## Step 6 - Créer le ThemeToggle component

Le composant `ThemeToggle` suit le pattern standard des features i18n-aware du plugin. Templates dans `templates/theme-toggle/{plain.tsx, i18n.tsx, messages-fr.json, messages-en.json, manifest.json}`.

### 6.a - Détecter i18n et choisir la variante

```bash
PLUGIN_ROOT="${CLAUDE_SKILL_DIR}/../.."
if [ -f "$WEB_DIR/src/i18n/routing.ts" ]; then
  VARIANT="i18n"
else
  VARIANT="plain"
fi
```

### 6.b - Copier le bon template

```bash
mkdir -p "$WEB_DIR/src/components"
cp "$PLUGIN_ROOT/templates/theme-toggle/$VARIANT.tsx" "$WEB_DIR/src/components/ThemeToggle.tsx"
```

### 6.c - Si i18n actif, merger les messages

```bash
if [ "$VARIANT" = "i18n" ]; then
  node "$PLUGIN_ROOT/scripts/_i18n-merge-messages.mjs" --web-dir "$WEB_DIR" --feature theme-toggle
fi
```

Le helper merge les clés `theme.*` (`groupLabel`, `light`, `system`, `dark`) dans tous les `messages/<locale>.json` du projet. Fallback EN pour les locales que le template ne ship pas.

### 6.d - Vérifier les dépendances

**Vérifier que `lucide-react` est installé** (présent par défaut dans la plupart des projets T3 / shadcn). Sinon :

```bash
cd "$WEB_DIR"
pnpm add lucide-react
```

**Adapter les classes utilitaires aux tokens du projet** : si le projet utilise des noms différents (ex: `bg-card`, `text-primary`, `border-input`), remplacer dans le composant. L'idée est que le toggle utilise les mêmes tokens que le reste de l'UI.

## Step 7 - Monter le ThemeProvider dans le root layout

Détecter le ou les layouts à modifier. Cas :
- **Single layout** (pas d'i18n) : `src/app/layout.tsx` (ou variant détecté)
- **Avec i18n** (next-intl avec `[locale]`) : monter le provider dans `src/app/[locale]/layout.tsx` (le layout de la racine sert juste le HTML brut, le provider doit être DANS le segment localisé pour que le contexte React soit disponible côté composants)

Lire le layout cible. Ajouter l'import :

```tsx
import { ThemeProvider } from "~/components/ThemeProvider";
```

(Adapter l'alias d'import - `~/` ou `@/` selon la convention du projet, à détecter dans `tsconfig.json`.)

Wrapper les `{children}` à l'intérieur du `<body>` :

```tsx
<body>
  <ThemeProvider>
    {children}
  </ThemeProvider>
</body>
```

**Si le `<body>` contient déjà d'autres providers** (TRPCProvider, SessionProvider, etc.) : insérer `<ThemeProvider>` **comme provider le plus externe**. Ordre recommandé (de l'extérieur vers l'intérieur) :

```tsx
<body>
  <ThemeProvider>
    <SessionProvider>
      <TRPCProvider>
        {children}
      </TRPCProvider>
    </SessionProvider>
  </ThemeProvider>
</body>
```

Raison : le ThemeProvider est purement UI-de-présentation, il n'a pas besoin du contexte des autres providers, et le mettre à l'extérieur garantit que le toggle marche partout (y compris dans les composants qui sont au-dessus de la session, par exemple).

## Step 8 - Ajouter suppressHydrationWarning à <html>

Dans le `<html>` du root layout (le tout premier - celui de `app/layout.tsx`, PAS celui du `[locale]/layout.tsx` si i18n) :

```tsx
<html lang="fr" suppressHydrationWarning>
```

**Pourquoi c'est nécessaire :** `next-themes` modifie l'attribut `class` du `<html>` côté client avant que React ne s'hydrate, pour appliquer le bon thème instantanément (anti-flash). Sans `suppressHydrationWarning`, React loggue un warning à chaque chargement parce que le HTML rendu côté serveur diffère du HTML client. Le `suppressHydrationWarning` ne supprime que les warnings sur cet élément spécifique, pas sur tous ses enfants - c'est sûr.

Si `<html>` est déjà avec `suppressHydrationWarning`, ne pas dupliquer.

## Step 9 - Proposer un emplacement pour le toggle

Une fois le mécanisme en place, le composant `<ThemeToggle />` existe mais n'est affiché nulle part. Détecter les emplacements candidats dans le projet :

```bash
# Cherche les fichiers Header, Navbar, Footer, TopBar, AppShell, etc.
grep -rEl "header|navbar|footer|top.?bar|app.?shell" --include="*.tsx" "$WEB_DIR/src/components" 2>/dev/null
```

Lister à l'utilisateur les fichiers trouvés (max 5, les plus pertinents) et proposer :

> J'ai créé le composant `<ThemeToggle />`. Il est prêt à être inséré quelque part dans ton UI - typiquement dans le header ou un coin discret. J'ai trouvé ces emplacements candidats dans ton projet :
>
> 1. `src/components/Header.tsx`
> 2. `src/components/Footer.tsx`
> 3. `src/components/Navbar.tsx`
>
> Tu veux que je l'insère où ? Réponds par un numéro, ou par un autre chemin si tu as un emplacement spécifique en tête. Dis "skip" si tu préfères l'insérer toi-même.

Si l'user choisit un emplacement, ouvrir le fichier, ajouter l'import, et insérer `<ThemeToggle />` à l'endroit le plus naturel (fin de la zone droite du header, ou à côté du LanguageSwitcher s'il existe). Demander confirmation avant de modifier.

Si l'user dit "skip" : passer au Step 10 directement, mentionner dans le summary que le composant est prêt à être importé depuis `~/components/ThemeToggle`.

## Step 10 - Mettre à jour CLAUDE.md

Invoke `_update-claude-md` with:
- `stack`: `- **Dark mode**: next-themes (light / dark / system, default system) + Tailwind v4 \`@custom-variant dark\``
- `conventions`:
  - `- Couleurs : utiliser les tokens sémantiques (\`bg-background\`, \`text-foreground\`, \`border-border\`, \`bg-card\`, etc.) plutôt que des couleurs en dur (\`bg-[#xxx]\`). Le block \`.dark\` dans \`globals.css\` override automatiquement les tokens en mode sombre - pas besoin de classes \`dark:*\` dans les composants tant qu'on reste sur les tokens.`
  - `- Nouveau composant à styliser : tester en clair ET en sombre (basculer via le \`<ThemeToggle />\`). Si un visuel rend mal en dark, soit ajuster le token correspondant dans \`.dark { ... }\`, soit utiliser une variante \`dark:*\` ponctuelle dans le composant (à éviter si possible - préférer le token).`
  - `- \`suppressHydrationWarning\` est volontairement présent sur le \`<html>\` (requis par next-themes pour éviter les warnings d'hydratation liés au switch de classe au boot). Ne pas le retirer.`

## Step 11 - Vérifier que ça build

```bash
cd "$WEB_DIR"
pnpm tsc --noEmit
```

Si erreur : la lire, la corriger (typiquement un import path ou un alias mal résolu), re-vérifier. Ne pas continuer tant que ça type-check pas.

## Step 12 - Summary

Tell the user:
- Dark mode installé : 3 modes (clair / système / sombre), défaut **système** (suit l'OS)
- Le thème est persisté dans `localStorage` côté client, pas de flash au reload
- Composants créés : `<ThemeProvider>` (monté dans le layout) et `<ThemeToggle>` (3-states avec icônes Sun/Monitor/Moon)
- Tailwind v4 : `@custom-variant dark` ajouté dans `globals.css`, plus le block `.dark { ... }` avec les tokens override
- Si le toggle a été inséré au Step 9 : préciser où. Sinon : rappeler comment l'importer (`import { ThemeToggle } from "~/components/ThemeToggle"`)
- Pour tester : recharger le site, le toggle devrait apparaître, cliquer chaque mode et vérifier que les couleurs basculent
- Pour ajuster une couleur en dark : modifier le block `.dark { ... }` dans `globals.css`, pas les composants
- Pour relancer la skill et changer le défaut / re-auditer les couleurs / repositionner le toggle : `/add-dark-mode`
