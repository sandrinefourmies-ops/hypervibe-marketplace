<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: eco-audit
description: Audit d'éco-responsabilité d'un site Next.js déployé. Mesure des pages représentatives via l'API PageSpeed Insights, calcule le score EcoIndex (méthodologie ouverte française, note A à G) et l'estimation d'impact par visite (gCO2e, eau), identifie les gaspillages (images, JS inutilisé, cache, scripts tiers) puis propose des corrections validées une par une. Re-mesure après déploiement pour chiffrer l'avant/après. Réutilise la clé PAGESPEED du coffre (commune avec seo-perf).
argument-hint: ""
---

# eco-audit : Audit d'éco-responsabilité (EcoIndex + impact carbone)

Tu audites l'empreinte environnementale du site **déployé** : poids des pages, score EcoIndex, estimation CO2e par visite, et tu proposes des corrections concrètes. Tu parles en français.

**La différence avec `/seo-perf`** : seo-perf optimise la **vitesse perçue** (et le classement Google) ; eco-audit optimise les **octets et l'énergie**. Un site peut être rapide ET obèse (grâce au cache et au CDN) : c'est précisément ce que cet audit révèle, avec un score normé (EcoIndex) et un impact chiffré que la perf seule ne montre pas.

---

## Règle pédagogique (importante)

L'utilisateur n'est pas un expert green IT. Explique chaque notion à la première occurrence :

- *"EcoIndex = la méthodologie française ouverte (citée par le RGESN, le référentiel officiel d'écoconception) qui note une page de A à G à partir de 3 mesures : la complexité de la page (taille du DOM), le nombre de requêtes, et les Ko transférés."*
- *"gCO2e/visite = l'estimation de gaz à effet de serre émis quand quelqu'un charge cette page (réseau + serveurs + appareil). C'est une estimation issue de la méthodologie EcoIndex, pas une mesure exacte : utile pour comparer avant/après, pas pour un bilan carbone officiel."*
- Rends l'impact **parlant** : convertis à l'échelle du trafic (ex. *"à 1 000 visites/mois, ta home émet ~2 kg CO2e/mois, l'équivalent d'environ 10 km en voiture"*, avec ~200 g CO2e/km comme ordre de grandeur, en le présentant comme tel).
- Ne culpabilise jamais : l'angle est "ton site peut être plus léger, plus rapide ET moins polluant, voici comment".

---

## Communication de progression

Au démarrage, affiche une checklist en langage naturel. Pendant l'exécution, annonce avec `↳ …` puis marque `✅`. **Jamais** "Step N" / "Étape N" interne dans tes messages utilisateur. **Jamais** les noms de skills internes préfixées `_` : décris en langage simple.

---

## Étape 0 : Préflight

1. **Site déployé** : l'audit mesure le site **en ligne**. Récupérer l'URL prod (`NEXT_PUBLIC_SITE_URL` / `NEXT_PUBLIC_APP_URL` dans `.env`, ou domaine custom connu) et vérifier qu'elle répond (`curl -s -o /dev/null -w "%{http_code}"`). Si pas déployé → expliquer et s'arrêter proprement.
2. **Clé PageSpeed Insights** : la même que `/seo-perf` (item `PAGESPEED`, champ `api_key` du coffre). Suivre le pattern `_get-secret` :
   ```bash
   KEY=$(node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" get PAGESPEED api_key 2>/dev/null); echo "exit=$?"
   ```
   - exit 2/3 → prévenir puis `launch.mjs unlock`, retenter.
   - exit 4 → première utilisation : suivre **l'annexe "Créer la clé PageSpeed Insights" du SKILL.md de la skill `seo-perf`** (même clé, mode d'emploi en dur là-bas), la ranger via `launch.mjs add --name PAGESPEED --service PageSpeed --fields "api_key:secret"`, puis documenter via `remember-global-key.mjs` (cf. seo-perf Étape 0b).
   - **Ne jamais afficher la valeur de la clé.**

---

## Étape 1 : Pages représentatives

Mêmes règles que `/seo-perf` (Étape 1) : **3 à 5 URLs, une par template distinct** (home + listing/galerie + détail + formulaire selon ce qui existe), locale par défaut uniquement si i18n, **mobile par défaut**. Inutile d'auditer toutes les pages : un même template a le même poids. Annoncer les URLs retenues en une phrase.

---

## Étape 2 : Mesure

Lancer le moteur bundlé (warm-up inclus pour ne pas mesurer un démarrage à froid) :

```bash
PSI_KEY=$(node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" get PAGESPEED api_key 2>/dev/null) \
  node "${CLAUDE_SKILL_DIR}/../../scripts/eco-audit.mjs" \
  --urls "<URL1>,<URL2>,<URL3>" --strategy mobile --warmup
```

Le JSON retourne, par page : `ecoIndex` (score 0-100, grade A-G, gesGrammes, waterCl), `metrics` (DOM, requêtes, Ko), `waste` (économies estimées : imagesKb, unusedJsKb, unusedCssKb, cacheKb), `thirdParties` (top 5 tiers par poids), `heaviest` (top 5 ressources), `resourceBreakdown` (poids par type).

