<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: add-storage
description: Add Cloudflare R2 file/image storage to an existing T3 project. Asks upfront what will be stored to infer public/private + propose UI build at the end.
argument-hint: ""
---


## ⚠️ Avant tout appel à `wrangler` (à faire AVANT toute autre commande wrangler de cette skill)

```bash
eval "$(node "${CLAUDE_SKILL_DIR}/../../scripts/wrangler-env-init.mjs")"
```

Cette ligne charge `CLOUDFLARE_API_TOKEN` depuis User scope (registry Windows / shell rc Mac/Linux) si pas dans `process.env`, et ajoute le pnpm bin au PATH (pour les bash sessions où `pnpm setup` n'a pas encore propagé). Sans ça, `wrangler` échoue avec "command not found" sur Mac (Spotlight), ou peut utiliser un compte Cloudflare différent de celui que l'utilisateur attend.


# Add Storage - Cloudflare R2 Configuration

Adds Cloudflare R2 bucket and S3-compatible upload utility, then proposes to build the user-facing layer (upload field, gallery, download link, etc.) adapted to what the user wants to store.

## Communication de progression

Au démarrage, affiche une checklist en langage naturel. Pendant l'exécution, annonce avec `↳ …` puis marque `✅`. **Jamais** "Step N" / "Étape N" interne dans tes messages utilisateur. **Jamais** les noms de skills internes préfixées `_` - décris en langage simple.

---


## Préflight - coffre-fort ouvert

Cette skill lit le token Cloudflare (R2) du coffre-fort → d'abord, s'assurer qu'il est déverrouillé (suivre **`_ensure-vault`**) : `node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" status` → si `locked`/`expired`, lancer `launch.mjs unlock` ; si le coffre n'existe pas, déléguer à `_add-keyring`.

---

## Step 0 - Préflight : R2 déjà configuré ?

**Avant toute chose**, invoke `_check-deps storage` pour détecter si R2 est déjà en place :

```bash
result=$(node "${CLAUDE_SKILL_DIR}/../../scripts/check-deps.mjs" storage)
storage_ok=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).storage.ok)")
storage_bucket=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).storage.bucket || '(non défini)')")
storage_jurisdiction=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).storage.jurisdiction || 'unknown')")
storage_warning=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).storage.jurisdictionWarning || '')")
```

### Si `storage_ok = true` → mode re-configuration

R2 est déjà en place (bucket : `$storage_bucket`, juridiction : `$storage_jurisdiction`). Ne PAS recréer le client S3, ni réécrire l'utilitaire d'upload.

**Si `$storage_jurisdiction != "eu"`** (juridiction par défaut ou inconnue) → afficher d'abord un warning AVANT le menu :

> ⚠️ **Attention juridiction R2** : ton bucket `$storage_bucket` est en juridiction par défaut (globale Cloudflare), pas en juridiction EU stricte. Concrètement les fichiers peuvent être stockés dans n'importe quel datacenter Cloudflare (USA inclus), ce qui n'est pas optimal côté RGPD. Une migration vers la juridiction EU est recommandée (option 5 du menu ci-dessous).

Puis afficher le menu :

> ## 📦 Le stockage R2 (Cloudflare) est déjà en place sur ton projet (bucket : **$storage_bucket**)
>
> Qu'est-ce que tu veux faire ?
>
> 1. **Changer de bucket** (ex: passer d'un bucket privé à un bucket public avec URL publique) - je crée le nouveau bucket et bascule `R2_BUCKET_NAME`
> 2. **Régénérer les clés d'accès R2** (rotation de sécurité, ou si tu crains une fuite)
> 3. **Changer l'URL publique** (`R2_PUBLIC_URL`) après avoir branché un domaine custom au bucket
> 4. **Tout refaire à zéro** (utile seulement si la config R2 est cassée - supprime d'abord les clés `R2_*` du `.env` local)
> 5. **Migrer vers la juridiction EU** (recommandé si pas déjà fait - copie du contenu vers un bucket EU strict + bascule des env vars, ~5-30 min selon la taille)
> 6. **Autre chose** - dis-moi ce que tu veux

Attends la réponse.

**Selon la réponse** :

| Choix | Action |
|---|---|
| 1 (changer de bucket) | Demander le nom du nouveau bucket + public/privé. Créer via `wrangler r2 bucket create <nom> -J eu` (juridiction EU stricte, RGPD - ne JAMAIS omettre `-J eu`). Push `R2_BUCKET_NAME=<nouveau>` via `_push-env-vars`. Rappeler que les fichiers de l'ancien bucket ne sont pas migrés automatiquement. |
| 2 (rotation clés) | Guider vers dashboard Cloudflare → R2 → Manage R2 API tokens → Revoke l'ancien + Create new token avec mêmes permissions sur le bucket. Push `R2_ACCESS_KEY_ID` et `R2_SECRET_ACCESS_KEY` via `_push-env-vars`. |
| 3 (update public URL) | Demander la nouvelle URL publique (ex: `https://assets.mondomaine.fr`). Push `R2_PUBLIC_URL=<url>` via `_push-env-vars`. Rappeler que côté Cloudflare, il faut avoir connecté un custom domain au bucket via dashboard R2. |
| 4 (tout refaire) | Abort : demander à l'user de nettoyer manuellement ses env vars R2, puis relancer. |
| 5 (migrer vers EU) | Lancer la migration : créer bucket temp EU, copier les objets, supprimer l'ancien bucket, recréer en EU avec le même nom, recopier depuis temp, mettre à jour `R2_ENDPOINT` (avec `.eu.`) et `R2_PUBLIC_URL` (nouveau hash), enabler le public access côté EU. Détails : voir le pattern utilisé dans la migration hyperart de 2026-05-13 (script Node avec `@aws-sdk/client-s3`, deux clients S3 dont la destination utilise l'endpoint `.eu.r2.cloudflarestorage.com`). Token R2 existant peut être réutilisé si scope mis à jour sur le nouveau bucket via dashboard. |
| 6 (autre chose) | Demander précisions. Ne pas lancer le flow complet par défaut. |

**À la fin**, saute directement au **résumé final**.

### Si `storage_ok = false` (pas encore configuré)

Continuer normalement au Step 1. C'est le flow d'installation initial.

---

## Step 1 - Check prerequisites

Invoke the `_detect-project-root` internal skill to get `PROJECT_NAME`, `WEB_DIR`, `IS_NEXTJS`. Abort if `IS_NEXTJS=no`.

### 1.a - Vérifier le token Cloudflare

R2 est géré par Cloudflare, donc la skill exige que Cloudflare soit déjà connecté à ton environnement. On vérifie via `_check-deps cloudflare` (qui valide la présence ET la validité du token) :

```bash
result=$(node "${CLAUDE_SKILL_DIR}/../../scripts/check-deps.mjs" cloudflare)
cf_ok=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).cloudflare.ok)")
```

**Si `cf_ok = false`** → router vers `/start` (même pattern que `/add-domain` et `/new-email-address`). `/start` installe Wrangler et configure `CLOUDFLARE_API_TOKEN` d'un coup - pas la peine de le refaire ici :

> Le stockage R2 passe par Cloudflare, et j'ai besoin de ton compte Cloudflare connecté à ton ordi. Ce n'est pas encore fait.
>
> Lance **`/start`** - ça installe Wrangler (la CLI Cloudflare) et configure le token API en 2 minutes guidées. Puis tu relances `/add-storage` et je reprends ici.

Ne pas continuer tant que `cf_ok = true`.

### 1.b - Sécurité : Wrangler bien présent ?

Le token est là. Dans 99 % des cas, Wrangler a aussi été installé par `/start` (il fait partie des 6 essentiels). On le vérifie quand même au cas où l'user l'aurait désinstallé manuellement :

```bash
wrangler --version 2>/dev/null
wrangler whoami 2>/dev/null
```

**Si l'une des deux commandes échoue** → fallback : invoquer `_setup-wrangler` pour (ré)installer et re-vérifier. Puis re-check `wrangler whoami` avant de continuer.

**Si les deux passent** → Wrangler est prêt, continuer au Step 2.

## Step 2 - Context : qu'est-ce qui sera stocké ?

Avant de toucher au code, comprendre ce que l'utilisateur veut stocker. Cela conditionne :
- La visibilité du bucket (public ou privé) → inférée par Claude
- Le code généré (URLs directes vs URLs signées)
- L'UI proposée à la fin

Demander en langage naturel :

> Avant de configurer le stockage, dis-moi ce que tes utilisateurs vont pouvoir ajouter sur ton site :
>
> Quelques exemples :
> - photos de profil
> - photos de produits
> - documents PDF (contrats, factures, devis...)
> - fichiers Excel ou rapports
> - autre chose ?
>
> Tu peux en mettre plusieurs. Si tu sais pas encore, dis-le, on configurera l'essentiel et tu pourras enrichir plus tard.

**Inférence interne** (NE PAS afficher à l'utilisateur) - Claude classe selon les réponses :

| Type fourni par l'utilisateur | Visibilité technique | Tracking en base | UI typique à proposer |
|---|---|---|---|
| photos de profil / avatars | Public (URL directe) | champ `avatarUrl` sur user | champ "ajouter une photo" + aperçu |
| photos de produits | Public | table avec liste d'images par produit | upload multi + mini-galerie admin |
| documents PDF, contrats, factures | **Privé** (URLs signées) | table avec owner + check d'accès | upload + liste personnelle téléchargeable |
| exports CSV / Excel / rapports générés | **Privé** (URLs signées, expiration courte) | optionnel (lien usage unique) | bouton "Exporter" + lien téléchargement |
| mixé public + privé | **Privé par défaut** + signed URLs partout (safer) | obligatoire | dépend des types |
| à définir | **Privé** par défaut (safer) | optionnel | upload générique |

Stocker `<storage_context>` = `{types, visibility, db_tracking}` pour les Steps suivants.

## Step 3 - Check existing buckets and inform about pricing

List existing R2 buckets **dans les deux juridictions** (par défaut + EU) et sommer pour le compte total, car la skill crée systématiquement les nouveaux buckets en juridiction EU stricte mais l'utilisateur peut avoir des buckets existants dans les deux juridictions :

```bash
wrangler r2 bucket list 2>&1          # default jurisdiction
wrangler r2 bucket list -J eu 2>&1    # EU jurisdiction
```

Le but principal de cette double liste est (a) détecter si R2 est activé sur le compte et (b) afficher un compte total correct dans le message pricing ci-dessous.

### 3.a - Si R2 n'est pas encore activé sur le compte

Si la commande échoue avec un message du type `R2 is not enabled`, `must purchase R2`, `subscription required`, `must sign up for R2`, ou `10000` (code d'erreur Cloudflare quand R2 n'est pas activé) → R2 n'a jamais été activé sur ce compte Cloudflare. C'est gratuit jusqu'à 10 Go mais Cloudflare exige une carte bancaire pour activer le service (jamais débitée tant que tu restes dans le free tier).

Afficher à l'utilisateur :

> R2 n'est pas encore activé sur ton compte Cloudflare. Pour l'activer (gratuit jusqu'à 10 Go, mais Cloudflare demande une carte bancaire pour ouvrir le service - elle n'est pas débitée tant que tu restes dans le gratuit) :
>
> 1. Va sur **https://dash.cloudflare.com/**
> 2. Dans le menu de gauche : **Storage & Databases** → **R2 Object Storage** → **Overview**
> 3. Clique sur **"Add R2 subscription to my account"**
> 4. Renseigne ta carte bancaire (obligatoire pour activer, mais aucun débit tant que tu ne dépasses pas le gratuit)
> 5. Une fois validé, clique sur **"Continue to R2"**
>
> Dis-moi quand c'est fait et je reprends.

Attendre la confirmation de l'utilisateur, puis re-tenter `wrangler r2 bucket list`. Si ça passe → continuer. Si ça échoue toujours avec la même erreur → demander à l'user de vérifier qu'il a bien finalisé l'activation côté dashboard.

### 3.b - R2 est activé : informer sur le pricing

Inform the user :

> Tu as actuellement X bucket(s) de stockage R2. Le plan gratuit Cloudflare R2 inclut :
> - **10 Go** de stockage / mois
> - **1M** opérations en écriture / mois
> - **10M** opérations en lecture / mois
> - **Aucun frais** quand un fichier est téléchargé (transfert sortant gratuit)
>
> Au-delà du gratuit : 0,015 $/Go/mois. Vérifie ton usage sur https://dash.cloudflare.com/ → R2 → Overview.

## Step 4 - Create R2 bucket

**Toujours en juridiction EU stricte** (`-J eu`) pour la conformité RGPD. Les données stockées dans ce bucket ne pourront jamais quitter l'Union Européenne, contrairement à la juridiction globale par défaut qui peut placer les fichiers dans n'importe quel datacenter Cloudflare (USA compris).

```bash
wrangler r2 bucket create <PROJECT_NAME>-assets -J eu
```

**Si `<storage_context>.visibility = "public"`** : activer aussi l'accès public sur ce bucket pour permettre des URLs directes (`https://pub-<hash>.r2.dev/<key>`). Le flag `-J eu` est OBLIGATOIRE ici aussi sinon Wrangler cherche dans la juridiction globale et ne trouve pas le bucket :
```bash
wrangler r2 bucket dev-url enable <PROJECT_NAME>-assets -J eu
```
Récupérer l'URL `pub-...r2.dev` retournée et la stocker comme `R2_PUBLIC_URL`.

**Si `<storage_context>.visibility = "private"`** : ne PAS activer l'accès public. Tous les téléchargements passeront par des URLs signées générées server-side (le code de Step 5 le fait).

**⚠️ Important pour la suite** : toute future commande `wrangler r2 ...` sur ce bucket (info, delete, dev-url disable, etc.) doit inclure `-J eu`. Sans ce flag, Wrangler renvoie "bucket not found" car il interroge la juridiction globale. À documenter dans le CLAUDE.md du projet en Step 7.

## Step 5 - Install S3 client and create upload utility

```bash
pnpm add @aws-sdk/client-s3
```

(Si visibility = private, ajouter aussi `pnpm add @aws-sdk/s3-request-presigner` pour les URLs signées.)

Create `<WEB_DIR>/src/server/storage.ts` avec le client S3-compatible R2 et les helpers adaptés :
- `uploadObject(key, body, contentType)` - upload depuis le serveur (commun aux 2 modes)
- `deleteObject(key)` - suppression (commun)
- **Si public** : `getPublicUrl(key)` - retourne `<R2_PUBLIC_URL>/<key>` direct
- **Si private** : `getSignedUploadUrl(key, contentType, expiresIn=3600)` - pour les uploads directs depuis le navigateur, ET `getSignedDownloadUrl(key, expiresIn=3600)` - pour les téléchargements temporaires

## Step 6 - Push non-secret env vars

Invoke `_push-env-vars` with :
- `CLOUDFLARE_ACCOUNT_ID=<from wrangler whoami>`
- `R2_BUCKET_NAME=<PROJECT_NAME>-assets`
- `R2_ENDPOINT=https://<account-id>.eu.r2.cloudflarestorage.com` (note le `.eu.` - l'endpoint S3 d'un bucket en juridiction EU est différent de l'endpoint global)
- **Si public** : ajouter aussi `R2_PUBLIC_URL=<l'URL pub-...r2.dev récupérée en Step 4>`

**Do NOT push `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` ici** - créés manuellement par l'utilisateur en Step 8.

## Step 7 - Update CLAUDE.md

Invoke `_update-claude-md` with :
- `stack` : `- **Storage**: Cloudflare R2 ([public|private] selon contexte, juridiction EU stricte, util dans \`<WEB_DIR>/src/server/storage.ts\`)`
- `conventions` :
  - `- Stockage R2 : quand on supprime un enregistrement (ou un champ) qui référence un fichier uploadé, **toujours** supprimer aussi l'objet R2 correspondant via \`deleteObject(key)\` (de \`~/server/storage\`) dans la même opération. Ne jamais supprimer seulement la ligne en base : ça laisse des fichiers orphelins dans le bucket (coût de stockage qui grimpe + données qui survivent à leur suppression, problème RGPD). Idem pour un remplacement de fichier : supprimer l'ancien objet R2 après avoir uploadé le nouveau. Pour une suppression multiple (ex : suppression d'un produit avec 5 photos), supprimer toutes les clés R2 associées.`
- `env-vars` :
  - `- \`CLOUDFLARE_ACCOUNT_ID\` - Cloudflare account ID`
  - `- \`R2_ACCESS_KEY_ID\` - R2 API token access key (créé manuellement)`
  - `- \`R2_SECRET_ACCESS_KEY\` - R2 API token secret (créé manuellement)`
  - `- \`R2_BUCKET_NAME\` - nom du bucket R2`
  - `- \`R2_ENDPOINT\` - endpoint S3-compatible R2 (format EU : \`.eu.r2.cloudflarestorage.com\`)`
  - **Si public** : `- \`R2_PUBLIC_URL\` - URL publique du bucket pour servir les fichiers en direct`
- `custom` :
  - heading : `## Stockage R2 - contexte`
  - body : contenu basé sur `<storage_context>` du Step 2. Format :
    ```
    Bucket : <PROJECT_NAME>-assets ([public | privé avec URLs signées], **juridiction EU stricte** - données garanties UE, jamais déplacées hors Union Européenne)

    Important : toute commande `wrangler r2 ...` sur ce bucket doit inclure le flag `-J eu` (sinon Wrangler interroge la juridiction globale et renvoie "bucket not found").

    Types de fichiers stockés :
    - <type 1 fourni par l'user>
    - <type 2>
    ...

    Tracking en base : [oui (table à créer) | non (juste un champ url)]

    UI : [en place | à construire - voir CLAUDE.md "À faire" si skippé]
    ```

## Step 8 - Manual : API credentials

R2 demande des credentials S3 séparés du token Cloudflare API (limitation Cloudflare). Cette étape doit être faite par l'utilisateur :

> Pour finir le branchement R2, j'ai besoin de 2 clés que tu dois créer toi-même (Cloudflare ne permet pas de les générer automatiquement) :
>
> 1. Va sur **https://dash.cloudflare.com/**
> 2. Dans la barre de gauche, clique sur **Storage & databases** → **R2 Object Storage** → **Overview**
> 3. Dans la page qui s'ouvre, en bas à droite dans l'encart **"Account details"**, clique sur **"{} Manage"**
> 4. Clique sur **"Create account API token"**
> 5. **Renomme le token** du nom de l'application (`<PROJECT_NAME>`) + **Permissions** : **"Object Read & Write"** + sélectionne **"Apply to specific buckets only"** et choisis le bucket qui vient d'être créé (`<PROJECT_NAME>-assets`)
> 6. Clique sur **"Create Account API Token"** en bas
> 7. Cloudflare affiche (une seule fois) un **Access Key ID** et un **Secret Access Key** : colle-les-moi ici, je les pousse sur `.env` + Vercel

Quand l'utilisateur fournit les 2 clés, invoquer `_push-env-vars` avec :
- `R2_ACCESS_KEY_ID=<access key fourni>`
- `R2_SECRET_ACCESS_KEY=<secret key fourni>`

## Step 9 - Proposer de construire la couche utilisateur

Le stockage est branché côté serveur ✅. Mais pour que tes utilisateurs puissent vraiment ajouter et voir des fichiers, il faut maintenant l'UI. Adapter la proposition à `<storage_context>` du Step 2 - décrire à l'utilisateur **ce qu'il va obtenir** (en langage clair), pas comment c'est construit.

**Exemples de proposition selon le type** (Claude adapte aux types réels fournis) :

| Type | Proposition à l'utilisateur (sans jargon) |
|---|---|
| photos de profil | "un champ pour ajouter sa photo de profil (avec aperçu avant validation) et l'affichage de la photo dans toute l'app" |
| photos de produits | "une page d'administration pour ajouter / retirer des photos sur chaque produit, avec l'affichage des galeries côté visiteur" |
| documents PDF / contrats | "un endroit pour ajouter un document, et une page personnelle où chaque utilisateur retrouve ses propres fichiers et peut les télécharger (sécurisé : personne d'autre ne peut y accéder)" |
| exports CSV/Excel | "un bouton 'Exporter' qui génère le fichier et propose le téléchargement (lien valide quelques minutes)" |

Format du prompt user (à adapter) :

> Le stockage est en place côté serveur ✅. Pour que tes utilisateurs puissent vraiment ajouter et voir leurs `<type fourni>`, il manque la partie visible - typiquement :
> - <bullet 1 adapté au type>
> - <bullet 2>
> - …
>
> Je peux te construire tout ça maintenant, ou tu préfères le faire toi-même plus tard ?

**Si oui** :
- Lire `<storage_context>` (et la section "Stockage R2 - contexte" du CLAUDE.md)
- Vérifier si add-db est en place - si oui et que `db_tracking = true`, créer la table appropriée (ex: `documents` avec `owner_id`, `r2_key`, `name`, `mime_type`, `size`, `created_at`)
- **Détecter si i18n est actif** : check l'existence de `src/i18n/routing.ts`. Si oui, génère tout le texte affiché des composants via `useTranslations("storage")` (ou autre namespace logique) et ajoute les clés FR + EN dans chaque `messages/<locale>.json` au fur et à mesure. Exemples de clés : `"Choisis un fichier"`, `"Glisse-dépose ici"`, `"Téléchargement…"`, `"Erreur lors de l'upload"`, `"Supprimer"`, etc. Sans i18n actif, garde des strings FR en dur. Le but : éviter que `/add-i18n` ait à retro-extraire ces strings plus tard.
- Construire les composants UI avec le style du projet (lire `globals.css` + composants shadcn dispo dans `~/components/ui/`) :
  - **Composant upload** : drag-drop ou file picker, aperçu pour images, barre de progression, validation taille/type
  - **Procédure tRPC** : pour les uploads privés, retourne une URL signée d'upload direct vers R2 ; pour les publics, upload via le serveur puis retourne l'URL publique
  - **Affichage** : `<Image>` Next.js pour les images publiques, lien `<a>` ou bouton de téléchargement pour les privés (avec génération de l'URL signée à la volée)
  - **Suppression (CRITIQUE)** : si l'UI permet de **supprimer** un fichier (bouton "Supprimer" sur une photo, retrait d'un produit, remplacement d'un avatar…), la procédure tRPC de suppression **doit appeler `deleteObject(key)` sur R2**, pas seulement retirer la ligne en base. Pattern : supprimer d'abord l'objet R2 (ou en parallèle), puis l'enregistrement DB ; en cas d'échec R2, logger sans bloquer la suppression DB (mais ne jamais skip l'appel `deleteObject`). Pour une suppression en cascade (ex : supprimer un produit = supprimer ses N photos), itérer `deleteObject` sur toutes les clés. Pour un **remplacement** de fichier : uploader le nouveau, mettre à jour la référence, puis `deleteObject` sur l'ancienne clé. Objectif : zéro objet orphelin dans le bucket (coût + RGPD).
  - **Sécurité (privé)** : check d'auth dans la procédure tRPC (l'utilisateur doit être propriétaire ou avoir les droits)
- Mettre à jour la section "## Stockage R2 - contexte" du CLAUDE.md avec "UI : en place ✅"

**Si non / plus tard** :
- Mentionner explicitement dans le Step 10 Summary comme action manuelle restante
- Ne pas marquer "UI : en place" dans le CLAUDE.md

## RGPD - Politique de confidentialité

Ajoute Cloudflare R2 au registre des sous-traitants RGPD du projet :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/update-privacy-policy.mjs" --add cloudflare-r2
```

Le helper est idempotent. Si la page `politique-de-confidentialite/page.tsx` existe (créée par `/bootstrap`), elle se met à jour automatiquement. Sinon, seul le registre est créé - `/rgpd-audit` pourra générer la page plus tard.

## Step 10 - Summary

Présenter à l'utilisateur :

> ✅ **Stockage Cloudflare R2 configuré.**
>
> **Bucket** : `<PROJECT_NAME>-assets` ([public - URL directe disponible | privé - accès via URLs signées])
> **Free tier** : 10 Go / mois (largement suffisant pour démarrer)

Si UI construite en Step 9 :
> - 🎨 L'interface pour ajouter et voir tes `<types>` est en place. Tu peux tester sur les pages concernées.

Si UI skippée :
> - 🎨 **Interface utilisateur non créée** - quand tu seras prêt à l'ajouter, dis-moi *"ajoute la fonctionnalité d'upload"* et je construirai les pages avec le bon design (le contexte est déjà noté dans `CLAUDE.md` → "Stockage R2 - contexte").

Si l'utilisateur n'a pas encore créé les credentials R2 (Step 8) :
> - 🔑 **Étape manuelle restante** : créer les 2 clés R2 dans le dashboard Cloudflare (instructions données ci-dessus). Sans ces clés, aucun upload ne peut fonctionner.
