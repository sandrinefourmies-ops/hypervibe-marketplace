<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: add-analytics
description: Add Google Analytics (GA4) to an existing Next.js project. Includes RGPD cookie consent banner.
argument-hint: ""
---

# Add Analytics - Google Analytics (GA4)

Adds Google Analytics tracking to the current project with RGPD-compliant cookie consent. Can be called by `/bootstrap` or standalone on an existing project.

## Communication de progression

Au démarrage, affiche une checklist en langage naturel. Pendant l'exécution, annonce avec `↳ …` puis marque `✅`. **Jamais** "Step N" / "Étape N" interne dans tes messages utilisateur. **Jamais** les noms de skills internes préfixées `_` - décris en langage simple.

---


## Step 0 - Préflight : Analytics déjà configuré ?

**Avant toute chose**, invoke `_check-deps analytics` pour détecter si GA4 est déjà en place :

```bash
result=$(node "${CLAUDE_SKILL_DIR}/../../scripts/check-deps.mjs" analytics)
analytics_ok=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).analytics.ok)")
ga_id=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).analytics.gaId || '')")
```

### Si `analytics_ok = true` → mode re-configuration

GA4 est déjà en place (ID : `$ga_id`). Ne PAS recréer les composants `<GoogleAnalytics>` et `<CookieConsent>`, ni réécrire le layout. Afficher un menu :

