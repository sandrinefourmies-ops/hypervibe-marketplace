<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: quotas
description: Donne une vue compte-wide de la consommation sur chaque service de la stack (Neon, Cloudflare R2, Cloudflare Workers, Brevo, Resend, Vercel). Affiche pour chaque métrique l'utilisation actuelle vs le plafond du free tier (ou du plan détecté), avec un verdict ✅/⚠️/🔴 et, quand le rythme le permet, une projection de la date où le plafond sera atteint. Utiliser quand l'utilisateur veut savoir où il en est de ses forfaits et anticiper un upgrade.
allowed-tools: Bash
---

# Quotas - Vue compte-wide de tes forfaits

Tu donnes à l'utilisateur un tableau clair de **où il en est sur chaque service de la stack Hypervibe**. Tu parles en français, sans jargon technique inutile.

Le code déterministe (appels API parallèles aux 6 services) est dans `scripts/quotas-fetch.mjs`. Cette SKILL ne fait que :
1. Lancer le script
2. Parser le JSON retourné
3. Rendre un tableau lisible avec verdicts emoji et trajectoires
4. Mentionner les notes spécifiques (ex: limitations API, breakdown par projet)

---

## Préflight - coffre-fort ouvert

`/quotas` lit plusieurs clés du coffre-fort (Neon, Cloudflare, Brevo/Resend…) → d'abord, s'assurer qu'il est déverrouillé (suivre **`_ensure-vault`**) : `node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" status` → si `locked`/`expired`, lancer `launch.mjs unlock` ; si le coffre n'existe pas, déléguer à `_add-keyring`.

---

## Step 1 - Lancer le script

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/quotas-fetch.mjs"
```

Le script renvoie un JSON sur stdout, durée typique 2-5 secondes (les 6 fetchers tournent en parallèle).

**Sortie type** (extrait) :

```json
{
  "fetchedAt": "2026-05-06T20:38:12.000Z",
  "billingCycle": {
    "monthStart": "2026-05-01T00:00:00.000Z",
    "monthEnd": "2026-06-01T00:00:00.000Z",
    "daysElapsedInMonth": 6,
    "daysRemainingInMonth": 25
  },
  "services": [
    {
      "service": "neon",
      "label": "Neon (Postgres)",
      "available": true,
      "metrics": [
        {"name": "Storage", "used": 0.247, "limit": 0.5, "unit": "GB", "pctUsed": 49.5, "scope": "account-month"},
        ...
      ],
      "note": null,
      "breakdown": [{"label": "hypervibe", "storageGB": 0.054, ...}, ...]
    },
    ...
  ],
  "selfHealing": { "resendKeyJustCreated": true }
}
```

Si le script échoue avec un `_error` global → afficher l'erreur clairement à l'utilisateur et s'arrêter.

---

## Step 2 - Self-heal Resend (transparence)

Si le JSON contient `selfHealing.resendKeyJustCreated === true`, c'est qu'on vient de créer une clé Resend full-access pour pouvoir lire les quotas (geste fait une seule fois, persisté au User scope pour les futurs runs).

Mentionner brièvement à l'utilisateur, **avant le tableau**, et seulement la première fois :

> 💡 *Note : j'ai créé une clé Resend "lecture quotas" sur ton compte Resend pour pouvoir voir l'usage. Cette clé est stockée localement, ne sera plus regénérée, et n'a aucun effet sur tes envois en cours.*

Sinon (`false`), ne rien dire.

---

## Step 2 bis - Self-heal Worker quota-monitor (silencieux)

Avant de rendre le tableau, vérifier que le **Worker Cloudflare `quota-monitor`** est déployé. Ce Worker tourne quotidiennement et envoie un mail (via Brevo) si un quota franchit son seuil - actuellement R2 storage à 9 GB sur les 10 GB du free tier. C'est un filet de sécurité au cas où l'utilisateur n'a pas relancé `/start` depuis la version qui met en place ce Worker.

⚠️ **Pourquoi un Worker custom et pas l'alerte Cloudflare native** : la version précédente utilisait `billing_usage_alert` de l'API Notifications de Cloudflare, mais (1) cette feature est officiellement réservée aux plans Pro+ et (2) le format du champ `limit` est ambigu sur les comptes free - la première version a déclenché une fausse alerte instantanée. Le Worker custom contourne ces deux problèmes proprement.

Lance le script idempotent (rapide si déjà déployé) :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/ensure-quota-monitor-worker.mjs"
```

