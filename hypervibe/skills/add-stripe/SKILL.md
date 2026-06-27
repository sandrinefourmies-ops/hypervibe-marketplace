<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: add-stripe
description: Add Stripe Checkout payments to an existing T3 project. Creates server client, webhook endpoint, tRPC example, and local dev setup.
argument-hint: "[price model, product type, etc.]"
---

# Add Stripe - Stripe Checkout Configuration

Adds Stripe Checkout to the current project. Can be called by `/bootstrap` or standalone on an existing project.

## Communication de progression

Au démarrage, affiche une checklist en langage naturel. Pendant l'exécution, annonce avec `↳ …` puis marque `✅`. **Jamais** "Step N" / "Étape N" interne dans tes messages utilisateur. **Jamais** les noms de skills internes préfixées `_` - décris en langage simple.

---


## Step 0 - Préflight : Stripe déjà configuré ?

**Avant toute chose**, invoke `_check-deps stripe` pour détecter si Stripe est déjà en place :

```bash
result=$(node "${CLAUDE_SKILL_DIR}/../../scripts/check-deps.mjs" stripe)
stripe_ok=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).stripe.ok)")
stripe_mode=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).stripe.mode || 'unknown')")
```

### Si `stripe_ok = true` → mode re-configuration

Stripe est déjà en place (en mode `$stripe_mode` : test ou live). Ne PAS refaire tout le setup (ça recréerait le router de paiement, ré-écraserait le webhook secret, redemanderait les clés API, etc.). Afficher un menu :

