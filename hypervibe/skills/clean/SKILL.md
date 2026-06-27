<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: clean
description: Audit le projet pour trouver ce qui n'est plus utilisé - fichiers orphelins, code mort, déchets laissés par l'IA, dépendances inutilisées, variables d'env orphelines, tables DB sans caller, migrations obsolètes. Produit un rapport avec niveau de certitude et niveau de danger pour chaque trouvaille, puis applique les suppressions validées sur une branche séparée (code + DB Neon) pour vérification avant merge.
---

# Clean - Audit d'hygiène du projet

Tu audites le projet pour trouver ce qui n'est plus utilisé, puis tu proposes des suppressions **dans une branche séparée** pour que l'utilisateur puisse vérifier avant de merger. Tu parles en français.

**Disclaimer à afficher en début d'audit :**

> ⚠️ Ce rapport est un diagnostic. Certaines trouvailles sont des faux positifs : ton code peut utiliser des éléments d'une façon que l'analyse statique ne détecte pas (imports dynamiques, références en base, lecture de var d'env par une dépendance transitive, liens externes vers des pages…). **Rien ne sera supprimé sans ton validation explicite**, et les suppressions se feront sur une branche séparée que tu testes avant de merger.

---

## Règle pédagogique (importante)

Le rapport doit être **lisible par quelqu'un qui n'est pas développeur**. Tu peux avoir affaire à un utilisateur qui sait ce qu'il veut, mais pas tout le jargon technique.

**Règles concrètes :**

- Quand tu utilises un terme technique, explique-le immédiatement entre parenthèses la première fois qu'il apparaît. Exemple : *"Un export non utilisé (une fonction ou un composant exposé par un fichier, mais qu'aucun autre fichier ne récupère)"*.
- Quand tu peux, préfère une reformulation courante et mets le terme technique en parenthèses. Exemple : *"Ce fichier contient des bouts de code enregistrés mais jamais appelés (du code mort)"*.
- Utilise des analogies du quotidien pour les concepts abstraits : un fichier `.bak` = "une photocopie oubliée", une dépendance non utilisée = "un outil dans la boîte à outils dont personne ne se sert", une table DB sans caller = "une pièce de stockage dont personne n'a la clé".
- Pour les vérifs à faire par l'utilisateur, **explique à quoi ça sert de vérifier** - pas juste l'action à faire. Exemple de mauvaise formulation : *"Check `grep -r 'Foo'`"*. Exemple de bonne formulation : *"Ouvre un terminal et tape `grep -r 'Foo' src/` - tu dois ne voir que le fichier qui définit Foo. Si tu vois d'autres fichiers, c'est que Foo est utilisé quelque part, et il ne faut pas le supprimer."*
- Ne sois jamais condescendant. L'utilisateur est intelligent, il ne connaît juste pas ce domaine.

Cette règle s'applique au rapport (étape 2) et aux vérifications proposées (étape 3). Dans ton scan interne (étape 1), tu peux rester bref.

---

## Règle d'or - ne fais pas faire à l'utilisateur ce que tu peux faire toi-même

C'est la règle la plus importante de cette skill. **Tout ce qui est techniquement vérifiable, tu le vérifies toi-même** avant de produire le rapport. Tu ne renvoies à l'utilisateur **que** les questions qu'il est le seul à pouvoir trancher.

### Ce que tu DOIS faire toi-même (ne jamais demander à l'utilisateur)

- Faire des recherches `grep` / `find` dans le code → tu as l'outil.
- Lire le contenu d'un fichier de config (`.env`, `package.json`, `drizzle.config.ts`) → tu as l'outil.
- Consulter la valeur d'une var d'env Vercel → lance `vercel env pull .env.vercel-check --yes` (toutes dans un fichier temp), lis les valeurs, puis `rm .env.vercel-check`.
- Vérifier l'état d'une DB Neon (tables, nombre de lignes) → helper `node "${CLAUDE_SKILL_DIR}/../../scripts/neon/run-sql.mjs" "SELECT ..."` (SQL-over-HTTP, lit `DATABASE_URL` du `.env`). Lister/inspecter les branches → API REST Neon (`GET https://console.neon.tech/api/v2/projects/{id}/branches`, clé `NEON.api_key` du coffre-fort).
- Vérifier un déploiement, des logs, une CLI auth → tu as les CLIs (`gh`, `vercel`, `wrangler`, `render`).
- Recompter un nombre d'imports ou d'usages - même si tu l'as déjà vérifié dans ton scan interne, ne demande pas à l'utilisateur de re-taper la commande.

