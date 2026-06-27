<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: gsc
description: Connect a Next.js project to Google Search Console and audit the real Google data - indexing coverage, search queries, clicks, positions, and sitemap status. Complements /seo (on-page audit) with what Google actually sees. Use after the site has been deployed on a custom domain and has had a few weeks of traffic.
---

# GSC - Google Search Console

Tu connectes le projet à Google Search Console (GSC) et tu lis les données Google réelles (impressions, clics, requêtes, indexation), **via l'API REST** (`webmasters/v3` + `searchconsole/v1` + `siteVerification/v1`), authentifiée par un service account rangé dans le coffre-fort. C'est le complément externe de `/seo`.

## Authentification (préambule, avant tout appel)

Forge un token Google depuis le coffre :
```bash
GSCTOKEN="${CLAUDE_SKILL_DIR}/../../scripts/gsc/gsc-token.mjs"
TOK=$(node "$GSCTOKEN" --readonly); RC=$?     # lecture (audit, inspection)
# ou sans --readonly pour read+write (ajout propriété, vérif, sitemap)
```
Gestion de `RC` :
- **0** → on a le token.
- **2 / 3** (coffre verrouillé / expiré) → prévenir l'user, `node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" unlock` (bloquant), retry.
- **4** (GSC pas configuré : pas de `GSC_SERVICE_ACCOUNT` dans le coffre) → déléguer à la skill interne **`_setup-gsc`** (crée le service account + range la clé dans le coffre + autorise sur GSC), puis retry.

Le token est valide 1h ; re-forge-le si une session dépasse cette durée. **Ne jamais afficher `$TOK`.**

Encodage du `siteUrl` dans les URLs : `sc-domain:example.com` → `sc-domain%3Aexample.com` ; `https://example.com/` → `https%3A%2F%2Fexample.com%2F`. Dans les **bodies** (urlInspection, siteVerification) le siteUrl/identifier est **brut**.

---

## Règle pédagogique (importante)

L'utilisateur n'est **pas forcément un pro du SEO**. C'est souvent quelqu'un qui vient de mettre son site en ligne et qui veut comprendre ce que Google en fait. Les règles :

- Quand tu utilises un terme technique, explique-le immédiatement entre parenthèses la première fois. Exemples :
  - *"Impressions (le nombre de fois où ton site apparaît dans les résultats Google, que les gens cliquent ou pas)"*
  - *"CTR (pour Click-Through Rate : sur 100 fois où ton site apparaît, combien de personnes cliquent dessus - un bon CTR, c'est 3-5% et plus)"*
  - *"Position moyenne (à quelle place ton site sort dans les résultats Google en moyenne pour une requête - la place 1 c'est le top, la place 10 c'est le bas de la première page)"*
  - *"Couverture d'indexation (combien de pages de ton site Google a bien enregistrées, vs combien il a ignorées ou bloquées)"*
  - *"Propriété GSC (un site que tu déclares à Google Search Console pour qu'il te montre ses données - il faut prouver que tu es bien le propriétaire)"*
  - *"Sitemap (la liste des pages de ton site que tu donnes à Google pour qu'il les trouve toutes)"*
  - *"DNS / enregistrement TXT (une ligne de texte que tu ajoutes dans la configuration de ton domaine pour prouver à Google que tu es bien le propriétaire)"*
- Jamais de jargon brut ("SERP", "crawl budget", "index bloat" sans explication). Soit on l'évite, soit on l'explique en 1 phrase.
- Explique **l'impact concret** de chaque chiffre / problème, pas juste son nom.
- Ne sois jamais condescendant. L'utilisateur est intelligent, il ne connaît juste pas ce domaine.

---

## Communication de progression

Au démarrage, affiche une checklist en langage naturel. Pendant l'exécution, annonce avec `↳ …` puis marque `✅`. **Jamais** "Step N" / "Étape N" interne dans tes messages utilisateur. **Jamais** les noms de skills internes préfixées `_` - décris en langage simple.

---

## Étape 0 - Preflight

### 0.1 - Vérifier que le site est déployé sur un domaine exploitable

Lire `.env`, `.env.production`, ou la config Vercel pour récupérer le domaine de production.

- **Pas de domaine custom** (juste `*.vercel.app`) : prévenir que GSC accepte les domaines `vercel.app` mais que leur intérêt est limité. Proposer `/add-domain` d'abord.
- **Site non encore déployé** : stopper et prévenir que GSC sert à analyser ce que Google voit, donc il faut d'abord un site en ligne.

### 0.2 - Vérifier que GSC est configuré (coffre-fort)

Forge un token (préambule). Si `RC=4` → GSC pas encore configuré sur cette machine → Étape 0.3. Si `RC=0` → noter `GSC_OK` et continuer. Si `RC=2/3` → unlock puis retry.

### 0.3 - Setup GSC (si absent) - délégué à `_setup-gsc`

