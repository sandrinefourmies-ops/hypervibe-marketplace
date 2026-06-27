<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _create-contact-page
description: Internal helper - creates a functional /contact page with a secured form (honeypot anti-spam, rate limiting delegated to the tRPC procedure, HTML injection protection). Detects i18n, email provider (Resend vs Brevo), and shadcn/ui + react-hook-form deps. Invoked by /add-email or any future skill that needs to add a contact UI. Not meant to be called directly by users.
user-invocable: false
allowed-tools: Bash, Read, Write, Edit, Glob, Grep
---

# Create Contact Page - Internal helper

Crée une page `/contact` fonctionnelle avec un formulaire sécurisé (honeypot anti-spam invisible, rate limiting côté serveur, escape HTML/Brevo sur tous les champs user). Invoquée par `/add-email` après que l'user a accepté l'offre de création.

**Prérequis attendus** (normalement garantis par la skill appelante) :
- La procédure tRPC `contact.send` existe (créée par `add-email`)
- L'utilitaire `mail.ts` exporte `sendMail` + la fonction d'escape (`escapeHtml` pour Resend, `escapeForBrevo` pour Brevo)
- shadcn/ui est installé (via `/bootstrap`)

## Public non-tech : règles de langage

Les utilisateurs peuvent être non-techniques. Zéro jargon gratuit dans les messages. Ne mentionne jamais les noms de skills internes préfixées `_` à l'user.

---

## Step 1 - Détecter le contexte du projet

Invoke `_detect-project-root` pour récupérer `PROJECT_NAME`, `WEB_DIR`, `IS_MONOREPO`, `IS_NEXTJS`.

Invoke `_check-deps email i18n` :

```bash
result=$(node "${CLAUDE_SKILL_DIR}/../../scripts/check-deps.mjs" email i18n)
email_provider=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).email.provider || 'none')")
i18n_ok=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).i18n.ok)")
```

### Conséquences du provider détecté

**Si `email_provider === "none"`** → abort : la page de contact dépend d'un backend email fonctionnel. Informer la skill appelante et ne rien créer.

Sinon (`resend` ou `brevo`) → continuer. La page client côté React est **identique dans les deux cas** (l'escape HTML/Brevo se fait côté serveur dans `contact.send`, pas dans la page). Pas besoin de distinguer.

Récupère aussi le sender email actuel depuis l'env local (utile pour le Step 2) :

```bash
SENDER_EMAIL_VAR=$(case "$email_provider" in resend) echo "RESEND_FROM_EMAIL";; brevo) echo "BREVO_SENDER_EMAIL";; esac)
CURRENT_SENDER=$(grep -E "^${SENDER_EMAIL_VAR}=" .env 2>/dev/null | head -1 | sed -E "s/^${SENDER_EMAIL_VAR}=//" | tr -d '"' | tr -d "'")
```

### Déterminer un défaut fonctionnel pour la réception

Le but : un défaut qui **marche vraiment** pour recevoir les emails. Le sender n'est pas toujours un bon choix (ex: `onboarding@resend.dev` n'est PAS une inbox - les emails envoyés là disparaissent silencieusement).

L'API Resend n'expose pas proprement l'email du compte → on **demande directement à l'user** l'adresse de réception (meilleure UX : explicite plutôt que deviné). Pour Brevo, le `CURRENT_SENDER` (adresse vérifiée) reste un défaut raisonnable à proposer.

---

## Step 2 - Demander l'adresse email de réception

Défaut proposé :
- **Resend** : pas de défaut deviné - demander l'adresse, en proposant éventuellement `$CURRENT_SENDER` s'il est défini et que ce n'est pas `onboarding@resend.dev`.
- **Brevo** : proposer `$CURRENT_SENDER` (adresse vérifiée, inbox réelle).

Si le sender actuel est `onboarding@resend.dev`, prévenir l'user que la réception ne marchera pas tant qu'il n'aura pas indiqué une vraie adresse.

Poser la question à l'user (langage simple, pas de jargon) :

> ## 📬 À quelle adresse tu veux recevoir les messages du formulaire ?
>
> Quand quelqu'un remplit ton formulaire de contact, son message t'est envoyé par email. Dis-moi où tu veux les recevoir :
>
> - **Par défaut** : sur `<DEFAULT_RECIPIENT>` (<explication : "ton email Resend" si owner, sinon "l'adresse d'expédition que tu viens de configurer">)
> - **Autre adresse** : donne-moi une autre adresse (ex: ton email perso Gmail `moi@gmail.com`)
>
> Dis-moi *"laisse par défaut"* ou tape l'adresse que tu veux.

