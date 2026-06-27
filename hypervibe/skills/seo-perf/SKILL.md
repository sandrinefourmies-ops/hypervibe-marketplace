<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: seo-perf
description: Mesure la performance réelle d'un site Next.js déployé via l'API PageSpeed Insights (Lighthouse côté Google), sur des pages représentatives, puis propose des corrections priorisées par impact mesuré. Confronte le travail SEO à des chiffres objectifs (Core Web Vitals, scores perf/accessibilité/SEO/best-practices). Auto-invoquée en fin de /seo (flag --from-seo) ; appelable aussi en standalone quand l'utilisateur veut re-mesurer sa perf.
argument-hint: ""
---

# seo-perf : Audit de performance mesuré (PageSpeed Insights / Lighthouse)

Tu mesures la performance réelle du site **déployé** avec l'API PageSpeed Insights (PSI), qui fait tourner un vrai Lighthouse sur les serveurs de Google. Tu confrontes le résultat aux optimisations faites, tu donnes des chiffres, et tu proposes des corrections triées par impact réel. Tu parles en français.

**Ce que cet audit apporte que la lecture du code seule ne donne pas** : des chiffres mesurés sur le build déployé (LCP, CLS, INP en millisecondes), la réalité du bundle après build, la priorisation par impact réel, et (quand le trafic existe) les Core Web Vitals vécus par les vrais visiteurs. C'est une couche de **mesure et de vérité-terrain**, pas un nouveau moteur de détection : les checks purement structurels (présence de `next/image`, `alt`, etc.) sont déjà couverts par l'audit statique de `/seo`.

---

## Modes d'invocation

- **Mode standalone (par défaut)** : l'utilisateur a appelé `/seo-perf` directement. Tu fais tout le flow, avec le préambule pédagogique et la question d'opt-in.
- **Mode `--from-seo`** : appelé en fin de `/seo`. `/seo` a **déjà posé** la question d'opt-in et l'utilisateur a accepté. Tu **sautes** le préambule (Étape 2) et tu enchaînes directement sur l'audit. Tu n'affiches pas de checklist séparée : tu te fonds dans la progression de `/seo`.

Détecter le mode : si `$ARGUMENTS` contient `--from-seo`, passer en mode intégré.

---

## Règle pédagogique (importante)

L'utilisateur n'est ni développeur ni expert perf. Le rapport doit être lisible par quelqu'un qui a fini son site et veut savoir s'il est rapide et bien vu de Google.

- Explique chaque terme la première fois :
  - *"Lighthouse / PageSpeed Insights = l'outil officiel de Google qui charge ta page comme un visiteur et lui met des notes (vitesse, accessibilité, SEO)."*
  - *"LCP (Largest Contentful Paint) = le temps que met le plus gros élément de la page (souvent l'image principale) à s'afficher. Sous 2,5 s c'est bon."*
  - *"CLS (Cumulative Layout Shift) = à quel point les éléments sautent pendant le chargement (quand une image ou une police arrive et pousse le reste). Sous 0,1 c'est bon."*
  - *"INP = la réactivité de la page quand on clique. Core Web Vitals = les 3 mesures (LCP, CLS, INP) que Google utilise pour classer les sites."*
- Donne toujours l'**impact concret** d'un chiffre, pas juste le chiffre.
- Ne sois jamais condescendant.

---

## Communication de progression

Au démarrage (mode standalone), affiche une checklist en langage naturel. Pendant l'exécution, annonce avec `↳ …` puis marque `✅`. **Jamais** "Step N" / "Étape N" interne dans tes messages utilisateur. **Jamais** les noms de skills internes préfixées `_` : décris en langage simple.

---

## Étape 0 : Préflight

### 0a : Le site est-il déployé ?

L'audit porte sur l'**URL de production en ligne**, pas sur le code local. Récupère l'URL prod du projet (variable `NEXT_PUBLIC_SITE_URL` ou `NEXT_PUBLIC_APP_URL` dans `.env`, ou le domaine custom connu). Vérifie qu'elle répond :

```bash
curl -s -o /dev/null -w "%{http_code}" --max-time 20 "<URL_PROD>"
```

- Si l'URL n'existe pas ou renvoie une erreur → expliquer que `seo-perf` mesure un site **en ligne**, donc il faut d'abord déployer (demande-moi de déployer). S'arrêter proprement.
- Si l'URL pointe encore sur un `.vercel.app` (pas de domaine custom) → continuer quand même, mais le préciser (les chiffres restent valides).