Déléguer à la skill interne **`_setup-gsc`** : elle guide la création d'un service account Google (one-time), range sa clé dans le coffre (`GSC_SERVICE_ACCOUNT`), et l'autorise comme owner sur la propriété GSC. Pas de MCP, pas de Python, pas de redémarrage.

Quand `_setup-gsc` rend la main avec succès, re-forger le token et continuer à l'Étape 1.

Si l'user refuse le setup → proposer un audit on-page via `/seo` (sans GSC) et stopper proprement.

---

## Étape 1 - Lister / ajouter la propriété

Le service account a le scope full (read + write + verification) → tout le flow ajout / vérif / sitemap est autonome.

Lister les propriétés visibles :
```bash
curl -s -H "Authorization: Bearer $TOK" "https://www.googleapis.com/webmasters/v3/sites"
```
Renvoie `siteEntry[]` (`siteUrl` + `permissionLevel`).

### 1.1 - Le site est déjà dans GSC

Si le domaine (ou un variant `sc-domain:` / avec-sans `www`) apparaît avec une permission owner → sauter à l'Étape 3 (sitemap) ou 4 (audit).

> Bonne nouvelle : ton site `example.fr` est déjà connecté à Google Search Console. Je passe directement à l'analyse.

### 1.2 - Le site n'est pas dans GSC : ajouter une propriété Domaine

Expliquer brièvement (Domaine = couvre tout le site, vérif par DNS) puis lancer le flux **ajouter + vérifier** (token read+write requis). Pour `<domain>` (sans `https://`, sans `www`) :

**(a) Obtenir le token de vérification DNS** :
```bash
curl -s -X POST "https://www.googleapis.com/siteVerification/v1/token" \
  -H "Authorization: Bearer $TOK" -H "Content-Type: application/json" \
  -d '{"site":{"type":"INET_DOMAIN","identifier":"<domain>"},"verificationMethod":"DNS_TXT"}'
```
→ renvoie `{"token":"google-site-verification=XXXX"}`. C'est la valeur à poser dans un TXT racine.

**(b) Poser le TXT** → voir Étape 2 (Cloudflare API).

**(c) Vérifier l'ownership** (une fois le TXT propagé), en déléguant aussi l'accès à l'humain via `owners` :
```bash
curl -s -X POST "https://www.googleapis.com/siteVerification/v1/webResource?verificationMethod=DNS_TXT" \
  -H "Authorization: Bearer $TOK" -H "Content-Type: application/json" \
  -d '{"site":{"type":"INET_DOMAIN","identifier":"<domain>"},"owners":["<email_google_de_l_user>"]}'
```
Demander à l'user son adresse Google (celle de son Search Console) pour le `owners` - ça lui garantit l'accès dans l'UI GSC en plus du service account.

**(d) Ajouter la propriété dans GSC** (après vérif réussie) :
```bash
curl -s -X PUT "https://www.googleapis.com/webmasters/v3/sites/sc-domain%3A<domain>" -H "Authorization: Bearer $TOK"
```
Ordre impératif : (a) token → (b) TXT → (c) verify → (d) add (sinon 403).

---

## Étape 2 - Poser le TXT de vérification (DNS)