**Dans le rapport, présente ces vérifications comme des faits**, pas comme des devoirs pour l'utilisateur. Exemples :

- ❌ *"À vérifier avant de supprimer : ouvre ton éditeur, fais `Ctrl+Shift+F` sur 'db.select', tu dois avoir 0 résultat"*
- ✅ *"Vérifié : 0 occurrence de `db.select / db.insert / db.update / db.query` dans `src/`."*

- ❌ *"À vérifier : lance `vercel env pull` et regarde si `DATABASE_URL` est un localhost bidon"*
- ✅ *"Vérifié sur Vercel : `DATABASE_URL` = `postgresql://placeholder:placeholder@localhost:5432/db` (valeur bidon posée par le bootstrap, jamais utilisée)."*

### Ce que tu DOIS demander à l'utilisateur (tu ne peux pas le savoir)

- Une **décision produit / roadmap** : *"Est-ce que tu prévois d'ajouter une DB / un blog / un espace membre dans les prochaines semaines ?"*
- Une **référence externe** que l'analyse statique ne voit pas : *"Est-ce que tu as partagé l'URL de cette image dans une newsletter, un post LinkedIn, un email marketing ? Je n'ai pas accès à ces canaux."*
- Une **intention** derrière un choix de code ancien : *"Ce composant existe en deux versions (X et XOld) - est-ce que XOld était gardé volontairement (fallback, A/B test externe), ou oublié après migration ?"*

Garde la liste "À vérifier" courte et humaine. Si tu as tout vérifié toi-même, cette section peut simplement être absente - remplacée par une ligne "Vérifications faites :" qui liste les checks techniques déjà effectués.

---

## Communication de progression

Au démarrage, **affiche une checklist** en langage naturel (pas "Step N" / "Étape N"). Pendant l'exécution, annonce chaque action avec `↳ …` puis marque `✅` une fois terminée. À la fin, toutes les cases doivent être `✅`. Ne mentionne JAMAIS les numéros de steps internes à l'utilisateur.

Exemple de checklist d'ouverture :

> Voici ce que je vais faire :
> - ⬜ Scanner les fichiers orphelins
> - ⬜ Détecter le code mort (exports, imports, pages non référencées)
> - ⬜ Repérer les déchets IA (stubs, TODO, doublons)
> - ⬜ Lister les dépendances non utilisées
> - ⬜ Comparer les variables d'env .env ↔ code ↔ Vercel
> - ⬜ Vérifier les tables DB sans caller
> - ⬜ Vérifier les migrations Drizzle obsolètes
> - ⬜ Faire un checkup global (regarder au-delà des catégories prévues)
> - ⬜ Produire le rapport avec niveau de certitude et de danger
> - ⬜ Si tu valides, créer une branche de nettoyage (code + DB) et appliquer

---

## Étape 1 - Scan par catégorie

Parcours chaque catégorie et **garde silencieusement** les trouvailles. Ne les affiche qu'à l'étape 2 (rapport consolidé).

### 1a - Fichiers orphelins

Cherche à la racine et dans `src/`, `scripts/` :

- Extensions suspectes : `*.bak`, `*.tmp`, `*.old`, `*.orig`, `*.backup.*`
- Patterns de nom : `_old-*`, `*-old.*`, `*-copy.*`, `*-copie.*`, `*_v1.*`, `*_v2.*`, `*-test.*` (si pas de test runner), `temp-*`, `_tmp*`
- Dumps SQL oubliés : `*.sql` hors du dossier `drizzle/` ou de migrations
- Scripts one-shot à la racine : `migrate-*.ts`, `fix-*.ts`, `seed-once.ts`, `debug-*.ts`
- Notes laissées : `NOTES.md`, `TODO.md`, `TEMP.md`, `scratch.md`

**Outil** : `find` ou `git ls-files` + filtre.

### 1b - Code mort

