<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: add-i18n
description: Add internationalization (i18n) to an existing T3/Next.js project using next-intl with sub-path routing. Uses `localePrefix: "as-needed"` so the default locale keeps its URLs unprefixed (preserving existing SEO and backlinks), and only non-default locales get a prefix.
---

# Add i18n - next-intl Configuration

Adds internationalization with `next-intl` to the current project. Can be called by `/bootstrap` or standalone on an existing project.

## Communication de progression

Au démarrage, affiche une checklist en langage naturel. Pendant l'exécution, annonce avec `↳ …` puis marque `✅`. **Jamais** "Step N" / "Étape N" interne dans tes messages utilisateur. **Jamais** les noms de skills internes préfixées `_` - décris en langage simple.

---


## Step 0 - Préflight : i18n déjà configuré ?

**Avant toute chose**, invoke `_check-deps i18n` pour détecter si `next-intl` est déjà en place :

```bash
result=$(node "${CLAUDE_SKILL_DIR}/../../scripts/check-deps.mjs" i18n)
i18n_ok=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).i18n.ok)")
messages_dir=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).i18n.messagesDir || '')")
```

### Si `i18n_ok = true` → mode re-configuration

`next-intl` est déjà installé (dossier de messages : `$messages_dir`). Ne PAS relancer la restructuration de l'app directory (risque de casser les imports existants). Afficher un menu :

> ## 🌍 L'internationalisation est déjà en place sur ton projet (messages : `$messages_dir`)
>
> Qu'est-ce que tu veux faire ?
>
> 1. **Ajouter une nouvelle langue** (ex: tu avais FR/EN et tu veux ajouter ES, DE ou autre) - je crée le fichier `messages/<locale>.json` basé sur la structure existante et je traduis automatiquement tout le contenu
> 2. **Changer la langue par défaut** (celle affichée quand le visiteur arrive sans préférence) - je modifie la config next-intl et le middleware
> 3. **Supprimer une langue existante** - je retire son fichier de messages + mets à jour la liste des locales supportées
> 4. **Tout refaire à zéro** (utile seulement si la config est cassée) - ⚠️ **très destructif** : restructurer l'app directory annule toutes les routes i18n existantes. Je te déconseille fortement, préfère débugguer au cas par cas
> 5. **Autre chose** - dis-moi ce que tu veux

Attends la réponse.

**Selon la réponse** :

| Choix | Action |
|---|---|
| 1 (ajouter locale) | Demander le code locale (ex: `es`, `de`, `it`). Lire la structure d'une locale existante (ex: `messages/fr.json`) pour copier la structure. **Traduire automatiquement l'intégralité du fichier** (toutes les clés) dans la nouvelle langue, sans poser de question à l'utilisateur. Mettre à jour la config next-intl (`src/i18n/routing.ts` ou équivalent) pour inclure la nouvelle locale dans `locales`. L'utilisateur pourra relire/corriger après coup s'il le souhaite. |
| 2 (default locale) | Demander la nouvelle locale par défaut. Mettre à jour `defaultLocale` dans la config next-intl. Rappeler que les routes sans préfixe seront désormais servies dans cette langue. |
| 3 (supprimer locale) | Demander quelle locale supprimer. Avertir que si des visiteurs avaient bookmarkée l'URL en cette langue, ils auront un 404. Supprimer `messages/<locale>.json` + retirer la locale de `locales` dans la config. |
| 4 (tout refaire) | Refuser fermement sauf si l'user insiste. Si insistance : lui demander de supprimer manuellement `next-intl` du `package.json`, le dossier `messages/`, et la structure `[locale]/` de l'app, puis relancer. |
| 5 (autre chose) | Demander précisions. Ne pas lancer le flow complet par défaut. |

**À la fin**, saute directement au **résumé final**.

### Si `i18n_ok = false` (pas encore configuré)

Continuer normalement au Step 1. C'est le flow d'installation initial.

---

## Step 1 - Check prerequisites

Invoke the `_detect-project-root` internal skill to get `PROJECT_NAME`, `WEB_DIR`, `IS_NEXTJS`. Abort if `IS_NEXTJS=no`.

If called standalone, ask the user:
> Which languages do you want to support? (e.g., `fr en es`)
> Which is the default locale? (first in the list if not specified)