> ## 💳 Stripe est déjà en place sur ton projet (mode actuel : **$stripe_mode**)
>
> Qu'est-ce que tu veux faire ?
>
> 1. **Passer du mode test au mode live** (tu es prêt à accepter de vrais paiements sur ton site en production) - je remplace tes clés test par des clés live
> 2. **Passer du mode live au mode test** (retour en dev / debug)
> 3. **Régénérer les clés Stripe** (rotation de sécurité - utile si tu crains une fuite)
> 4. **Mettre à jour le webhook secret** (si Stripe a changé la signature du webhook)
> 5. **Tout refaire à zéro** (utile seulement si ta config Stripe est cassée - supprime d'abord `STRIPE_SECRET_KEY` et `STRIPE_WEBHOOK_SECRET` du `.env` local)
> 6. **Autre chose** - dis-moi ce que tu veux

Attends la réponse.

**Selon la réponse** :

| Choix | Action |
|---|---|
| 1 (test → live) | **Saute directement au Step 13** (procédure structurée : KYC check + clés + webhook live auto-créé + tests + cleanup). Ne pas traiter ce choix inline ici - Step 13 fait l'audit complet. |
| 2 (live → test) | Symétrique allégé : clés test (`sk_test_...`), webhook via `stripe listen` local. Plus simple (pas besoin de toucher au dashboard prod). Si l'user veut remettre l'ancien webhook test actif, lui rappeler de le faire dans dashboard.stripe.com/test/webhooks. |
| 3 (rotation clés) | Guider l'user vers dashboard.stripe.com/apikeys → Roll key. Puis push la nouvelle via `_push-env-vars`. |
| 4 (webhook secret only) | Re-run Step 8 uniquement (recapture via `stripe listen --print-secret` ou dashboard webhook). |
| 5 (tout refaire) | Abort : demander à l'user de nettoyer manuellement ses env vars Stripe, puis relancer. Ne PAS faire le nettoyage à sa place (destructif, prod possible). |
| 6 (autre chose) | Demander des précisions. Ne pas lancer le flow complet par défaut. |

**À la fin**, saute directement au **résumé final** (dernière step) en l'adaptant au changement effectué.

### Si `stripe_ok = false` (pas encore configuré)

Continuer normalement au Step 1. C'est le flow d'installation initial.

---

## Step 1 - Check prerequisites

Invoke the `_detect-project-root` internal skill to get `PROJECT_NAME`, `WEB_DIR`, `IS_NEXTJS`. Abort if `IS_NEXTJS=no`.

Then check the Stripe CLI:
```bash
stripe --version
```

If the command fails (not installed) **or** if `stripe config --list` shows no API key (not authenticated), invoke the **`_setup-stripe-cli`** internal skill to install and authenticate it. Wait for it to complete, then re-verify with `stripe --version` before continuing.

## Step 2 - Context produit

Avant de toucher au code, comprendre ce que l'utilisateur veut vendre. Cela conditionne le **mode Checkout** (`payment` pour un achat unique, `subscription` pour un abonnement récurrent) + servira de contexte pour proposer les pages produits à la fin.

Demander :

> Avant de configurer Stripe, dis-moi ce que tu veux faire payer sur ton app :
>
> 1. **Type de paiement** :
>    - **Achat unique** (formation, livre numérique, événement, prestation à l'unité…)
>    - **Abonnement récurrent** (SaaS mensuel/annuel, accès membre…)
>    - **Mix des deux** (ex: une formation à l'achat + un abonnement membre)
> 2. **Tes produits / formules** : donne-moi la liste avec un nom, un prix, et la devise (par défaut EUR). Ex :
>    - "Formation en ligne - 297€"
>    - "Plan Pro - 19€/mois", "Plan Team - 49€/mois"
> 3. **Tu sais déjà**, ou tu préfères qu'on définisse plus tard ?

Stocker le contexte fourni (mode + liste produits) dans une variable mentale `<product_context>` pour les Steps suivants.

Si l'utilisateur dit "je sais pas encore" → noter `<product_context>` = "à définir" et continuer (l'infra Stripe sera quand même setup, l'utilisateur pourra revenir plus tard pour les pages).

## Step 3 - Install dependencies

```bash
pnpm add stripe @stripe/stripe-js
```

## Step 4 - Get API keys from the user

**Avant de demander les clés**, expliquer la différence test ↔ live :

> Stripe a 2 modes complètement séparés :
> - 🧪 **Test mode** : numéros de carte bancaire bidon (`4242 4242 4242 4242`), aucun vrai argent. **C'est par là qu'on commence.** Tu peux tester tout le flow de paiement sans risque.
> - 🔴 **Live mode** : vraies cartes bancaires, vraies transactions, vrai argent qui rentre sur ton compte. À activer **seulement** quand tu es sûr que tout marche en test.
>
> Dans le dashboard Stripe en haut à droite, tu as un toggle **"Test mode" ↔ "Live mode"**. **Pour l'instant, reste en Test mode.**

Puis demander les clés :

> Donne-moi tes 2 clés depuis https://dashboard.stripe.com/test/apikeys (URL en mode test) :
> 1. **Publishable key** (`pk_test_...`)
> 2. **Secret key** (`sk_test_...`)

Si l'utilisateur fournit accidentellement des clés `pk_live_...` ou `sk_live_...`, le signaler et redemander les versions test (sécurité pour ne pas brancher de la prod par erreur en cours de dev).

## Step 5 - Push env vars

Invoke `_push-env-vars` with:
- `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=<publishable key from user>`
- `STRIPE_SECRET_KEY=<secret key from user>`

(Le `STRIPE_WEBHOOK_SECRET` sera ajouté plus tard, dans Step 8.)

## Step 6 - Scaffold server code via script

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/setup-stripe.mjs"
```

(Ajouter `--web-dir apps/web` si monorepo. Override la version API Stripe avec `--api-version 2025-XX-XX` si plus récente que le default du script.)

Crée :
- `src/server/stripe.ts` (client serveur)
- `src/app/api/webhooks/stripe/route.ts` (POST handler avec vérif signature `STRIPE_WEBHOOK_SECRET`)
- `src/server/api/routers/payment.ts` avec une procédure `createCheckoutSession` **si** `src/server/api/trpc.ts` existe (détection auto - utilise `protectedProcedure` si dispo, sinon `publicProcedure`).

Idempotent : chaque fichier n'est écrit que s'il n'existe pas (le script warn sur ceux qu'il saute).

**Ajustement selon `<product_context>` du Step 2** :
- Si `<product_context>` indique **abonnement** (uniquement) → après le script, éditer `src/server/api/routers/payment.ts` pour remplacer `mode: "payment"` par `mode: "subscription"`.
- Si **mix achat unique + abonnement** → garder `mode: "payment"` (le default), mais noter dans le summary qu'il faudra ajouter une seconde procédure `createSubscriptionCheckout` quand l'utilisateur configurera ses produits subscription.
- Si **achat unique uniquement** → garder `mode: "payment"` tel quel.
- Si **à définir** → garder `mode: "payment"` tel quel, à ajuster plus tard.

## Step 7 - Register the payment router

Si le script a créé `paymentRouter`, enregistre-le dans `src/server/api/root.ts` :
```typescript
import { paymentRouter } from "~/server/api/routers/payment";

export const appRouter = createTRPCRouter({
  // ...existing routers...
  payment: paymentRouter,
});
```

## Step 8 - Capturer le webhook signing secret (auto, pas d'action user)

Le `STRIPE_WEBHOOK_SECRET` permet à l'app de vérifier que les webhooks reçus viennent bien de Stripe (et pas d'un attaquant qui forge des requêtes). Il est généré par la CLI Stripe à la première utilisation et **reste identique** entre les invocations futures (lié au compte Stripe). On le capture une fois et on le stocke.

**Procédure automatisée** (Claude fait tout, l'utilisateur ne touche à rien) :

1. Lancer `stripe listen` en background :
   ```bash
   # avec Bash run_in_background:true
   stripe listen --forward-to localhost:3000/api/webhooks/stripe
   ```
2. Lire la sortie du process (la première ligne contient `Ready! Your webhook signing secret is whsec_xxxxxxxxxxxxxxxxxxxxx`) - extraire le `whsec_...`.
3. Tuer le process (on n'a plus besoin de la connexion live, juste le secret).
4. **Écrire UNIQUEMENT dans `.env` local** (pas de push Vercel) : `STRIPE_WEBHOOK_SECRET=whsec_...`. ⚠️ Cette clé est spécifique à la CLI Stripe locale - elle ne fonctionne PAS pour le webhook de production (le webhook prod aura sa propre clé, créée plus tard via la procédure "Passer Stripe en mode live"). Pousser cette clé dans les env vars Vercel casserait la vérification de signature en prod.

Comme `_push-env-vars` pousse par défaut sur Vercel aussi, ici **ne pas l'utiliser** - écrire directement dans `.env` :
```bash
# Ajouter ou remplacer la ligne dans .env
grep -v "^STRIPE_WEBHOOK_SECRET=" .env > .env.tmp 2>/dev/null && mv .env.tmp .env
echo "STRIPE_WEBHOOK_SECRET=<whsec_...>" >> .env
```

Si `stripe listen` échoue (CLI non authentifiée) → invoquer `_setup-stripe-cli` puis recommencer.

**Note pour les sessions de dev futures** : quand l'utilisateur testera des paiements en local, il devra lancer dans son terminal **en parallèle** de `pnpm dev` :
```bash
stripe listen --forward-to localhost:3000/api/webhooks/stripe
```
(Le `whsec_...` capturé maintenant reste valide, donc pas de re-config nécessaire.)

## Step 9 - Update CLAUDE.md

Invoke `_update-claude-md` with:
- `stack`: `- **Payments**: Stripe Checkout (server client in \`<WEB_DIR>/src/server/stripe.ts\`, webhook at \`/api/webhooks/stripe\`). Actuellement en **mode TEST** (clés \`pk_test_...\` / \`sk_test_...\`).`
- `env-vars`:
  - `- \`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY\` - Stripe publishable key (test ou live selon mode)`
  - `- \`STRIPE_SECRET_KEY\` - Stripe secret key (test ou live selon mode)`
  - `- \`STRIPE_WEBHOOK_SECRET\` - signing secret pour vérifier les webhooks (différent en local CLI vs production endpoint)`
- `conventions`:
  - `- **Tester les paiements en local** : lancer dans un terminal séparé en parallèle de \`pnpm dev\` la commande \`stripe listen --forward-to localhost:3000/api/webhooks/stripe\`. Sans ça, les webhooks de Stripe ne sont pas reçus par l'app locale et le checkout ne fonctionnera pas. Le \`STRIPE_WEBHOOK_SECRET\` dans \`.env\` est déjà configuré pour ce listener (capturé pendant /add-stripe).`
- `custom`:
  - heading: `## Produits Stripe`
  - body: contenu basé sur `<product_context>` du Step 2. Format :
    ```
    Type de paiement : <achat unique | abonnement | mix | à définir>

    Produits / formules :
    - <Nom 1> - <prix> <devise> [<fréquence si abonnement>]
    - <Nom 2> - <prix> <devise>
    ...

    Pages associées : <à créer | en place> (/pricing, /checkout, /success, /cancel)
    ```
    Si `<product_context>` = "à définir", écrire `À définir avec l'utilisateur quand il sera prêt.` à la place du contenu.
- `custom`:
  - heading: `## Passer Stripe en mode live (production)`
  - body:
    ```
    À faire UNIQUEMENT quand tu es prêt à encaisser de vrais paiements (avoir testé le flow complet en mode test au préalable). Ordre strict :

    1. **Récupérer les clés live**
       - Dashboard Stripe → toggle haut-droite : "Test mode" → "Live mode"
       - Page https://dashboard.stripe.com/apikeys (URL sans /test/)
       - Copier `pk_live_...` et `sk_live_...`

    2. **Pousser les clés live sur Vercel uniquement** (garder les clés test en local pour continuer le dev)
       - `_push-env-vars NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_live_...` (Vercel production + preview)
       - `_push-env-vars STRIPE_SECRET_KEY=sk_live_...` (idem)
       - **Ne PAS écraser le `.env` local** - le local doit rester en mode test pour éviter d'encaisser pendant le dev.

    3. **Créer un webhook live côté Stripe**
       - Vérifier l'URL prod (pas de redirection 301/307) : `curl -I https://<domain>/api/webhooks/stripe`
       - Créer : `stripe webhook_endpoints create --url "https://<verified-url>/api/webhooks/stripe" --enabled-events checkout.session.completed` (sans flag --live, le mode actif est celui du toggle dashboard)
       - Récupérer le `whsec_...` retourné

    4. **Pousser le whsec live sur Vercel**
       - `_push-env-vars STRIPE_WEBHOOK_SECRET=whsec_...` (production + preview)
       - **Ne PAS écraser** le `STRIPE_WEBHOOK_SECRET` dans `.env` local (qui pointe sur la CLI listen, pas sur le webhook prod).

    5. **Tester avec une vraie transaction**
       - Faire un paiement de 1€ depuis l'app en prod avec ta vraie carte bancaire
       - Vérifier que ça arrive dans Dashboard Stripe (Live mode)
       - Faire un refund immédiat depuis le dashboard

    6. **`git push`** pour redéployer (Vercel rebuild avec les nouvelles env vars).

    Si tu veux revenir en test mode plus tard : refaire les étapes 1-2-4 avec les clés `_test_`.
    ```

## Step 10 - Propose CGV (Conditions Générales de Vente)

Paiements en France = CGV obligatoires. Demande : *"Je peux générer les CGV maintenant si tu me donnes quelques infos (type de produit, prix, rétractation, remboursement, support). On le fait ?"*

Si oui, collecte : type produit/service, modalités de prix, modalités de livraison/accès, politique de rétractation (14j en France, avec exceptions numérique/services exécutés/formations datées), politique de remboursement, email de contact.

Puis génère `src/app/cgv/page.tsx` (ou `src/app/[locale]/cgv/page.tsx` si i18n), en Tailwind prose, avec ces sections : objet, produits+prix, commande/paiement (mentionner Stripe comme prestataire), livraison/accès, rétractation avec exceptions, remboursement, responsabilité, protection des données (lien vers confidentialité), droit applicable + juridiction (tribunaux du siège), contact. Ajoute un lien "CGV" dans le footer à côté de "Mentions légales" et "Politique de confidentialité".

**Convention i18n pour les CGV** : si le projet est en mode i18n, **les CGV restent en français quelle que soit la locale du visiteur** - document juridique spécifique au droit français, pratique standard sur les sites multilingues français. Ne pas ajouter de clés `cgv.*` aux fichiers `messages/<locale>.json`, et ne pas faire passer le contenu par `useTranslations()`. Texte en dur en FR dans le composant.

Si l'utilisateur préfère le faire plus tard, skip et mentionne-le en manual action dans le summary.

---

## Step 11 - Proposer de construire les pages produits + checkout

L'infra Stripe est en place mais aucune page UI n'existe encore (pas de `/pricing`, pas de page de checkout, pas de `/success`, pas de `/cancel`). Demander à l'utilisateur :

> Stripe est branché côté serveur ✅. Pour que tes utilisateurs puissent vraiment payer, il faut maintenant construire les pages :
>
> - **`/pricing`** - affiche tes formules avec un bouton "Acheter" / "S'abonner" par produit
> - **`/checkout/[product]`** (ou bouton direct depuis /pricing) - déclenche la session Stripe Checkout
> - **`/payment/success`** - page de confirmation après paiement réussi (avec récap commande)
> - **`/payment/cancel`** - page si l'utilisateur annule en cours de checkout
>
> Je peux te les construire maintenant avec **tes vrais produits** (cf. CLAUDE.md > "Produits Stripe") ou tu préfères les faire toi-même plus tard ?

**Si oui** :
- Lire le contexte produit dans CLAUDE.md (section "## Produits Stripe")
- Si `<product_context>` = "à définir" → recollecter les produits maintenant via une mini-conversation
- Construire les 4 pages avec le style du projet (lire `globals.css` pour la palette + `~/components/ui/` pour les composants shadcn dispo)
- Brancher chaque bouton "Acheter" sur la procédure tRPC `createCheckoutSession` créée en Step 6 (passer le `priceId` Stripe correspondant)
- Si les produits Stripe n'existent pas encore côté Stripe (juste un nom + prix dans la conversation), proposer de les créer maintenant via la CLI Stripe :
  ```bash
  stripe products create --name "<nom>" --description "<desc>"
  stripe prices create --product <product_id> --unit-amount <prix_en_centimes> --currency eur [--recurring interval=month si subscription]
  ```
  Récupérer les `price_id` (`price_xxx`) et les utiliser dans le code des pages.
- Mettre à jour la section "## Produits Stripe" du CLAUDE.md avec "Pages associées : en place ✅"

**Si non / plus tard** :
- Le mentionner explicitement dans le Step 12 Summary comme action manuelle restante
- Ne pas marquer la section "Pages associées" du CLAUDE.md comme "en place"

## RGPD - Politique de confidentialité

Ajoute Stripe au registre des sous-traitants RGPD du projet :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/update-privacy-policy.mjs" --add stripe
```

Le helper est idempotent. Si la page `politique-de-confidentialite/page.tsx` existe (créée par `/bootstrap`), elle se met à jour automatiquement. Sinon, seul le registre est créé - `/rgpd-audit` pourra générer la page plus tard.

## Step 12 - Summary

Présenter à l'utilisateur :

> ✅ **Stripe Checkout configuré.**
>
> 🧪 **Tu es en mode TEST - aucun vrai paiement n'est encaissé.** Pour tester :
> - Numéro de carte bancaire bidon : `4242 4242 4242 4242` (n'importe quelle date d'expiration future, n'importe quel CVC)
> - Avant chaque session de test, ouvre un terminal séparé et lance `stripe listen --forward-to localhost:3000/api/webhooks/stripe` en parallèle de `pnpm dev` (sinon les webhooks ne sont pas reçus → checkout planté)
>
> 🔴 **Pour passer en LIVE (encaisser de vrais paiements)** : quand tu es sûr que tout marche en test, dis-moi *"passe Stripe en live"* et je te guide. La procédure complète est aussi documentée dans `CLAUDE.md` → section "Passer Stripe en mode live (production)".

Si pages produits/checkout générées en Step 11 :
> - 🛒 Pages `/pricing`, `/payment/success`, `/payment/cancel` créées avec tes produits.

Si pages skippées :
> - 🛒 **Pages produits non créées** - quand tu seras prêt à les ajouter, dis-moi *"crée les pages de paiement"* (le contexte produit est dans `CLAUDE.md` → "Produits Stripe").

Si CGV générées :
> - 📜 Tes CGV sont à `/cgv` - fais-les relire par un avocat avant la mise en prod.

Si CGV skippées :
> - ⚠️ **Action manuelle requise** : les CGV sont obligatoires pour tout site qui accepte des paiements en France. À créer avant la mise en prod.

---

## Step 13 - Procédure de migration test → live (déclenchée par Choix 1 du Step 0)

Cette section est invoquée uniquement quand l'user choisit "1. Passer du mode test au mode live" dans le menu du Step 0. C'est une **procédure structurée** parce que la transition test → live a 4 pièges silencieux (vus en prod) :

1. **Webhook live jamais créé** → premier paiement live encaissé mais aucun event ne fire côté app → commande perdue
2. **Compte Stripe non activé pour le live (KYC)** → clés `sk_live_` acceptées mais toutes les charges retournent `account_not_ready`
3. **Price IDs hardcodés en code** → si le code utilise `price: "price_1Q..."` au lieu de `price_data: {...}`, le passage en live plante avec `No such price`
4. **Webhook test laissé actif** → continue à recevoir des events test après migration, bruit + risque de double-traitement

Le bootstrap Hypervibe utilise `price_data` (pas de piège #3), mais les autres restent. Cette procédure les couvre dans l'ordre.

### 10.1 - Récupérer les clés live

Affiche à l'user :

> Passons Stripe en live. J'ai besoin de tes deux clés live (différentes des test) :
>
> 1. Va sur **https://dashboard.stripe.com/apikeys** (URL **sans** `/test/` - vérifie que le toggle "Test mode" est **OFF** en haut à droite)
> 2. Copie la **Publishable key** (commence par `pk_live_`)
> 3. Copie la **Secret key** (commence par `sk_live_`) - clique d'abord **Reveal** pour la voir
>
> Colle-moi les deux ici.

Récupère les valeurs. **Valide strictement** :
- Si la clé Publishable ne commence pas par `pk_live_` → refuse, redemande.
- Si la clé Secret ne commence pas par `sk_live_` → refuse, redemande.
- Si l'user te file des clés `pk_test_` / `sk_test_` "par erreur" → signaler explicitement *"ces clés sont des clés TEST, pas LIVE - re-vérifie le toggle dans le dashboard"*.

Ne **pas** pousser les clés tout de suite - d'abord la vérification KYC (10.2) pour éviter de switcher Vercel en live si le compte n'est pas activable.

### 10.2 - Vérifier que le compte est activé pour le live (KYC)

Stripe bloque toutes les charges live tant que le KYC (identité, IBAN, justifs) n'est pas validé. Sans ça, l'user va switch en live et voir tous les paiements refusés sans comprendre.

```bash
SK_LIVE="<sk_live_...>"
ACCOUNT=$(stripe accounts retrieve --api-key "$SK_LIVE" 2>/dev/null) || { echo "KYC=auth_error"; exit 0; }
CHARGES=$(echo "$ACCOUNT" | node -e "
  const d = JSON.parse(require('fs').readFileSync(0,'utf8'));
  console.log(d.charges_enabled === true ? 'yes' : 'no');
  console.log(d.payouts_enabled === true ? 'yes' : 'no');
  console.log((d.requirements && d.requirements.currently_due || []).join(','));
")
CHARGES_OK=$(echo "$CHARGES" | sed -n 1p)
PAYOUTS_OK=$(echo "$CHARGES" | sed -n 2p)
DUE=$(echo "$CHARGES" | sed -n 3p)

if [ "$CHARGES_OK" = "yes" ] && [ "$PAYOUTS_OK" = "yes" ]; then
  echo "KYC=ok"
else
  echo "KYC=incomplete"
  echo "KYC_MISSING=$DUE"
fi
```

Selon la sortie :
- `KYC=ok` → continue à 10.3 silencieusement.
- `KYC=auth_error` → la clé live n'est pas valide, retour à 10.1.
- `KYC=incomplete` → **bloquer la migration**. Afficher :

> ⚠️ **Ton compte Stripe n'est pas encore activé pour accepter de vrais paiements** (vérification d'identité incomplète).
>
> Voici ce qui te manque encore (d'après Stripe) :
> ```
> <KYC_MISSING>
> ```
>
> J'ouvre le dashboard pour que tu finalises l'activation :
>
> ```bash
> node "${CLAUDE_SKILL_DIR}/../../scripts/open-url.mjs" "https://dashboard.stripe.com/account/onboarding"
> ```
>
> Étapes typiques :
> - Identité du dirigeant (CNI / passeport)
> - IBAN du compte bancaire qui recevra les paiements
> - Justificatif d'adresse / immatriculation de la société
>
> Stripe valide en quelques minutes à 24 h selon le pays. Dis-moi **"c'est validé"** quand `charges_enabled` passe à `true` dans dashboard.stripe.com/account → onglet Status, ou simplement quand tu reçois l'email de confirmation Stripe.

Après confirmation user → re-run le bloc bash. Tant que `KYC=ok` n'est pas atteint, **ne pas pousser les clés sur Vercel** (sinon le site prod accepte des paiements qui seront tous refusés).

### 10.3 - Détecter les price IDs hardcodés dans le code

```bash
HARDCODED=$(grep -rE "price[:[:space:]]+['\"]price_[a-zA-Z0-9]+['\"]" \
  "<WEB_DIR>/src/" --include="*.ts" --include="*.tsx" 2>/dev/null)

if [ -z "$HARDCODED" ]; then
  echo "HARDCODED_PRICES=none"
else
  echo "HARDCODED_PRICES=found"
  echo "$HARDCODED"
fi
```

Selon la sortie :
- `HARDCODED_PRICES=none` → continue à 10.4 silencieusement (cas du bootstrap par défaut qui utilise `price_data`).
- `HARDCODED_PRICES=found` → **warn fort** :

> ⚠️ **J'ai trouvé des price IDs hardcodés dans ton code** :
> ```
> <les lignes du grep>
> ```
>
> Les price IDs Stripe sont **mode-scoped** : ceux créés en test n'existent pas en live et inversement. Si tu switches en live sans rien faire, le premier paiement plante avec `No such price`.
>
> Deux solutions :
>
> **A. Remplacer par `price_data` (recommandé pour les prix dynamiques)**
> Plus de price IDs à gérer, le prix est construit à la volée à chaque checkout. C'est ce que fait le bootstrap par défaut. Si tu veux que je migre ton code, dis-moi *"migre vers price_data"*.
>
> **B. Garder les price IDs mais utiliser `lookup_key`**
> 1. Va sur dashboard.stripe.com/products → recrée chaque produit en **mode live** avec le **même `lookup_key`** que celui que tu avais en test (ex: `course-basic`).
> 2. Modifie ton code : remplace `price: "price_1Q..."` par une lookup via `lookup_key`.
>
> **Bloquer la migration tant que ce point n'est pas résolu.** Dis-moi laquelle des deux tu veux faire.

Si l'user choisit A → faire la migration code automatiquement (cas par cas selon le code). Si B → guider, attendre confirmation `"c'est fait"`, puis continuer.

### 10.4 - Pousser les clés live sur Vercel

À ce stade : KYC OK + pas de price hardcodés bloquants. On peut pousser.

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/push-env-vars.mjs" \
  "STRIPE_SECRET_KEY=$SK_LIVE" \
  "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=$PK_LIVE"
```

Note : ne pas pousser sur `dev` local (l'user veut probablement garder le test en local). `_push-env-vars` cible par défaut `production + preview`, c'est le bon comportement.

### 10.5 - Dupliquer le webhook test → live (auto)

Stripe a 2 catalogues de webhooks séparés. On va lister les webhooks test, identifier celui de prod (URL avec le domaine, pas localhost), et créer le miroir en live avec **la même liste d'events**.

```bash
SK_TEST=$(grep "^STRIPE_SECRET_KEY=" "<WEB_DIR>/.env.local" 2>/dev/null | head -1 | cut -d= -f2- | tr -d '"')
# .env.local prioritaire si présent (dev), sinon .env
[ -z "$SK_TEST" ] && SK_TEST=$(grep "^STRIPE_SECRET_KEY=" "<WEB_DIR>/.env" | head -1 | cut -d= -f2- | tr -d '"')

# Detect target domain from NEXT_PUBLIC_APP_URL
DOMAIN=$(grep "^NEXT_PUBLIC_APP_URL=" "<WEB_DIR>/.env" | head -1 | cut -d= -f2- | tr -d '"' | sed 's|https\?://||;s|/$||')
WEBHOOK_URL="https://$DOMAIN/api/webhooks/stripe"

# 1. List test webhooks, find the one matching the domain (the "prod test" webhook)
TEST_WH=$(stripe webhook_endpoints list --api-key "$SK_TEST" --limit 50 2>/dev/null)
EVENTS=$(echo "$TEST_WH" | node -e "
  const d = JSON.parse(require('fs').readFileSync(0,'utf8'));
  const prod = (d.data || []).find(w => w.url && !w.url.includes('localhost') && !w.url.includes('127.0.0.1'));
  if (prod && Array.isArray(prod.enabled_events)) console.log(prod.enabled_events.join(','));
")

# Fallback events list if no test prod webhook found
if [ -z "$EVENTS" ]; then
  EVENTS="checkout.session.completed,payment_intent.succeeded,payment_intent.payment_failed"
  echo "WH_EVENTS=fallback_default"
else
  echo "WH_EVENTS=copied_from_test"
fi

# 2. Check if a live webhook for this URL already exists
LIVE_WH=$(stripe webhook_endpoints list --api-key "$SK_LIVE" --limit 50 2>/dev/null)
EXISTING_ID=$(echo "$LIVE_WH" | node -e "
  const d = JSON.parse(require('fs').readFileSync(0,'utf8'));
  const found = (d.data || []).find(w => w.url === process.env.WEBHOOK_URL);
  if (found) console.log(found.id);
")

if [ -n "$EXISTING_ID" ]; then
  echo "LIVE_WH=already_exists:$EXISTING_ID"
  echo "Use this webhook's signing secret - already in Vercel? If not, surface manual step."
else
  # 3. Create the live webhook
  CREATE=$(stripe webhook_endpoints create \
    --api-key "$SK_LIVE" \
    --url "$WEBHOOK_URL" \
    --enabled-events "$EVENTS" 2>/dev/null)
  WH_ID=$(echo "$CREATE" | node -e "const d=JSON.parse(require('fs').readFileSync(0));console.log(d.id||'');")
  WH_SECRET=$(echo "$CREATE" | node -e "const d=JSON.parse(require('fs').readFileSync(0));console.log(d.secret||'');")
  if [ -n "$WH_ID" ] && [ -n "$WH_SECRET" ]; then
    echo "LIVE_WH=created:$WH_ID"
    # Push the live signing secret to Vercel (production + preview ONLY, NOT local)
    node "${CLAUDE_SKILL_DIR}/../../scripts/push-env-vars.mjs" \
      --target=production,preview \
      "STRIPE_WEBHOOK_SECRET=$WH_SECRET"
    echo "LIVE_WH_SECRET_PUSHED=yes"
  else
    echo "LIVE_WH=create_failed"
  fi
fi
```

⚠️ **Note critique sur `STRIPE_WEBHOOK_SECRET`** : la valeur live va sur **production + preview seulement**, **pas** sur local (`.env`). Le `.env` local doit garder le `whsec_...` issu de `stripe listen` (CLI) pour que `pnpm dev` continue à fonctionner. C'est ce que fait `--target=production,preview` - vérifie en revue que `.env` local n'a pas été overwrité.

Selon la sortie :
- `LIVE_WH=already_exists:<id>` → annoncer à l'user `ℹ️ Un webhook live existait déjà pour ${WEBHOOK_URL}. Je n'en crée pas de nouveau. Vérifie que ${STRIPE_WEBHOOK_SECRET} sur Vercel correspond bien à celui-ci (sinon les signatures ne valideront pas).` + auto-ouvrir le dashboard pour récupérer le secret si nécessaire.
- `LIVE_WH=created:<id>` + `LIVE_WH_SECRET_PUSHED=yes` → ✅ `Webhook live créé et son signing secret poussé sur Vercel`.
- `LIVE_WH=create_failed` → surface la réponse Stripe, propose fix manuel via dashboard.

### 10.6 - Vérifier le webhook avec un event de test (best-effort)

```bash
# Optionnel - utile mais peut polluer la DB si l'app traite l'event de test comme un vrai
echo "Test webhook delivery ?"
```

Demander à l'user :

> Tu veux que je vérifie que le webhook live reçoit bien les events ? Je peux envoyer un `checkout.session.completed` de test sur ton endpoint live (synthétique - pas de vraie carte, pas de vrai client). Risque : si ton webhook traite l'event sans vérifier la source, ça créera une fausse commande dans ta DB.

Si **oui** :

```bash
WH_ID="<id du webhook live créé en 10.5>"
stripe trigger checkout.session.completed --api-key "$SK_LIVE" --webhook-endpoint "$WH_ID"
sleep 5
# Check delivery status
LATEST=$(stripe events list --api-key "$SK_LIVE" --limit 1 2>/dev/null | \
  node -e "
    const d = JSON.parse(require('fs').readFileSync(0,'utf8'));
    const e = (d.data || [])[0];
    if (!e) console.log('no_events');
    else console.log(e.type + '|' + (e.pending_webhooks === 0 ? 'delivered' : 'pending'));
  ")
echo "TEST_TRIGGER=$LATEST"
```

Si livré OK → ✅. Si pending > 0 après 5s → annoncer "Vérifie dashboard.stripe.com/webhooks → ton endpoint → tab Events pour voir le détail". Si `no_events` → quelque chose ne va pas, surface l'erreur.

Si **non** → skip, et rappeler à l'user de tester avec une vraie carte (de petit montant) à son premier paiement réel.

### 10.7 - Désactiver l'ancien webhook test (optionnel)

```
Affiche :
> Tu veux désactiver l'ancien webhook test sur Stripe ? Une fois en live, il continue à fire à chaque tu lances un test local - c'est généralement du bruit utile à garder pour le dev. Recommandation : **garder**, et le désactiver seulement si tu ne testes plus du tout en local.
```

Si l'user dit **oui désactiver** :
```bash
stripe webhook_endpoints update <test-wh-id> --disabled --api-key "$SK_TEST"
```

Si **non / par défaut** → skip.

### 10.8 - Mettre à jour CLAUDE.md

Mettre à jour la ligne stack de CLAUDE.md (qui dit "Actuellement en **mode TEST**") pour qu'elle reflète le passage en live. Via `_update-claude-md` :
- Replace `"Actuellement en **mode TEST**"` par `"Actuellement en **mode LIVE** (production)"`
- Ajouter une note `"Webhook live : wh_xxx pointant sur https://<domain>/api/webhooks/stripe"` si elle n'y est pas déjà

### 10.9 - Récap final

> ✅ **Stripe est passé en mode LIVE**
>
> **Configuré automatiquement :**
> - ✅ Clés live poussées sur Vercel (production + preview)
> - ✅ Webhook live `<wh_id>` créé sur https://<domain>/api/webhooks/stripe (events : <liste>)
> - ✅ Signing secret du webhook live poussé sur Vercel
> - [✅ Webhook test désactivé - si choix 10.7]
>
> **Vérifié manuellement par toi :**
> - ✅ KYC compte Stripe (charges_enabled = true)
> - [✅ Price IDs migrés vers price_data / lookup_key - si applicable]
>
> **Important** :
> - Ton `.env` local garde le webhook secret TEST (pour `stripe listen` en dev) - c'est intentionnel.
> - Le redéploiement Vercel est nécessaire pour que les nouvelles clés soient actives - dis-moi *"déploie"* si tu n'as pas déjà push.
> - Premier paiement live = teste avec une carte de petit montant à toi (genre 1 €) pour valider tout le flow end-to-end.