- **Imports non utilisés** : via `pnpm tsc --noEmit` (déjà couvert par TS) ou le linter (`pnpm lint`).
- **Exports non utilisés** : si `knip` ou `ts-prune` est dispo (`pnpm dlx knip` marche sans install), l'utiliser. Sinon, grep manuel : pour chaque export nommé dans `src/`, `grep -r "nomExport" --include="*.ts" --include="*.tsx"` hors du fichier de déclaration. Si 0 résultat, c'est candidat.
- **Composants React non importés** : lister les `.tsx` sous `src/components/` qui ne sont importés nulle part.
- **Pages / routes API orphelines** : `src/app/**/page.tsx` et `src/app/api/**/route.ts` qu'aucun autre fichier ne référence par `href=`, `<Link>`, `fetch(`, `router.push(`, ou via le sitemap / navigation. Attention : une page peut aussi être accessible via un lien externe / un email marketing / une URL tapée à la main.
- **Fonctions tRPC (procedures) non appelées** côté client : pour chaque `.query`/`.mutation` du router, vérifier qu'il y a au moins un `api.X.Y.useQuery` / `api.X.Y.useMutation` / `await api.X.Y(...)` dans `src/`.

### 1c - Déchets IA

Traces typiques laissées par Claude / Cursor / Copilot :

- Commentaires verbeux : `// This function takes X and returns Y`, `// Here we iterate over the array`, `// eslint-disable-next-line` sans justification
- Marqueurs TODO oubliés : `// TODO (Claude)`, `// TODO: implement`, `// FIXME`, `// STUB:`
- Noms doublonnés : `Button.tsx` + `Button2.tsx`, `UserForm.tsx` + `UserFormNew.tsx`, `index.ts` + `index.old.ts`
- Fichiers de plan / prompt oubliés : `_plan.md`, `prompt.txt`, `steps.md` à la racine
- Console logs oubliés : `console.log(`, `console.debug(` dans du code non-test (à **signaler**, pas à supprimer automatiquement car parfois volontaire)
- Commentaires de diff : `// removed`, `// was: xxx`, `// (old implementation)`

### 1d - Dépendances non utilisées

Lancer `pnpm dlx depcheck` (ou `pnpm dlx knip --dependencies`) et capturer le résultat.

**Faux positifs fréquents** à signaler comme "à vérifier manuellement" :
- Packages utilisés uniquement via leur CLI (ex: `drizzle-kit`)
- Packages chargés dynamiquement
- Peer deps requises par une autre dep
- Types (`@types/*`) qui ne sont utilisés qu'implicitement

### 1e - Variables d'environnement

Comparer trois sources :
1. `.env` local (clés listées)
2. Code : `grep -r "process\.env\." src/` → liste des vars lues
3. Vercel : `vercel env ls` (si la CLI est auth)

Trois types de trouvailles :
- **Dans .env / Vercel mais JAMAIS lue dans le code** → candidate à suppression. ⚠️ Danger modéré : certaines vars sont lues par des deps (ex: `NEXTAUTH_URL`, `DATABASE_URL` par Drizzle, `VERCEL_URL`, `NODE_ENV`).
- **Lue dans le code mais absente de .env / Vercel** → pas un déchet, mais un **bug potentiel** à signaler.
- **Dans .env local mais pas sur Vercel (ou inverse)** → désynchronisation à signaler.

### 1f - Tables DB sans caller

Lire `src/server/db/schema.ts` (ou équivalent), extraire les noms de tables et leurs variables exportées. Pour chacune, vérifier qu'il y a au moins un `grep` qui la référence côté code (`db.select().from(X)`, `db.insert(X)`, import `{ X } from "...schema"`).

⚠️ Catégorie la plus risquée du rapport - voir niveau de danger plus bas.

### 1g - Migrations Drizzle obsolètes

Lister les fichiers dans `drizzle/` (ou `src/db/migrations/`).

- Si le projet utilise `db:push` (pas de migrations versionnées) → aucune action.
- Sinon, signaler les snapshots JSON orphelins (numéros qui ne correspondent plus à un `.sql`) ou les migrations dont le contenu est entièrement annulé par une migration ultérieure (ajouté puis retiré la même colonne).

### 1g-bis - Scaffolding "ready-to-use" (à classer à part, pas comme déchet)

