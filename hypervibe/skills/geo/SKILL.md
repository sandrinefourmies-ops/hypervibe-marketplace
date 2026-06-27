<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: geo
description: Audit and optimize a Next.js project for Generative Engine Optimization (GEO) - being cited and referenced by AI answer engines like ChatGPT, Claude, Perplexity, Google AI Overviews, and Bing Chat. Checks llms.txt, AI crawler policies, FAQPage schema, content structure (Q&A format, chunking), citability signals (dates, sources, stats), and E-E-A-T signals. Complementary to /seo - run after /seo for the full optimization stack.
---

# GEO - Optimisation pour les moteurs IA

Tu audites le projet pour l'optimiser pour les **moteurs de réponse IA** (ChatGPT, Claude, Perplexity, Google AI Overviews, Bing Chat, etc.) et proposes des améliorations concrètes. Tu parles en français et tu expliques pourquoi chaque optimisation est importante.

**En quoi c'est différent du SEO classique ?** Le SEO vise à apparaître dans les résultats de recherche Google (liste bleue). Le GEO (Generative Engine Optimization) vise à être **cité par les IA** quand elles génèrent des réponses à leurs utilisateurs. Les signaux partiellement se recoupent (bons titres, structure claire, JSON-LD riche), mais le GEO a ses spécificités : format Q&A, citabilité du contenu (chiffres, dates, sources), contrôle des crawlers IA, nouveau standard `llms.txt`.

---

## Règle pédagogique (importante)

Le rapport doit être **lisible par quelqu'un qui n'est pas développeur ni expert marketing**. L'utilisateur est souvent quelqu'un qui a fini son site et qui veut être visible partout où on cherche aujourd'hui - pas un consultant en stratégie d'IA.

**Règles concrètes :**

- Quand tu utilises un terme technique, explique-le immédiatement la première fois. Exemples :
  - *"GEO (Generative Engine Optimization) = comment ton site est pris en compte par les IA quand elles répondent aux gens (ChatGPT, Claude, Perplexity...)"*
  - *"llms.txt (un fichier à la racine de ton site, comme robots.txt, mais spécifique aux IA - il indique aux moteurs IA ce qu'ils peuvent utiliser et comment)"*
  - *"FAQPage schema (une manière de marquer tes questions/réponses dans le code pour que les IA les repèrent facilement et les utilisent dans leurs réponses)"*
  - *"E-E-A-T (Experience, Expertise, Authoritativeness, Trustworthiness - 4 critères que les IA évaluent pour décider si ton contenu est fiable)"*
  - *"Citabilité (facilité avec laquelle ton contenu peut être cité par une IA - chiffres clairs, dates, sources externes renforcent)"*
  - *"Chunking (découper le contenu en blocs auto-suffisants pour que les IA puissent extraire des morceaux sans perdre le sens)"*
- Explique l'**impact concret** de chaque problème. Exemples :
  - Mauvais : *"Missing FAQPage schema"*
  - Bon : *"Ta page a des questions/réponses claires mais sans 'étiquette' que les IA reconnaissent. Conséquence : quand quelqu'un demande à ChatGPT 'comment faire X', ton contenu est moins susceptible d'être cité comme source, même s'il répond parfaitement à la question."*
- Utilise des analogies du quotidien : `llms.txt` = "les consignes pour les robots IA à l'entrée de ton site", FAQPage schema = "étiqueter clairement tes questions/réponses pour que les IA les trouvent", citabilité = "donner aux IA ce dont elles ont besoin pour te citer sans hésiter (chiffres, dates, sources)".
- Pour les corrections, explique **pourquoi** on le fait, pas juste le diff.
- Ne sois jamais condescendant. L'utilisateur est intelligent, il découvre juste ce sujet.

---

## Communication de progression

Au démarrage, affiche une checklist en langage naturel. Pendant l'exécution, annonce avec `↳ …` puis marque `✅`. **Jamais** "Step N" / "Étape N" interne dans tes messages utilisateur. **Jamais** les noms de skills internes préfixées `_` - décris en langage simple.

