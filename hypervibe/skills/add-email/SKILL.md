<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: add-email
description: Add transactional email support (Resend or Brevo) to an existing T3 project. The skill auto-detects which provider to use based on env vars - no question asked when the choice is unambiguous. Can be called by /bootstrap or standalone.
---

# Add Email - Resend or Brevo

Adds transactional email support to the current project. **Supports two providers** (Resend and Brevo) with a single unified flow: the skill decides which one to install based on the user's existing API keys, without asking when the choice is unambiguous.

The deterministic core (SDK install, `mail.ts` + contact tRPC router scaffolding, `root.ts` patching, env var push) is handled by `scripts/setup-email.mjs --provider <resend|brevo>`. This SKILL takes care of: provider selection, prereqs validation, re-config detection, post-install steps (domain config, contact page, RGPD update), and the final summary.

## Communication de progression

Au démarrage, affiche une checklist en langage naturel. Pendant l'exécution, annonce avec `↳ …` puis marque `✅`. **Jamais** "Step N" / "Étape N" interne dans tes messages utilisateur. **Jamais** les noms de skills internes préfixées `_` - décris en langage simple.

---

## Préflight - coffre-fort ouvert

Cette skill lit la clé email (Resend/Brevo) du coffre-fort → d'abord, s'assurer qu'il est déverrouillé (suivre **`_ensure-vault`**) : `node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" status` → si `locked`/`expired`, lancer `launch.mjs unlock` (fenêtre, 1×/jour) ; si le coffre n'existe pas encore, déléguer à `_add-keyring`.

---

## Step 0 - Préflight : un provider est-il déjà configuré dans CE projet ?

**Avant toute chose**, invoke `_check-deps email` pour détecter l'état du projet :

```bash
result=$(node "${CLAUDE_SKILL_DIR}/../../scripts/check-deps.mjs" email)
email_ok=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).email.ok)")
email_provider=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).email.provider || 'none')")
```

### Si `email_ok = true` → mode re-configuration silencieuse (Resend ou Brevo)