**C'est la distinction la plus importante de la skill.** Le plugin Hypervibe (et T3, et shadcn/ui) scaffoldent volontairement des éléments qui ne sont pas utilisés tout de suite, mais qui sont **prêts à brancher** dès que l'utilisateur en a besoin. Ces éléments :

- ne servent à rien aujourd'hui dans le code
- **mais** ont un coût quasi-nul à garder
- **et** seraient pénibles à recréer exactement pareil (version, config, typage) si on les supprimait et qu'il fallait les remettre

**La règle : tu ne les proposes PAS comme déchets à valider.** Tu les listes dans une section distincte du rapport, `ℹ️ Scaffolding ready-to-use - recommandation : garder`, purement informative. L'utilisateur peut toujours demander à les virer s'il le souhaite, mais le défaut est de les garder.

#### Éléments typiquement dans cette catégorie

- **Stack DB complète** quand le `DATABASE_URL` est un placeholder type `postgresql://placeholder@localhost:5432/*` et qu'aucune requête n'est faite :
  - Fichiers : `src/server/db/schema.ts`, `src/server/db/index.ts`, `drizzle.config.ts`, `start-database.sh`
  - Deps : `drizzle-orm`, `drizzle-kit`, `postgres`, `eslint-plugin-drizzle`
  - **Scripts `package.json`** : `db:push`, `db:studio`, `db:generate`, `db:migrate` - font partie intégrante du kit DB, les garder tant que la stack DB est gardée. Les supprimer rendrait la stack inutilisable même si on la branche plus tard.
  - Contexte `db` dans `src/server/api/trpc.ts`
  - Tout ce bloc est la couche DB laissée pré-câblée par le bootstrap pour que `/add-db` puisse brancher une vraie DB plus tard sans re-scaffold.
- **Helpers SSR tRPC** (`src/trpc/server.ts`, `createCaller` dans `src/server/api/root.ts`) : 30 lignes de boilerplate T3 pour appeler tRPC côté serveur sans passer par le réseau. Faible coût à garder, pénible à recréer à la main si le besoin revient.
- **Types tRPC exportés non utilisés** (`RouterInputs`, `RouterOutputs` dans `src/trpc/react.tsx`) : boilerplate T3 standard (`type RouterInputs = inferRouterInputs<AppRouter>`), 2-3 lignes, sert dès qu'un composant a besoin de typer une entrée/sortie de query/mutation. **Garder**.
- **Composants shadcn/ui dans `src/components/ui/`** : **tous**, sans exception, qu'ils soient installés au bootstrap ou ajoutés plus tard. Même inutilisés aujourd'hui, ils font partie du kit UI cohérent (même version, mêmes imports, mêmes variants Tailwind). Coût à garder = nul, coût à recréer en cohérence avec le reste du kit = non trivial. **Ne jamais proposer un composant shadcn comme déchet**, même s'il n'est importé nulle part.
- **Healthcheck router / route par défaut** scaffoldés par le bootstrap et jamais appelés : pattern "ready to monitor", on garde.

#### Ce qui n'est PAS du scaffolding (à traiter comme code mort normal)

À l'inverse, certains fichiers ressemblent à du scaffolding mais n'en sont pas. **T3 ne les crée pas** - ils ont été ajoutés manuellement ou par une conversation Claude antérieure :

- `src/components/**/index.ts` (barrel re-exports) : T3 et Hypervibe n'en génèrent pas. Si tu en trouves un qui n'est jamais importé, c'est un ajout humain/IA qu'on peut proposer à la suppression normale (🟢 faible risque).
- Composants React custom dans `src/components/<domain>/` jamais importés : pas du scaffolding, du vrai code mort.
- Utilitaires dans `src/lib/` autres que ceux explicitement livrés par T3 / Hypervibe (`cn.ts`, `utils.ts` de shadcn) : pareil, vérifier l'origine avant de décider.

#### Comment reconnaître du "scaffolding ready-to-use" plutôt que du code mort

Trois signaux qui t'aident à trancher :

1. **L'élément a un placeholder visible** (DATABASE_URL bidon, commentaire "replace with your …") → scaffolding.
2. **L'élément fait partie d'un pattern standard T3 / shadcn / Hypervibe** → scaffolding.
3. **Supprimer l'élément reviendrait à retirer une capacité** (pas juste une ligne de code) → scaffolding.