---

## Étape 0 - Préflight : le SEO de base est-il en place ?

Le GEO ne remplace pas le SEO. Les fondations SEO (metadata, sitemap, robots.txt, JSON-LD WebSite, structure HTML sémantique) sont **prérequises** pour bénéficier du GEO - une page que Google ne peut pas indexer correctement ne sera pas non plus bien vue par les IA.

Détecter rapidement :

- `public/robots.txt` existe ?
- `src/app/sitemap.ts` (ou `apps/web/src/app/sitemap.ts`) existe ?
- `src/app/layout.tsx` exporte un `metadata` complet (au moins `title`, `description`, `metadataBase`, `openGraph`) ?
- Un schema JSON-LD WebSite est présent dans le layout ?

**Si au moins 2 des 4 points sont absents** → proposer à l'user :

> ## 🔧 Avant de se lancer dans le GEO : on fait d'abord le SEO classique ?
>
> Le GEO et le SEO s'appuient sur les mêmes fondations (sitemap, robots.txt, metadata de base, balisage JSON-LD du site). Avant d'aller plus loin dans l'optimisation IA, je te conseille fortement de faire d'abord `/seo` - il installe ces fondations et audite ton contenu. Ça prend 5-10 minutes.
>
> Dis-moi *"lance /seo d'abord"* pour faire ça, ou *"continue le GEO quand même"* si tu préfères.

Si l'user choisit `/seo` → invoke la skill `seo` et s'arrêter ici. Sinon continuer.

**Si les fondations sont là** (tous les 4 points OK) → continuer au Step 1. Noter dans le contexte que le SEO est déjà propre (ça évitera de ré-auditer les mêmes choses).

---

## Étape 1 - Audit

Analyser le projet et vérifier chaque point ci-dessous. Pour chaque point, indiquer ✅ (OK), ⚠️ (à améliorer), ou ❌ (manquant).

### 1a - `llms.txt` à la racine

Le fichier `llms.txt` (standard émergent 2025, initié par Anthropic et soutenu par OpenAI / Perplexity) est à la racine du site, comme `robots.txt` mais dédié aux moteurs IA. Il leur indique :
- Ce qu'ils peuvent utiliser (pages publiques, résumés clés)
- Ce qu'ils ne doivent pas utiliser (zones privées, contenu dynamique)
- Des liens vers les ressources principales du site (structure canonique)
- Une vue d'ensemble concise du site (que les IA lisent en priorité)

Vérifier la présence : `ls public/llms.txt 2>/dev/null` → présent ou absent.

Si présent, vérifier :
- Début conforme : `# <Nom du site>` puis une ligne de description
- Sections structurées (`## Pages principales`, `## Docs`, etc.) avec liens canoniques
- Ligne vide entre sections
- Pas plus de ~500 lignes (les IA privilégient les fichiers concis)

Si absent → ❌ (sera créé au Step 3).

### 1b - Politique robots.txt pour les crawlers IA

Grep `public/robots.txt` pour les user-agents des crawlers IA connus :

- `GPTBot` (OpenAI - ChatGPT crawl)
- `ChatGPT-User` (OpenAI - requêtes en temps réel)
- `ClaudeBot` / `anthropic-ai` (Anthropic)
- `PerplexityBot` (Perplexity)
- `Google-Extended` (Google - séparé de `Googlebot`, spécifique à l'entraînement IA et AI Overviews)
- `CCBot` (Common Crawl - source de training pour beaucoup de modèles)
- `Bytespider` (ByteDance / Doubao)
- `Applebot-Extended` (Apple AI)

Le robots.txt actuel couvre-t-il ces crawlers (via des sections `User-agent:` explicites) ? Ou bien ne fait que `User-agent: *` qui applique des règles par défaut ?

**Important** : **ne pas juger** la décision autorisation vs blocage - c'est une décision stratégique de l'user. Juste rapporter l'état actuel et proposer, au Step 3, les options (tout autoriser, tout bloquer, autoriser certains et bloquer d'autres) avec les conséquences explicites :
- **Tout autoriser** = max de visibilité IA, mais ton contenu peut être utilisé pour entraîner des modèles
- **Tout bloquer** = protection maximale de ton contenu, mais tu disparais des réponses IA
- **Stratégie mixte** = autoriser les "answer bots" (ChatGPT-User, PerplexityBot, Google-Extended) pour être cité, bloquer les "training crawlers" (CCBot, Bytespider) pour limiter l'usage sans citation