### Selon la réponse

Quel que soit le choix, **toujours push** `CONTACT_RECIPIENT_EMAIL` via `_push-env-vars` (on ne compte pas sur le fallback de la procédure tRPC pour le cas nominal - le fallback reste uniquement une ceinture de sécurité) :

**Si "laisse par défaut"** → `RECIPIENT = $DEFAULT_RECIPIENT`.

**Si l'user donne une adresse différente** → `RECIPIENT = <adresse fournie>`. Valider rapidement que ça ressemble à un email (contient `@` et au moins un `.` après). Si invalide, redemander.

Puis dans les deux cas :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/push-env-vars.mjs" "CONTACT_RECIPIENT_EMAIL=$RECIPIENT"
```

Le helper met à jour `.env` local ET Vercel (production/preview/development) en une opération idempotente. La procédure tRPC `contact.send` lit `process.env.CONTACT_RECIPIENT_EMAIL`.

**⚠️ Note Brevo** : si le provider est Brevo et que l'user donne une adresse custom, rappeler que Brevo n'exige pas de validation formelle du destinataire (contrairement au sender qui doit être vérifié). Pas de blocage, mais si l'adresse est fautive, l'email disparaîtra silencieusement (Brevo 201-then-async-fail).

---

## Step 3 - Installer les deps manquantes

### 3.a - react-hook-form + zod

Check dans `<WEB_DIR>/package.json` :

```bash
grep -qE '"(react-hook-form|@hookform/resolvers|zod)"' "<WEB_DIR>/package.json"
```

Si l'un des trois manque, installer :

```bash
cd <WEB_DIR> && pnpm add react-hook-form @hookform/resolvers zod
```

### 3.b - Composants shadcn/ui nécessaires

La page a besoin de : `card`, `input`, `textarea`, `button`, `label`, `alert`. Vérifier la présence de chacun dans `<WEB_DIR>/src/components/ui/` :

```bash
for c in card input textarea button label alert; do
  [ -f "<WEB_DIR>/src/components/ui/$c.tsx" ] || MISSING="$MISSING $c"
done
```

Si `MISSING` est non vide, installer :

```bash
cd <WEB_DIR> && pnpm dlx shadcn@latest add$MISSING
```

---

## Step 4 - Copier le template (pattern i18n-aware standard)

La page de contact suit le pattern standard des features i18n-aware du plugin. Tous les fichiers (plain.tsx, i18n.tsx, messages-fr.json, messages-en.json) sont dans `templates/contact-page/` à la racine du plugin.

### 4.a - Choisir la variante et le chemin

```bash
PLUGIN_ROOT="${CLAUDE_SKILL_DIR}/../.."
if [ "$i18n_ok" = "true" ]; then
  VARIANT="i18n"
  DEST="<WEB_DIR>/src/app/[locale]/contact/page.tsx"
else
  VARIANT="plain"
  DEST="<WEB_DIR>/src/app/contact/page.tsx"
fi
```

### 4.b - Copier le bon template

```bash
mkdir -p "$(dirname "$DEST")"
cp "$PLUGIN_ROOT/templates/contact-page/$VARIANT.tsx" "$DEST"
```

### 4.c - Si i18n actif, merger les messages

```bash
if [ "$i18n_ok" = "true" ]; then
  node "$PLUGIN_ROOT/scripts/_i18n-merge-messages.mjs" --web-dir "<WEB_DIR>" --feature contact-page
fi
```

Le helper merge les clés `contact.*` dans tous les `messages/<locale>.json` du projet. Fallback EN pour les locales que le template ne ship pas (le helper avertit pour ces locales). Si d'autres langues sont présentes (ex: `es.json`, `de.json`), prévenir l'user qu'il faut compléter les traductions manuellement.

---

## Step 5 - Retour à la skill appelante

Ne pas afficher de résumé propre (la skill appelante fait son propre résumé final). Juste confirmer le chemin de la page créée :

```
CONTACT_PAGE_CREATED: <DEST>
```

La skill appelante intégrera cette info dans son résumé utilisateur.