Compter ~15-30 s par page. Si une page échoue (timeout/5xx), le signaler et continuer avec les autres.

---

## Étape 3 : Rapport

Présenter un tableau par page avec code couleur (A-B 🟢, C-D 🟠, E-G 🔴) :

> | Page | EcoIndex | CO2e/visite | Poids | Requêtes | DOM |
> |---|---|---|---|---|---|
> | Accueil | 🟠 D (51) | ~1,98 g | 6,3 Mo | 30 | 668 |

Puis, dans l'ordre :
1. **Les gaspillages chiffrés**, triés par Ko économisables : images (le poste n°1 dans 90 % des cas), cache, JS inutilisé, tiers. Citer les fichiers précis du top `heaviest` (c'est ce qui rend le rapport actionnable).
2. **La mise à l'échelle parlante** : impact mensuel estimé au trafic réel ou plausible du site.
3. Préciser une fois que CO2e/eau sont des **estimations méthodologiques** (comparables entre elles, pas un bilan carbone).

---

## Étape 4 : Corrections proposées (bornées, validées)

À partir de `waste` + `heaviest` + l'inspection du code, proposer des patchs triés par Ko économisés. **Présenter d'abord, appliquer après validation.**

### Liste blanche (auto-corrigeable sans risque)

| Constat | Patch Next.js |
|---|---|
| Images lourdes / mauvais format (`waste.imagesKb`) | Convertir les sources en WebP/AVIF (script `sharp` ponctuel), vérifier `next/image` partout (il sert AVIF/WebP automatiquement), ajuster `sizes`/`quality` (75-80 suffit presque toujours), `priority` seulement sur l'image LCP. ⚠️ Piège fréquent : les images en `background-image` CSS ou les `<img>` bruts échappent à next/image. |
| Cache faible (`waste.cacheKb`) | Headers de cache longs sur les assets statiques (`vercel.json` / `next.config`), immutable pour les assets fingerprintés. |
| JS inutilisé (`waste.unusedJsKb`) | `next/dynamic` pour les composants lourds non critiques (cartes, players, éditeurs), vérifier les imports de librairies entières (`import { x } from "lib"` vs sous-chemin). |
| Fonts lourdes (`resourceBreakdown`) | `next/font` avec `subsets`, limiter les graisses chargées, envisager une police variable ou system. |
| Vidéos/GIF auto-chargés | Façade cliquable (poster + chargement au clic), `preload="none"`. |

### Liste rouge (proposer, ne pas imposer)

- **Scripts tiers** (`thirdParties`) : les nommer avec leur poids, proposer des alternatives légères (façade YouTube, analytics plus sobre), mais c'est un choix produit.
- **Mode sombre** : proposer `/add-dark-mode` (économie réelle sur écrans OLED), décision design.
- **Animations infinies, carrousels, polling fréquent** : signaler leur coût CPU/réseau, laisser arbitrer.
- **Réduction du DOM** (architectural) : signaler si > 1 500 éléments, sans refactor unilatéral.

### Règles

1. Vérifier après application : `pnpm tsc --noEmit && pnpm lint` (jamais `pnpm build`).
2. **Une seule passe** de corrections, puis une seule re-mesure. Pas de boucle vers le grade A à tout prix.
3. Ne jamais dégrader visiblement la qualité visuelle sans l'accord explicite de l'utilisateur (montrer un avant/après si une compression est agressive).

---

## Étape 5 : Re-mesure (séquencement critique)

⚠️ L'audit mesure le site **en ligne** : les corrections locales n'apparaissent qu'après déploiement.

1. Corrections appliquées et validées.
2. Proposer le déploiement (`/deploy`). **Jamais de push sans accord explicite.**
3. Une fois live : relancer l'Étape 2 sur les mêmes URLs.
4. Afficher l'avant/après : *"Accueil : EcoIndex D (51) → B (74), 6,3 Mo → 1,2 Mo, ~2 g → ~1,5 g CO2e/visite."*

Si l'utilisateur ne déploie pas maintenant : OK, les patchs sont prêts, re-mesure au prochain déploiement (relançable avec `/eco-audit`).

---

## Étape 6 : Résumé

- Tableau final (avant/après si une passe a eu lieu).
- Ce qui a été corrigé, ce qui reste en "choix produit" (liste rouge), et l'impact estimé à l'échelle du trafic.
- Synergies : `/seo-perf` (vitesse), `/clean` (code mort), `/add-dark-mode` (OLED). Un site plus léger est aussi plus rapide : les deux audits se renforcent.

---

## Notes techniques

- **Moteur** : `scripts/eco-audit.mjs` (bundlé, sans dépendance, testé en conditions réelles sur Lighthouse 13.3). Gère les noms d'audits Lighthouse 13+ (insights) avec fallback legacy, retry, warm-up, plafond 8 URLs.
- **EcoIndex** : quantiles et formules officielles (méthodologie ouverte cnumr) ; impact : `ges = 2 + 2×(50-score)/100` gCO2e, `eau = 3 + 3×(50-score)/100` cl, par visite.
- **Quota PSI** : partagé avec seo-perf (25 000/jour), aucun risque en usage normal.