### 1c - Schema FAQPage / QAPage

Les IA privilégient l'extraction de contenu balisé en `FAQPage` ou `QAPage` dans le JSON-LD (schema.org). Ces schemas disent littéralement aux IA : "voici des paires question/réponse claires, sers-toi".

Détecter dans le layout et les pages :

- Y a-t-il des sections qui ressemblent à des FAQ (h2 en forme de question + paragraphe de réponse) ?
- Ces sections sont-elles balisées en `FAQPage` JSON-LD ? (grep `"@type":\s*"FAQPage"` dans le code)
- Y a-t-il des pages avec une structure Q&A générique (documentation, support, tutoriels) qui gagneraient à avoir du `QAPage` schema ?

Pour chaque page détectée comme candidate, la marquer ⚠️ (à baliser).

### 1d - Citabilité du contenu

Les IA préfèrent citer du contenu **factuel et attribuable**. Scanner chaque page et vérifier la présence de signaux de citabilité :

- **Chiffres/stats** : grep des patterns numériques significatifs (`\d+[,.]\d+%`, `\d+ (ans|milliards|millions|users|clients|%)`, etc.). Ratio "page avec au moins un chiffre" / "pages totales"
- **Dates explicites** : grep dates dans le contenu (format `\d{4}` récent, "en 2024", "depuis 2023", etc.)
- **Sources externes référencées** : liens `<a href="https://...">` hors de ton propre domaine, idéalement vers des sources d'autorité (études, articles de presse, documentation officielle)
- **Citations / quotes** : grep `<blockquote>`, `<cite>`, ou patterns visuels de citation

