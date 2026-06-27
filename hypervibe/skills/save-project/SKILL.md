<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: save-project
description: Crée une sauvegarde complète (zip horodaté) d'un projet Hypervibe - code (git bundle), base de données (schema + données JSON), variables d'environnement Vercel, contenu Cloudflare R2, fichiers mémoire Claude, et configs (Vercel/wrangler/Stripe). Utile avant `/delete-project`, avant un gros refactor, en fin de mission, ou pour une archive offline. Le zip est sauvegardé dans Dropbox/Download par défaut.
allowed-tools: Bash Read Edit Write Glob AskUserQuestion
---

# /save-project - Snapshot complet d'un projet Hypervibe

Tu crées un zip complet de tout ce qui définit un projet Hypervibe, à un instant donné. Le zip s'utilise comme un filet de sécurité avant une opération risquée (suppression, refactor, fin de mission) ou comme archive perso/cliente.

Tu travailles en français côté utilisateur.

---

## Étape 1 - Préflight

### 1a. Déterminer le projet

Le nom du projet peut venir :
- D'un argument direct (`/save-project <nom>`)
- Du dossier courant (lis `package.json` à la racine de `process.cwd()`, prends le champ `name`)
- D'un dossier remonté plus haut si on est dans un monorepo (`apps/web/package.json`)

Si le nom est ambigu (ex : monorepo où `package.json` racine a un nom différent de `apps/web/package.json`), affiche les deux et demande lequel utiliser.

Si vraiment rien n'est trouvable, demande à l'utilisateur :

> *"Dans quel dossier se trouve le projet à sauvegarder ? (chemin absolu ou relatif)"*

### 1b. Vérifier que c'est bien un projet Hypervibe

Critères :
- `package.json` existe à la racine du projet
- Au moins l'un parmi : `.vercel/project.json`, `wrangler.toml`, `.git/`, présence de `next` dans les dépendances

Si rien ne match, signale-le mais propose de continuer quand même (peut-être un projet non-Hypervibe que l'utilisateur veut quand même sauvegarder).

### 1c. Présenter le plan à l'utilisateur

Affiche un récap concis :

> ## 📦 Snapshot du projet **<nom>**
>
> Voici ce qui sera inclus dans le zip :
>
> | Élément | Statut | Notes |
> |---|---|---|
> | **Code + history Git** | ✅ inclus | Git bundle complet, restaurable via `git clone` |
> | **Working changes** | <✅ inclus / ➖ aucun> | Modifs non commitées capturées via `git diff HEAD` |
> | **Base de données** | <✅ inclus / ⚠️ non détectée> | Schéma + toutes les tables, format JSON |
> | **Variables d'env Vercel** | <✅ inclus / ⚠️ projet pas linké> | production + preview + development |
> | **Cloudflare R2** | <à confirmer> | Voir question ci-dessous |
> | **Mémoire Claude** | ✅ inclus | Fichiers dans `~/.claude/projects/.../memory/` |
> | **Configs** | ✅ inclus | Vercel, wrangler.toml, Stripe webhooks (URLs only, **sans secrets**) |
>
> ⚠️ **Note importante** : le zip contiendra des **secrets en clair** dans les fichiers `.env`. À traiter comme un document confidentiel après création.

### 1d. Question R2

Si wrangler est installé ET qu'il existe potentiellement des buckets `<projet>` ou `<projet>-eu` (ne pas vérifier en amont, c'est le script qui le détecte) :

Utilise **AskUserQuestion** :

> Question : "Inclure le contenu des buckets R2 dans le snapshot ?"
> - Option 1 : **Oui - tout inclure (recommandé)** - peut être long si beaucoup de fichiers (vidéos, images)
> - Option 2 : **Non - skip R2** - snapshot plus rapide, ne contient pas les fichiers uploadés
> - Option 3 : **Juste les buckets, pas le contenu** - équivalent à "non" actuellement (le script ne sait pas dumper que les metadata)

Si réponse = "Juste les buckets, pas le contenu", utiliser `--skip-storage` comme l'option 2 (et expliquer à l'user que dans cette version, la skill ne sait pas exporter les metadata sans le contenu, donc ça revient au même).

### 1e. Question chemin de sortie

Utilise **AskUserQuestion** :

> Question : "Où sauvegarder le zip ?"
> - Option 1 : **`C:/Users/<user>/Dropbox/Download/` (recommandé)** - emplacement de téléchargement standard, accessible cross-device
> - Option 2 : **Dans le dossier courant** - pratique si on veut tout au même endroit
> - Option 3 : **Autre chemin** - l'user spécifie en clair

Si Option 3, demande le chemin en suivi (texte libre). Vérifier qu'il existe ou peut être créé.

### 1f. Confirmation finale