**Ne JAMAIS demander à l'utilisateur "fichier vide ou traduction auto ?"** - la réponse est toujours **traduction auto intégrale**. Claude prend en charge la migration de tout le contenu existant (FR ou autre langue par défaut) vers chaque locale demandée. L'utilisateur pourra relire/corriger ensuite s'il le souhaite, mais le site doit être pleinement fonctionnel dans toutes les langues à la fin de la skill - jamais à moitié cassé.

## Step 2 - Install + scaffold via script

`cd` dans `$WEB_DIR` avant tout - sinon `pnpm add` crée un `package.json` orphelin à la racine du dossier parent.

```bash
cd "$WEB_DIR"
pnpm add next-intl
node "${CLAUDE_SKILL_DIR}/../../scripts/setup-i18n.mjs" \
  --locales <comma-list> \
  --default <default-locale>
```

(Le script détecte automatiquement la structure depuis `$WEB_DIR` - pas besoin de `--web-dir`.)

Le script crée en un coup :
- `src/i18n/routing.ts` (array des locales + defaultLocale)
- `src/i18n/request.ts` (loader de messages)
- `messages/<locale>.json` pour chaque locale (FR/EN/ES/DE/IT/PT ont des templates préfaits, sinon template neutre en anglais)
- `src/app/[locale]/layout.tsx` (minimal, avec `generateMetadata` + `alternates.languages` déjà wired pour hreflang)
- `src/components/language-switcher.tsx`

Patche aussi :
- `next.config.(ts|mjs|js)` : wrap l'export default avec `withNextIntl(...)`
- `src/app/sitemap.ts` (si existe) : explose à une entrée par locale × page avec `alternates.languages`

Refuse de tourner si `src/i18n/` ou `src/app/[locale]/` existent déjà (delete manuellement pour régénérer). Si un patch regex rate (T3/next-intl ont drifté), le script warn dans sa sortie.

## Step 3 - Create middleware (si absent) ou merger avec l'existant

Si `src/middleware.ts` existe déjà (ex : hostname routing), **fusionner** la logique next-intl avec l'existante plutôt que d'écraser. Sinon, créer le fichier :

```typescript
import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

export default createMiddleware(routing);

export const config = {
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
```

## Step 4 - Restructure app directory

Déplace les pages existantes (`page.tsx`, `not-found.tsx`, les dossiers `politique-de-confidentialite/` et `mentions-legales/` si présents, et toute autre page applicative) de `src/app/` vers `src/app/[locale]/`. Ne pas déplacer `api/` (les routes API restent au root, pas de localisation des endpoints).

