<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _setup-gsc
description: Internal helper to connect Google Search Console via a service account stored in the Bitwarden vault (no MCP, no Python, no restart). Guides the one-time creation of a Google service account, stores its JSON key in the vault (item GSC_SERVICE_ACCOUNT), and grants it owner access on the GSC property. Triggered by /gsc when GSC is not yet configured. Not meant to be invoked directly by users.
user-invocable: false
allowed-tools: Bash Read
---

# Setup GSC (via coffre-fort) - Internal helper

Tu connectes Google Search Console à Hypervibe via un **service account Google** dont la clé JSON est rangée dans le **coffre-fort** (item `GSC_SERVICE_ACCOUNT`, champ `credentials`). Ensuite `/gsc` lit les données via l'API REST avec un token forgé à la volée (`gsc-token.mjs`).

C'est un setup **one-time par machine** : une fois fait, tous les futurs `/gsc` (sur n'importe quel projet) utilisent directement le coffre. Scope `webmasters` (read + write) → Claude est autonome (ajout propriété, vérif DNS, sitemap).

> Scripts : `VAULT="${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs"`, `STORE="${CLAUDE_SKILL_DIR}/../../scripts/vault/store-file-secret.mjs"`, `GSCTOKEN="${CLAUDE_SKILL_DIR}/../../scripts/gsc/gsc-token.mjs"`, `OPENURL="${CLAUDE_SKILL_DIR}/../../scripts/open-url.mjs"`.

---

## Step 1 - Coffre-fort prêt ?

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" status 2>/dev/null
```
- `unlocked` → continuer Step 2.
- `expired` / `locked` → ouvrir l'unlock : `node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" unlock` (bloquant), puis re-tester.
- Erreur (pas de `bw`, pas de compte) → le coffre n'est pas installé : déléguer à **`_add-keyring`** d'abord, puis revenir ici.

---

## Step 2 - Annoncer le plan

> Pour connecter Google Search Console, on crée une fois un *compte technique* Google (~7 minutes). Après ça, je gère tout sur tous tes projets. Étapes :
>
> 1. Tu crées un compte technique (service account) dans Google Cloud Console
> 2. Tu télécharges sa clé (un fichier JSON)
> 3. Tu me donnes le chemin du fichier → je le range dans ton coffre-fort
> 4. Tu autorises ce compte technique sur ton Search Console (3 clics)
>
> Pas de redémarrage, pas d'installation lourde. On y va ?

Si refus → proposer un audit on-page via `/seo` (sans GSC) et stopper proprement.

---

## Step 3 - Créer le service account (manuel, browser)

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/open-url.mjs" "https://console.cloud.google.com/"
```

> Connecte-toi avec **le compte Google qui a accès à ton Search Console**.
>
> 1. En haut, sélectionne/crée un projet (menu projet → **NEW PROJECT** → nom ex "Claude Code Access" → **CREATE**)
> 2. Menu gauche → **APIs & Services** → **Library** → active **DEUX** APIs (cherche chacune → **ENABLE**) : **"Search Console API"** ET **"Site Verification API"** (la 2ème permet d'ajouter + vérifier une propriété automatiquement)
> 3. **APIs & Services** → **Credentials** → **+ CREATE CREDENTIALS** → **Service account**
> 4. **Service account name** : `claude-code-gsc` → **CREATE AND CONTINUE** → rôles vides (skip) → **DONE**
> 5. Clique sur le service account créé → onglet **KEYS** → **ADD KEY** → **Create new key** → **JSON** → **CREATE**
> 6. Un fichier `.json` se télécharge (souvent dans `~/Downloads/`)

Demander le chemin :

> Donne-moi le **chemin complet** du fichier JSON téléchargé (ex Windows : `C:\Users\<toi>\Downloads\claude-...json` ; Mac/Linux : `~/Downloads/claude-...json`).

---

## Step 4 - Ranger la clé dans le coffre (et lire l'email du SA)

D'abord extraire l'email du service account (non secret - sert au Step 5) :

```bash
SA_EMAIL=$(node -e "console.log(JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')).client_email)" "<path>")
echo "$SA_EMAIL"
```
Si ça échoue (`client_email` absent) → l'user a probablement téléchargé un **OAuth client** au lieu d'un **service account** (erreur fréquente) : le renvoyer au Step 3 point 3 (bien choisir **Service account**).

Puis stocker le fichier dans le coffre (le contenu va fichier→coffre, ne transite jamais par Claude) :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/vault/store-file-secret.mjs" \
  --file "<path>" --name GSC_SERVICE_ACCOUNT --field credentials \
  --service "Google Search Console" --json
```
- `Created/Updated 'GSC_SERVICE_ACCOUNT'` → ✅. Conseiller à l'user de **supprimer le fichier JSON téléchargé** (la clé est désormais dans le coffre, plus besoin de la laisser en clair sur le disque).
- exit 2/3 → coffre verrouillé : unlock puis relancer.
- exit 5 → fichier pas du JSON valide : mauvais fichier, redemander.

---

## Step 5 - Autoriser le compte technique sur Search Console (manuel, browser)

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/open-url.mjs" "https://search.google.com/search-console"
```

> Dernière étape (1 min) - je donne accès au compte technique sur ton Search Console :
>
> 1. Si ta propriété n'existe pas encore : **Add property** → format **Domain** → ton domaine racine (la vérif DNS, je m'en occupe après).
> 2. Sélectionne ta propriété → **Paramètres** (engrenage, bas du menu gauche) → **Utilisateurs et autorisations**
> 3. **AJOUTER UN UTILISATEUR** → e-mail : `<SA_EMAIL>` → autorisation **Propriétaire** (Owner) → **Ajouter**
>
> Dis-moi *"c'est fait"*.

⚠️ Pour tracker plusieurs sites : il faut ajouter `<SA_EMAIL>` comme owner sur **chaque** propriété (Google ne propage pas entre properties).

---

## Step 6 - Vérifier (pas de redémarrage)

Forger un token + lister les propriétés visibles :

```bash
TOK=$(node "${CLAUDE_SKILL_DIR}/../../scripts/gsc/gsc-token.mjs" --readonly 2>/dev/null); RC=$?
[ $RC -eq 0 ] && curl -s -o /dev/null -w "%{http_code}\n" -H "Authorization: Bearer $TOK" "https://www.googleapis.com/webmasters/v3/sites"
```
- token OK + HTTP 200 → ✅ GSC configuré. Rendre la main à `/gsc` (qui poursuit avec son audit).
- exit 2/3 → coffre verrouillé : unlock, retry.
- exit 4 → la clé n'est pas dans le coffre : revenir au Step 4.
- HTTP 403 → le SA n'a pas (encore) accès : Step 5 pas terminé ou sur la mauvaise propriété.

---

## Artefacts

- Coffre-fort : item `GSC_SERVICE_ACCOUNT` (champ `credentials` = JSON du SA).
- Google : projet + service account créés ; SA ajouté comme owner sur la/les propriété(s) GSC.
- **Aucun** MCP dans `.claude.json`, **aucun** paquet Python, **aucun** redémarrage.

Tous les futurs `/gsc` sautent ce setup et lisent le coffre.