La valeur `google-site-verification=...` (de l'Étape 1a) va dans un **TXT à la racine (`@`)** du domaine.

### 2.1 - DNS sur Cloudflare (cas standard Hypervibe)

Le domaine est géré par Cloudflare (après `/add-domain`). Token Cloudflare depuis le coffre :
```bash
CFTOK=$(node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" get CLOUDFLARE api_token); RC=$?
# RC=2/3 → unlock ; RC=4 → la clé Cloudflare n'est pas dans le coffre (proposer launch.mjs add --name CLOUDFLARE --service Cloudflare --fields "api_token:secret")
ZONE=$(curl -s -H "Authorization: Bearer $CFTOK" "https://api.cloudflare.com/client/v4/zones?name=<domain>" | python -c "import json,sys;z=json.load(sys.stdin)['result'];print(z[0]['id'] if z else '')")
curl -s -X POST "https://api.cloudflare.com/client/v4/zones/$ZONE/dns_records" \
  -H "Authorization: Bearer $CFTOK" -H "Content-Type: application/json" \
  -d '{"type":"TXT","name":"@","content":"google-site-verification=XXXX","ttl":300}'
```
Afficher à l'user ce qui est ajouté (type TXT, nom @, valeur), en précisant que ça ne change rien au site.

### 2.2 - DNS ailleurs (manuel)

Si le DNS n'est pas sur Cloudflare, afficher les instructions copier-coller (TXT racine = la valeur) pour le dashboard du registrar, et attendre confirmation.

### 2.3 - Attendre la propagation puis vérifier

Après l'ajout, attendre quelques secondes/minutes, puis lancer l'Étape 1c (verify). Si échec `dns_record_not_found` / non vérifié :

> Google n'a pas encore vu l'enregistrement DNS - la propagation peut prendre de 5 minutes à 24 h. Relance `/gsc` plus tard, je reprendrai là où on en est.

---

## Étape 3 - Soumettre le sitemap

### 3.1 - Vérifier que `sitemap.ts` existe
Chercher `src/app/sitemap.ts` (ou `apps/web/src/app/sitemap.ts`). Absent → dire de lancer `/seo` d'abord (qui crée le sitemap).

### 3.2 - Soumettre (PUT)
```bash
SITE="sc-domain%3A<domain>"; FEED="https%3A%2F%2F<domain>%2Fsitemap.xml"
curl -s -X PUT -H "Authorization: Bearer $TOK" "https://www.googleapis.com/webmasters/v3/sites/$SITE/sitemaps/$FEED"
```

### 3.3 - Vérifier le status
```bash
curl -s -H "Authorization: Bearer $TOK" "https://www.googleapis.com/webmasters/v3/sites/$SITE/sitemaps"
```
> ✅ Sitemap soumis. Google va progressivement visiter chaque page. Statut "en attente" au début, c'est normal.

---

## Étape 4 - Audit des données GSC

Cœur de la skill. Token `--readonly` suffit ici.

### 4.1 - Site trop récent ?
Si la propriété est neuve / "insufficient data" : prévenir qu'il faut **2-3 jours** pour les premières données, **2-4 semaines** pour un aperçu fiable.

### 4.2 - Couverture d'indexation
Inspecter les pages clés (depuis le sitemap) via l'URL Inspection API :
```bash
curl -s -X POST "https://searchconsole.googleapis.com/v1/urlInspection/index:inspect" \
  -H "Authorization: Bearer $TOK" -H "Content-Type: application/json" \
  -d '{"inspectionUrl":"https://<domain>/","siteUrl":"sc-domain:<domain>"}'
```
(`siteUrl` brut dans le body.) Itérer sur les URLs principales (quota ~2000/j, 600/min - échantillonner si gros site, et le signaler). Présenter :

> **Couverture d'indexation**
> - ✅ Pages bien indexées : X
> - ⚠️ Pages non indexées : Y (avec raisons : "Découverte, non indexée" = normal site récent ; "noindex" = vérifier que c'est volontaire ; "404" = ajouter une redirection 301)
> - ❌ Erreurs critiques : U (avec URL + explication)

### 4.3 - Performance (28 derniers jours)
```bash
curl -s -X POST "https://www.googleapis.com/webmasters/v3/sites/sc-domain%3A<domain>/searchAnalytics/query" \
  -H "Authorization: Bearer $TOK" -H "Content-Type: application/json" \
  -d '{"startDate":"<J-28>","endDate":"<J>","dimensions":["query"],"rowLimit":100}'
```
(Refaire avec `"dimensions":["page"]` pour le top pages ; sans `dimensions` pour l'agrégat.)

Présenter **Top 10 requêtes** et **Top 10 pages** en tableaux markdown (Requête/Page | Impressions | Clics | CTR | Position moyenne), plus le **Total 28 jours**.

### 4.4 - Opportunités (le plus utile)
Analyser pour des recommandations concrètes par ordre d'impact :
- **Requêtes en position 11-20** (proche du top 10 → petit effort = grand gain). Lister avec impressions/position.
- **Requêtes fort volume mais CTR bas** (titre/meta peu engageants → proposer une réécriture).
- **Pages zombie** (0 impression sur 28 j → contenu mince / cannibalisation / requête trop concurrentielle).

Pour chaque, expliquer l'impact concret et proposer une action (cf. ton pédagogique).

### 4.5 - Synthèse
> **Rapport GSC - 28 derniers jours**
> - **Indexation** : X/Y pages indexées
> - **Trafic Google** : Z clics, position moyenne P
> - **Opportunités principales** : 1. [gain facile] 2. [meta à réécrire] 3. [page à renforcer/supprimer]

---

## Étape 5 - Corrections

Proposer d'appliquer les corrections (titles / metas / contenu), mêmes règles que `/seo`. Validation explicite avant d'écrire du code. **Ne jamais renommer une route existante sans redirection 301** (sinon 404 sur les URLs indexées → perte de positionnement ; ajouter la redirection dans `next.config.js`).

---

## Étape 6 - Rapport final

Résumé : ce qui a été ajouté (propriété, sitemap), corrigé (titles/metas/contenu), et ce qui reste (attendre 2-4 semaines pour revoir les données). Ne pas proposer `/seo` ni `/geo` ici (les ponts vont dans l'autre sens).

---

## Notes

- **Pas d'audit on-page** (→ `/seo`). **Pas de GA4** (→ `/add-analytics`). **Pas de rapport hebdo auto**.
- **Idempotence** : relancée sur un projet déjà connecté, saute à l'audit (Étape 4). Ne réajoute pas la propriété ni le sitemap s'ils existent.
- En cas de doute sur un endpoint GSC, interroger Context7 (`/websites/developers_google_webmaster-tools_v1`) plutôt que d'inventer.
