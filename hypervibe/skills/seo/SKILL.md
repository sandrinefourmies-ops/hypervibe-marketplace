<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: seo
description: Audit and optimize SEO for a Next.js project. Checks metadata, sitemap, robots.txt, Open Graph, structured data, performance, and accessibility. Use when the user wants to improve their site's search engine visibility.
---

# SEO - Audit et optimisation

Tu audites le référencement du projet et proposes des améliorations concrètes. Tu parles en français et tu expliques pourquoi chaque optimisation est importante.

---

## Règle pédagogique (importante)

Le rapport doit être **lisible par quelqu'un qui n'est pas développeur ni expert SEO**. L'utilisateur est souvent quelqu'un qui vient de mettre son site en ligne et qui veut juste être trouvé sur Google - pas un consultant en référencement.

**Règles concrètes :**

- Quand tu utilises un terme technique, explique-le immédiatement entre parenthèses la première fois qu'il apparaît. Exemples :
  - *"Meta description (le petit texte qui apparaît sous le titre de ton site dans les résultats Google)"*
  - *"Open Graph (les données qui sont utilisées quand ton lien est partagé sur Facebook, LinkedIn, WhatsApp - pour afficher une jolie carte avec image et description)"*
  - *"Données structurées / Schema.org (un format que Google comprend pour savoir que tel bloc est un produit, tel autre un avis client, etc. - ce qui lui permet d'afficher des étoiles, des prix, des dates directement dans les résultats)"*
  - *"Core Web Vitals (des mesures chiffrées par Google pour savoir si ton site est rapide et agréable à utiliser - il en tient compte dans le classement)"*
  - *"Sitemap (une liste de toutes les pages de ton site, fournie à Google pour qu'il les trouve plus vite)"*
  - *"robots.txt (un petit fichier à la racine du site qui dit aux moteurs de recherche quelles pages ils ont le droit de visiter)"*
  - *"Canonical URL (une balise qui dit 'la vraie adresse de cette page, c'est celle-ci' - utile quand le même contenu est accessible via plusieurs URLs)"*
  - *"Balises alt sur les images (le texte qui décrit une image - lu par Google pour comprendre de quoi elle parle, et par les lecteurs d'écran pour les personnes malvoyantes)"*
- Quand tu peux, préfère une formulation courante et mets le terme technique en parenthèses. Exemple : *"Le titre que Google affichera dans ses résultats (la balise `<title>`) est trop court"* plutôt que *"Title tag under-optimized"*.
- Utilise des analogies du quotidien pour les concepts abstraits : un sitemap = "le plan d'accès que tu donnes à Google", un robots.txt = "les consignes à l'entrée pour dire où les visiteurs peuvent aller", un title = "l'enseigne de ta boutique vue depuis la rue", une meta description = "la vitrine qui donne envie (ou non) d'entrer".
- **Explique l'impact concret** de chaque problème SEO, pas juste son nom technique. Exemples :
  - Mauvais : *"Missing h1 on /contact"*
  - Bon : *"Sur ta page Contact, il manque le grand titre principal (la balise `<h1>`). Conséquence : Google ne comprend pas clairement de quoi parle cette page, et elle a moins de chances d'apparaître quand quelqu'un cherche 'contact \[ton entreprise\]'."*
- Pour les corrections proposées, explique **pourquoi** on le fait, pas juste le diff de code.
- Quand tu donnes un score ou un classement, précise son échelle et ce que signifie "bon" vs "à améliorer" - un score brut sans repère n'aide personne.
- Ne sois jamais condescendant. L'utilisateur est intelligent, il ne connaît juste pas ce domaine.

Cette règle s'applique au rapport (étape 2) et aux propositions d'optimisation. Dans ton scan interne (étape 1), tu peux rester bref et technique.

---

## Communication de progression

Au démarrage de cette skill, **affiche une checklist** de ce que tu vas faire. Parcours tes sections `## Step N` / `## Étape N` internes et convertis chacune en un item de checklist en langage naturel pour l'utilisateur (pas "Step 1", "Étape 2" - des descriptions parlantes).

Format :