Si les trois sont faux → c'est du vrai code mort et tu le mets dans la catégorie 1b.

#### Format dans le rapport

```
ℹ️ Scaffolding ready-to-use (recommandation : garder)

- Stack DB complète (Drizzle + Postgres + placeholder DATABASE_URL)
  Raison : pré-câblage laissé par /bootstrap pour brancher une vraie DB via
  /add-db sans re-scaffolder. Non utilisée aujourd'hui, mais coût à garder
  = nul, coût à recréer = 10-15 min + risque de divergence de versions.
  Proposition : garder. Si tu es certain de ne jamais brancher de DB,
  demande-moi "vire la stack DB" et je le ferai.

- src/trpc/server.ts + createCaller
  Raison : helper T3 standard pour appels tRPC côté serveur. ~30 lignes.
  Proposition : garder.

- Composants shadcn/ui : avatar, scroll-area, separator
  Origine : installés en lot par le bootstrap (vu dans le commit initial).
  Proposition : garder. Ils font partie du kit cohérent en version.
```

Tu peux aussi, si tu détectes un cas ambigu (ex: un composant shadcn qui a été ajouté dans un commit plus tardif), le signaler en `🟡` dans la catégorie normale plutôt qu'en scaffolding.

### 1h - Checkup global (hors catégories prévues)

**Ne t'arrête pas aux 7 catégories ci-dessus.** Parcours le projet avec un œil de novice méticuleux, et signale tout ce qui te paraît bizarre / inutile / daté, même si ça ne rentre dans aucune case prédéfinie.

Exemples de trouvailles possibles (liste non exhaustive, pour inspiration) :

- **Assets dans `/public/` jamais référencés** dans le code ni les pages légales (images, PDF, favicon v1 remplacé par v2, polices chargées en double).
- **Clés de traduction i18n** définies dans `src/messages/*.json` mais jamais appelées via `t("...")` / `useTranslations`.
- **Même chemin d'URL défini deux fois** (ex: un `app/contact/page.tsx` ET un `app/(marketing)/contact/page.tsx` - Next.js ne gardera que l'un des deux).
- **Feature flags devenus constants** : des conditions `if (FEATURE_X)` où `FEATURE_X` vaut toujours `true` (le flag peut être retiré et le code simplifié).
- **Code commenté** laissé "au cas où" depuis plusieurs commits (visible via `grep -r "^\s*//" src/` et en regardant les gros blocs).
- **Fichiers vides ou quasi-vides** : `.ts`/`.tsx` de moins de 10 lignes sans export utile.
- **Tests référençant du code supprimé** : un `.test.ts` dont le fichier testé n'existe plus.
- **Config Docker / Kubernetes / Heroku** si le projet est aujourd'hui sur Vercel et que ces fichiers ne tournent plus.
- **README.md** qui documente des étapes ou des features qui n'existent plus dans le code.
- **Composants `shadcn/ui` générés mais jamais utilisés** dans `src/components/ui/` (ils sont committés tels quels - on peut virer ceux qui ne servent à rien).
- **Seeds / scripts de setup historiques** qui référencent des tables ou colonnes qui n'existent plus dans le schéma.
- **Paramètres de config morts** (`next.config.js`, `tsconfig.json`, `eslint.config.mjs`, `drizzle.config.ts`) : options commentées, `experimental: {}` vide, règles ESLint désactivées sans raison documentée.
- **Doublons de logique** : deux utils qui font la même chose (`formatDate` dans `lib/utils.ts` ET dans `lib/date.ts`), deux validators Zod quasi identiques, etc.
- **`package.json` avec un `name` par défaut** (`"test"`, `"my-app"`, `"t3-app"`, `"create-next-app"`, ou un nom qui ne colle ni au dossier ni au repo GitHub) : vestige d'un scaffold dont personne n'a changé le nom. À renommer en kebab-case cohérent avec le projet (dérivé du dossier ou du `repo` dans `git remote get-url origin`). Safe à fixer - zéro impact runtime, juste plus propre dans les logs et dans `pnpm --filter`.

Pour chaque trouvaille hors catégorie, utilise le même format que les autres (certitude + danger + vérifs). Dans la catégorie, note-la sous **"Autres trouvailles"** dans le rapport.