Avant de lancer, dernière confirmation :

> Récap final :
> - Projet : `<nom>`
> - Source : `<chemin>`
> - Destination : `<chemin>/<nom>-snapshot-<TS>.zip`
> - R2 : <inclus / skippé>
>
> Lancer la sauvegarde ?

Si oui, passer à l'Étape 2. Sinon, on annule proprement.

---

## Étape 2 - Exécution

Lance le script bundlé :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/save-project/build-snapshot.mjs" \
  --project "<nom>" \
  --project-dir "<chemin-absolu-du-projet>" \
  --out "<chemin-de-destination>" \
  [--skip-storage si l'user a dit non]
```

Pendant l'exécution, le script logue chaque étape en stderr avec un préfixe `[step] status`. Tu peux remonter ces logs à l'utilisateur en temps réel via `↳ ...` (un par étape qui se termine).

À la fin, le script écrit en stdout un JSON `{status, zipPath, zipSize, timestamp, steps}`. Capture-le.

### Erreurs partielles

C'est OK si certaines étapes sont skippées (ex : pas de R2, projet pas linké Vercel) - le script continue. Une étape `error` ne bloque pas la suivante. Une seule étape vraiment fatale = échec du zip lui-même.

---

## Étape 3 - Rapport à l'utilisateur

Affiche un récap clair :

> ## ✅ Snapshot terminé
>
> **Fichier** : `<zipPath>`
> **Taille** : `<zipSize>`
>
> ### Contenu
>
> | Étape | Statut | Notes |
> |---|---|---|
> | Code + history | ✅ ok | <bundleBytes en MB>, modifs non commitées : <oui/non> |
> | Variables d'env | ✅ ok | <production: X vars, preview: Y, dev: Z> |
> | Base de données | ✅ ok | <driver>, <tableCount> tables, <totalRows> lignes au total |
> | Cloudflare R2 | <✅ ok / ➖ skippé> | <bucketsScanned> buckets, <totalObjects> objets (<totalSize>) |
> | Mémoire Claude | ✅ ok | <matchedDirs> dossier(s) mémoire copié(s) |
> | Configs | ✅ ok | <captured> |
>
> ### ⚠️ Sécurité du zip
>
> Ce fichier contient des **secrets en clair**. Avant tout :
> - Ne le partage pas par email non chiffré ni sur un canal public
> - Si tu le mets sur un cloud (Dropbox, iCloud…), assure-toi que c'est ton compte perso, pas un partagé
> - Si tu n'en as plus besoin, supprime-le
>
> ### Pour restaurer
>
> Le `MANIFEST.md` à l'intérieur du zip explique la procédure. En gros : `git clone code/repo.bundle`, puis recréer la DB / les buckets / les webhooks à partir des fichiers fournis. Tu peux toujours rouvrir Claude Code dans le dossier extrait et lui demander de guider la restauration.

Si une étape a `status: "error"`, mentionne-la honnêtement avec le message d'erreur - pas la peine de cacher.

Si l'étape `git-bundle` est skippée (pas un repo git), insiste : **sans git bundle, le code source n'est pas dans le snapshot**. Demander à l'utilisateur s'il veut quand même garder ce zip ou tout annuler.

---

## Erreurs courantes à gérer

- **Python non installé** : la dernière étape (le zip) échoue. Rare si Python est déjà installé (souvent une dépendance présente), mais possible chez certains utilisateurs. Dans ce cas, propose d'installer Python ou de zipper à la main depuis le dossier `WORK_DIR` que le script affiche en erreur.
- **DATABASE_URL pas trouvée** : le projet n'a peut-être pas de DB Neon, ou la variable a un autre nom. Demander à l'utilisateur s'il veut continuer sans DB (snapshot quand même utile pour le code/env/configs).
- **Vercel CLI absente** : étape env-vars skippée, on continue. Mentionner dans le rapport.
- **Wrangler CLI absente** : étape r2-download skippée, on continue.
- **Le script crash entièrement (exit 1)** : le `WORK_DIR` est laissé en l'état pour debug. Le path est dans l'output JSON. Donne-le à l'user pour qu'il puisse aller voir / supprimer manuellement.

---

## À NE PAS faire

- ❌ Ne lance jamais `/save-project` automatiquement depuis une autre skill sans confirmation explicite (le zip a un coût en temps et en disque)
- ❌ N'inclus jamais les `whsec_*` (webhook secrets Stripe) - le script s'en charge déjà mais reste vigilant si tu lis du code en parallèle
- ❌ Ne propose pas un `/restore-project` automatique - ça n'existe pas et c'est volontaire (trop dangereux). La restauration est manuelle et assistée.
- ❌ Ne fais pas de `git push` ni de `commit` automatique - on travaille en lecture seule sur le projet