Sortie JSON sur stdout (`status` au choix) :

- `already_present` → ne rien dire, le Worker est déjà déployé.
- `created` → mentionner discrètement **avant le tableau**, une seule fois :
  > 💡 *Note : j'ai déployé un Worker Cloudflare (`quota-monitor`) qui surveille ton storage R2 quotidiennement et t'enverra un mail via Brevo si tu approches les 10 GB du free tier. Config dans `~/.quota-monitor-worker/wrangler.toml`.*
- `needs_brevo_sender` → afficher **après le tableau** (juste après la synthèse) :
  > ⚠️ *Pour activer le Worker d'alerte quotas, il faut un sender Brevo vérifié. Détails : `<howTo retourné par le script>`. Pas bloquant - ton storage actuel est à X%.*
- `needs_prereq` → afficher après le tableau, en court, sans bloquer :
  > ⚠️ *Le Worker quota-monitor n'a pas pu être déployé : `<reason>`. Relance `/start` si nécessaire.*
- `error` → idem, en plus court, sans bloquer le reste.

Ne jamais faire échouer l'affichage du tableau à cause de ce step. C'est un bonus, pas une étape critique.

---

## Step 3 - Rendre le tableau

### Verdicts emoji par métrique

Pour chaque metric avec `limit !== null` et `used !== null` :

| `pctUsed` | Emoji | Rationale |
|---|---|---|
| < 70 | ✅ | Confortable |
| 70-90 | ⚠️ | À surveiller |
| > 90 | 🔴 | Plafond proche, action recommandée |
| 100+ | 🚨 | Plafond dépassé (compte payant ou en surconsommation) |

Pour les métriques sans `limit` (ex: nombre de buckets, déploiements Vercel) → emoji ℹ️ (informatif).

### Format du tableau

Un tableau par service, ou un tableau global avec colonne "Service". Préférer **un tableau global** :

```
| Service | Métrique | Utilisé | Plafond | % | Verdict |
|---|---|---|---|---|---|
| Neon | Storage | 0,247 GB | 0,5 GB | 49,5 % | ✅ |
| Neon | Compute | 12,1 h | 191,9 h | 6,3 % | ✅ |
| Neon | Projets actifs | 7 | 1 | - | 🚨 (compte payant requis) |
| Cloudflare R2 | Storage | 0,079 GB | 10 GB | 0,8 % | ✅ |
| ... |
```

**Formattage des nombres** :
- Décimales : virgule française (`0,247` pas `0.247`)
- Grandes valeurs : avec espace (`1 119` ops, `10 000 000` ops)
- Unités lisibles : `GB`, `h`, `emails`, `requêtes`, `ops`, `deploys`, `projets`

### Breakdown par projet (si fourni)

Si un service a un `breakdown` non-null **ET** que le plafond est >70% utilisé : afficher un mini sous-tableau juste après le tableau principal, pour montrer **quel projet domine la conso**. Ex :