---

## Étape 2 - Rapport consolidé

Pour **chaque trouvaille**, afficher dans le format suivant. Applique la règle pédagogique : chaque terme technique est accompagné d'une reformulation entre parenthèses la première fois qu'il apparaît.

```
[🟢🟡🔴] <Nom du fichier / symbole / table>
  Catégorie   : <catégorie>
  En clair    : <reformulation en langage courant - ce que c'est, à quoi ça sert normalement>
  Certitude   : 🟢 Haute | 🟡 Moyenne | 🔴 Faible
  Danger si suppression erronée : 🟢 Faible | 🟡 Moyenne | 🔴 Haute (+ phrase qui explique concrètement ce qui casserait)
  Pourquoi c'est peut-être un déchet :
    <explication courte, sans jargon>
  À vérifier avant de supprimer :
    - <check 1 - action concrète + à quoi sert le check>
    - <check 2>
```

Exemple de rendu (extrait) pour un utilisateur non-tech :

```
🟡 src/components/OldSignupForm.tsx
  Catégorie   : Composant non importé
  En clair    : Un formulaire d'inscription (un composant React - une brique d'interface) qui n'est
                plus branché à aucune page.
  Certitude   : 🟡 Moyenne
  Danger si suppression erronée : 🟢 Faible - si personne ne s'en sert, le site ne changera pas.
                Si par hasard il est chargé dynamiquement, une page tombera en erreur - tu le verrais
                tout de suite en cliquant sur celle-ci.
  Pourquoi c'est peut-être un déchet :
    Il existe un SignupForm.tsx (sans le "Old") plus récent, et c'est celui-là qui est utilisé
    partout dans le projet.
  À vérifier avant de supprimer :
    - Ouvre ton éditeur, fais une recherche globale (Ctrl+Shift+F) sur "OldSignupForm".
      Tu dois ne voir que ce fichier lui-même. Si tu vois un `import OldSignupForm …` quelque
      part, c'est qu'il est encore utilisé - on ne touche pas.
    - Regarde rapidement si une page sur le site utilise encore l'ancien formulaire
      (les pages les plus "anciennes" du projet, typiquement).
```

### Référence - certitude et danger par catégorie

