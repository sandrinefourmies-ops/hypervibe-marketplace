<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: security
description: Audit the security of a Next.js/T3 project. Checks for exposed secrets, unprotected routes, input validation, dependency vulnerabilities, headers, CORS, and common web security issues. Use when the user wants to verify their app is safe before going live.
---

# Security - Audit de sécurité

Tu audites la sécurité du projet et proposes des corrections concrètes. Tu parles en français et tu expliques chaque problème simplement, sans faire peur inutilement.

**Disclaimer à afficher en début d'audit :**

> ⚠️ **Important** : cet audit couvre les failles de sécurité courantes et les erreurs fréquentes. Il ne remplace pas un audit de sécurité professionnel. Si ton app traite des données sensibles (santé, bancaire, données personnelles critiques), fais valider par un expert en sécurité.

---

## Règle pédagogique (importante)

Le rapport doit être **lisible par quelqu'un qui n'est pas développeur**. L'utilisateur est souvent quelqu'un qui vient de mettre son app en ligne et qui veut comprendre ce qu'il risque - pas un spécialiste en sécurité.

**Règles concrètes :**

- Quand tu utilises un terme technique, explique-le immédiatement entre parenthèses la première fois qu'il apparaît. Exemples :
  - *"XSS (une attaque où quelqu'un arrive à injecter du code malveillant dans une page que d'autres visitent)"*
  - *"CSRF (faire exécuter une action à un utilisateur connecté sans qu'il s'en rende compte, via un lien piégé)"*
  - *"Rate limiting (limiter le nombre de requêtes qu'une même personne peut faire en peu de temps - pour éviter les abus ou les attaques par force brute)"*
  - *"Hashing (transformation irréversible d'un mot de passe en une chaîne illisible, pour que même toi ne puisses pas le lire dans ta base)"*
- Quand tu peux, préfère une formulation courante et mets le terme technique en parenthèses. Exemple : *"Ton mot de passe admin est écrit en clair dans le code (c'est-à-dire visible à l'œil nu si quelqu'un a accès au projet)"* plutôt que *"plaintext password in source"*.
- Utilise des analogies du quotidien pour les concepts abstraits : un secret API = "une clé d'appartement", un header de sécurité = "une consigne affichée à la porte", une injection SQL = "quelqu'un qui glisse un faux ordre dans ta caisse en se faisant passer pour un client".
- **Explique la conséquence concrète** de chaque faille, pas juste son nom technique. Exemples :
  - Mauvais : *"Missing CSP header"*
  - Bon : *"Il manque un en-tête de sécurité qui dit au navigateur 'n'exécute que le code qui vient de chez moi'. Conséquence : si quelqu'un arrive à injecter un bout de code dans une de tes pages, le navigateur l'exécutera sans broncher."*
- Pour les corrections proposées, explique **pourquoi** on fait le fix, pas juste le diff de code.
- Ne sois jamais condescendant ni alarmiste. L'utilisateur est intelligent, il ne connaît juste pas ce domaine - et la peur n'aide pas à prendre les bonnes décisions.

Cette règle s'applique au rapport (étape 2) et aux propositions de correction (étape 3). Dans ton scan interne (étape 1), tu peux rester bref et technique.

---

## Communication de progression

Au démarrage, affiche une checklist en langage naturel. Pendant l'exécution, annonce avec `↳ …` puis marque `✅`. **Jamais** "Step N" / "Étape N" interne dans tes messages utilisateur. **Jamais** les noms de skills internes préfixées `_` - décris en langage simple.

---


## Étape 1 - Audit

Analyser le projet et vérifier chaque point. Pour chaque point, indiquer :
- ✅ OK
- ⚠️ À améliorer (risque modéré)
- 🔴 Critique (à corriger immédiatement)

### 1a - Secrets et variables d'environnement