> Détail Neon par projet (ordre d'usage storage) :
> - hypervibe : 0,054 GB · 5,1 h compute
> - hypernewsletter : 0,038 GB · 2,9 h compute
> - ...

Si rien n'est en zone ⚠️ ou 🔴, ne pas afficher le breakdown (info inutile).

### Trajectoire (si pertinent)

Pour chaque metric avec `scope: "account-month"` et `pctUsed > 50` :
- Calculer le rythme actuel : `used / billingCycle.daysElapsedInMonth` = par jour
- Projeter : `daysToReachLimit = (limit - used) / rate`
- Si la projection dépasse le plafond avant la fin du cycle (`daysToReachLimit < daysRemainingInMonth`), afficher en bas du tableau :

> 📈 Au rythme actuel, **Storage Neon** atteindrait le plafond le ~22 mai (avant le reset du 1er juin).

Ne pas faire de projection pour les métriques `account-day` (peu pertinent à l'échelle d'une journée).

### Notes par service

Chaque service avec un `note` non-null → afficher la note en italique sous sa première ligne du tableau, avec préfixe `↳`. Exemples :
- Vercel : `↳ Sur le plan Hobby, la bandwidth et le function-time ne sont pas exposés en API. Voir [dashboard]...`
- Brevo : `↳ Plan détecté : free (300 emails/jour)`
- R2 (analytics indispo) : `↳ Analytics R2 non disponibles (compte trop récent)`

### Services indisponibles

Si `available === false`, afficher la ligne avec just `↳ ⚠️ <note>` (pas de métriques). Si tous les services sont indisponibles, dire à l'utilisateur de relancer `/start`.

---

## Step 4 - Verdict global + recommandations

Sous le tableau, une **ligne de synthèse** courte :

- Aucun ⚠️/🔴 → "Tout est dans le vert. Tu peux continuer tranquille."
- Au moins un ⚠️ → "X service(s) à surveiller : <noms>. Pas urgent mais regarde le breakdown si dispo."
- Au moins un 🔴 → "X plafond(s) bientôt atteint(s) : <métriques>. Recommande [upgrade plan / archivage / migration] selon le service."
- Un 🚨 (dépassement) → expliquer ce que ça veut dire (compte payant en cours, ou surconsommation à régler).

Si pertinent, **proposer une action concrète** liée à un addon Hypervibe :
- Plafond R2 storage proche → *"Tu peux faire `/clean` pour identifier d'anciens fichiers oubliés sur R2"*
- Plafond Neon storage proche → *"Tu peux passer à un plan payant Neon (Pro à partir de 19$/mois pour 10 GB) ou archiver des données via `/clean`"*
- Plafond Resend mensuel proche → *"Resend Pro à 20$/mois (50k emails/mois) - ou Brevo gratuit jusqu'à 9k emails/mois"*

Ne jamais inventer un addon qui n'existe pas. Si rien à proposer, juste donner l'info.

---

## Step 5 - Format de réponse

Structure recommandée :

```markdown
## 📊 Tes quotas - état au 6 mai 2026 (jour 6/31 du cycle)

[note self-heal Resend si applicable]

| Service | Métrique | Utilisé | Plafond | % | Verdict |
|---|---|---|---|---|---|
| Neon | Storage | 0,247 GB | 0,5 GB | 49,5 % | ✅ |
↳ *(note Brevo si présente)*
| ... |

[breakdown optionnel par projet pour services en ⚠️/🔴]

[ligne de synthèse + recommandations actionnables]
```

Pas de jargon technique inutile. Pas de "API endpoint", "GraphQL", "rate limit". L'utilisateur cible n'est pas développeur.

---

## Erreurs et fallback

- **Script timeout** (>30 s) : très improbable (chaque fetcher a son propre timeout 10s) mais si ça arrive → annoncer "Désolé, j'ai pas pu joindre certains services à temps. Relance dans une minute."
- **Tous les services failed** : probablement un problème réseau ou tokens absents → conseiller `/start`.
- **Resend self-heal a échoué** (clé Resend absente du coffre / coffre verrouillé) : afficher pour le service Resend `↳ ⚠️ Range ta clé Resend dans le coffre (ou déverrouille-le) puis ré-exécute /quotas` et continuer pour les autres.

Ne jamais bloquer l'affichage des autres services si un seul fail. Le `Promise.allSettled` du script garantit que tu reçois toujours un JSON exploitable.