> Voici ce que je vais faire :
> - ⬜ [description courte de l'action 1]
> - ⬜ [description courte de l'action 2]
> - ⬜ [description courte de l'action 3]
> - …

Puis, pendant l'exécution :

1. **Avant chaque action**, annonce-la : `↳ [action en cours]…`
2. **Après chaque action terminée**, passe la case correspondante de `⬜` à `✅`. Tu peux ré-afficher la checklist mise à jour après chaque tick, ou simplement afficher `✅ [action]` en ligne - choisis ce qui est le plus lisible dans le contexte.

**À la fin**, toutes les cases doivent être `✅` et la skill se termine par un message de clôture clair (fin réussie, ou erreur explicite avec ce qui reste à faire).

⚠️ **N'utilise JAMAIS les numéros "Step 1", "Étape 1", etc. de ce fichier SKILL.md dans tes messages à l'utilisateur** - ces numéros sont une structure interne pour organiser ton travail, pas pour l'utilisateur. Traduis-les en descriptions naturelles dans la checklist.

---


## Étape 1 - Audit

Analyser le projet et vérifier chaque point ci-dessous. Pour chaque point, indiquer ✅ (OK), ⚠️ (à améliorer), ou ❌ (manquant).

### Métadonnées de base

- **Title** : chaque page a-t-elle un `<title>` unique et descriptif (50-60 caractères) ?
- **Description** : chaque page a-t-elle une `meta description` unique (150-160 caractères) ?
- **Viewport** : la balise `<meta name="viewport">` est-elle présente ?
- **Langue** : l'attribut `lang` est-il défini sur `<html>` ?
- **Favicon** : un favicon est-il configuré ?

Vérifier dans le layout principal et dans chaque page qui exporte un `metadata` ou `generateMetadata`.

### Open Graph et réseaux sociaux

- **og:title**, **og:description**, **og:image** : définis pour les pages principales ?
- **og:type** : défini (website, article, etc.) ?
- **twitter:card** : défini (summary_large_image recommandé) ?
- **Image OG** : une image existe-t-elle dans `/public` (1200x630px recommandé) ?

### Structure HTML

- **Un seul `<h1>` par page** ?
- **Hiérarchie des headings** : h1 → h2 → h3 sans sauter de niveau ?
- **Balises sémantiques** : utilisation de `<main>`, `<nav>`, `<section>`, `<article>`, `<footer>` ?
- **Attributs `alt` sur les images** ?
- **Liens internes** : les pages sont-elles liées entre elles ?

### Fichiers techniques

- **robots.txt** : existe-t-il à la racine ? Autorise-t-il le crawl ?
- **sitemap.xml** : existe-t-il ? Est-il référencé dans robots.txt ?
- **Canonical URLs** : les pages ont-elles des URLs canoniques ?

### URLs et slugs

Scanner l'arborescence des routes (`src/app/**/page.tsx` ou `apps/web/src/app/**/page.tsx`) et auditer chaque slug.

Pour chaque route, vérifier :

- **Format kebab-case ASCII** : le slug est-il en kebab-case (`mon-article`) ? Flag si `camelCase` (`monArticle`), `snake_case` (`mon_article`), `CamelCase`, ou contient des majuscules / caractères spéciaux / accents non ASCII
- **Longueur** : le slug fait-il 3-5 mots max ? Flag si > 7 mots ou > 60 chars
- **IDs numériques dans l'URL** : détecter les routes dynamiques `[id]` où un `[slug]` serait préférable. Regarder aussi les routes type `/blog/123-mon-titre` (id + slug)
- **Mots vides** : détecter les slugs qui contiennent des stopwords FR inutiles ("de", "le", "la", "pour", "avec", "des", "un", "une") en début ou qui n'apportent rien
- **Préfixe `[slug]` vs `[id]`** : pour les routes dynamiques, si un `[id]` est utilisé, recommander `[slug]` (avec explication : Google préfère les URLs qui contiennent un mot-clé du contenu, pas un identifiant opaque)
- **Routes cohérentes avec le contenu** : le slug reflète-t-il le mot-clé principal de la page ? (ex: page sur "IA en entreprise" avec slug `/services-pro` = mauvais ; `/ia-entreprise` = bon)

Présenter en tableau :

> | Route | Slug actuel | Problème | Slug proposé |
> |---|---|---|---|
> | `/blog/[id]/page.tsx` | `[id]` | ID numérique dans l'URL (`/blog/123`) | `[slug]` (`/blog/mon-titre`) |
> | `/aProposDeNous/page.tsx` | `aProposDeNous` | camelCase | `/a-propos` |
> | `/services_premium/page.tsx` | `services_premium` | snake_case | `/services-premium` |

### Accessibilité (quick-wins statiques)

L'accessibilité influence le classement Google (Core Web Vitals + signals qualité). Auditer les points suivants par grep statique - pas besoin de navigateur :

- **`<img>` sans `alt`** : grep `<img[^>]*(?<!alt=["'][^"']+["'])`. Chaque `<img>` DOIT avoir un `alt` descriptif (ou `alt=""` explicite pour les images décoratives)
- **`<Image>` sans `alt`** : idem pour le composant `next/image`
- **Boutons icône-seule** : détecter les `<Button>` dont le contenu est uniquement un composant icône (ex: `<Trash2 />`, `<X />`) sans texte ni `aria-label`. Ces boutons sont invisibles pour les lecteurs d'écran
- **Liens avec texte générique** : détecter `<a>`, `<Link>`, `<LinkButton>` dont le texte est "cliquez ici", "en savoir plus", "ici", "lire la suite", "voir plus", "click here", "read more". Mauvais pour SEO (Google utilise le texte de l'ancre comme signal) ET pour l'accessibilité. Proposer des reformulations descriptives
- **`:focus-visible` dans globals.css** : grep `:focus-visible` dans `src/app/globals.css`. Si absent, la navigation clavier n'a pas de feedback visuel → flag. Proposer un snippet par défaut
- **Skip-to-content link** : grep `#main` ou `skip.*content` dans le layout principal. Pattern standard : `<a href="#main" className="sr-only focus:not-sr-only">Aller au contenu</a>` en début de `<body>`. Si absent, flag comme amélioration
- **Labels de formulaires** : chaque `<Input>` dans un form doit avoir un `<Label htmlFor=>` associé (pas juste un `placeholder` - il disparaît dès qu'on tape et n'est pas lu par les lecteurs d'écran). Grep les `<Input>` / `<Textarea>` / `<Select>` sans `<Label>` associé
- **ARIA landmarks** : grep `<main>`, `<nav>`, `<header>`, `<footer>` dans le layout. Flag si absents (surtout `<main>` qui est le landmark principal pour les screen readers)
- **Contraste suspect** : détecter les paires Tailwind qui sont quasi-certaines d'échouer WCAG AA (ratio < 4.5:1). Exemples à flagger : `text-gray-400 bg-white`, `text-gray-300`, `text-yellow-300 bg-white`, `text-blue-300 bg-white`. Ne pas calculer le ratio réel (pas possible sans rendu) - juste détecter les combinaisons connues pour échouer

### Performance (impact SEO)

- **Next.js Image component** : les images utilisent-elles `<Image>` de next/image (lazy loading, optimisation automatique) ?
- **Fonts** : chargées via `next/font` (pas de flash de texte) ?
- **Bundle size** : pas de dépendances lourdes inutiles ?

### Données structurées (JSON-LD)

- **WebSite** : un schema `WebSite` est-il présent dans le layout ?
- **Person ou Organization** : le site déclare-t-il son propriétaire/auteur avec `sameAs` (réseaux sociaux) ?
- **Enrichissement** : des schemas supplémentaires sont-ils pertinents (Event, Product, BreadcrumbList, Article) ?

### Si i18n est configuré

- **hreflang** : les balises `<link rel="alternate" hreflang="...">` sont-elles présentes (via `metadata.alternates.languages`) ?
- **URLs localisées** : le sitemap inclut-il toutes les versions linguistiques avec `alternates` ?

---

## Étape 1b - Audit contenu et mots-clés

Cette étape analyse la **qualité du contenu** pour le référencement : positionnement, mots-clés, textes des balises, et cohérence globale.

### 1b.1 - Inférer le positionnement

Lire en profondeur le contenu du site pour comprendre le projet :
- Lire le `CLAUDE.md`, le cahier des charges (`*.md` à la racine), et le contenu textuel de chaque page (h1, h2, paragraphes, CTA)
- Lire les fichiers de traduction (`messages/*.json`) si i18n est configuré
- En déduire : **ce que le site propose**, **à qui**, et **quel est l'objectif business** (vendre, générer des leads, informer, etc.)

Présenter l'inférence au début du rapport :

> **Positionnement détecté :**
> - **Offre** : [ce que le site propose]
> - **Cible** : [à qui]
> - **Objectif** : [conversion, notoriété, leads, etc.]
> - **Univers sémantique** : [les 3-5 thèmes principaux du site]

### 1b.2 - Mots-clés recommandés

À partir du positionnement inféré :

1. **Proposer 10-15 mots-clés principaux** que le site devrait cibler, classés par priorité :
   - 3-5 mots-clés principaux (courte traîne, forte concurrence, fort volume)
   - 5-10 mots-clés longue traîne (plus spécifiques, moins concurrentiels, forte intention)

2. **Utiliser Google Suggest** pour valider et enrichir : pour chaque mot-clé principal, faire un WebFetch sur `https://suggestqueries.google.com/complete/search?client=firefox&hl=fr&q=MOT_CLE` pour récupérer les suggestions de recherche réelles. Ajouter les suggestions pertinentes à la liste.

3. **Vérifier la présence des mots-clés** dans le site actuel :
   - Le mot-clé principal est-il dans le `<title>` de la page d'accueil ?
   - Est-il dans le `h1` ?
   - Est-il dans la `meta description` ?
   - Apparaît-il dans le premier paragraphe du contenu ?
   - Les mots-clés secondaires sont-ils couverts par les autres pages (1 mot-clé principal par page) ?

Présenter sous forme de tableau :

> | Mot-clé | Volume estimé | Présent dans title | Présent dans h1 | Présent dans description | Page ciblée |
> |---------|--------------|-------------------|----------------|------------------------|-------------|
> | mot-clé 1 | élevé | ✅ | ✅ | ❌ | / |
> | mot-clé 2 | moyen | ❌ | ❌ | ❌ | aucune |

### 1b.3 - Analyse des titles

Pour chaque page, évaluer le `<title>` :

- **Longueur** : 50-60 caractères (au-delà, Google tronque)
- **Mot-clé principal** : est-il présent, idéalement au début ?
- **Accroche** : le title donne-t-il envie de cliquer ? (pas juste descriptif, mais engageant)
- **Unicité** : chaque page a-t-elle un title différent ?
- **Marque** : le nom du site/auteur est-il inclus (souvent en fin : "| NomDuSite") ?

Pour chaque title à améliorer, proposer une **réécriture** :

> **Page /conferences** :
> - Actuel : "Conférences" (11 chars - trop court, pas de mot-clé, pas d'accroche)
> - Proposé : "Conférences IA en entreprise | [Votre nom / marque]" (mot-clé + auteur + contexte)

### 1b.4 - Analyse des meta descriptions

Pour chaque page, évaluer la `meta description` :

- **Longueur** : 150-160 caractères (au-delà, Google tronque)
- **Mot-clé principal** : est-il présent naturellement ?
- **Call-to-action** : la description incite-t-elle à cliquer ? (verbes d'action : "Découvrez", "Apprenez", "Réservez")
- **Valeur ajoutée** : explique-t-elle ce que l'utilisateur va trouver sur la page ?
- **Unicité** : chaque page a-t-elle une description différente ?

Pour chaque description à améliorer, proposer une **réécriture**.

### 1b.5 - Cohérence contenu / SEO

Vérifier la cohérence entre le contenu de chaque page et ses métadonnées :

- Le `h1` reflète-t-il le `title` et la `description` ?
- Le contenu de la page couvre-t-il le mot-clé ciblé en profondeur ?
- Y a-t-il des pages qui ciblent le même mot-clé (cannibalisation) ?
- Chaque page importante a-t-elle au moins 300 mots de contenu ?
- Les liens internes relient-ils les pages entre elles de manière logique ?

### 1b.6 - Lisibilité (Flesch-Kincaid adapté FR)

Mesurer la **facilité de lecture** du contenu textuel de chaque page. Google préfère un contenu accessible (engagement meilleur, temps de lecture plus long).

Pour chaque page importante, extraire le texte visible (h1, h2, h3, paragraphes, listes - ignorer le code, les labels de bouton, les navs) et calculer le score Flesch adapté au français :

```
Score FR = 207 - 1.015 × (mots / phrases) - 73.6 × (syllabes / mots)
```

Implémentation simple en node inline :

```bash
node -e "
const fs = require('fs');
const text = fs.readFileSync(process.argv[1], 'utf8')
  .replace(/<[^>]+>/g, ' ')           // strip HTML/JSX tags
  .replace(/\{[^}]+\}/g, ' ')         // strip JSX expressions
  .replace(/\s+/g, ' ').trim();
const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0).length;
const words = text.split(/\s+/).filter(w => w.length > 0);
const wordCount = words.length;
const syllables = words.reduce((acc, w) => acc + Math.max(1, (w.match(/[aeiouyéèêëàâôöûüîï]+/gi) || []).length), 0);
const score = 207 - 1.015 * (wordCount / Math.max(1, sentences)) - 73.6 * (syllables / Math.max(1, wordCount));
console.log('Flesch FR:', score.toFixed(1), '| Words:', wordCount, '| Sentences:', sentences);
" <chemin-vers-fichier>
```

**Échelle (FR)** :
- **> 70** = facile à lire (grand public, blog, ecommerce) - recommandé pour la plupart des sites
- **50-70** = standard (articles journalistiques, pages services) - OK
- **30-50** = technique/pro (doc technique, étude de cas)
- **< 30** = académique - fait fuir 95% des lecteurs, mauvais pour SEO sauf cible très spécifique

**Dans le rapport**, flagger les pages dont le score ne correspond pas à la cible détectée au Step 1b.1 :
> *"Ta page `/services` cible 'TPE et PME' mais son score de lisibilité est de 28 (très technique). Phrases trop longues (22 mots en moyenne). Je te recommande de couper en phrases plus courtes et d'enlever le jargon."*

### 1b.7 - Co-occurrences sémantiques (topical depth)

Pour chaque page importante, vérifier que le contenu couvre le **champ sémantique** autour du mot-clé cible - pas juste le mot-clé lui-même. Google attend de voir des termes liés pour considérer qu'un sujet est traité en profondeur (concept "LSI keywords" / latent semantic indexing).

Méthode :

1. **Générer la liste des termes attendus** pour chaque mot-clé cible. Deux approches :
   - **Via Google Suggest** : WebFetch `https://suggestqueries.google.com/complete/search?client=firefox&hl=fr&q=<mot-clé>` → extraire les 10 suggestions (ce sont les requêtes associées les plus fréquentes)
   - **Via "People Also Ask" / recherches associées** : WebFetch la page Google search pour le mot-clé (avec user-agent), extraire les "Autres questions posées" et les "Recherches associées"
2. **Grep chaque terme** dans le contenu textuel de la page cible
3. **Score de couverture** : nombre de termes trouvés / nombre total attendu

Présenter :

> **Page /services cible "IA en entreprise"** :
> - Termes sémantiques attendus (Google Suggest) : transformation digitale, automatisation, ROI, cas d'usage, productivité, formation, adoption, bénéfices, implémentation, gouvernance
> - Trouvés dans ton contenu : 3/10 (automatisation, productivité, formation)
> - Manquants : transformation digitale, ROI, cas d'usage, adoption, bénéfices, implémentation, gouvernance
> - **Action suggérée** : enrichir ta page avec 2-3 paragraphes couvrant les termes manquants les plus pertinents (transformation digitale, ROI, cas d'usage) pour montrer à Google que tu traites le sujet en profondeur.

### 1b.8 - Fraîcheur du contenu (freshness)

Google préfère les contenus récents (surtout pour les sujets YMYL : Your Money Your Life - santé, finance, actualité - et pour les requêtes "sensibles au temps"). Vérifier les signaux de fraîcheur :

- **`<time datetime="...">`** sur les pages de type article/blog : présent ?
- **Date affichée dans le HTML** : grep "publié le", "mis à jour le", "modifié le", `<time>` dans les templates d'articles. Flag si un article n'a pas de date visible
- **JSON-LD schema Article** : si des schemas `Article` existent, vérifient-ils `datePublished` ET `dateModified` ?
- **Sitemap `lastmod`** : le `sitemap.ts` génère-t-il un `lastModified` pour chaque URL (ou est-ce une date fixe / absente) ? Un vrai `lastmod` dynamique signale à Google les pages récemment mises à jour

**Dans le rapport** :
> *"Ton article `/blog/mon-post` n'a pas de date visible dans le HTML. Google ne peut pas savoir quand il a été écrit, et les lecteurs non plus. Ajoute une ligne `<time dateTime=\"2026-04-19\">Publié le 19 avril 2026</time>` en haut de l'article."*

### 1b.9 - Rapport contenu

Présenter le rapport contenu séparément :

> **Audit contenu - Résultats**
>
> **Positionnement** : [résumé en 1 ligne]
>
> **Mots-clés principaux recommandés** : [liste des 5 prioritaires]
>
> ✅ **Bien optimisé** : [pages dont le title + description + h1 sont cohérents et contiennent le mot-clé]
>
> ⚠️ **À optimiser** :
> - Page /xxx : title trop générique, mot-clé absent de la description
> - Page /yyy : description trop courte (80 chars), pas de CTA
> - Page /services : lisibilité 28 (très technique) pour une cible TPE/PME
> - Page /accueil : 3/10 termes sémantiques attendus trouvés (topical depth faible)
>
> ❌ **Problèmes** :
> - 2 pages ciblent le même mot-clé (cannibalisation)
> - Page /zzz n'a que 50 mots de contenu
> - Aucun article de blog n'affiche sa date (pas de signal de fraîcheur pour Google)

---

## Étape 2 - Rapport

Présenter les deux rapports ensemble :

**D'abord** le rapport contenu (étape 1b.9 - positionnement, mots-clés, titles, descriptions, lisibilité, topical depth, fraîcheur).

**Ensuite** le rapport technique :

> **Audit technique - Résultats**
>
> ✅ **OK (X points)** : viewport, langue, favicon, ...
>
> ⚠️ **À améliorer (X points)** :
> - Description trop courte sur la page d'accueil (actuellement 80 caractères, recommandé 150-160)
> - Image OG manquante (les partages sur les réseaux sociaux n'auront pas d'aperçu visuel)
>
> ❌ **Manquant (X points)** :
> - Pas de sitemap.xml
> - Pas de robots.txt
> - Pas d'attribut alt sur 3 images
>
> **Score global : X/Y**

---

## Étape 3 - Corrections

Demander à l'utilisateur :

> Tu veux que je corrige tout ça maintenant ? Je peux m'occuper des points ⚠️ et ❌ automatiquement.

Si l'utilisateur accepte, corriger dans cet ordre :

### 3a - Bases manquantes (metadata, robots.txt, sitemap, JSON-LD WebSite)

Si **aucun** des trois fichiers `src/app/sitemap.ts`, `public/robots.txt`, ou un metadata enrichi avec `metadataBase` n'existe → lancer le script d'init du plugin :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/setup-seo.mjs" \
  --name "<Site Name>" \
  --description "<150-160 char description>" \
  --locale fr_FR
```

Le script crée/met à jour layout.tsx (metadata + JSON-LD WebSite minimal + html lang), `public/robots.txt`, `src/app/sitemap.ts`. Il est idempotent.

Si une partie existe déjà mais est incomplète → patcher manuellement uniquement le morceau manquant (le script préserve les fichiers existants).

### 3b - Sitemap : enrichir avec les pages réelles

Le script crée le sitemap avec juste `/`. Le mettre à jour pour refléter l'état réel :

1. Scanner tous les `page.tsx` pour lister les routes
2. Exclure les pages noindex (admin, préférences)
3. Priorités : 1.0 (accueil), 0.8-0.9 (pages clés), 0.7 (secondaires), 0.3 (légales)
4. Si i18n : une entrée par locale par page + `alternates.languages` pour les hreflang

### 3c - Image Open Graph

Si `public/og-image.png` n'existe pas, créer un placeholder et noter dans le résumé que l'utilisateur devra le remplacer par une vraie image (1200×630).

### 3d - HTML : alt, headings, sémantique

Parcourir les composants et corriger les problèmes identifiés à l'étape 1 (alt manquants, hiérarchie h1/h2/h3 cassée, balises non sémantiques).

### 3e - Fonts via next/font

Si les fonts ne sont pas chargées via `next/font` (le scaffold T3 le fait par défaut avec Geist - donc rare), migrer vers `next/font/google` ou `next/font/local`.

### 3f - JSON-LD enrichi

Le script de 3a met un schema `WebSite` minimal. Selon le contexte du projet, **ajouter** :
- **Portfolio/perso** : schema `Person` (`name`, `url`, `jobTitle`, `sameAs` avec les réseaux sociaux trouvés dans le footer)
- **Entreprise** : schema `Organization` (`name`, `url`, `logo`, `sameAs`)
- **Événements** (conférences, formations) : schema `Event`
- **Produits** (livres, formations payantes) : schema `Product`

Chercher les liens sociaux dans le footer/composants pour remplir `sameAs`.

### 3g - URLs/slugs (corrections manuelles suggérées)

Pour les routes flaggées au Step 1 (camelCase, snake_case, IDs numériques, `[id]` au lieu de `[slug]`, mots vides), **ne PAS renommer automatiquement** - c'est trop risqué :
- Renommer une route casse les liens externes (backlinks, bookmarks, posts partagés)
- Les URLs déjà indexées par Google retourneront 404 (perte de positionnement temporaire)

À la place, **lister les recommandations** dans le rapport final avec une note explicite :

> ⚠️ **Renommage d'URL : à faire manuellement et progressivement**
>
> Si tu décides de renommer des routes, pense à mettre en place des redirections 301 depuis les anciennes URLs vers les nouvelles (dans `next.config.js`, section `redirects()`) pour préserver le SEO déjà acquis et éviter les 404.

Proposer l'ajout automatique des redirects dans `next.config.js` si l'user valide le renommage.

### 3h - Accessibilité (corrections statiques)

Pour chaque problème a11y flaggué au Step 1 :

- **`<img>` / `<Image>` sans `alt`** : corriger en ajoutant un `alt` descriptif (inférer depuis le nom du fichier, le contexte, ou demander à l'user si pas évident). Pour les images purement décoratives, utiliser `alt=""` (vide explicite).
- **Boutons icône-seule** : ajouter un `aria-label` descriptif. Ex: `<Button><Trash2 /></Button>` → `<Button aria-label="Supprimer"><Trash2 /></Button>`.
- **Liens avec texte générique** : proposer des reformulations descriptives ("Lire l'article sur XYZ" au lieu de "Lire la suite").
- **`:focus-visible` manquant** : ajouter un bloc par défaut à `globals.css` :
  ```css
  :focus-visible { outline: 2px solid var(--ring); outline-offset: 2px; }
  ```
- **Skip-to-content manquant** : ajouter au tout début du `<body>` dans `layout.tsx` :
  ```tsx
  <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 bg-background px-4 py-2 rounded">
    Aller au contenu
  </a>
  ```
  Et ajouter `id="main"` au `<main>` de chaque page.
- **Labels absents** : proposer un patch par formulaire.
- **Contraste suspect** : lister les composants affectés et suggérer des alternatives (ex: `text-gray-400` → `text-gray-600` sur fond clair).

---

## Étape 4 - Vérification

Après les corrections, relancer l'audit rapidement et afficher le nouveau score.

> ✅ **Audit SEO terminé.** Score : X/Y → X/Y
>
> Il reste un point manuel : remplacer l'image Open Graph placeholder (`/public/og-image.png`) par une vraie image de ton site (1200x630px).

---

## Étape 4b : Confronter le résultat à PageSpeed Insights (performance mesurée)

L'audit ci-dessus est **statique** (lecture du code). On peut aller plus loin et **mesurer** la performance réelle du site déployé avec PageSpeed Insights (l'outil officiel de Google, qui fait tourner un vrai Lighthouse) : vitesse réelle, Core Web Vitals, et corrections priorisées par impact mesuré. C'est la couche de mesure que l'audit statique ne peut pas fournir (des chiffres sur le build en ligne, pas une déduction depuis le code).

C'est optionnel et ça prend quelques minutes. Demander via `AskUserQuestion` :

> Tu veux que je **mesure** la vitesse réelle de ton site avec PageSpeed Insights (l'outil de Google) ? Je charge quelques pages représentatives comme un vrai visiteur, je te donne les chiffres (vitesse, Core Web Vitals), et je te propose des corrections triées par impact réel. Ça prend quelques minutes. Si c'est la première fois, il faudra créer une clé Google gratuite (2 min, une seule fois pour tous tes projets).

- **Oui** → invoquer la skill `seo-perf` en mode intégré (passer `--from-seo`). Comme `/seo` vient de poser la question d'opt-in, `seo-perf` saute la sienne et enchaîne directement sur l'audit. Suivre son flow (préflight clé, pages représentatives, audit, rapport, passe d'amélioration bornée, déploiement puis re-vérification).
- **Pas maintenant** → continuer à l'Étape 5, en mentionnant que c'est relançable à tout moment avec `/seo-perf`.

**Note de séquencement** : `seo-perf` mesure le site **en ligne**. Les corrections SEO faites à l'Étape 3 qui ne sont pas encore déployées n'apparaîtront dans la mesure qu'après déploiement. `seo-perf` gère lui-même l'ordre (déploiement puis re-vérification), donc laisse-le piloter cette partie.

---

## Étape 5 - Aller plus loin

L'audit qu'on vient de faire te prépare pour **Google classique**. Deux pistes complémentaires pour la suite :

### 5a - Optimiser pour l'IA (faisable immédiatement)

Aujourd'hui, les gens cherchent aussi via **ChatGPT, Claude, Perplexity, Google AI Overviews, Bing Chat**. Les signaux pour être **cité par les IA** ne sont pas tout à fait les mêmes que pour apparaître dans les résultats Google. La skill `/geo` fait un audit dédié (`llms.txt`, règles pour robots IA, schema FAQPage, format Q&A, signaux de citabilité) - pas besoin d'attendre que le site ait du trafic.

### 5b - Se connecter à Google Search Console (recommandé maintenant, utile dans 2-4 semaines)

Google Search Console (GSC) te donne les **vraies données Google** : quelles requêtes ramènent du trafic, quelles pages sont indexées, ton CTR réel. Le mieux est de **connecter le site maintenant** (comme ça Google commence à collecter tout de suite) et de revenir voir les données dans 2 à 4 semaines. La skill `/gsc` s'en occupe de A à Z : ajout de la propriété, vérification DNS automatique, soumission du sitemap, et premier audit.

### Inviter l'utilisateur

Ajouter ce bloc au résumé final de l'audit :

> ## 🚀 Étapes suivantes
>
> **Optimiser pour les IA** - lance `/geo` pour un audit dédié aux moteurs IA (ChatGPT, Claude, Perplexity, Google AI Overviews...). C'est complémentaire à ce qu'on vient de faire.
>
> **Se connecter à Google Search Console** - lance `/gsc` pour connecter ton site et voir ce que Google voit vraiment. Autant le faire maintenant : Google commence à collecter les données dès la connexion, et dans 2-4 semaines tu auras un vrai aperçu.
>
> Dis-moi *"lance /geo"* ou *"connecte à Google Search Console"* et je m'en occupe.