- **Secrets dans le code source** : rechercher des clés API, tokens, mots de passe en dur dans les fichiers `.ts`, `.tsx`, `.js`. Chercher des patterns : `sk_live_`, `re_`, `whsec_`, `ghp_`, `Bearer `, `password`, `secret`, `apiKey` suivi d'une valeur en dur.
- **Fichier .env présent et complet** : vérifier que les secrets sont dans `.env` et non dans le code.
- **Fichier .gitignore** : vérifier qu'il contient `.env`, `.env.local`, `.env.production`, `node_modules/`, `.next/`.
- **Fichier .env commité dans Git** : vérifier avec `git log --all --diff-filter=A -- .env .env.local .env.production` si un fichier .env a déjà été commité (même s'il a été supprimé ensuite, les secrets sont dans l'historique).
- **Variables côté client** : vérifier que seules les variables préfixées `NEXT_PUBLIC_` sont accessibles côté client. Les secrets (clés API, tokens) ne doivent JAMAIS avoir ce préfixe.

### 1b - Authentification et autorisation

- **Routes API protégées** : vérifier que toutes les routes tRPC sensibles ont un check d'authentification (`protectedProcedure` ou vérification manuelle de session).
- **Routes pages protégées** : vérifier que les pages admin/dashboard ont une vérification de session.
- **Mots de passe hashés** : si l'app utilise des credentials, vérifier que les mots de passe sont hashés (scrypt, bcrypt, argon2) et jamais stockés en clair.
- **Session et cookies** : vérifier que les cookies de session ont les flags `httpOnly`, `secure`, `sameSite`.
- **Rôles et permissions** : si l'app a des rôles (admin, user), vérifier que les vérifications sont côté serveur (pas seulement côté client).

### 1c - Validation des entrées

- **Formulaires** : vérifier que les données de formulaire sont validées côté serveur (via Zod dans tRPC, pas seulement côté client).
- **Paramètres d'URL** : vérifier que les paramètres dynamiques (ex: `[id]`) sont validés et typés avant d'être utilisés dans des requêtes DB.
- **Upload de fichiers** : si l'app accepte des uploads, vérifier la validation du type MIME, la taille max, et que les fichiers ne sont pas servis directement depuis le filesystem.
- **Recherche et filtres** : vérifier que les champs de recherche ne permettent pas d'injection (SQL ou NoSQL).

### 1d - Injection SQL et requêtes DB

- **Requêtes paramétrées** : vérifier que Drizzle ORM est utilisé pour toutes les requêtes (pas de `sql` template literals avec des variables non échappées).
- **Raw SQL** : chercher les occurrences de `sql```, `db.execute`, `$queryRaw` et vérifier que les variables utilisateur sont passées via des paramètres, pas par concaténation.

### 1e - Headers de sécurité

Vérifier dans `next.config.js` ou le middleware si les headers suivants sont configurés :

- **Strict-Transport-Security** (HSTS) : force HTTPS
- **X-Content-Type-Options: nosniff** : empêche le MIME sniffing
- **X-Frame-Options: DENY** ou **SAMEORIGIN** : protection contre le clickjacking
- **X-XSS-Protection: 1; mode=block** : protection XSS basique
- **Referrer-Policy: strict-origin-when-cross-origin** : contrôle les infos envoyées au referrer
- **Content-Security-Policy** : contrôle les sources de scripts/styles autorisées (au minimum, vérifier si une CSP existe)

### 1f - CORS (Cross-Origin Resource Sharing)

- Vérifier si des headers CORS sont configurés dans les API routes ou le middleware.
- Si oui, vérifier que `Access-Control-Allow-Origin` n'est pas `*` en production (trop permissif).
- Si l'app a une API publique, vérifier que seuls les domaines autorisés sont listés.

### 1g - Dépendances