> ## 📊 Google Analytics est déjà en place (ID : **$ga_id**)
>
> Qu'est-ce que tu veux faire ?
>
> 1. **Changer de property GA** (tu as créé une nouvelle property GA4, ou tu migres vers un autre compte Google Analytics) - je remplace juste le `NEXT_PUBLIC_GA_MEASUREMENT_ID`
> 2. **Réinstaller la bannière de consentement cookies** (si le composant a été supprimé par accident ou est cassé)
> 3. **Réinstaller le composant GoogleAnalytics** (idem, si supprimé ou cassé)
> 4. **Exclure les routes admin / espaces authentifiés du tracking** - pour que les sessions admin et clients connectés ne soient plus comptées comme du trafic de découverte (corrige la pollution des stats d'acquisition)
> 5. **Configurer un rapport régulier par email** - je te guide pour activer les rapports planifiés de GA4 (reçoit tes statistiques dans ta boîte mail toutes les semaines ou tous les mois, sans avoir à ouvrir GA4)
> 6. **Tout refaire à zéro** (utile seulement si la config est complètement cassée - supprime d'abord `NEXT_PUBLIC_GA_MEASUREMENT_ID` du `.env` local et les composants `GoogleAnalytics.tsx` / `CookieConsent.tsx`)
> 7. **Autre chose** - dis-moi ce que tu veux

Attends la réponse.

**Selon la réponse** :

| Choix | Action |
|---|---|
| 1 (changer GA_ID) | Demander le nouveau GA_ID (format `G-XXXXXXXXXX`). Valider qu'il commence par `G-`. Push via `_push-env-vars`. Rappeler que le changement est visible dans GA4 dans 24-48h (propagation du tag). |
| 2 (réinstaller cookie banner) | Re-exécuter uniquement la section "Create CookieConsent banner" (Step 5 du flow nominal). Ne pas toucher au reste. |
| 3 (réinstaller GoogleAnalytics) | Re-exécuter uniquement la section "Create GoogleAnalytics component" (Step 4 du flow nominal). |
| 4 (exclure admin / authentifié) | **Retrofit de l'exclusion sur un composant existant** - voir la procédure ci-dessous. |
| 5 (rapport email) | Sauter directement au **Step 9** (guidance pour activer les rapports planifiés GA4). |
| 6 (tout refaire) | Abort : demander à l'user de nettoyer manuellement, puis relancer. |
| 7 (autre chose) | Demander précisions. Ne pas lancer le flow complet par défaut. |

#### Choix 4 - Retrofit de l'exclusion admin / authentifié

Localiser le composant existant (`GoogleAnalytics.tsx`, souvent sous `src/components/` ou `src/components/shared/`) et le mettre à niveau vers la version du **Step 4** :

1. Lire le `GoogleAnalytics.tsx` actuel.
2. S'il s'agit encore de l'ancienne version (pas de `EXCLUDED_PREFIXES` ni de `usePathname`), **remplacer entièrement** son contenu par le composant du Step 4 (en conservant le chemin d'import de `NEXT_PUBLIC_GA_MEASUREMENT_ID` et l'emplacement du fichier). S'il a déjà `EXCLUDED_PREFIXES`, ne pas réécrire - juste ajuster la liste.
3. Suivre le bloc **"À faire après avoir créé le composant - proposer d'élargir l'exclusion"** du Step 4 pour détecter et (sur validation) ajouter les espaces authentifiés (dashboard, espace membres, compte) à `EXCLUDED_PREFIXES`.
4. Vérifier : `pnpm tsc --noEmit && pnpm lint`.
5. Rappeler à l'utilisateur que l'effet est immédiat côté code, mais que les données déjà collectées dans GA4 ne sont pas rétroactivement nettoyées (seules les nouvelles sessions admin/clients cessent d'être comptées).

**À la fin**, saute directement au **résumé final**.

### Si `analytics_ok = false` (pas encore configuré)

Continuer normalement au Step 1. C'est le flow d'installation initial.

---

## Step 1 - Prérequis : domaine final

**Idéalement, lancer `/add-analytics` APRÈS avoir configuré le domaine final via `/add-domain`.** Sinon le flux web GA4 pointera sur l'URL Vercel, et il faudra la mettre à jour plus tard dans GA4 (possible mais pénible). Avant de demander l'ID, vérifier :
- Si `NEXT_PUBLIC_APP_URL` pointe vers un `.vercel.app` → prévenir l'utilisateur et lui proposer : (a) faire `/add-domain` d'abord (recommandé), (b) continuer quand même avec l'URL Vercel et faire un update du flux web GA4 plus tard.
- Si `NEXT_PUBLIC_APP_URL` pointe vers un domaine custom → continuer.

## Step 2 - Récupérer l'Identifiant de mesure (Measurement ID)

**Règle pédagogique** : le public est souvent novice. Avant de demander quoi que ce soit, explique les deux notions clés que l'utilisateur va rencontrer dans Google Analytics (propriété + identifiant de mesure). Utilise ces définitions telles quelles (en français, avec analogie) :

> Avant de récupérer l'identifiant, deux mots à connaître sur Google Analytics :
>
> - **Une propriété** - c'est la "fiche" d'un site dans Google Analytics. Un site = une propriété. Si tu as plusieurs sites à suivre (un portfolio + une boutique + un blog), tu auras **une propriété par site**, rangées toutes ensemble dans ton compte Google Analytics. Analogie : si ton compte Google Analytics est un classeur, chaque propriété est un dossier qui contient les statistiques d'un site précis.
>
> - **L'identifiant de mesure** (*Measurement ID*, format `G-XXXXXXXXXX`) - c'est le **numéro unique de la propriété**. C'est lui qu'on va coller dans ton code pour que ton site envoie ses données de visite à Google Analytics. Sans cet identifiant, Google Analytics ne sait pas que c'est ton site qui parle. Analogie : c'est comme le code-barres sur la boîte - il permet de relier chaque visite enregistrée à la bonne propriété (le bon site).
>
> Tu n'as qu'à récupérer cet identifiant et me le coller ici. Je me charge de tout le reste.

Puis guide la création, en distinguant clairement les deux cas :

**Adapter le guide à l'URL du site** : remplace `<URL_DU_SITE>` ci-dessous par la valeur de `NEXT_PUBLIC_APP_URL` du projet (par exemple `https://cool-trattoria.vercel.app` ou un domaine custom si déjà configuré). Remplace aussi `<NOM_DU_SITE>` par un nom court adapté au projet courant.

> **Si tu n'as jamais utilisé Google Analytics :**
>
> 1. Va sur https://analytics.google.com/
> 2. Clique **"Commencer les mesures"**
> 3. **Nom du compte** : ton nom ou celui de ton entreprise - c'est le conteneur global, tu pourras y mettre plusieurs propriétés (un site chacune) plus tard. Clique **"Suivant"**.
> 4. **Nom de la propriété** : `<NOM_DU_SITE>` (le nom du site qu'on configure maintenant). Clique **"Suivant"**.
> 5. Les écrans suivants te demandent quelques infos sur le contexte (**pays**, **devise**, **secteur d'activité**, **taille de l'entreprise**, **objectifs commerciaux**). Choisis ce qui correspond le mieux à ton activité, ça n'a aucun impact sur le tracking en lui-même - c'est juste pour aider Google à personnaliser les rapports par défaut. Continue jusqu'au bout en cliquant **"Suivant"** à chaque écran.
> 6. À l'écran **"Commencer à collecter des données"**, choisis la plateforme **Web** (et pas Android ni iOS - c'est bien un site web qu'on suit).
> 7. Dans l'écran qui s'ouvre (**"Configurer le flux de données"**) :
>    - **URL du site web** : `<URL_DU_SITE>`
>    - **Nom du flux** : `<NOM_DU_SITE>` (mets le même nom que la propriété, ça simplifie)
>    - Clique **"Créer et continuer"**
> 8. Une fenêtre s'ouvre avec un bout de code à installer manuellement. **Ferme cette fenêtre** (croix en haut à droite) - pas besoin de copier ce code, je m'occupe moi-même de l'intégration.
> 9. Tu te retrouves alors sur l'écran **"Détails du flux Web"**. C'est là qu'apparaît l'**identifiant de mesure** (format `G-XXXXXXXXXX`, vers le haut à droite de la page). Copie-le et colle-le ici.
>
> **Si tu as déjà un compte Google Analytics** (un autre site est déjà suivi dedans) :
>
> 1. Va sur https://analytics.google.com/
> 2. Menu en bas à gauche → **Administration** (icône engrenage)
> 3. Bouton **"+ Créer"** → choisis **"Propriété"** (tu crées une nouvelle fiche pour ton nouveau site, dans ton compte existant)
> 4. **Nom de la propriété** : `<NOM_DU_SITE>`. Clique **"Suivant"**.
> 5. Comme pour une première création, les écrans suivants te demandent quelques infos contextuelles (**pays**, **devise**, **secteur d'activité**, **objectifs commerciaux**). Choisis ce qui correspond le mieux, continue avec **"Suivant"**.
> 6. À l'écran de configuration du flux, choisis la plateforme **Web**.
> 7. **URL du site web** : `<URL_DU_SITE>` - **Nom du flux** : `<NOM_DU_SITE>` - puis **"Créer et continuer"**.
> 8. Ferme la fenêtre avec le bout de code (pas besoin, je gère).
> 9. Sur l'écran **"Détails du flux Web"**, copie l'**identifiant de mesure** (`G-XXXXXXXXXX`) et colle-le ici.

**Do not proceed until the user provides the ID.**

## Step 3 - Push env var

Invoke `_push-env-vars` with:
- `NEXT_PUBLIC_GA_MEASUREMENT_ID=G-XXXXXXXXXX`

The helper writes to `.env` local AND pushes to Vercel (all 3 environments).

## Step 4 - Create GoogleAnalytics component

Create a `GoogleAnalytics` component (location depends on project structure - e.g. `src/components/GoogleAnalytics.tsx` or `src/components/shared/GoogleAnalytics.tsx`):

```typescript
"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

/**
 * Préfixes de routes exclus de Google Analytics.
 * Aucune page dont le chemin commence par l'un de ces préfixes n'est suivie
 * (ni au chargement direct, ni en navigation interne). Par défaut : l'admin.
 *
 * Ajoute ici tes routes authentifiées si tu veux les sortir des stats
 * d'acquisition (les sessions admin/clients ne sont pas du trafic de
 * découverte), par exemple : "/dashboard", "/espace-membres", "/compte".
 */
const EXCLUDED_PREFIXES = ["/admin"];

function isExcludedPath(pathname: string | null) {
  if (!pathname) return false;
  return EXCLUDED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/**
 * Envoie un `page_view` à chaque navigation interne (SPA), en sautant
 * la première (déjà émise par le script inline) et les routes exclues.
 * Couplé à `send_page_view: false` dans la config, c'est ce qui empêche
 * la mesure d'audience renforcée de GA4 de compter les routes /admin
 * atteintes par navigation interne.
 */
function PageViewTracker() {
  const pathname = usePathname();
  const firstRun = useRef(true);

  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return; // page_view initial déjà envoyé par le script inline
    }
    if (isExcludedPath(pathname)) return;
    window.gtag?.("event", "page_view", {
      page_path: pathname,
      page_location: window.location.href,
      page_title: document.title,
    });
  }, [pathname]);

  return null;
}

export function GoogleAnalytics() {
  const [consent, setConsent] = useState(false);
  const pathname = usePathname();
  const gaId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;

  useEffect(() => {
    setConsent(localStorage.getItem("cookie-consent") === "accepted");

    const handler = () =>
      setConsent(localStorage.getItem("cookie-consent") === "accepted");
    window.addEventListener("cookie-consent-change", handler);
    return () => window.removeEventListener("cookie-consent-change", handler);
  }, []);

  // Pas de consentement, pas d'ID, ou route exclue (admin/espace authentifié) :
  // on ne charge même pas gtag.js → aucune session_start ni cookie GA déposés,
  // donc aucune pollution des stats d'acquisition par les sessions admin/clients.
  if (!consent || !gaId || isExcludedPath(pathname)) return null;

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`}
        strategy="afterInteractive"
      />
      <Script id="google-analytics" strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          gtag('js', new Date());
          gtag('config', '${gaId}', { send_page_view: false });
          gtag('event', 'page_view');
        `}
      </Script>
      <PageViewTracker />
    </>
  );
}
```

**Important:** This component listens for `cookie-consent-change` events, so GA loads instantly when the user accepts - no page reload needed.

**Exclusion des routes d'administration / authentifiées.** Le composant ne déclenche GA4 sur **aucune** route listée dans `EXCLUDED_PREFIXES` (défaut : `["/admin"]`) :

- **Chargement direct d'une route exclue** (l'admin ouvre `/admin`, rafraîchit, etc.) : `isExcludedPath(pathname)` est vrai → le composant renvoie `null` → `gtag.js` n'est jamais chargé → ni `session_start`, ni cookie `_ga`, ni pollution des stats d'acquisition.
- **Navigation interne vers une route exclue** (un visiteur passe d'une page publique à `/admin`) : la config tourne avec `send_page_view: false` (la mesure d'audience renforcée n'auto-émet plus de `page_view` sur les changements d'historique), et `PageViewTracker` saute les chemins exclus → la page `/admin` n'est jamais comptée.
- Le `page_view` initial est émis par le script inline (fiable, pas de course avec `gtag.js`) ; `PageViewTracker` ne gère que les navigations suivantes.

**À faire après avoir créé le composant - proposer d'élargir l'exclusion.** Repère les zones authentifiées du projet et propose à l'utilisateur de les ajouter à `EXCLUDED_PREFIXES` :

1. Détecte les segments de routes candidats (en bash, adapter `<web-root>`) :
   ```bash
   ls -d <web-root>/src/app/admin <web-root>/src/app/\(admin\) \
         <web-root>/src/app/dashboard <web-root>/src/app/espace-membres \
         <web-root>/src/app/compte <web-root>/src/app/account 2>/dev/null
   ```
   (et les variantes sous `<web-root>/src/app/[locale]/…` si le projet est en i18n).
2. Pour chaque zone authentifiée trouvée (dashboard, espace membres, compte…), propose en langage naturel de l'ajouter à `EXCLUDED_PREFIXES` afin que les sessions clients connectés ne polluent pas non plus les stats d'acquisition. N'ajoute que les préfixes que l'utilisateur valide.
   - ⚠️ Avec des routes i18n préfixées par la locale (`/fr/compte`, `/en/account`), un préfixe nu comme `/compte` ne matchera pas. Dans ce cas, ajoute le segment sans la locale via une comparaison plus souple, ou liste explicitement les préfixes localisés.

**Option avancée - exclure toute session authentifiée (pas seulement par URL).** Si le projet veut exclure *n'importe quelle* page dès que l'utilisateur est connecté (et pas seulement des préfixes d'URL fixes), et qu'il utilise NextAuth avec un `SessionProvider` monté à la racine, on peut ajouter une garde de session dans le composant :

```typescript
import { useSession } from "next-auth/react";
// …
const { status } = useSession();
// dans le rendu, en plus des autres gardes :
if (status === "authenticated") return null;
```

Ne propose cette option que si un `SessionProvider` enveloppe déjà l'app (sinon `useSession` plante). Par défaut, l'exclusion par préfixe d'URL suffit et reste plus simple.

## Step 5 - Create CookieConsent banner

Create a `CookieConsent` component alongside the GoogleAnalytics component, at `src/components/CookieConsent.tsx`.

**Pattern used: shared i18n-aware templates** (à privilégier sur du code inline). Hypervibe ship deux variantes prêtes à l'emploi sous `templates/cookie-banner/` :

- `plain.tsx` : version mono-langue (texte FR en dur)
- `i18n.tsx` : version multilingue (utilise `useTranslations("cookies")` + `Link` de `~/i18n/routing`)

Et deux fichiers de messages : `messages-fr.json`, `messages-en.json` (clé `cookies.*`).

### Procédure

1. **Détecte l'état i18n du projet** : exécute en bash
   ```bash
   if [ -f "<web-root>/src/i18n/routing.ts" ]; then echo i18n; else echo plain; fi
   ```

2. **Copie le bon template** :
   - **plain** : copie `${CLAUDE_SKILL_DIR}/../../templates/cookie-banner/plain.tsx` vers `<web-root>/src/components/CookieConsent.tsx`
   - **i18n** : copie `${CLAUDE_SKILL_DIR}/../../templates/cookie-banner/i18n.tsx` vers `<web-root>/src/components/CookieConsent.tsx`, puis lance :
     ```bash
     node "${CLAUDE_SKILL_DIR}/../../scripts/_i18n-merge-messages.mjs" --web-dir <web-root> --feature cookie-banner
     ```
     pour fusionner les clés `cookies.*` dans tous les `messages/<locale>.json` du projet (avec fallback EN pour les locales qu'on ne ship pas).

3. **Ajuste les couleurs** : les deux templates ont un fond `bg-black/90` et un bouton "Accepter" `bg-white text-black`. Remplace par les couleurs du projet :
   - Cherche dans `globals.css` ou le `CLAUDE.md` du projet l'accent color principal
   - Remplace `bg-white` (sur le bouton accepter) par la classe d'accent. Texte dark sur accent clair, blanc sur accent foncé.

**Important** : ne **JAMAIS** mentionner un outil spécifique dans le message (pas de "Google Analytics", "Meta Pixel", etc.) - le wording générique doit rester valide même si l'utilisateur ajoute d'autres outils de tracking plus tard. C'est déjà le cas par défaut dans les templates ("mesure d'audience").

### Détail du composant (pour référence - ne pas recoder à la main, copie le template)

**Design rules** :
- Small popup in the **bottom-left corner** (not a full-width bar)
- Max width `max-w-sm`, rounded `rounded-xl`, with backdrop blur
- Text in `text-xs`, discreet and light
- Link to privacy policy page using `Link` (next/link en mono-langue, next-intl `~/i18n/routing` en multilingue)
- Two buttons: refuse (outline/ghost) and accept (filled with project accent color)
- Both buttons must have `cursor-pointer` class
- Background: semi-transparent dark matching the site's dark color

**Pourquoi `dispatch` aussi sur `refuse()`** : si une session précédente a accepté et chargé GA, puis l'utilisateur refuse, l'événement dispatché permet à `GoogleAnalytics` (ou tout futur tracker) de réagir (arrêter d'envoyer des events, nettoyer le dataLayer). Refuser sans dispatch laisserait le tracker précédemment chargé en mode zombie jusqu'au prochain reload.

**Helper `openCookiePreferences()`** : exposé pour le footer / la page settings, permet de ré-ouvrir la bannière. La CNIL exige que retirer son consentement soit aussi facile que de le donner, donc un lien "Gérer les cookies" dans le footer est le minimum.

**Adapter le lien vers la PdC** : par défaut le template pointe vers `/politique-de-confidentialite` (le chemin créé par `/bootstrap`). En mode i18n, le `Link` de `~/i18n/routing` préfixe automatiquement la locale. Si le projet utilise un autre chemin (ex: `/privacy`), ajuste le `href`.

## Step 6 - Add to root layout

Add both components to the root layout, before `</body>`:

```typescript
import { GoogleAnalytics } from "~/components/GoogleAnalytics";
import { CookieConsent } from "~/components/CookieConsent";

// Before </body>:
<GoogleAnalytics />
<CookieConsent />
```

## Step 6.5 - Add "Manage cookies" link to the footer (RGPD requirement)

**This is legally required.** The CNIL mandates that the user must be able to withdraw consent at any time, with the same level of effort as giving it. A discreet link in the footer fulfills this obligation.

Locate the project's footer component (typically `src/components/layout/footer.tsx`, `src/components/Footer.tsx`, or similar). Add a button alongside the other legal links (e.g. next to "Mentions légales", "Politique de confidentialité"):

```tsx
import { openCookiePreferences } from "~/components/shared/CookieConsent";
// (or wherever CookieConsent lives in this project)

// In the footer legal links row:
<button
  type="button"
  onClick={openCookiePreferences}
  className="cursor-pointer text-xs text-muted-foreground transition-colors hover:text-primary"
>
  {/* If the project has i18n: */}
  {t("manageCookies")}
  {/* Else: */}
  Gérer mes cookies
</button>
```

**If the project has i18n** : add the translation key to all message files:
- FR: `"manageCookies": "Gérer mes cookies"`
- EN: `"manageCookies": "Manage cookies"`
- JA: `"manageCookies": "Cookieを管理"`
- ES: `"manageCookies": "Gestionar cookies"`
- DE: `"manageCookies": "Cookies verwalten"`

Place it in the same namespace as the other footer legal links (typically `footer.manageCookies`).

**Note** : if the project has no footer yet (rare), skip this step but inform the user - they'll need to add the link manually when they build their footer.

## Step 7 - Update legal pages (RGPD)

**This is mandatory for RGPD compliance.**

Ajoute Google Analytics au registre des sous-traitants RGPD du projet :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/update-privacy-policy.mjs" --add google-analytics
```

Le helper est idempotent. La clé `google-analytics` marque automatiquement le sous-traitant comme nécessitant un consentement (`requiresConsent: true`). Si la page `politique-de-confidentialite/page.tsx` existe (créée par `/bootstrap`), elle se met à jour automatiquement à partir du registre.

**Si le projet a une politique de confidentialité écrite à la main** (pas générée par bootstrap), ouvre-la et :
- Remplace toute mention "aucun cookie" / "no cookies" par la nouvelle réalité
- Mentionne que le site utilise des cookies de mesure d'audience (Google Analytics) déposés uniquement après consentement explicite
- Mentionne que l'utilisateur peut retirer son consentement à tout moment en effaçant les cookies du navigateur
- Ajoute Google à la liste des sous-traitants si pas déjà présent

If the site has i18n, update ALL language files.

## Step 8 - Update CLAUDE.md

Invoke `_update-claude-md` with:
- `stack`: `- **Analytics**: Google Analytics (GA4) with RGPD cookie consent`
- `env-vars`: `- \`NEXT_PUBLIC_GA_MEASUREMENT_ID\` - GA4 Measurement ID`
- `conventions`:
  - `- Tracking avec consentement : pour ajouter un outil qui drope des cookies (Meta Pixel, Hotjar, LinkedIn Insight Tag, etc.), réutiliser le pattern de \`GoogleAnalytics.tsx\` - lire \`localStorage.cookie-consent === "accepted"\` + écouter l'event \`cookie-consent-change\` pour charger le script conditionnellement. **Ne PAS modifier le wording de la bannière** pour mentionner le nouvel outil : le texte "mesure d'audience" couvre n'importe quel tracker par défaut.`
  - `- Exclusion analytics : \`GoogleAnalytics.tsx\` ne déclenche GA4 sur aucune route listée dans \`EXCLUDED_PREFIXES\` (défaut \`["/admin"]\`) - gtag.js n'est pas chargé sur ces routes (pas de pollution des stats d'acquisition par les sessions admin/clients) et les navigations internes vers ces routes ne sont pas comptées (\`send_page_view: false\` + \`PageViewTracker\`). Pour exclure aussi un espace authentifié, ajouter son préfixe d'URL à \`EXCLUDED_PREFIXES\`.`

## Step 9 - Proposition : rapport régulier par email (optionnel)

Une fois l'analytics configuré et CLAUDE.md mis à jour, propose à l'utilisateur d'activer les **rapports planifiés par email** de GA4. C'est utile pour garder un œil sur son trafic sans devoir ouvrir Google Analytics chaque semaine.

⚠️ **Important technique** : cette feature est **100 % UI** dans Google Analytics. Aucune API Google ne permet de la configurer programmatiquement. Ta valeur ajoutée ici, c'est la guidance click-by-click - ne prétends JAMAIS avoir activé la planification toi-même.

### 9.a - Question d'introduction

> Tu veux recevoir un **rapport régulier par email** avec tes statistiques (nombre de visiteurs, pages les plus vues, d'où viennent les visiteurs, etc.) - sans avoir à ouvrir Google Analytics ?
>
> Google Analytics propose cette fonctionnalité nativement, ça prend 2 minutes à activer dans leur interface. Je te guide étape par étape si tu veux.

Utilise `AskUserQuestion` avec deux options :
- **Oui, guide-moi** → continue au 9.b
- **Pas maintenant** (je le ferai plus tard ou pas du tout) → skip au Step 10, et mentionne dans le summary que l'user peut activer ça plus tard via la doc GA4.

### 9.b - Guidage pas-à-pas

Affiche cette procédure telle quelle (le public est souvent novice, chaque étape compte) :

> **Configurer un rapport planifié par email dans Google Analytics :**
>
> 1. Va sur https://analytics.google.com/ et sélectionne ta propriété **via la liste déroulante en haut de la page** (si tu en as plusieurs, c'est celle qu'on vient de configurer).
> 2. Dans le menu de gauche, clique **Rapports**.
> 3. Choisis le rapport que tu veux recevoir. Pour démarrer, je te recommande **"Pages et écrans"** (section *Engagement*) : il te donne le classement de tes pages les plus consultées - c'est la métrique la plus utile au quotidien.
> 4. En haut à droite du rapport, clique l'icône **Partager** (trois petits points reliés entre eux par des traits, comme un mini graphe).
> 5. Choisis **"Programmer un e-mail"**.
> 6. Configure :
>    - **Destinataires** : ton email (ajoute d'autres personnes si tu veux - associés, collaborateurs…)
>    - **Fréquence** : **hebdomadaire** (tous les lundis par exemple) pour un suivi serré, ou **mensuelle** si tu démarres et que le trafic est encore léger
>    - **Format** : **PDF** (lisible direct dans ton mail) ou **CSV** (si tu veux réutiliser les données dans un tableur)
>    - **Objet et message** : personnalise-les, ou laisse les valeurs par défaut
> 7. Clique **Enregistrer**.
>
> Tu peux répéter pour d'autres rapports utiles :
> - **Acquisition > Vue d'ensemble** : d'où viennent tes visiteurs (Google, réseaux sociaux, accès direct…)
> - **Engagement > Événements** : les interactions sur ton site (clics, soumissions de formulaire si tu as configuré des événements custom)
> - **Données démographiques > Vue d'ensemble** : pays, langues, appareils utilisés
>
> Les rapports planifiés sont modifiables ou supprimables depuis **Admin > Rapports programmés** (en bas du menu de gauche).

### 9.c - Attendre la confirmation

> Dis-moi quand c'est fait - ou si tu préfères t'en occuper plus tard, pas de souci, on peut continuer.

Si l'user dit "c'est fait" → ajouter au summary la ligne "📬 Rapport GA4 planifié par email activé" + continue au Step 10.
Si l'user dit "plus tard" → mentionne dans le summary que la guidance est disponible en relançant `/add-analytics` (mode re-configuration).

---

## Step 10 - Summary

Tell the user:
- Google Analytics est installé avec consentement RGPD
- Le tracking ne se déclenche qu'après acceptation des cookies
- Les routes d'administration (`/admin`) sont exclues du tracking : aucune session admin n'est comptée comme du trafic de découverte. Si des espaces authentifiés (dashboard, espace membres, compte) ont été ajoutés à l'exclusion, les rappeler ici. Préciser que la liste se règle dans `EXCLUDED_PREFIXES` en haut de `GoogleAnalytics.tsx`.
- Bannière cookie discrète en bas à gauche avec la couleur d'accent du projet
- Pages légales mises à jour
- Données visibles sur https://analytics.google.com/
- Pour tracker des événements personnalisés : `window.gtag?.("event", "event_name", { param: "value" })`
- Si des rapports planifiés par email ont été configurés au Step 9 : rappeler que l'user peut gérer ses rapports dans GA4 → Admin → Rapports programmés