**Note politique de confidentialité** : si la page `politique-de-confidentialite/page.tsx` est celle générée par `/bootstrap` (signature : import de `SUBPROCESSORS`, h1 "Politique de confidentialité", pas d'usage de next-intl), le script `setup-i18n.mjs` l'a déjà **upgradée automatiquement** vers la version i18n (template + clés `messages/<locale>.json` + blocs `i18n.<locale>` dans `subprocessors.json`). Tu n'as donc qu'à la déplacer telle quelle, pas besoin de la traduire à la main à l'Étape 5.

**Note pages juridiques (volontairement non traduites)** : `mentions-legales/page.tsx` ET `cgv/page.tsx` (si présente) sont des documents juridiques français spécifiques au droit français. Tu les **déplaces** sous `[locale]/` comme les autres pages, mais tu ne traduis **PAS** leur contenu à l'Étape 5. Elles restent en français même pour les visiteurs des autres locales. C'est la pratique standard sur les sites multilingues français (Doctolib, Decathlon, BlaBlaCar, etc. gardent leurs mentions légales et CGV en FR sur toutes leurs versions). Mentionne explicitement ce choix à l'utilisateur dans le récap final.

**Note pages Stripe non templatisées** : les pages générées par `/add-stripe` (`/pricing`, `/payment/success`, `/payment/cancel`) sont **custom par projet** - Claude les écrit en intégrant les vrais produits/prix de l'utilisateur. Pas de template statique, donc pas d'upgrade automatique via les manifests. Tu traites ces pages à l'Étape 5 comme n'importe quelle page custom : extraction des chaînes en dur vers `messages/<locale>.json` (namespace `pricing`, `paymentSuccess`, `paymentCancel`), traduction dans chaque locale, puis remplacement des littéraux par `t("key")`.

**Note pages d'administration (volontairement non traduites)** : les pages sous `src/app/admin/` (générées par `/add-role`, `/add-agent-dashboard`, `/admin/*` du bootstrap, etc.) sont une **surface réservée à l'admin/owner du projet** - pas vues par les visiteurs publics. Convention Hypervibe : **les pages d'admin restent en français quelle que soit la locale du site**, comme les pages juridiques. Tu les déplaces sous `[locale]/admin/` lors du Step 4 mais tu ne traduis pas leur contenu au Step 5, et tu n'extrais pas leurs chaînes vers `messages/`. Justification : (a) audience = 1 personne qui parle FR, (b) volume de chaînes énorme (tableaux, formulaires, états), (c) ROI traduction quasi nul. Mentionne ce choix dans le récap final.

Remplace le root `src/app/layout.tsx` par une version minimale :

```typescript
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return children;
}
```

**Augmente `src/app/[locale]/layout.tsx`** (créé par le script) avec les providers qui vivaient dans l'ancien root layout :
- `TRPCReactProvider` (si tRPC est configuré)
- `className={geist.variable}` sur le `<html>` (si Geist)
- Toute `metadata` globale qui était dans le root layout (titre, openGraph, etc.) → mergée dans `generateMetadata` du `[locale]/layout.tsx`

Le script a déjà mis l'essentiel : `NextIntlClientProvider`, `setRequestLocale`, `notFound()` check, `generateStaticParams`, et `alternates.languages` pour hreflang.

## Step 5 - Extraire et traduire le contenu existant (jamais demander, toujours faire)

**Règle absolue** : à la fin de cette skill, le site doit être pleinement traduit dans toutes les locales demandées. Pas de fichier de messages vide, pas de page cassée. Ne **jamais** demander à l'utilisateur s'il veut "scaffold seulement" ou "traduire en auto" - toujours traduire.

Pour chaque page/composant déplacé dans `src/app/[locale]/` (et tout composant partagé sous `src/components/`, `src/app/_components/`, etc. qui contient du texte en dur dans la langue par défaut) :

1. **Extraire** chaque chaîne en dur (texte JSX libre, attributs `title`/`alt`/`aria-label`/`placeholder`, valeurs de `metadata.title`/`description`, contenus de `<button>`, `<a>`, `<p>`, `<h1-6>`, etc.) vers `messages/<defaultLocale>.json`, regroupées par namespace logique (`common`, `home`, `header`, `footer`, `<page>`, ...).
2. **Remplacer** la chaîne en dur dans le source par `t("key")` après avoir importé `useTranslations` (client component) ou `getTranslations` (server component) avec le bon namespace.
3. **Traduire** ensuite `messages/<defaultLocale>.json` vers chaque autre `messages/<locale>.json` demandé, en gardant la même structure de namespaces et de clés.

Qualité de traduction attendue : excellente pour FR ↔ EN/ES/IT/DE/PT (langues maîtrisées). Pour d'autres langues, traduire au mieux et mentionner dans le résumé final que l'utilisateur devrait faire relire par un natif.

Astuce : si le volume de chaînes est important (>50), procéder fichier par fichier (page par page) plutôt qu'en un seul gros patch - diff lisible, moins de risque de casser des imports.

## Step 6 - Update CLAUDE.md

Add i18n to the Stack section. Add a convention:
- "i18n: use `useTranslations('namespace')` in client components, `getTranslations('namespace')` in server components. Message files in `messages/<locale>.json`."

## Step 7 - Summary

Tell the user:
- next-intl is configured with sub-path routing AND `localePrefix: "as-needed"` : URLs for the default locale stay unprefixed (`/about`, `/contact`) - your existing SEO, backlinks, and Search Console data are preserved. Only the other locales get a prefix (`/en/about`, `/en/contact`).
- Message files are in `messages/` - add translations there
- LanguageSwitcher component is ready to use
- For server components: `const t = await getTranslations("common")`
- For client components: `const t = useTranslations("common")`