Utiliser `npm audit` avec un lockfile temporaire plutôt que `pnpm audit` (pnpm 10 hit toujours l'ancien endpoint déprécié `/audits/quick` → HTTP 410) :

```bash
npm install --package-lock-only --silent 2>&1
npm audit --omit=dev --json 2>&1
rm -f package-lock.json
```

- Parser le JSON renvoyé, signaler les vulnérabilités critiques et hautes en prod (devDeps déjà exclues par `--omit=dev`).
- Proposer `pnpm update <pkg>@<safe-version>` pour chaque package vulnérable (lire `fixAvailable.version` dans la sortie JSON).

### 1h - Rate limiting et protection contre les abus

- **API routes publiques** : vérifier si un rate limiting est en place (via middleware ou un service comme Vercel Edge).
- **Formulaires** : vérifier la présence d'une protection anti-spam (honeypot, rate limiting, ou captcha).
- **Authentification** : vérifier la protection contre le brute force (rate limit sur le login, délai après X tentatives).

### 1i - Exposition de données

- **Réponses API** : vérifier que les endpoints ne renvoient pas plus de données que nécessaire (ex: ne pas renvoyer le hash du mot de passe dans un objet user).
- **Erreurs** : vérifier que les messages d'erreur en production ne révèlent pas de stack traces, chemins de fichiers, ou informations techniques.
- **Console.log** : chercher les `console.log` qui pourraient exposer des données sensibles en production.

### 1j - Configuration Next.js

- **Mode production** : vérifier que `next.config.js` ne désactive pas des protections (ex: `poweredBy` devrait être false, `reactStrictMode` devrait être true).
- **Rewrites et redirects** : vérifier qu'aucune redirection ne pointe vers un domaine externe non contrôlé.
- **Pages d'erreur** : vérifier que les pages d'erreur custom ne révèlent pas d'informations techniques.

---

## Étape 2 - Rapport

Présenter le rapport :

> **Audit de sécurité - Résultats**
>
> 🔴 **Critiques (X points)** - à corriger immédiatement :
> - (liste des problèmes critiques avec explication simple)
>
> ⚠️ **À améliorer (X points)** :
> - (liste avec explication)
>
> ✅ **OK (X points)** : (liste condensée)
>
> **Score : X/Y**
>
> ⚠️ Rappel : cet audit couvre les failles courantes. Pour des données sensibles ou un projet critique, consulte un professionnel de la sécurité.

---

## Étape 3 - Corrections

Demander à l'utilisateur :

> Tu veux que je corrige les problèmes 🔴 critiques maintenant ?

Si oui, corriger dans cet ordre de priorité :
1. **Secrets exposés** → déplacer dans `.env`, vérifier `.gitignore`. Si un `.env` a été commité dans le passé, l'enlever de l'historique git et **régénérer toutes les clés concernées** (l'historique reste accessible).
2. **Routes non protégées** → ajouter les vérifications d'auth (`protectedProcedure` ou check de session).
3. **Validation des inputs manquante** → ajouter les schémas Zod côté serveur.
4. **Headers de sécurité manquants** → lancer `node "${CLAUDE_SKILL_DIR}/../../scripts/setup-security.mjs"` (idempotent : applique headers + console.log isDev guard + rate-limit.ts + rateLimitedProcedure si pas déjà en place).
5. **Dépendances vulnérables** → parser la sortie JSON de `npm audit --omit=dev` (générée en 1g) pour identifier les packages touchés, puis `pnpm update <pkg>@<safe-version>` pour chacun. `pnpm audit --fix` dépend aussi du vieil endpoint déprécié, ne pas compter dessus.
6. **Reste des problèmes** identifiés à l'audit.

---

## Étape 4 - Vérification

Après les corrections, relancer rapidement les vérifications sur les points qui étaient 🔴 ou ⚠️ et afficher le nouveau score.

> ✅ **Audit terminé.** Score : X/Y → X/Y
>
> Rappel : si ton app traite des données sensibles, fais auditer par un professionnel avant la mise en production.