Une page sans aucun de ces signaux = ⚠️ (IA peu susceptibles de la citer faute d'éléments factuels attribuables).

### 1e - E-E-A-T (Experience, Expertise, Authoritativeness, Trustworthiness)

Google a officialisé E-E-A-T comme cadre central d'évaluation qualité (surtout pour les sujets YMYL : Your Money Your Life). Les IA l'ont adopté comme proxy pour décider quelles sources citer.

Vérifier :

- **Experience** : l'auteur a-t-il une expérience directe du sujet qu'il traite ? Signaux : mention "j'ai travaillé avec X", "dans mon expérience", études de cas personnelles, screenshots de vrais projets
- **Expertise** : page "À propos" qui présente l'auteur avec ses compétences ? Certifications, formations, années d'expérience mentionnées ? Schema JSON-LD `Person` avec `jobTitle`, `alumniOf`, `knowsAbout` ?
- **Authoritativeness** : le site est-il cité / reconnu ? Liens vers des interviews, conférences, mentions presse ? `sameAs` du JSON-LD pointant vers des profils d'autorité (LinkedIn, Google Scholar, etc.) ?
- **Trustworthiness** : contact clair, mentions légales, politique de confidentialité, HTTPS, dates visibles, corrections transparentes

Marquer chaque signal ✅ / ⚠️ / ❌ par page principale (accueil, à propos, services/produits).

### 1f - Content chunking (découpage pour extraction)

Les IA extraient des **morceaux** de contenu (paragraphes, listes, réponses de FAQ) pour construire leurs réponses. Ces morceaux doivent être **auto-suffisants** - lisibles et compréhensibles hors contexte.

Détecter les patterns problématiques :

- **Références relatives** : grep dans le contenu des expressions comme "comme vu plus haut", "dans la section précédente", "comme mentionné", "voir ci-dessus", "nous avons vu que" - si extraits isolément, ces paragraphes deviennent incompréhensibles pour l'IA
- **Pronoms sans antécédent clair** : paragraphes qui commencent par "il", "elle", "cela", "cette approche" sans rappel du sujet
- **Paragraphes trop longs** : > 150 mots sans sous-headings ni listes - difficile à extraire en morceaux cohérents
- **Listes tronquées** : `<ul>` vides ou ne contenant que des `<li>` sans contexte

Ces points ne sont PAS des bugs - c'est de l'écriture normale pour un humain qui lit linéairement. Mais pour être cité par une IA qui extrait un fragment, chaque bloc doit pouvoir tenir tout seul.

### 1g - Format Q&A conversationnel

Les IA sont entraînées sur des formats Q&A (un utilisateur pose une question, une réponse est donnée). Le contenu structuré en **question → réponse directe** est donc sur-représenté dans les réponses IA.

Détecter :

- **Headings en forme de question** : grep des `h2`, `h3` qui finissent par `?`. Ex: *"Comment configurer X ?"*, *"Qu'est-ce que Y ?"*, *"Pourquoi Z ?"*
- **Réponses directes** : le premier paragraphe suivant un heading-question répond-il directement à la question ? Ou se lance-t-il dans une mise en contexte longue ?
- **Structure inverted pyramid** : les pages importantes commencent-elles par une synthèse en 1-2 phrases (TL;DR) avant le détail ?

Score de couverture : X% des h2/h3 sont formulés en question directe. Target recommandé pour pages clés : ≥ 30%.

### 1h - Signal de fraîcheur pour l'IA

Identique au Step 1b.8 de `/seo` mais avec une emphase spécifique IA :
- Les IA privilégient les sources **récentes** pour les sujets techniques / d'actualité
- Pour les sujets intemporels, pas de différence notable
- Vérifier `dateModified` dans les schemas Article

(Si `/seo` a déjà été lancé et a validé ce point, ne pas ré-auditer - noter juste "vérifié par /seo" dans le rapport.)

### 1i - IndexNow (notification proactive vers Bing → moteurs IA)

IndexNow est un protocole créé par Microsoft (Bing) et adopté par Yandex, Seznam et Cloudflare. Quand une nouvelle page est publiée, le site **POST l'URL** à `api.indexnow.org`, et les moteurs participants l'indexent en quelques minutes au lieu de plusieurs jours.

**Pourquoi c'est dans `/geo` et pas dans `/seo`** : Bing alimente directement Copilot, ChatGPT search et plusieurs moteurs IA. Une indexation Bing rapide = citabilité IA plus rapide. Côté Google search pur, l'impact est faible (Bing pèse ~3-5%). Donc IndexNow est un levier **GEO** plus que **SEO** pur.

**À noter** : Google **ne supporte pas** IndexNow (position officielle). Pour Google on continue à dépendre du sitemap + crawl naturel.

**Audit** :
- Détecter la présence d'un fichier `<key>.txt` (32-128 chars hex) à la racine de `public/` ou équivalent
- Détecter un helper / fonction qui ping `api.indexnow.org` (grep `indexnow`)
- Détecter un câblage vers un événement de publication (étape de pipeline, hook de build, route API)

**Pertinence** : ne flagger ❌ que si le projet **publie du contenu régulièrement** (newsletter, blog, news, plateforme de contenu). Pour un site vitrine ou portfolio statique, IndexNow n'apporte rien - flagger juste comme "non applicable" et passer.

---

## Étape 2 - Rapport

Présenter le rapport structuré :

> **Audit GEO - Résultats**
>
> ### Fondations IA
> - `llms.txt` : ❌ manquant (sera créé)
> - Règles robots.txt pour IA : ⚠️ pas de politique explicite pour `GPTBot`, `PerplexityBot`, etc. (décision à prendre au Step 3)
>
> ### Structure contenu pour extraction IA
> - FAQPage schema : ❌ 3 pages candidates détectées, aucune balisée
> - Q&A format : ⚠️ 15% des h2/h3 en forme de question (recommandé ≥ 30%)
> - Content chunking : ⚠️ 8 paragraphes avec références relatives ("comme vu plus haut")
>
> ### Citabilité
> - Chiffres/stats dans le contenu : ⚠️ 2/7 pages ont des données chiffrées
> - Dates explicites : ❌ aucune page ne mentionne de date/année
> - Sources externes référencées : ⚠️ 3 liens externes sur 7 pages (faible)
>
> ### E-E-A-T
> - Experience signals : ⚠️ pas d'études de cas personnelles détectées
> - Expertise : ❌ pas de schema Person avec jobTitle / knowsAbout
> - Authoritativeness : ⚠️ sameAs présent (LinkedIn, Twitter) mais pas de mentions presse
> - Trustworthiness : ✅ HTTPS, contact, mentions légales, privacy policy
>
> ### Indexation rapide (IndexNow)
> - Fichier de preuve à la racine : ❌ absent
> - Helper de ping : ❌ absent
> - Câblage publication : ❌ aucun (pertinent uniquement si le site publie régulièrement)
>
> **Score global GEO : X/Y**

---

## Étape 3 - Corrections

Demander à l'utilisateur :

> Tu veux que je corrige tout ça maintenant ? Je peux m'occuper des points automatisables (fichiers à créer, schemas à ajouter). Pour le contenu (reformulations, signaux E-E-A-T), je te proposerai des patches à valider.

Si l'utilisateur accepte, corriger dans cet ordre :

### 3a - Créer `public/llms.txt`

Générer un fichier `llms.txt` à la racine publique. Structure recommandée :

```
# <Nom du site>

> <Description concise du site en 1-2 lignes - ce qu'il propose, à qui>

## Pages principales

- [Accueil](https://<domain>/): brève description
- [À propos](https://<domain>/about): brève description
- [Services](https://<domain>/services): brève description
- [Blog](https://<domain>/blog): brève description

## Valeur ajoutée

- <Point fort 1 du site, 1 ligne>
- <Point fort 2>
- <Point fort 3>

## Ressources

- [Sitemap XML](https://<domain>/sitemap.xml)
- [Contact](https://<domain>/contact)
- [Mentions légales](https://<domain>/mentions-legales)
```

Déduire le contenu en lisant le CLAUDE.md du projet, le sitemap, les pages principales. Rester concis (< 50 lignes typiquement).

### 3b - Politique robots.txt pour crawlers IA

Demander à l'user (langage simple) :

> ## 🤖 Comment veux-tu gérer les robots des IA ?
>
> Trois options, chacune avec ses conséquences :
>
> 1. **Tout autoriser (visibilité maximale)** : ChatGPT, Claude, Perplexity et les autres peuvent te citer, MAIS aussi utiliser ton contenu pour entraîner leurs modèles. Recommandé si ton site est public et si la visibilité prime sur la propriété du contenu.
>
> 2. **Tout bloquer (protection maximale)** : aucune IA ne peut lire ton site. Tu protèges ton contenu MAIS tu disparais des réponses IA. Recommandé si tu monétises du contenu exclusif (cours payants, ebooks, études propriétaires).
>
> 3. **Stratégie mixte (recommandé pour la plupart des cas)** : autoriser les "answer bots" qui te citent en temps réel (ChatGPT-User, PerplexityBot, Google-Extended pour AI Overviews), bloquer les "training crawlers" qui aspirent pour entraîner (CCBot, Bytespider). Tu es cité par les IA sans que ton contenu nourrisse leur entraînement.
>
> Tu choisis laquelle ?

Selon la réponse, générer la section appropriée dans `public/robots.txt` (append, pas overwrite) :

**Option 1 (tout autoriser)** :
```
# AI crawlers - all allowed
User-agent: GPTBot
Allow: /

User-agent: ChatGPT-User
Allow: /

User-agent: ClaudeBot
Allow: /

User-agent: anthropic-ai
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: Google-Extended
Allow: /

User-agent: CCBot
Allow: /

User-agent: Bytespider
Allow: /

User-agent: Applebot-Extended
Allow: /
```

**Option 2 (tout bloquer)** :
```
# AI crawlers - all blocked
User-agent: GPTBot
Disallow: /

User-agent: ChatGPT-User
Disallow: /

User-agent: ClaudeBot
Disallow: /

User-agent: anthropic-ai
Disallow: /

User-agent: PerplexityBot
Disallow: /

User-agent: Google-Extended
Disallow: /

User-agent: CCBot
Disallow: /

User-agent: Bytespider
Disallow: /

User-agent: Applebot-Extended
Disallow: /
```

**Option 3 (mixte)** :
```
# Answer bots - allowed (they cite the source in real time)
User-agent: ChatGPT-User
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: Google-Extended
Allow: /

# Training crawlers - blocked (prevent bulk scraping for model training)
User-agent: GPTBot
Disallow: /

User-agent: ClaudeBot
Disallow: /

User-agent: anthropic-ai
Disallow: /

User-agent: CCBot
Disallow: /

User-agent: Bytespider
Disallow: /

User-agent: Applebot-Extended
Disallow: /
```

### 3c - Ajouter FAQPage schema aux pages éligibles

Pour chaque page avec une structure Q&A détectée au Step 1c :

1. Extraire les paires question/réponse (h2/h3 question + paragraphe réponse suivant)
2. Générer le JSON-LD `FAQPage` :

```tsx
const faqSchema = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "mainEntity": [
    {
      "@type": "Question",
      "name": "Question 1 ?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "Réponse à la question 1."
      }
    },
    // ...
  ]
};

// Puis dans le JSX :
<script
  type="application/ld+json"
  dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
/>
```

3. Injecter dans le `<head>` de la page (ou dans le JSX si c'est un Client Component).

Faire un patch par page, demander validation avant de committer.

### 3d - Ajouter schema `Person` avec E-E-A-T signals (si portfolio/perso)

Si le projet est un site perso / portfolio (détecté via CLAUDE.md ou contenu), enrichir le JSON-LD déjà présent (ou le créer) avec :

```tsx
const personSchema = {
  "@context": "https://schema.org",
  "@type": "Person",
  "name": "<Nom>",
  "url": "https://<domain>",
  "jobTitle": "<Métier>",
  "description": "<Bio courte>",
  "knowsAbout": ["Sujet 1", "Sujet 2", "Sujet 3"],  // domaines d'expertise
  "alumniOf": [  // formations
    { "@type": "EducationalOrganization", "name": "École ..." }
  ],
  "sameAs": [  // profils d'autorité externes
    "https://linkedin.com/in/...",
    "https://twitter.com/...",
    "https://github.com/..."
  ]
};
```

Extraire les infos depuis la page "À propos", le footer, et le CLAUDE.md. Demander à l'user pour compléter si des champs manquent.

### 3e - Corrections contenu (proposées, pas auto)

Pour les points suivants détectés à l'étape 1, **proposer des patches** à l'user plutôt que corriger automatiquement (c'est du contenu éditorial) :

- **Content chunking** : pour chaque paragraphe avec référence relative ("comme vu plus haut"), proposer une reformulation auto-suffisante
- **Format Q&A** : proposer de reformuler certains h2/h3 en questions directes
- **Citabilité** : suggérer d'ajouter des chiffres/dates/sources aux pages qui en manquent (pointer où les placer, l'user décide du contenu factuel)

Présenter ces suggestions dans un rapport séparé, ne rien committer sans validation.

### 3f - Configurer IndexNow (si le site publie du contenu régulièrement)

⚠️ **Skipper si non pertinent** : pour un site vitrine, portfolio statique ou SaaS sans publication continue, IndexNow n'apporte rien - passer directement à 3g.

Demander à l'user :

> ## ⚡ IndexNow - indexation rapide pour Bing / Copilot / ChatGPT search
>
> Tu publies du contenu régulièrement (newsletter, blog, articles) ? Avec IndexNow, dès qu'une nouvelle page est publiée, ton serveur **POST l'URL** à `api.indexnow.org` qui prévient Bing, Yandex et Seznam. L'indexation passe de **plusieurs jours à quelques minutes**. Bing relaie ce signal à Copilot et ChatGPT search, donc tu gagnes en visibilité IA.
>
> Google ne supporte pas IndexNow (position officielle), donc côté Google on reste sur le sitemap + crawl naturel.
>
> Effort : ~10 min de setup, puis 100% automatique. Tu veux que je le configure ?

Si oui, **invoquer la skill interne `_setup-indexnow`** qui gère tout le setup (clé, fichier de preuve, helper, câblage, test). Reprendre ensuite à 3g.

### 3g - Conseils pour le contenu futur

Ajouter à la fin du rapport une section **"Conseils pour tes futurs contenus"** :

> ## ✍️ Pour maximiser tes chances d'être cité par les IA à l'avenir
>
> Quand tu ajoutes du nouveau contenu (articles de blog, pages services, études de cas), pense aux réflexes suivants :
>
> 1. **Formule tes h2/h3 en questions** : au lieu de *"Fonctionnalités principales"*, écris *"Quelles sont les fonctionnalités principales ?"*. Les IA adorent ce format.
> 2. **Réponds directement après la question** : pas de mise en contexte longue. La réponse doit pouvoir être lue isolément.
> 3. **Donne des chiffres** : dates, pourcentages, stats vérifiables. Les IA citent plus volontiers du factuel que des affirmations vagues.
> 4. **Cite tes sources** : liens vers des études, articles, documentation. Ça renforce ta citabilité.
> 5. **Paragraphes auto-suffisants** : pas de "comme vu plus haut", "cette approche" sans antécédent clair. Chaque paragraphe doit pouvoir tenir seul.
> 6. **Dates visibles** : chaque article avec une date de publication + de mise à jour en haut.
> 7. **IndexNow déclenché à chaque publication** : si tu as activé IndexNow (étape 3f), vérifie que le ping est bien envoyé sur tes nouvelles pages - c'est lui qui assure que Bing / Copilot / ChatGPT search te découvrent en quelques minutes au lieu de plusieurs jours.

---

## Étape 4 - Vérification

Après les corrections, relancer l'audit rapidement et afficher le nouveau score.

> ✅ **Audit GEO terminé.** Score : X/Y → X/Y
>
> Points qui restent sous ta main (contenu éditorial) : X patches à valider, voir le rapport contenu ci-dessus.

---

## Étape 5 - Aller plus loin

Ajouter au résumé final :

### 5a - Recheck du SEO classique (si pas encore fait)

Si `/seo` n'a pas été lancé récemment (pas de trace dans CLAUDE.md ni de récents fichiers `sitemap.ts`/`robots.txt`) :

> ## 🔄 Tu as optimisé pour les IA - mais tu as aussi optimisé pour Google classique ?
>
> Le GEO et le SEO se renforcent mutuellement. Une page bien référencée par Google est aussi mieux repérée par les IA.
>
> Si tu n'as pas encore fait d'audit SEO classique, lance `/seo` - il complète ce qu'on vient de faire (metadata, sitemap, analyse mots-clés, lisibilité, etc.).

### 5b - Suivi dans le temps

> ## 📊 Comment savoir si ça marche ?
>
> Contrairement au SEO où tu peux mesurer ton classement Google, **le GEO est plus difficile à mesurer** - il n'existe pas encore de "Search Console pour les IA". Quelques signaux à surveiller :
>
> - **Referrers Perplexity / ChatGPT** : dans tes analytics, regarde si du trafic arrive depuis `perplexity.ai` ou `chatgpt.com` (ça existe depuis mi-2024)
> - **Mentions directes** : de temps en temps, demande à ChatGPT / Claude / Perplexity une question liée à ton domaine et vois si ton site est cité
> - **Évolution dans 3-6 mois** : le GEO a des effets à moyen terme, pas immédiats