### 0b : La clé PageSpeed Insights est-elle au coffre ?

L'API PSI **exige une clé** : sans clé, elle renvoie systématiquement des `429` (vérifié en conditions réelles). C'est une clé Google **gratuite** (25 000 requêtes/jour, sans facturation), **globale et réutilisable** sur tous les projets : on ne la crée donc qu'**une seule fois**.

Tenter de la lire (suivre le pattern `_get-secret`) :

```bash
KEY=$(node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" get PAGESPEED api_key 2>/dev/null); echo "exit=$?"
```

- **exit 0** : clé présente, continuer.
- **exit 2 ou 3** (coffre verrouillé / expiré) : prévenir l'utilisateur ("le coffre est verrouillé, une fenêtre va s'ouvrir pour ton master password"), lancer `node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" unlock` (bloquant), puis retenter la lecture.
- **exit 4** (clé absente) : c'est le premier usage de `seo-perf` sur cette machine. Guider la création de la clé en suivant **l'annexe "Créer la clé PageSpeed Insights"** ci-dessous (mode d'emploi en dur, à suivre tel quel). Une fois que l'utilisateur a la clé, la ranger via la fenêtre masquée du coffre :

  ```bash
  node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" add --name PAGESPEED --service PageSpeed --fields "api_key:secret"
  ```

  (La valeur se saisit dans la fenêtre, elle ne transite jamais par toi.) Puis relire la clé pour confirmer.

  **Une fois la clé stockée et confirmée**, la documenter automatiquement dans le CLAUDE.md global de l'utilisateur (idempotent : ne fait rien si elle y est déjà), pour qu'il la retrouve dans sa mémoire Claude Code :

  ```bash
  node "${CLAUDE_SKILL_DIR}/../../scripts/remember-global-key.mjs" \
    --name PAGESPEED \
    --line "PAGESPEED (champ api_key) : clé Google PageSpeed Insights, gratuite et globale (réutilisable sur tous les projets). Lue par la skill seo-perf via scripts/psi-audit.mjs. Récupération : KEY=\$(bw-get PAGESPEED api_key)."
  ```

**Ne jamais afficher la valeur de la clé.** On la lit dans une variable shell et on la passe au script via la variable d'env `PSI_KEY`.

---

## Étape 1 : Choisir les pages représentatives

**Règle d'or : on n'audite PAS toutes les pages.** Sur un site Next.js, les pages d'un même "type" (template) partagent le même shell et le même bundle, donc leur perf est quasi identique. Auditer 30 pages, c'est 30 fois le même résultat, et 10 minutes de tunnel pour rien. De plus, le quota et la patience ont des limites (chaque page prend 15 à 30 s).

**On choisit 3 à 5 URLs, une par template distinct.** Identifier les types de page en inspectant `src/app` (ou `apps/web/src/app`) :

| Type de page | Comment le repérer | Pourquoi l'auditer |
|---|---|---|
| **Home** | `page.tsx` à la racine du segment (ou `[locale]/page.tsx`) | La plus importante, souvent la plus lourde (hero, animations) |
| **Listing / galerie** | page qui mappe une liste (souvent riche en images) : `projets`, `livres`, `podcasts`, `blog`… | Cas typique de problèmes d'images / LCP |
| **Détail** | route dynamique `[slug]`, `[id]` | Template distinct du listing |
| **Formulaire** | page avec un `<form>` / un composant form : `contact`, `newsletter`… | Template léger, interactivité |
| **Contenu long** | `faq`, page texte, mentions légales | Surtout pour l'accessibilité et la structure |

Prendre **la home + 2 à 4 autres** couvrant les types présents. Si le site est petit (3-4 pages), les auditer toutes.

**i18n** : auditer uniquement les URLs de la **locale par défaut** (ex: `/projets`, pas `/en/projets`). Les autres locales partagent le même rendu ; inutile de tripler les appels.

**Stratégie** : **mobile par défaut** (Google indexe mobile-first, et c'est le score le plus exigeant donc le plus parlant). Proposer desktop seulement si l'utilisateur le demande (ça double le nombre d'appels).

Annoncer à l'utilisateur les URLs retenues et pourquoi, en une phrase.

---

## Étape 2 : Opt-in (mode standalone uniquement)

**Sauter entièrement cette étape en mode `--from-seo`** (`/seo` a déjà demandé).

Expliquer simplement ce qui va se passer, puis demander confirmation via `AskUserQuestion` :

> Je peux confronter ton site à **PageSpeed Insights**, l'outil officiel de Google qui charge tes pages comme un vrai visiteur et leur met des notes (vitesse, accessibilité, SEO), avec les fameux **Core Web Vitals** que Google utilise pour le classement.
>
> Ça prend **quelques minutes** (j'audite {N} pages représentatives), puis je te donne les chiffres et je te propose des corrections concrètes, triées par impact réel. Tu valides chaque correction avant que je l'applique.

Options :
- **Oui, lance l'audit** → continuer à l'Étape 3.
- **Pas maintenant** → s'arrêter proprement, en disant que c'est relançable à tout moment avec `/seo-perf`.

---

## Étape 3 : Lancer l'audit

Lancer le moteur bundlé sur les URLs retenues. Lui passer la clé via l'env `PSI_KEY` (jamais en clair sur la ligne de commande), et `--warmup` (un hit préalable sur chaque page pour réveiller la fonction serverless Vercel et **éviter de mesurer un cold start**, qui gonflerait artificiellement le LCP / TTFB).

```bash
PSI_KEY=$(node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" get PAGESPEED api_key 2>/dev/null) \
  node "${CLAUDE_SKILL_DIR}/../../scripts/psi-audit.mjs" \
  --urls "<URL1>,<URL2>,<URL3>" --strategy mobile --warmup
```

Le script renvoie un JSON `{ strategy, results: [...] }`. Chaque `result` contient : `scores` (perf, accessibilité, best-practices, seo sur 100), `lab` (FCP, LCP, TBT, CLS, SI lisibles), `field` (Core Web Vitals terrain CrUX si trafic suffisant), `opportunities` (gains chiffrés en ms), `diagnostics` (audits en échec avec leur `id` et leur score).

**Gérer le bruit de mesure (important).** Certaines pages ne sont jamais "au repos" : animations infinies, carrousels, titres qui tournent via `setInterval`, vidéos en autoplay. Ça déstabilise la mesure du LCP et du CLS de Lighthouse (la mesure peut varier du simple au quintuple entre deux runs). Règle :

- Si une page affiche un **LCP aberrant** (par ex. > 10 s) alors que le **Speed Index est normal** (par ex. < 4 s) → c'est presque sûrement du **bruit**, pas un vrai problème vécu. Le confirmer en relançant **une fois** l'audit de cette seule page. Si le chiffre saute (ex: 3,5 s puis 17 s), conclure au bruit : le signaler honnêtement à l'utilisateur, **ne pas tenter de "corriger" un chiffre instable**, et s'appuyer sur le Speed Index + l'inspection du code pour juger.
- Ne jamais paniquer l'utilisateur avec un chiffre dont tu n'es pas sûr qu'il soit réel et reproductible.

---

## Étape 4 : Rapport

Présenter les résultats sous forme de **tableau clair** (une ligne par page), avec un code couleur simple :

- 🟢 bon (perf ≥ 90, LCP < 2,5 s, CLS < 0,1)
- 🟠 à améliorer (perf 50-89, LCP 2,5-4 s, CLS 0,1-0,25)
- 🔴 problème (perf < 50, LCP > 4 s, CLS > 0,25)

Exemple de format :

> | Page | Perf | Access. | SEO | LCP | CLS |
> |---|---|---|---|---|---|
> | Accueil | 🟠 73 | 96 | 100 | 🟠 3,2 s | 🟢 0 |
> | Contact | 🟠 77 | 98 | 92 | 🟠 3,2 s | 🟠 0,34 |

Puis, pour chaque problème significatif :
- le **chiffre mesuré**,
- ce que ça veut dire **concrètement** pour un visiteur,
- si c'est **réel** ou du **bruit de mesure** (cf. Étape 3).

Si des **données terrain (CrUX)** existent (`field.hasData = true`), les mettre en avant : ce sont les perfs vécues par les vrais visiteurs, plus fiables que le labo. Si elles manquent (site neuf, peu de trafic), l'expliquer : *"pas encore assez de trafic pour des données terrain ; on s'appuie sur la mesure en labo. En relançant dans quelques semaines, on aura les chiffres de tes vrais visiteurs."* (C'est l'intérêt de relancer `seo-perf` plus tard.)

---

## Étape 5 : Passe d'amélioration (proposée, bornée)

À partir des `diagnostics` et `opportunities`, proposer des corrections. **Distinguer strictement** ce qui est auto-corrigeable sans risque de ce qui ne l'est pas.

### Liste blanche : corrigeable automatiquement (proposer puis appliquer après validation)

| Audit PSI (`id`) | Correction Next.js |
|---|---|
| `uses-responsive-images`, `unsized-images`, `modern-image-formats`, `uses-optimized-images`, `efficient-animated-content` | Passer en `<Image>` (next/image), ajouter `width`/`height` + `sizes`, servir en WebP/AVIF. Corrige LCP et CLS. |
| `offscreen-images`, `lcp-lazy-loaded` | `priority` sur l'image LCP, `loading="lazy"` sur les images hors écran. |
| `render-blocking-resources`, `font-display`, `unminified-css`, `unminified-javascript` | Fonts via `next/font` (`display: "swap"` + fallback ajusté), preconnect, vérifier que le build minifie. |
| `canonical`, `hreflang`, `document-title`, `meta-description`, `http-status-code`, `is-crawlable`, `robots-txt`, `structured-data` | Corriger les `metadata` / `generateMetadata` (canonical par page, balises hreflang, titres/descriptions), `robots.txt`, JSON-LD. |
| `image-alt`, `link-name`, `button-name`, `label`, `heading-order`, `list`, `html-has-lang`, `meta-viewport`, `aria-prohibited-attr` | Corrections sémantiques / accessibilité dans le JSX (alt, labels, hiérarchie des titres, attributs ARIA). |
| `tap-targets` | Augmenter l'espacement / la taille des zones cliquables sur mobile. |
| `unused-javascript`, `unused-css-rules` | **Avec prudence** : import dynamique (`next/dynamic`) pour le JS lourd non critique, retrait de CSS mort **seulement si on est sûr** qu'il n'est utilisé nulle part. Ne jamais supprimer à l'aveugle. |

### Liste rouge : NE PAS auto-corriger (signaler + expliquer, laisser l'utilisateur décider)

| Cas | Pourquoi |
|---|---|
| `color-contrast` | Touche aux **couleurs de marque** (ex: un jaune signature sur fond clair). C'est une décision design, pas un patch. Proposer une piste, laisser trancher. |
| LCP/INP/TBT élevés dus à du JS client lourd (`bootup-time`, `mainthread-work-breakdown`, `max-potential-fid`) | Demande des choix d'**architecture** (réduire le JS, server components), pas une retouche mécanique. |
| Temps de réponse serveur / TTFB (`server-response-time`) | Dépend de l'hébergement (cold starts Vercel), pas du code de la page. |
| Chiffre identifié comme **bruit de mesure** à l'Étape 3 | On ne corrige pas un chiffre instable. |

### Règles de la passe d'amélioration

1. **Présenter d'abord** la liste des corrections proposées, triées par impact (les `opportunities` chiffrées en tête), en langage clair. L'utilisateur valide ce qu'il veut.
2. Appliquer les corrections validées (toujours respecter les conventions du projet : lire `globals.css`, `next/image`, real UTF-8, etc.).
3. **Vérifier** que le code compile : `pnpm tsc --noEmit && pnpm lint` (jamais `pnpm build`).
4. **Borne stricte** : **une seule passe d'amélioration**, puis **une seule** re-vérification (Étape 6). Ne pas entrer dans une boucle qui chasse le score 100 : rendements décroissants, et une partie des items est hors du contrôle du code.

---

## Étape 6 : Re-vérification (séquencement critique)

⚠️ **PSI mesure le site EN LIGNE.** Les corrections de l'Étape 5 sont sur le disque local tant qu'elles ne sont pas **déployées**. Auditer avant déploiement mesurerait l'**ancienne** version et donnerait de fausses conclusions.

Donc l'ordre est impératif :

1. Corrections appliquées et validées (Étape 5).
2. **Déploiement** : proposer de déployer (commit + push). **Ne jamais déployer sans l'accord explicite de l'utilisateur dans le chat.**
3. Attendre que le déploiement soit live.
4. **Warm-up** puis re-audit des mêmes URLs (relancer l'Étape 3 sur le sous-ensemble corrigé).
5. Montrer le **avant / après** chiffré : *"Contact : LCP 3,2 s → 1,9 s, SEO 92 → 100."*

Si l'utilisateur ne veut pas déployer maintenant : c'est OK. Lui dire que les corrections sont prêtes sur la branche, et que la re-vérification se fera au prochain déploiement (relançable avec `/seo-perf`).

---

## Étape 7 : Résumé

Récapituler :
- Les scores mesurés (avant / après si une passe a eu lieu).
- Ce qui a été corrigé.
- Ce qui reste **manuel / architectural** (liste rouge), avec l'explication.
- Rappeler l'intérêt de **relancer `seo-perf` dans quelques semaines** : une fois le trafic installé, PSI fournira les Core Web Vitals **terrain** (vrais visiteurs), info impossible à avoir sur un site neuf.
- **Proposer `/eco-audit`** (une phrase, sans insister) : même clé, même moteur, mais l'angle écologie : note EcoIndex A-G, CO2e par visite, gaspillages d'octets qu'un site rapide peut cacher.

---

## Annexe : Créer la clé PageSpeed Insights (mode d'emploi en dur)

À suivre **tel quel** quand la clé est absente du coffre (exit 4 à l'Étape 0b). La clé est gratuite (aucune facturation) et réutilisable sur tous les projets : création unique.

Guider l'utilisateur, étape par étape :

> **1. Activer l'API.** Ouvre [https://console.cloud.google.com/apis/library/pagespeedonline.googleapis.com](https://console.cloud.google.com/apis/library/pagespeedonline.googleapis.com). En haut, sélectionne un projet Google Cloud (n'importe lequel ; si tu n'en as pas, crée-en un). Clique **"Activer"**. Si c'est déjà activé, passe.
>
> **2. Créer la clé.** Va dans [https://console.cloud.google.com/apis/credentials](https://console.cloud.google.com/apis/credentials). Clique **"+ Créer des identifiants"** en haut, puis **"Clé API"**.
>
> **3. Remplir la fenêtre "Créer une clé API" qui s'ouvre :**
>    - **Nom** : mets un nom parlant, par ex. `seo-perf-psi` (purement cosmétique).
>    - **Ne coche PAS** "Authentifier les appels d'API via un compte de service" : c'est réservé à Vertex/Gemini, pas à PageSpeed. Ignore aussi l'encart sur la "règle d'administration" juste au-dessus, il ne concerne que ce cas.
>    - **Sélectionner des restrictions d'API** (le menu "Aucune API sélectionnée") : déroule-le et coche **PageSpeed Insights API**. Si elle n'apparaît pas, c'est que l'activation de l'étape 1 n'est pas encore propagée : clique le lien "bibliothèque d'API" de la fenêtre, active **PageSpeed Insights API**, reviens, elle apparaîtra. Restreindre à cette seule API = bonne hygiène (même si la clé fuite, elle ne sert qu'à mesurer des perfs de pages publiques).
>    - **Restrictions relatives aux applications** (section du bas) : laisse sur **"Aucune"**. La clé sera appelée depuis des scripts avec une IP qui change, donc une restriction par IP ou par site la casserait. Le risque est faible (la clé ne lit que des perfs publiques).
>    - Clique **"Créer"**. Une clé `AIza…` s'affiche : **copie-la**.

Puis ranger la clé dans le coffre (fenêtre masquée) :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" add --name PAGESPEED --service PageSpeed --fields "api_key:secret"
```

---

## Notes techniques

- **Moteur** : `scripts/psi-audit.mjs` (bundlé dans le plugin). Sans dépendance (fetch natif). Gère le retry (429 / 5xx), le timeout (120 s/page), le warm-up, et plafonne à 8 URLs par sécurité.
- **Endpoint PSI** : `https://www.googleapis.com/pagespeedonline/v5/runPagespeed`. Un appel = **une URL + une stratégie** (mobile OU desktop). Le matrice complète = pages × stratégies ; d'où la règle "pages représentatives + mobile par défaut".
- **Quota** : 25 000 requêtes/jour, 400 par 100 s avec la clé. Largement suffisant.
- **Lighthouse v13.3+** expose une catégorie "Agentic Browsing" (audit `llms.txt`, etc.) : volontairement **non utilisée ici** (pas de score stable, et pas encore exposée par l'API PSI). Le GEO reste du ressort de `/geo`.