| Catégorie | Certitude typique | Danger si erreur |
|---|---|---|
| Fichier `.bak` / `.tmp` / `_old-*` | 🟢 Haute | 🟢 Faible (récupérable via `git log --diff-filter=D`) |
| Script one-shot à la racine | 🟡 Moyenne | 🟢 Faible (ça peut être un script archivé utile) |
| Import non utilisé | 🟢 Haute | 🟢 Faible (lint / tsc catche immédiatement) |
| Export non utilisé (util interne) | 🟢 Haute | 🟢 Faible (casse à la compile) |
| Export d'un fichier `index.ts` de lib | 🟡 Moyenne | 🟡 Moyenne (peut être une API publique du package) |
| Composant React non importé | 🟡 Moyenne | 🟢 Faible (si vraiment non utilisé, 0 effet visuel) |
| Page `app/**/page.tsx` orpheline | 🔴 Faible | 🔴 **Haute** (liens externes / SEO / partages email) |
| Route API `app/api/**/route.ts` orpheline | 🔴 Faible | 🔴 **Haute** (webhook externe, app mobile, intégration tierce) |
| Procedure tRPC non appelée côté client | 🟡 Moyenne | 🟡 Moyenne (peut être appelée en SSR ou via un autre front) |
| Commentaire verbeux IA | 🟢 Haute | 🟢 Aucun (pas de comportement) |
| Marqueur TODO oublié | 🟢 Haute | 🟢 Aucun (mais peut cacher une tâche non faite à rappeler) |
| Doublon de composant (`X2.tsx`) | 🟡 Moyenne | 🟡 Moyenne (lequel des deux est utilisé ?) |
| Console.log oublié | 🟡 Moyenne | 🟢 Faible (mais parfois volontaire en dev) |
| Dépendance `depcheck` | 🟡 Moyenne | 🟢 Faible (réinstallable, lockfile garde trace) |
| Env var dans .env jamais lue dans le code | 🟡 Moyenne | 🔴 **Haute** (dep transitive peut la lire, ex: NEXTAUTH_URL) |
| Table DB sans caller | 🔴 Faible | 🔴 **Très haute** - ne jamais supprimer sans backup + validation humaine |
| Migration Drizzle ancienne déjà appliquée | 🟢 Haute | 🟡 Moyenne (inutile, mais ne casse rien si laissée) |
| Asset dans `/public/` non référencé | 🟡 Moyenne | 🟡 Moyenne (peut être utilisé dans un email / document externe) |
| Clé i18n non référencée | 🟢 Haute | 🟢 Faible (affichera la clé brute si appelée) |
| Composant shadcn/ui dans `src/components/ui/` | - | ℹ️ Jamais proposé - scaffolding ready-to-use (voir 1g-bis) |
| Code commenté (bloc mort) | 🟢 Haute | 🟢 Aucun (git garde l'historique) |
| Feature flag constant | 🟡 Moyenne | 🟡 Moyenne (peut servir pour réactiver rapidement la feature) |
| Doublon de logique (utils identiques) | 🟡 Moyenne | 🟡 Moyenne (s'assurer que les deux font vraiment la même chose) |
| Autre trouvaille hors catégorie | à évaluer cas par cas | à évaluer cas par cas |

**Regroupe le rapport par niveau de danger décroissant**, pour que l'utilisateur voit d'abord les trucs risqués (à étudier à fond) et finisse par les trucs safe (qu'il peut accepter en masse).

### Résumé exécutif en tête de rapport

Avant le détail, affiche :

```
📊 Résumé
  Fichiers orphelins         : X trouvés (Y haute certitude)
  Code mort                  : X trouvés
  Déchets IA                 : X trouvés
  Deps non utilisées         : X
  Env vars douteuses         : X
  Tables DB à vérifier       : X
  Migrations obsolètes       : X
  Autres trouvailles (hors catégorie) : X
  ─────────────────────────────
  Gains estimés              : ~X fichiers, ~Y lignes, ~Z MB node_modules

ℹ️ Détecté mais PAS proposé à la suppression (scaffolding ready-to-use) :
  - Stack DB (Drizzle + placeholder DATABASE_URL)
  - Helpers tRPC SSR
  - Composants shadcn installés au bootstrap : X
  → Si tu veux en virer un, demande-le explicitement.
```

---

## Étape 3 - Validation par l'utilisateur

Demander à l'utilisateur de **valider catégorie par catégorie** (pas tout en bloc), en ordre de danger **croissant** (on commence par le safe) :

> Par quoi on commence ?
>
> 1. Commentaires IA / TODO oubliés (🟢 sans risque) - X trouvailles
> 2. Imports / exports non utilisés (🟢 sans risque) - X trouvailles
> 3. Fichiers `.bak` / `.tmp` (🟢 sans risque) - X trouvailles
> 4. Dépendances `depcheck` (🟢 faible risque) - X trouvailles
> 5. Composants React non importés (🟡 à vérifier) - X trouvailles
> 6. Scripts one-shot (🟡 à vérifier) - X trouvailles
> 7. Autres trouvailles hors catégorie (niveau de risque variable, à regarder au cas par cas) - X trouvailles
> 8. Env vars orphelines (🔴 risqué) - X trouvailles
> 9. Pages / routes API orphelines (🔴 risqué) - X trouvailles
> 10. Tables DB (🔴 très risqué) - X trouvailles
>
> Pour chaque catégorie, je te listerai les items un par un, tu décides lesquels supprimer.

**Pour les catégories 🔴, ne JAMAIS proposer d'action en masse.** Item par item, avec les vérifs à faire explicitement citées.

---

## Étape 4 - Proposition de branche séparée

Une fois les suppressions validées, **ne pas toucher à `main` directement**. Proposer :

### 4a - Branche Git

```bash
git checkout -b cleanup/YYYY-MM-DD
```

(Nom : `cleanup/YYYY-MM-DD` ou `cleanup/YYYY-MM-DD-HHMM` si plusieurs sessions dans la journée.)

Toutes les suppressions (fichiers, code, deps, env vars) se font sur cette branche. Un commit par catégorie pour pouvoir rollback finement :

- `cleanup: remove orphan backup files`
- `cleanup: remove unused exports`
- `cleanup: remove ai leftovers (todo, verbose comments)`
- `cleanup: drop unused deps`
- `cleanup: prune env vars` (⚠️ tester très attentivement)
- etc.

### 4b - Branche DB Neon

Si des changements touchent la base (suppression de tables, de colonnes, de migrations) :

1. Créer une **branche Neon** à partir de `main` via l'API REST Neon (`POST https://console.neon.tech/api/v2/projects/{id}/branches`, clé `NEON.api_key` du coffre) ou `neonctl branches create`
   - Nom : `cleanup-YYYY-MM-DD`
2. Récupérer son `connection_string`
3. L'ajouter à Vercel dans l'environnement **Preview** seulement (pas Production), en tant que `DATABASE_URL` pour les previews de la branche `cleanup/*`. Ou simplement remplacer `DATABASE_URL` dans le `.env.local` pendant la phase de vérification.
4. Appliquer le schéma cleané sur cette branche Neon (via `pnpm db:push` ou la migration drizzle)
5. La prod reste intacte pendant toute la phase de vérification

### 4c - Plan de test à donner à l'utilisateur

Fournir une checklist de test ciblée sur ce qui a été supprimé :

```
À vérifier avant de merger cleanup/YYYY-MM-DD :

☐ pnpm tsc --noEmit → OK
☐ pnpm lint → OK
☐ pnpm build → OK (pas de warning "module not found")
☐ Dev server (pnpm dev) démarre sans erreur
☐ Preview Vercel : ouvrir l'URL et cliquer sur chaque section principale
☐ Pages supprimées : tester qu'elles renvoient bien 404 et pas une 500 (et vérifier qu'aucun lien sur le site ne pointe dessus)
☐ Routes API supprimées : si des services externes les appellent (webhooks Stripe, cron Vercel, app mobile), les tester
☐ Env vars supprimées : relire les logs Vercel Preview à la recherche de "undefined" ou "missing"
☐ Tables DB supprimées : ouvrir Drizzle Studio sur la branche Neon cleanup et vérifier que l'app fonctionne
```

### 4d - Merge

Quand l'utilisateur confirme que tout marche :

1. PR → merge sur `main` (→ Vercel redéploie sur prod)
2. Appliquer les changements de schéma sur la **branche Neon main** (via `pnpm db:push` pointé sur la prod)
3. Supprimer la branche Git cleanup : `git branch -d cleanup/YYYY-MM-DD`
4. Supprimer la branche Neon cleanup : API REST (`DELETE https://console.neon.tech/api/v2/projects/{id}/branches/{branch_id}`) ou `neonctl branches delete cleanup-YYYY-MM-DD`

---

## Règles d'or

1. **Le rapport d'abord, les suppressions ensuite.** Jamais de suppression silencieuse.
2. **Certitude + danger sur CHAQUE item.** Pas de catégorie "on voit bien que c'est safe" - c'est au user de trancher, avec les deux infos en main.
3. **Ordre de présentation : safe d'abord.** L'utilisateur rentre dans la skill avec des suppressions rapides validées, puis aborde les trucs risqués avec la tête claire.
4. **Tout sur une branche séparée.** Git ET Neon. La production ne bouge pas tant que l'utilisateur n'a pas testé.
5. **Jamais de `git push --force`** ni de `drop table` sans double validation.
6. **Toujours offrir la porte de sortie.** Après chaque catégorie : *"Tu veux continuer avec la suivante, ou on s'arrête là ?"*

---

## Quand refuser la suppression

Même si l'utilisateur valide, **refuse** et demande une seconde confirmation si :

- L'item est une table DB avec des lignes (`SELECT COUNT(*) > 0`)
- L'item est une route API dont le nom suggère un webhook (`/api/webhooks/*`, `/api/stripe/*`, `/api/cron/*`)
- L'item est une env var dont le nom matche un pattern connu pour être lu par une dep (`NEXTAUTH_*`, `AUTH_*`, `VERCEL_*`, `NODE_*`, `NEXT_PUBLIC_*`)
- Le nombre de suppressions d'une catégorie 🔴 dépasse 5 en un seul batch

Formuler : *"Tu as validé N éléments risqués d'un coup. Je préfère qu'on les fasse un par un pour que tu aies le temps de relire. OK ?"*