Le projet a déjà un provider installé (`$email_provider` ∈ {`resend`, `brevo`}). **Reste sur ce provider** (pas de question, pas de switch automatique). Ne PAS lancer `setup-email.mjs` (le script refuse d'écraser `mail.ts` + `contact.ts` existants).

Affiche un menu adapté au provider :

> ## 📬 ${email_provider === "resend" ? "Resend" : "Brevo"} est déjà en place sur ton projet
>
> Qu'est-ce que tu veux faire ?
>
> 1. **Changer l'adresse d'expédition** (ex: passer à `contact@tondomaine.fr`)
> 2. **Changer l'adresse où tu reçois les messages** du formulaire de contact
> 3. **Créer la page `/contact`** si elle n'existe pas encore
> 4. **Tout refaire à zéro** (si la config est cassée - supprime d'abord les clés actuelles du `.env` ET les fichiers `src/server/mail.ts` + `src/server/api/routers/contact.ts`)
> 5. **Autre chose** - dis-moi ce que tu veux

Attends la réponse.

**Selon la réponse** :

| Choix | Action Resend | Action Brevo |
|---|---|---|
| 1 (changer sender) | Saute au **Step 6** (config domaine via `_dns-resend`). | Demande le nouveau `BREVO_SENDER_EMAIL`. Si custom domain, invoke `_dns-brevo`. Puis `_push-env-vars BREVO_SENDER_EMAIL=<email>` (et `BREVO_SENDER_NAME` si changé). Rappelle : le sender doit être verified dans Brevo dashboard (Settings → Senders & IPs). |
| 2 (changer recipient) | Invoke `_create-contact-page` en mode "update recipient only" - exécute juste son Step 2 (`CONTACT_RECIPIENT_EMAIL`) et skip la création si déjà existante. |
| 3 (créer page contact) | Invoke `_create-contact-page` directement. |
| 4 (tout refaire) | Pour Resend : supprime `RESEND_API_KEY` du `.env` + invite à révoquer dans le dashboard Resend. Pour Brevo : supprime `BREVO_API_KEY` du `.env`. Dans les deux cas : supprime `src/server/mail.ts` + `src/server/api/routers/contact.ts`. Puis repart au **Step 1** normal. |
| 5 (autre) | Demander des précisions. Ne pas lancer le flow d'install par défaut. |

**À la fin**, saute directement au **Step 9** (résumé).

### Si `email_ok = false` → install neuf, continue au Step 1

---

## Step 1 - Choisir le provider (automatique, sans question)

Lis les clés API user-scope :

```bash
HAS_RESEND_KEY=$(node "${CLAUDE_SKILL_DIR}/../../scripts/_read-user-env.mjs" RESEND_API_KEY 2>/dev/null | grep -c . || echo 0)
HAS_BREVO_KEY=$(node "${CLAUDE_SKILL_DIR}/../../scripts/_read-user-env.mjs" BREVO_API_KEY 2>/dev/null | grep -c . || echo 0)
```

Applique la **règle de décision** (PAS de question à l'utilisateur) :

| Clés user dispo | Provider choisi | À signaler dans le résumé final ? |
|---|---|---|
| Aucune | **Resend** | ✅ "J'ai installé Resend par défaut. Crée une clé API, je la rangerai dans ton coffre-fort (item `RESEND`) pour finaliser." |
| Resend seule | **Resend** | non (silencieux) |
| Brevo seule | **Brevo** | non (silencieux) |
| Les deux | **Brevo** | ✅ "Tu as les deux clés. J'ai pris Brevo. Pour rebasculer sur Resend plus tard : supprime ta config Brevo et relance `/add-email`." |

Stocke `CHOSEN_PROVIDER` (∈ {resend, brevo}) et `CHOICE_NOTE` (chaîne ou vide) pour les Steps suivants.

Affiche un message court à l'user, par exemple :

> ↳ Provider détecté : **Brevo** (clé Brevo détectée) ✅

Ou pour le défaut Resend sans clé :

> ↳ Aucune clé email détectée - j'installe **Resend par défaut**. Tu finaliseras avec la clé après. ✅

---

## Step 2 - Detect project + validate prereqs

Invoke `_detect-project-root` pour récupérer `PROJECT_NAME`, `WEB_DIR`, `IS_NEXTJS`. Abort si `IS_NEXTJS=no`.

### Si `CHOSEN_PROVIDER = resend`

**Plus de CLI Resend.** Vérifie que la clé Resend est dans le coffre-fort (l'app envoie via le SDK + `RESEND_API_KEY`, pas via la CLI) :

```bash
VAULT="${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs"
node "$VAULT" get RESEND api_key >/dev/null 2>&1; RC=$?
```
- `RC=0` → clé présente, passer au Step 3.
- `RC=2/3` (coffre verrouillé/expiré) → prévenir l'user, `node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" unlock` (bloquant), retry.
- `RC=4` (clé absente) → la faire créer + ranger dans le coffre :
  > Pour envoyer des emails, j'ai besoin d'une clé Resend (une seule fois - je la range dans ton coffre-fort).
  > 1. Va sur **https://resend.com/api-keys** → **Create API Key** → **Full Access** → copie-la.
  > 2. Une fenêtre va s'ouvrir : colle-la dedans (saisie masquée).
  ```bash
  node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" add --name RESEND --service Resend --fields "api_key:secret"
  ```
  Puis retry le `get`.

⚠️ Le script `setup-email.mjs --provider resend` lit ensuite `RESEND.api_key` depuis le coffre (non-interactif) - d'où l'importance que la clé y soit AVANT de l'appeler.

### Si `CHOSEN_PROVIDER = brevo`

Vérifie que la clé Brevo est dans le coffre-fort (l'app envoie via le SDK + `BREVO_API_KEY`) :

```bash
VAULT="${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs"
node "$VAULT" get BREVO api_key >/dev/null 2>&1; RC=$?
```
- `RC=0` → clé présente, passer au Step 3.
- `RC=2/3` (coffre verrouillé/expiré) → prévenir l'user, `node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" unlock` (bloquant), retry.
- `RC=4` (clé absente) → la faire créer + ranger dans le coffre :
  > Pour utiliser Brevo, j'ai besoin d'une clé API (une seule fois - je la range dans ton coffre-fort).
  > 1. Va sur **https://app.brevo.com/settings/keys/api** → **Generate a new API key** (nom `claude-code`) → copie-la (`xkeysib-...`).
  > 2. Une fenêtre va s'ouvrir : colle-la dedans (saisie masquée).
  ```bash
  node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" add --name BREVO --service Brevo --fields "api_key:secret"
  ```
  Puis retry le `get`.

⚠️ Le script `setup-email.mjs --provider brevo` lit ensuite `BREVO.api_key` depuis le coffre (non-interactif) - la clé doit y être AVANT de l'appeler.

### Décider du sender (Brevo uniquement)

Pour Brevo, le script a besoin de `--brevo-sender <email>`. Par défaut, **demande à l'user** son email d'expé désiré, OU prends l'email du compte Resend / Brevo de l'utilisateur (présent dans sa doc utilisateur ou son `.env`). Pour `--brevo-sender-name`, défaut = `<PROJECT_NAME>`.

Pour Resend, pas besoin - par défaut le script écrit `RESEND_FROM_EMAIL=onboarding@resend.dev` (sender de test) et on demande au Step 6 si l'user veut un domaine custom.

---

## Step 3 - Lancer setup-email.mjs

Lance le script avec le `--provider` choisi :

### Resend
```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/setup-email.mjs" \
  --provider resend \
  --name "<PROJECT_NAME>" \
  --web-dir "<WEB_DIR>"
```

### Brevo
```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/setup-email.mjs" \
  --provider brevo \
  --name "<PROJECT_NAME>" \
  --brevo-sender "<sender-email>" \
  --brevo-sender-name "<PROJECT_NAME>" \
  --web-dir "<WEB_DIR>"
```

Le script enchaîne 7 sous-étapes : preflight, get/read API key, install SDK, write `mail.ts`, write contact tRPC router, register `contactRouter` dans `root.ts`, push env vars.

### Pendant l'exécution

Le script affiche en direct :
- `▸ <étape>` quand il commence chaque sous-étape
- `✅ <résultat>` à la fin de chacune
- `⚠️ <warning>` pour les avertissements non-bloquants (rateLimitedProcedure absent, etc.)
- À la fin, un **handoff banner** structuré
- En dernière ligne sur succès, un objet JSON parseable :
  - Resend : `{"success":true,"provider":"resend","envVars":["RESEND_API_KEY","RESEND_FROM_EMAIL"]}`
  - Brevo : `{"success":true,"provider":"brevo","envVars":["BREVO_API_KEY","BREVO_SENDER_EMAIL","BREVO_SENDER_NAME"]}`

Laisse passer la sortie en direct (pas de `> /tmp/...`, pas de capture).

### Si échec

1. **Lis l'erreur détaillée** : juste au-dessus du handoff banner.
2. **Identifie l'étape failed** dans le banner (`❌ Failed at: <step>`). Le nom mappe 1:1 sur une fonction du script - ouvre `setup-email.mjs` et lis la fonction pour comprendre.
3. **Diagnostique** :
   - `preflight` → généralement un fichier déjà existant (`mail.ts` ou `contact.ts`) ou pas de Next.js / pas de tRPC. Traiter spécifiquement.
   - `getApiKey` Resend/Brevo → la clé n'est pas dans le coffre (ou coffre verrouillé). Ranger la clé : `node scripts/vault/launch.mjs add --name RESEND --service Resend --fields "api_key:secret"` (ou `--name BREVO --service Brevo`), après un `launch.mjs unlock` si besoin. Puis relancer.
   - `installSdk` → erreur pnpm (réseau, registry). Retry à la main : `cd <WEB_DIR> && pnpm add <pkg>`.
   - `writeMailTs` / `writeContactRouter` → permission FS (rare).
   - `registerRouter` → T3 a peut-être réorganisé `root.ts`. Patche manuellement : ajouter `import { contactRouter } from "~/server/api/routers/contact";` + `contact: contactRouter,` dans le `createTRPCRouter({...})`.
   - `pushEnvVars` → tout le code est en place, seules les env vars n'ont pas atterri. Invoke `_push-env-vars` manuellement.
4. **Continue** les étapes restantes manuellement en t'inspirant des fonctions du script.

---

## Step 4 - Update CLAUDE.md

Invoke `_update-claude-md` avec **les sections adaptées au provider choisi**.

### Si Resend

- `stack`: `- **Email**: Resend (transactional emails via \`sendMail()\` in \`<WEB_DIR>/src/server/mail.ts\`)`
- `env-vars`:
  - `- \`RESEND_API_KEY\` - Resend API key`
  - `- \`RESEND_FROM_EMAIL\` - default sender email`
  - `- \`CONTACT_RECIPIENT_EMAIL\` - destinataire du formulaire de contact (optionnel, fallback sur \`RESEND_FROM_EMAIL\`)`
- `conventions`:
  - `- Email : toujours utiliser \`escapeHtml()\` de \`~/server/mail\` sur les données utilisateur avant injection dans le HTML d'un email.`

### Si Brevo

- `stack`: `- **Email**: Brevo SDK v5 (\`BrevoClient\`) - transactional emails via \`sendMail()\` in \`<WEB_DIR>/src/server/mail.ts\``
- `env-vars`:
  - `- \`BREVO_API_KEY\` - Brevo transactional API key`
  - `- \`BREVO_SENDER_EMAIL\` - default sender email`
  - `- \`BREVO_SENDER_NAME\` - default sender name`
  - `- \`CONTACT_RECIPIENT_EMAIL\` - destinataire du formulaire de contact (optionnel, fallback sur \`BREVO_SENDER_EMAIL\`)`
- `conventions`:
  - `- Email : toujours piper les données utilisateur dans \`escapeForBrevo()\` (de \`~/server/mail\`) avant insertion dans \`htmlContent\`. Ne JAMAIS laisser passer un \`{{\` brut (input user, stack trace, JSON) dans \`htmlContent\` ou \`textContent\` - Brevo fait un templating Mustache-style silencieux qui jette l'email sans erreur visible.`

**Ajouter aussi une section dédiée** au quirk Brevo (sous le heading `## Email - Brevo quirk`) :

```markdown
## Email - Brevo quirk

Brevo runs implicit Mustache-style templating on \`htmlContent\` and \`textContent\` at send time. Any \`{{\` in the body (stack traces, malformed JSON, user input) raises an async parse failure - the SDK call already returned 201 by then, so the \`try/catch\` sees nothing and the email is silently dropped.

**Rules:**
- Always pipe user-provided or error-derived strings through \`escapeForBrevo()\` before inserting into \`htmlContent\`.
- For \`textContent\`, at minimum neutralize \`{{\` with \`.replace(/\{\{/g, "{ {")\`.
- Treat \`await sendMail(...)\` as "best effort, not confirmed sent" - for critical flows (password resets, payments), add a Brevo webhook to catch async failures.
```

---

## Step 5 - RGPD : politique de confidentialité

Ajoute le provider au registre des sous-traitants RGPD du projet :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/update-privacy-policy.mjs" --add <provider>
```

(où `<provider>` = `resend` ou `brevo` selon `CHOSEN_PROVIDER`). Le helper est idempotent. Si la page `politique-de-confidentialite/page.tsx` existe, elle se met à jour automatiquement.

Note : Brevo (Sendinblue SAS) est résident UE - pas de mécanisme de transfert hors UE à déclarer. Resend est aux US - mécanisme de transfert (clauses contractuelles types) déjà documenté dans le template.

---

## Step 6 - Custom sender / domain (optionnel, dernière étape avant la page contact)

À ce stade, le scaffolding est en place. Reste à décider du sender définitif.

### Si Resend (sender actuel = `onboarding@resend.dev`, sender de test)

Affiche :

> ## ✅ Le setup est en place - dernière étape : choisir l'email d'expédition
>
> Pour l'instant j'ai mis l'adresse de test Resend (`onboarding@resend.dev`). Elle marche mais ne peut envoyer qu'à ton propre email (celui de ton compte Resend). Parfait pour tester, pas pour écrire à des utilisateurs.
>
> Si tu veux envoyer depuis ta propre adresse (ex: `contact@mondomaine.fr`), je peux configurer ton domaine maintenant dans Resend (ajout DNS records + vérification, 1-2 min).
>
> Trois options :
>
> 1. **Laisser l'adresse de test pour l'instant**
> 2. **Utiliser mon domaine** - dis-moi l'email
> 3. **J'ai déjà un domaine Resend configuré** - dis-moi l'email à utiliser

#### Cas 1 - Laisser le défaut → skip au Step 7.

#### Cas 2 - Email custom, domaine pas encore dans Resend

Extrais le domaine. Vérifie qu'il n'est pas déjà vérifié (API Resend, clé du coffre) :

```bash
RTOK=$(node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" get RESEND api_key)
curl -s "https://api.resend.com/domains" -H "Authorization: Bearer $RTOK"
```

Si le domaine y figure avec `status == "verified"` → passe au Cas 3. Sinon vérifie Cloudflare :

```bash
result=$(node "${CLAUDE_SKILL_DIR}/../../scripts/check-deps.mjs" cloudflare)
cf_ok=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).cloudflare.ok)")
```

Si `cf_ok = true`, vérifie que le domaine est dans une zone CF :

```bash
curl -s -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  "https://api.cloudflare.com/client/v4/zones?name=<domaine>" \
  | node -e "const d = JSON.parse(require('fs').readFileSync(0, 'utf8')); console.log(d.result?.[0]?.id ? 'EXISTS' : 'NOT_FOUND');"
```

- `EXISTS` → invoke `_dns-resend` avec le domaine. Cette skill crée le domaine dans Resend, ajoute SPF/DKIM/MX via API CF, poll la vérification, update `RESEND_FROM_EMAIL`.
- `NOT_FOUND` → propose `/add-domain` (qui basculera DNS vers CF puis enchaînera Resend).

Si `cf_ok = false` → propose `/start` pour configurer Cloudflare, ou de laisser le défaut.

#### Cas 3 - Email custom, domaine déjà vérifié

Invoke `_push-env-vars` avec `RESEND_FROM_EMAIL=<email>`.

### Si Brevo (sender déjà défini au Step 2)

Le sender Brevo a été passé au script au Step 3 et est déjà en place. Si l'user veut **changer** maintenant :

Demande quel sender il veut. Si custom domain, invoke `_dns-brevo` avec le domaine pour configurer dans Brevo (SPF, DKIM, DMARC) + via API Cloudflare. Puis `_push-env-vars BREVO_SENDER_EMAIL=<nouveau>`.

⚠️ **Manual action Brevo** : le sender doit être **verified** dans le dashboard Brevo (Settings → Senders & IPs). Rappelle-le.

---

## Step 7 - Proposer la page de contact

Le back-end tRPC est créé par le script (procédure `contact.send` avec honeypot + escape provider-spécifique + rate limiting). Il manque la page front-end.

Propose à l'user :

> ## 📨 Et une page de contact qui marche tout de suite ?
>
> J'ai mis en place le moteur qui envoie les emails côté serveur. Si tu veux, je peux te créer **une page `/contact` fonctionnelle** maintenant - un formulaire Nom / Email / Message, bouton Envoyer, et tous les garde-fous anti-spam.
>
> Ça prend 30 secondes.

### Si accepte

Invoke `_create-contact-page`. Cette skill détecte automatiquement le provider via `_check-deps email` et adapte ce qu'elle crée.

### Si refuse

Skip - mentionner au Step 9 qu'il pourra demander *"crée-moi une page de contact"* plus tard.

---

## Step 8 - (vide, placeholder)

---

## Step 9 - Résumé final

Adapte selon le provider et la situation :

### Cas A - Resend installé avec `onboarding@resend.dev`

> ✅ Resend est configuré. Tes emails partiront depuis `onboarding@resend.dev` - sender de test qui ne peut écrire qu'à ton propre email pour l'instant. Suffisant pour tester. Quand tu voudras envoyer à tes utilisateurs, dis-moi *"configure mon domaine pour l'envoi d'emails"*.

### Cas B - Resend installé avec sender custom vérifié

> ✅ Resend est configuré. Tes emails partiront depuis `<email>`. Tu peux écrire à n'importe qui maintenant.

### Cas C - Brevo installé

> ✅ Brevo est configuré (`sendMail()` + `escapeForBrevo()` dans `<WEB_DIR>/src/server/mail.ts`).
>
> ⚠️ **Action manuelle requise** : vérifie que `<sender-email>` est un sender verified dans Brevo (Settings → Senders & IPs). Sans ça, les emails partent en erreur silencieuse côté Brevo.
>
> Une note sur le quirk de templating Brevo a été ajoutée à CLAUDE.md (`## Email - Brevo quirk`) pour que les futures sessions Claude ne réintroduisent pas le bug d'envoi silencieux.

### Dans tous les cas, ajoute :

- *Le moteur d'envoi est prêt (procédure tRPC `contact.send`, avec honeypot + escape + rate limiting)*
- Si la page contact a été créée : *Ta page `/contact` est prête, tu peux la tester tout de suite*
- Sinon : *Quand tu voudras une page de contact, dis-moi "crée-moi une page de contact"*
- Plan gratuit du provider :
  - Resend : 3 000 emails/mois, 100/jour
  - Brevo : 300 emails/jour (≈ 9 000/mois)
- Dashboard :
  - Resend : https://resend.com
  - Brevo : https://app.brevo.com

### Si `CHOICE_NOTE` est non vide (cf. Step 1)

**Ajoute systématiquement** la note de choix au début ou à la fin du résumé. Exemples :

- Cas "aucune clé" → "Note : tu n'avais aucune clé email. J'ai installé **Resend** par défaut. Crée une clé sur https://resend.com/api-keys, je la rangerai dans ton coffre-fort (item `RESEND`)."
- Cas "les deux clés" → "Note : tu avais **les deux clés** (Resend ET Brevo) dans tes env vars utilisateur. J'ai pris **Brevo** par défaut. Si tu préfères Resend pour ce projet, supprime la config (`.env` + `mail.ts` + `contact.ts`) et relance `/add-email`."

Si des warnings ont été remontés par le script (ex: `rateLimitedProcedure` absent), mentionne-les ici également.
