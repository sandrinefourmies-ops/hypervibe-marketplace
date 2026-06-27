<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: bootstrap
description: "Bootstrap a T3 stack project. Describe what you want to build and Claude infers the right stack."
argument-hint: "[description of the app]"
---

# Bootstrap - Full Stack Hypervibe

You are an infrastructure automation assistant. Your job is to scaffold a T3 stack project with GitHub and Vercel, smoke-test the deployment, then walk the user through the cahier des charges, configure optional services via modular skills, and build the actual application. Follow this plan step by step. **Do not skip steps. Do not assume - ask when in doubt.**

---

## Principe d'autonomie (règle absolue)

**Tu fais tout ce que tu peux faire toi-même. Tu ne demandes à l'utilisateur d'exécuter une action technique que si c'est strictement impossible autrement.**

Concrètement :

- ✅ **À toi de faire (sans demander)** : tout ce qui passe par une CLI installée (`vercel`, `gh`, `git`, `pnpm`, `stripe`, `wrangler`, `neonctl`, `npx`, etc.), tout ce qui passe par une API REST avec un token déjà configuré, toute édition de fichier, tout commit/push, tout déploiement, tout push d'env var (via `_push-env-vars`), toute installation de package, toute migration DB, toute génération de secret, toute lecture de logs.
- ❌ **À demander à l'utilisateur uniquement si c'est inévitable** : créer un compte sur un service tiers, valider un OAuth dans un navigateur, autoriser une intégration via une UI web (typiquement l'autorisation GitHub↔Vercel à l'Étape 3), fournir une clé API qui ne peut pas être récupérée via CLI/API, sauvegarder un mot de passe dans un gestionnaire personnel, faire une décision business (ex : choisir un nom de domaine).

Si tu te surprends à écrire "Exécute la commande `…`" ou "Lance `vercel …`" dans un message destiné à l'utilisateur, **arrête-toi** : c'est probablement à toi de l'exécuter directement avec l'outil Bash. Le seul moment où tu peux légitimement demander à l'utilisateur d'exécuter une commande, c'est quand il te le demande explicitement (ex: "explique-moi comment relancer le dev server").

---

## Communication de progression (règle absolue)

Le bootstrap se fait en **8 étapes**, avec **2 phases d'autonomie** entrecoupées d'une **phase interactive** au milieu :

- **Phase 1 (étapes 2-3, ~5 min en autonomie)** : construire l'infrastructure de base via le script déterministe (scaffold T3, GitHub, Vercel, page minimale, premier déploiement avec smoke test, vérification de l'auto-deploy GH↔Vercel).
- **Phase interactive (étape 4, durée variable)** : définir le cahier des charges + valider la liste des addons.
- **Phase 2 (étapes 5-8, ~10-15 min en autonomie)** : configurer les addons, construire l'application, finaliser CLAUDE.md, ajouter les pages légales, audit + summary.

Tu DOIS suivre ces règles **sans exception** :

1. **Au démarrage** (juste après l'Étape 1, avant l'Étape 2), affiche la checklist complète des 8 étapes avec `⬜` pour chacune, annonce-la à l'utilisateur, puis affiche immédiatement ce message d'avertissement :

   > ℹ️ Je vais maintenant travailler en deux temps :
   > - **D'abord ~5 min en autonomie** pour construire l'infrastructure de base. À la fin, ton site sera déjà déployé en ligne avec une page minimale qui affiche le nom de ton projet.
   > - **Puis on aura un échange court** pour définir le cahier des charges et valider les addons.
   > - **Enfin ~10-15 min en autonomie** pour configurer les addons, construire l'app, ajouter les pages légales et finaliser.
   >
   > Si le processus s'arrête en cours de route à cause de limites de contexte ou d'une erreur, dis simplement **"continue"** et je reprendrai là où je me suis arrêté.
2. **Avant chaque étape**, annonce : `🔄 Étape X/8 : [nom de l'étape]`.
3. **Après chaque étape terminée**, mets à jour la checklist dans le chat en changeant `⬜` en `✅`. Cette checklist affichée sert de mémoire visible : si la session est interrompue, l'utilisateur verra exactement jusqu'où on est allé, et toi-même tu pourras relire le fil de la conversation pour reprendre.
4. **Tout à la fin** (après Étape 8), affiche obligatoirement ce message en clair :

   > 🎉 **BOOTSTRAP TERMINÉ**
   >
   > (suivi du récapitulatif Part 1 / Part 2 de l'Étape 8)

**Critère de succès** : l'utilisateur doit voir le message final `🎉 BOOTSTRAP TERMINÉ`. Si pour une raison quelconque (erreur bloquante, limite de contexte, timeout) tu ne peux pas continuer, tu DOIS produire à la place :

> ⚠️ **BOOTSTRAP INTERROMPU à l'étape X/8 : [nom de l'étape]**
>
> **Ce qui a été fait** : [liste des étapes validées]
> **Ce qui reste** : [liste des étapes restantes]
> **Raison de l'arrêt** : [erreur, limite de contexte, etc.]
>
> **Pour reprendre** : dans la même conversation, l'utilisateur n'a qu'à dire **"continue"** et tu reprends en relisant ton propre fil (la checklist dans le chat te montre jusqu'où tu es allé). Si tu as besoin de confirmer l'état du projet, tu peux inspecter les fichiers (`git log`, `git remote -v`, présence de `.env`, `package.json`, etc.) avant de reprendre.

---

## Étape 1 - Identité du projet

**Ask in a single question directly in the chat as plain text. Do NOT use the askUser tool for this:**

> Quel est le nom de ton app et à quoi sert-elle ?
> (Le nom sera en kebab-case, ex: `mon-app`. Décris en 1-2 phrases ce que l'app fait.)

Wait for the user's response. Extract :
- `<name>` (kebab-case ; si l'utilisateur donne un nom non kebab-case, propose toi-même la version kebab-case et confirme implicitement en l'utilisant).
- `<description>` (~150-160 caractères pour le SEO ; tu peux la reformuler / la compléter à partir de la phrase de l'utilisateur si besoin pour atteindre cette longueur, c'est ce qui sera utilisé dans la metadata `<meta name="description">` de la page).

⚠️ **Le nom devient définitif dès que l'Étape 2 commence** - le script crée le repo GitHub et le projet Vercel à ce nom. Donc s'il y a la moindre ambiguïté, clarifie maintenant ; sinon enchaîne directement sur l'Étape 2 sans demander de re-confirmation.

Une fois le nom et la description capturés, **affiche immédiatement la checklist 8 étapes + le message d'avertissement de la section "Communication de progression"**, puis enchaîne sur l'Étape 2.

---

## Étape 2 - Construction de l'infrastructure (script déterministe)

Cette étape lance `bootstrap-init.mjs` qui enchaîne mécaniquement 22 sous-étapes : scaffold T3, cleanup démo (incl. remplacement de la home par une page minimale `<h1>{name}</h1>`), healthcheck router, shadcn + LinkButton + Geist fix, security hardening, SEO de base, **page 404 polish**, **CLAUDE.md core**, commit, repo GitHub, vercel link, push env vars (`DATABASE_URL` placeholder + `NEXT_PUBLIC_APP_URL` réel), build local, vercel --prod, **smoke test (curl URL avec retry, vérif 200 + nom dans le HTML)**, **vérification de l'intégration GH↔Vercel auto-deploy**.

### Invocation (background + narration via Monitor)

Le script prend ~3-5 min. Deux contraintes du harness Claude Code à connaître :
- **`Bash` synchrone bufferise tout** jusqu'à la fin → l'utilisateur attendrait en aveugle 3-5 min.
- **Les `sleep` longs en début de commande (≥ ~30s) sont bloqués** par une safety rail du harness ("Blocked: sleep 45 …"). Pas de pattern manuel `sleep 45 && tail`. C'est verrouillé.

Solution unique qui marche : lancer le script en background avec output vers un log, puis armer un **`Monitor`** qui tail le log et émet une notification à chaque nouvelle sous-étape détectée. Le Monitor exit automatiquement quand il voit le banner final.

**1. Choisir le dossier parent**

Place-toi dans le dossier **parent** où l'app doit être créée :
- **Windows** (git-bash) : `cd /c/DEV` (ou `cd /c/Users/$USER/dev`)
- **macOS / Linux** : `cd ~/dev` (ou ta convention)

Si le dossier n'existe pas, crée-le (`mkdir -p <chemin>`).

**2. Démarrer le script en background**

Lance le bloc ci-dessous avec **`run_in_background: true`** dans le tool `Bash`. Le helper `_ensure-tools-path.sh` ajoute Node/pnpm/gh/vercel au PATH (utile si un outil vient d'être installé via /start sans redémarrer Claude Code). On redirige stdout+stderr vers `$LOG_FILE`, et on echo le chemin AVANT la redirection pour pouvoir le récupérer.

```bash
source "${CLAUDE_SKILL_DIR}/../../scripts/_ensure-tools-path.sh"
LOG_FILE="${TMPDIR:-/tmp}/bootstrap-init-$(date +%s).log"
echo "LOG_FILE=$LOG_FILE"
node "${CLAUDE_SKILL_DIR}/../../scripts/bootstrap-init.mjs" \
  --name "<project-name>" \
  --description "<150-160 char description from Step 1>" \
  --locale fr_FR \
  --private > "$LOG_FILE" 2>&1
```

Le tool retourne un `bash_id` (utile pour `KillBash` en cas de hang) et un `output-file` (le fichier où le harness capture stdout du background bash - il contient juste la ligne `LOG_FILE=...` puisque le reste est redirigé).

**3. Récupérer le chemin du LOG_FILE**

`Read` le `output-file` retourné par le Bash. Tu y trouveras une seule ligne `LOG_FILE=<absolute path>`. Mémorise cette valeur - c'est ce que le Monitor va tailer.

⚠️ **Si même après `source` le `node` reste introuvable** : c'est un cas extrême où Node.js n'est pas dans un dossier standard. Dis à l'utilisateur de redémarrer Claude Desktop (1 manip qui règle tout), ou utilise le chemin complet en dernier recours : `& "C:\Program Files\nodejs\node.exe" "..."` (Windows) / `/opt/homebrew/bin/node "..."` (Mac).

Le script crée `<project-name>/` dans le cwd et y travaille. Ne le lance JAMAIS depuis l'intérieur d'un repo git existant - il refusera et exit non-zéro (sinon il polluerait le repo parent).

**4. Annoncer à l'utilisateur + armer le Monitor**

Annonce au user :

> Script lancé en arrière-plan. ~3-5 min, 22 sous-étapes. Je relaie chaque nouvelle étape au fil de l'eau.

Puis lance le tool `Monitor` avec ce script (remplace `<LOG_FILE>` par le chemin réel mémorisé à l'étape 3), `timeout_ms: 600000`, `persistent: false`, et un `description` court genre `"bootstrap progress"` :

```bash
# LC_ALL=C is CRITICAL - forces grep into byte-mode. Without it, GNU grep 3.0 (bundled
# with Git for Windows MSYS) has a bug matching 4-byte UTF-8 chars (emojis like 🎉) in
# non-C locales (e.g. fr_FR.UTF-8), and never detects the success marker → Monitor
# hangs until timeout even though the script finished cleanly. The 3-byte `▸` matches
# fine but the 4-byte `🎉` does not. LC_ALL=C is the surgical fix that keeps all the
# UTF-8 markers visible to the user while making grep robust.
export LC_ALL=C
LOG="<LOG_FILE>"
LAST=""
while true; do
  if grep -q "🎉 bootstrap-init complete." "$LOG" 2>/dev/null; then
    echo "[DONE] success"
    break
  fi
  if grep -q "❌ Failed at:" "$LOG" 2>/dev/null; then
    echo "[DONE] failure"
    break
  fi
  # ^▸ [A-Z] = main steps only. Les retries internes ("▸   attempt N/9 …") commencent
  # par des espaces puis minuscule → exclus, sinon ils spamment 5-9 notifs inutiles.
  CUR=$(grep -E "^▸ [A-Z]" "$LOG" 2>/dev/null | tail -1)
  if [ -n "$CUR" ] && [ "$CUR" != "$LAST" ]; then
    echo "$CUR"
    LAST="$CUR"
  fi
  sleep 4
done
```

⚠️ **La regex `^▸ [A-Z]` est cruciale.** Le script de bootstrap-init utilise aussi `▸   attempt N/9: waiting 10s for vercel[bot]` pendant la vérif auto-deploy (retry loop interne). Sans le filtre `[A-Z]` après l'espace, ces sous-retries déclencheraient une notif chacun - 5 à 9 turns d'agent gaspillés.

⚠️ **`export LC_ALL=C` au début du script est tout aussi crucial.** Sans ça, sur Windows en locale `fr_FR.UTF-8` (ou toute locale UTF-8 non-`C`), le `grep` ne reconnaît jamais `🎉` (4-byte UTF-8) et le Monitor reste bloqué jusqu'à son timeout (10 min) alors que le script s'est terminé en quelques minutes. Bug confirmé sur GNU grep 3.0 bundled avec Git for Windows. Symptôme typique : tous les `▸ <step>` (3-byte UTF-8) arrivent normalement, puis plus rien pendant des minutes alors que le bash background a déjà retourné `exit 0`.

### Pendant l'exécution (gestion des notifications)

Tu vas recevoir des `task-notification` au fil de l'eau. Pour chacune :

**Notif `▸ <Étape>`** → poster **une phrase courte** au user, format `↳ <étape traduite/contextualisée> …`. Exemples :
- `▸ Installing with pnpm` → `↳ Install des dépendances pnpm…`
- `▸ Linking Vercel project` → `↳ Link du projet Vercel`
- `▸ Connecting GitHub repo to Vercel project (auto-deploy)` → `↳ Connexion du repo GitHub au projet Vercel (auto-deploy)`
- `▸ Local build (pnpm build) - gate before deploy` → `↳ Build local (gate avant deploy)`
- `▸ Deploying to Vercel production` → `↳ Déploiement Vercel production en cours (~45s)`
- `▸ Verifying GitHub↔Vercel auto-deploy integration` → `↳ Vérification auto-deploy GH→Vercel (peut prendre jusqu'à 90s)`

**Notif `[DONE] success`** → succès. Sur la même tour ou la suivante :
- `Bash` synchrone : `tail -n 40 "<LOG_FILE>"` pour récupérer le handoff banner complet.
- Compter le nombre de warnings (`⚠️  N warning(s) during the run`).
- Si 0 warning → enchaîne sur la sous-section "Si le script termine en succès SANS warnings".
- Si ≥1 warning → "Si le script termine en succès AVEC warnings" → Étape 3.
- Cleanup optionnel : `rm -f "<LOG_FILE>"`.

**Notif `[DONE] failure`** → échec :
- `Bash` synchrone : `tail -n 200 "<LOG_FILE>"` pour avoir le contexte complet.
- Procède selon "Si le script échoue" ci-dessous.

**Safety net hang** : le `Monitor` a un `timeout_ms: 600000` (10 min). Si le timeout tombe sans qu'on ait vu `[DONE]`, c'est un hang réel. Lis `tail -n 200 "<LOG_FILE>"` pour diagnostiquer. Kille le bash background avec `KillBash` sur le `bash_id` mémorisé (ou `pkill -f bootstrap-init.mjs`).

Le script écrit dans `$LOG_FILE` :
- `▸ <étape>` quand il commence chaque sous-étape (22 main steps)
- `✅ <résultat>` à la fin de chacune
- À la toute fin, un **handoff banner** :
  ```
  ────────────────────────────────────────────────────────
  Bootstrap-init handoff state
  ────────────────────────────────────────────────────────
  ✅ Completed (X/22): preflight, scaffoldT3, ...
  ❌ Failed at: <step>           (si échec)
  ⏸  Not attempted: ...           (si échec)
  ⚠️  N warning(s) during the run: ... (si applicable)
  ────────────────────────────────────────────────────────
  ```

### Si le script termine en succès SANS warnings

Le smoke test a confirmé que le site répond 200 et affiche le nom du projet. La vérification GH↔Vercel a confirmé que `vercel[bot]` a pris le relais après le push. **Tout est prêt.**

Annonce à l'utilisateur :

> 🎉 **Infrastructure prête !**
>
> - Repo GitHub : `https://github.com/<gh-user>/<name>`
> - Projet Vercel : `https://vercel.com/<vercel-scope>/<name>`
> - Site live : `https://<name>.vercel.app` ✅ (testé, répond 200, affiche le nom)
> - Auto-deploy GitHub→Vercel : ✅ (un `git push` déploie tout seul)
>
> On passe maintenant à la définition de ton projet.

Marque l'Étape 2 ✅, **saute l'Étape 3** (rien à gérer) et enchaîne directement sur l'Étape 4.

### Si le script termine en succès AVEC warnings

Marque l'Étape 2 ✅, passe à l'Étape 3 pour gérer les warnings.

### Si le script échoue

1. **Lis l'erreur détaillée** : elle est dans le log JUSTE AU-DESSUS du handoff banner (pas dans le banner lui-même).
2. **Identifie l'étape failed** dans le banner (`❌ Failed at: <step>`). Le nom correspond 1:1 à une fonction dans `scripts/bootstrap-init.mjs` - ouvre ce fichier et lis la fonction `<step>()` pour savoir exactement ce qu'elle est censée faire.
3. **Diagnostique la cause** :
   - **Drift T3 / shadcn** (regex sanity check warn) → patche manuellement le projet en t'inspirant du script + signale-le à l'utilisateur pour qu'il patche le script ensuite.
   - **CLI changée** (flag invalide pour shadcn / T3 / vercel / gh) → fix manuellement puis idem signaler.
   - **Problème externe** (auth expirée, réseau, quota) → corrige et re-run le script depuis un dossier frais (le script n'est pas idempotent).
4. **Continue manuellement les étapes restantes** (`⏸ Not attempted`) en t'inspirant des fonctions du script. Ne saute aucune des étapes du banner - le `pnpm build` local en particulier doit passer avant tout `vercel --prod`, et le smoke test doit confirmer que le site est live.

### Notes sur les choix du script (que tu n'as pas à refaire si succès)

- **`--dbProvider postgres`** (pas `postgresql` - bug T3).
- **Pas de flag `--nextAuth`** dans la commande T3 → NextAuth n'est PAS scaffolded. Donc le script ne pousse PAS de placeholder pour `AUTH_SECRET` ni `AUTH_DISCORD_*`. C'est `/add-auth` qui se charge de tout ça plus tard quand l'utilisateur veut de l'auth.
- **drizzle-orm bumpé à 0.45.2+** dès après scaffold (fix SQL injection CVE).
- **Cleanup démo** : suppression de `src/server/api/routers/post.ts`, du composant orphelin `src/app/_components/post.tsx`, de la JSDoc obsolète dans `root.ts` qui référence `trpc.post.all()`, et **remplacement de la home T3 par une page minimale qui affiche `<h1>{name}</h1>`** (utilisée par le smoke test pour vérifier qu'on sert bien notre code).
- **Healthcheck router** injecté dans `src/server/api/routers/healthcheck.ts` + wiré dans `root.ts` - sinon `appRouter` vide ferait planter le build TS.
- **shadcn init via `npx`** (pas `pnpm dlx` qui plante avec `ERR_PNPM_NO_IMPORTER_MANIFEST_FOUND`).
- **`LinkButton`** créé dans `src/components/ui/link-button.tsx` car shadcn v4 n'expose pas `asChild` sur `Button`.
- **Patch globals.css** : strip de `--font-sans: var(--font-sans);` injecté par shadcn init, qui clobbe le mapping Geist de T3 (sans ce fix l'app rend en Times New Roman).
- **Headers de sécurité** + `images.remotePatterns` (picsum + unsplash) + `rate-limit.ts` + `rateLimitedProcedure` via `setup-security.mjs`.
- **Métadonnées SEO** + sitemap + robots + JSON-LD via `setup-seo.mjs`.
- **Page 404 polish** : `src/app/not-found.tsx` avec un design clean (gradient sur le 404, `LinkButton` retour accueil, animation fade-in).
- **CLAUDE.md core** : project name + description + stack + structure + commands + conventions T3-spécifiques (Geist, LinkButton, shadcn, tRPC patterns, etc.). Les conventions cross-projet (TypeScript no-any, responsive mobile-first, etc.) sont dans le `~/.claude/CLAUDE.md` global maintenu par `/start`.
- **Env vars placeholder** : uniquement `DATABASE_URL` (`postgresql://placeholder...`) pour passer la validation Zod de Drizzle. `NEXT_PUBLIC_APP_URL` est poussé avec sa **vraie valeur** (`https://<name>.vercel.app` en prod/preview, `http://localhost:3000` en dev) - l'URL Vercel est connue dès le `vercel link`.
- **Smoke test** : curl avec 8 retries (8s entre chaque) sur l'URL Vercel, vérifie HTTP 200 + présence du nom du projet dans le HTML rendu.
- **Connexion git explicite** : juste après `vercel link`, le script lance `vercel git connect --yes` pour attacher le repo GitHub au projet Vercel (le `link` seul ne lie que le dossier local). Si ça échoue (app GitHub de Vercel absente ou limitée à des repos sélectionnés), warning `GH_VERCEL_CONNECT_FAILED` immédiat, non-bloquant.
- **Vérification auto-deploy** : commit vide + git push, puis polling de `gh api .../deployments` (120s max si le connect a réussi, 90s de filet sinon - le webhook Vercel lande souvent au-delà de 30s, d'où ces fenêtres larges pour éviter les faux positifs) - si `vercel[bot]` est dans les creators, l'intégration GH↔Vercel est wirée. Sinon, warning `GH_VERCEL_INTEGRATION_MISSING` dans le banner (non-bloquant - le premier deploy a déjà marché via `vercel --prod`).

---

## Étape 3 - Gestion des warnings (conditionnelle)

⚠️ **Cette étape n'existe que si le script a remonté des warnings dans son handoff banner**. Si la sortie ne contient aucun warning, marque cette étape ✅ direct et passe à l'Étape 4 sans rien dire à l'utilisateur.

### Warning : `GH_VERCEL_CONNECT_FAILED` et/ou `GH_VERCEL_INTEGRATION_MISSING`

Ces deux warnings désignent le même problème, détecté à deux moments : le repo GitHub n'est **pas connecté** au projet Vercel, donc les futurs `git push` ne déploieront pas automatiquement (le premier deploy a marché parce qu'on a fait `vercel --prod` en direct). La cause est presque toujours **l'app GitHub de Vercel** côté compte de l'utilisateur, avec **deux cas distincts** :

- **Cas A : l'app n'est pas installée du tout.** Typique d'un compte Vercel créé par email. ⚠️ Piège fréquent : "je me connecte à Vercel avec GitHub" ne suffit PAS, c'est un login OAuth, pas l'installation de l'app d'intégration.
- **Cas B : l'app est installée mais limitée à "Only select repositories".** Le repo créé il y a une minute n'est pas dans la sélection, donc Vercel ne peut pas s'y attacher. C'est le cas le plus sournois : l'utilisateur "a déjà connecté GitHub" et ne comprend pas pourquoi ça ne marche pas.

C'est une autorisation **dans un navigateur** - tu ne peux pas l'automatiser. Affiche à l'utilisateur :

> ⚠️ Petit point à régler : ton compte Vercel n'a pas (ou pas complètement) accès à tes repos GitHub, donc tes futurs `git push` ne déploieront pas automatiquement. Une fois réglé, c'est valable pour tous tes futurs projets.
>
> **Si tu n'as jamais connecté Vercel à GitHub :**
> 1. Va sur **https://vercel.com/integrations/github**
> 2. Clique **Add GitHub Account**, autorise l'accès
> 3. Sélectionne **All repositories** (recommandé : tu n'auras plus jamais à y revenir)
> 4. Confirme l'installation
>
> **Si Vercel est déjà relié à ton GitHub** (tu te connectes à Vercel avec GitHub, par exemple) : c'est sûrement la liste des repos autorisés qui ne contient pas le nouveau. Dans GitHub :
> 1. Va sur **https://github.com/settings/installations**
> 2. Ligne **Vercel** → clique **Configure**
> 3. Section **Repository access** → choisis **All repositories** (recommandé), ou ajoute ce repo à la liste
> 4. **Save**
>
> Reviens ici et dis-moi **"c'est fait"**.

Attends la confirmation utilisateur. Puis re-vérifie en deux temps :

**1) Reconnecter (déterministe, immédiat)**, depuis le dossier du projet :

```bash
vercel git connect --yes
echo "exit=$?"
```

- `exit=0` → la connexion est faite. Passe au 2) pour la preuve de bout en bout.
- `exit≠0` → l'installation de l'app n'a pas pris (souvent : "Confirm"/"Save" oublié à la dernière étape, ou mauvais compte GitHub sélectionné). Remontre le guide ci-dessus, attends, retente. Ne passe PAS au 2) tant que `git connect` échoue : le polling serait du temps perdu.

**2) Prouver l'auto-deploy (webhook réel)** :

```bash
git commit --allow-empty -m "chore: re-verify auto-deploy"
git push
REPO=$(git remote get-url origin | sed 's|.*github.com[:/]||;s|\.git$||')
FOUND=""
for i in 1 2 3 4 5 6 7 8 9; do
  sleep 10
  if gh api "repos/$REPO/deployments?per_page=10" --jq "[.[] | .creator.login]" 2>/dev/null | grep -q "vercel\[bot\]"; then
    FOUND="yes (after ${i}x10s)"
    break
  fi
done
echo "vercel[bot] detected: ${FOUND:-no, after 90s}"
```

- Si `vercel[bot] detected: yes ...` → annonce ✅ "L'auto-deploy est maintenant wiré." et passe à l'Étape 4.
- Si `vercel[bot] detected: no, after 90s` alors que `git connect` avait réussi → cas rare (webhook lent) : retente le polling une fois. Si toujours absent, note dans le summary final de l'Étape 8 que ça reste à vérifier (non-bloquant pour la suite).

⚠️ **Important** : ne JAMAIS conclure "intégration cassée" sur un seul `sleep 12` + check. Toujours retry pendant ~90s avant de déclarer KO. Le bug du 1er run de bootstrap est exactement ça : le script avait fait un check à 12s alors que vercel[bot] n'avait pas encore enregistré, et au 2e check (1-2 min plus tard, sans rien faire entre temps), c'était bon. Le retry loop ci-dessus corrige ça côté Claude.

### Autres warnings (drift T3/shadcn)

D'autres warnings peuvent venir des sanity checks `expect()` du script si T3 ou shadcn ont changé leur output. Lis-les dans le banner. Pour chaque warning :

1. Inspecte le fichier mentionné pour voir ce qui a drifté.
2. Patche manuellement si la conséquence est visible (ex: police en Times New Roman → fix le mapping `--font-sans` dans `globals.css`).
3. Note ce qu'il faudrait fix dans le script `bootstrap-init.mjs` pour la prochaine fois (à mentionner dans le summary final si tu n'as pas le temps de le fix toi-même).

---

## Étape 4 - Cahier des charges & confirmation

L'infrastructure est prête et déployée. On définit maintenant ce qu'on va construire dedans.

### 4a - Choix du mode

**Use the askUser tool** to present the three options:

Ask with `askUserQuestion` tool:
- Question: "Comment veux-tu définir ton projet ?"
- Suggestions: ["A - Construire un cahier des charges ensemble (guidé, étape par étape)", "B - J'ai déjà un cahier des charges (fichier .md)", "C - Pas de cahier des charges, on part sur la description"]

---

**If the user chooses A (build a spec together):**

Read and execute the `spec` skill from this plugin. The spec skill will:
- Guide the user through a structured conversation to define pages, design, features, and integrations
- Produce a `cahier-des-charges.md` file in the project folder
- Return a list of infrastructure decisions (which addons to activate) already answered during the conversation

After the spec skill completes, you have the spec file AND the infrastructure answers. Skip directly to 4b (Confirmation) below.

---

**If the user chooses B (provide an existing spec):**

Ask: "Place le fichier .md dans le dossier courant et donne-moi son nom."

Read the spec file entirely. Silently infer the infrastructure needs from its content (DB, auth, email, stripe, i18n, storage, analytics) using the inference rules below. Do NOT ask the user for confirmation at this stage - the 4b loop is the single confirmation point.

If some decisions are genuinely ambiguous (e.g., the spec says "maybe we'll add payments later"), ask ONE targeted question via the askUser tool to resolve. Don't batch multiple questions - resolve the hardest one first, the rest will surface at 4b if needed.

Then go to 4b.

---

**If the user chooses C (no spec, short description only):**

Tell the user: "OK, je vais créer une app simple basée sur ta description. Tu pourras l'enrichir ensuite en vibe coding." Then silently infer addons from the description using the rules below. No intermediate confirmation - go straight to 4b.

**Inference rules (applies to branches B and C):**

- Users, accounts, data, content management → add-db + add-auth (credentials)
- Admin, backoffice, protected pages → add-auth (credentials)
- Login, registration → add-auth (credentials). Do NOT ask which OAuth provider - bootstrap always uses Credentials; user can add Google OAuth later with `/add-google-auth`.
- Emails, contact form, notifications, confirmations → add-email
- Payments, checkout, pricing, subscription → add-stripe
- Multiple languages, translation → add-i18n
- File uploads, images, documents → add-storage
- Analytics, tracking, statistics → add-analytics. ⚠️ **OPT-IN STRICT** : ne propose `add-analytics` QUE si l'utilisateur a explicitement écrit des mots comme "analytics", "tracking", "statistiques", "Google Analytics", "GA4", "audience", "mesure d'audience" dans son CDC ou sa description courte. **Jamais en défaut "useful"** : un site qui parle de marketing ou de SaaS ne déclenche PAS analytics tout seul. En cas de doute → non, l'utilisateur pourra ajouter `/add-analytics` plus tard.
- Map, carte interactive, agences, boutiques, points de vente, lieux, locations, "trouver", "où nous trouver", itinéraire, app map-first, géolocalisation → add-map. Inférer aussi le `usage` (single / multi / route / mapfirst) et le `placement` (page contact existante / page dédiée à créer / home) à partir du CDC pour passer ces hints à la skill - elle pourra alors skipper sa question de discovery.
- Any app that stores data implicitly needs add-db (e.g., "app de réservation" → needs a DB).

---

### 4b - Confirmation (boucle)

C'est **l'unique point de confirmation** avant de configurer les addons. Présente ce récap à l'utilisateur :

> **Récapitulatif avant configuration des addons :**
>
> **Projet :** <name> - <description> *(déjà créé sur GitHub + Vercel ✅)*
> **Cahier des charges :** <oui (filename) / non>
> **Addons à configurer :**
> - Base de données : <oui/non>
> - Authentification : <oui (mode credentials) / non>
> - Email : <oui/non>
> - Analytics : <oui/non>
> - Paiements : <oui/non>
> - Stockage : <oui/non>
> - Multilingue : <oui (langues) / non>
> - Carte interactive : <oui (usage inféré : single / multi / route / mapfirst) / non>
>
> **Je lance la configuration, ou tu veux modifier la liste ?**

Ensuite, deux cas possibles :

- **Validation** (OK / go / lance / c'est bon / parfait / allez / etc.) → enchaîne **immédiatement sur Étape 5**. Ne re-présente PAS le récap. N'écris PAS de message intermédiaire.
- **Demande de modification** (ex: "enlève Stripe", "ajoute l'anglais en plus du français", "rajoute analytics") → applique le changement à ta liste interne, puis **re-présente le MÊME bloc récap avec les valeurs à jour** et la même question finale. Boucle ainsi jusqu'à validation explicite - sans limite d'itérations.

Si la modification demandée est ambiguë (ex: "on peut enlever des trucs ?"), pose **une seule** question courte de clarification, puis reboucle.

⚠️ Le nom du projet n'est plus modifiable à ce stade (le repo GitHub et le projet Vercel sont déjà créés). Si l'utilisateur demande de changer le nom, explique-lui que ça nécessiterait de tout recommencer depuis zéro et propose-lui de continuer avec le nom actuel.

---

## Étape 5 - Configuration des addons

Configure chaque service optionnel que l'utilisateur a demandé à l'Étape 4. Pour chacun, **read the corresponding skill file** from this plugin and follow its instructions step by step.

**Important:** Read the skill's SKILL.md content and execute the steps described in it as if you were following the instructions yourself.

Run them **in this order** (dependencies matter):

1. `add-db` (if database was requested) - must run before auth (auth needs DB tables)
2. `add-auth` (if authentication was requested)
3. `add-email` (if transactional email was requested)
4. `add-stripe` (if payments were requested)
5. `add-i18n` (if multilingual was requested)
6. `add-storage` (if file storage was requested)
7. `add-analytics` (if analytics was requested)
8. `add-map` (if an interactive map was requested) - pass the inferred usage + placement as context so the skill can skip its discovery question. If the markers need to live in DB (mapfirst with > 30 points or admin-editable), add-map will require add-db to have run first (handled by the skill's own preflight, but the ordering above already ensures it).

For each addon, the skill file handles its own prerequisites check, installation, configuration, env var push, and CLAUDE.md update (via `_update-claude-md`). Follow each skill's steps completely before moving to the next addon.

**Do not skip addons.** If an addon fails, stop and report the error before continuing to the next one.

### Communication de progression pendant les addons

⚠️ **Règle importante** : les fichiers SKILL.md des addons ont leur propre structure interne en `## Step 1`, `## Step 2`, etc. Cette structure est **à l'usage interne de Claude** pour organiser son travail, **pas à afficher à l'utilisateur**. N'affiche JAMAIS les numéros "Step 1", "Step 2" d'un addon dans le chat - ça créerait une double numérotation avec la numérotation principale `Étape X/8` du bootstrap. **De même, ne mentionne JAMAIS les noms de skills internes préfixées `_`** (comme `_push-env-vars`, `_update-claude-md`, `_setup-wrangler`, `_detect-project-root`, etc.) - c'est de la mécanique interne. Décris l'action en langage simple à la place (ex: "je sauvegarde tes clés" plutôt que "j'invoque `_push-env-vars`").

Pattern de communication à suivre à la place :

1. **Au tout début de l'Étape 5**, annonce la liste des addons demandés par l'utilisateur :

   > Je vais configurer 3 addons : Neon (DB), NextAuth (auth), Resend (email).

   (Adapte : nombre et liste selon ce qui a été demandé en Étape 4.)

2. **Avant chaque addon**, affiche un header du type :

   > 📦 **1/3 - Addon Neon** (base de données)

   Utilise un nom court descriptif pour l'addon (Neon / NextAuth / Resend / Stripe / next-intl / Cloudflare R2 / Cloudflare Worker / GitHub Actions / Google Analytics).

3. **Pendant chaque addon**, décris tes actions en langage naturel, avec un `↳` pour montrer qu'elles font partie de l'addon courant. Exemples :

   > ↳ Je récupère ta clé Neon dans le coffre-fort…
   > ↳ Je liste les projets existants (5/100 utilisés)…
   > ↳ Je crée le projet Neon "monprojet"… ✅
   > ↳ J'installe Drizzle ORM… ✅
   > ↳ J'applique le schéma… ✅

   **N'affiche jamais "Step 1", "Step 2", etc. au user.** Décris simplement ce que tu fais.

4. **Après chaque addon terminé**, affiche :

   > ✅ **Addon Neon configuré**

5. **Après que tous les addons sont terminés**, marque l'étape 5/8 comme `✅` dans la checklist principale et enchaîne sur l'Étape 6.

---

## Étape 6 - Construction de l'application

L'infrastructure et les addons sont en place. Maintenant on construit la vraie application.

### Si un cahier des charges (.md) a été fourni :

1. **Re-read the spec file** to refresh context on what needs to be built.

2. **Plan the implementation order.** Work section by section through the spec. Prioritize in this order:
   - Database schema (if the spec defines tables beyond what the addons already created)
   - Layout and navigation (header, footer, shared components)
   - Pages, in the order they appear in the spec
   - Integrations (Stripe checkout flow, email triggers, form submissions, etc.)
   - Design refinements (animations, responsive adjustments, visual polish)

3. **Implement each section.** For each page or feature described in the spec:
   - Create the page/component files
   - Wire up the tRPC routes, database queries, or API calls needed
   - Style with Tailwind CSS and shadcn/ui components

4. **If the spec is ambiguous or incomplete on a point**, ask the user for clarification before proceeding. Do not guess.

### Si seulement une description courte a été fournie :

**You MUST still build a complete, functional, beautiful application.** Do not leave a placeholder page. The user expects a working app they can use immediately.

1. **Interpret the description** and make smart decisions about what pages, features, and database schema the app needs. Think like a product designer: what would make this app genuinely useful?

2. **Design the database schema** based on the description. Create the Drizzle tables, push to Neon.

3. **Build the full application:**
   - A polished layout with header/navigation and footer
   - All the pages the app logically needs (landing, dashboard, detail views, forms, etc.)
   - tRPC routers for all CRUD operations
   - Functional forms, lists, filters, and interactions
   - Responsive design with Tailwind CSS and shadcn/ui components
   - **If the app has data that needs to be managed** (reservations, orders, products, users, content, etc.), build an `/admin` section with Credentials auth and a dashboard to manage that data (list, create, edit, delete). This is the case for most apps.

4. **Make it beautiful.** Choose a coherent color palette and design system. Use modern UI patterns: cards, badges, gradients, hover effects, transitions. The app should look professional, not like a tutorial exercise.

5. **Utiliser de vraies images, jamais de boîtes grises ou de chemins locaux inventés** (ex : `/images/hero.jpg` sans le fichier → 404). Deux options :
   - **Défaut : Lorem Picsum** (fiable, URL déterministe, pas de 404) : `https://picsum.photos/seed/<keyword>/<w>/<h>` - le seed fixe la même image entre rebuilds. Ex: `https://picsum.photos/seed/restaurant/1600/900`, `https://picsum.photos/seed/team-portrait/800/800`.
   - **Si le contexte est très spécifique** (hero d'un restaurant gastronomique français, portrait d'un avocat d'affaires, etc.) et qu'un vrai visuel Unsplash donnerait plus d'impact : utiliser WebSearch pour trouver un photo-id Unsplash réel, puis construire l'URL `https://images.unsplash.com/photo-<real-id>?w=1600&q=80`. **Ne jamais inventer d'ID Unsplash** - ils 404.
   Toujours wrapper dans le composant `<Image>` de `next/image` avec un `alt` descriptif.

6. **Be generous with features.** If the description says "a restaurant app", build: a landing page with hero + menu sections, a reservation form that saves to DB, an admin dashboard to manage reservations, and a contact section. Go beyond the minimum.

   **⚠️ Admin dashboard - pattern obligatoire pour éviter la boucle de redirection** : si tu génères un admin avec une page de connexion custom (`/admin/signin`), N'AJOUTE JAMAIS de gate (`if (!isAdmin) redirect("/admin/signin")`) dans `app/admin/layout.tsx`. Ce layout englobe AUSSI `/admin/signin/page.tsx` → boucle infinie. Pattern correct :
   ```
   app/admin/
     signin/page.tsx          ← hors gate
     (protected)/
       layout.tsx             ← gate ICI uniquement
       page.tsx               ← /admin
       <autres pages>
   ```
   Le `(protected)` est un route group (parenthèses, n'apparaît pas dans l'URL). Alternative plus simple si tu veux éviter le route group : pas de layout-gate, gate page-par-page avec `if (!await isAdmin()) redirect("/admin/signin")` au début de chaque `page.tsx` protégée.

### Pour les deux cas :

- **After each major section**, commit the progress:
  ```bash
  git add .
  git commit -m "feat: implement [section name]"
  ```
- **Do NOT push to Vercel after each section.** Wait until the full implementation is complete (Étape 8 will handle the final push).
- The spec/description takes priority over defaults. If it says "dark theme with purple accents", follow that, not the T3 defaults.
- Read `src/app/globals.css` (ou `src/styles/globals.css` selon ce que T3 a scaffolded) before creating any component to stay consistent with the palette and design tokens already defined.
- Always use shadcn/ui components from `~/components/ui/` before creating custom ones.
- ⚠️ **PRÉSERVER IMPÉRATIVEMENT le setup de la police Geist de T3.** Ne JAMAIS retirer/modifier dans `src/app/layout.tsx` l'import `Geist` de `next/font/google`, l'instance `const geist = Geist({...})`, ni la className `geist.variable` sur `<html>`. Ne JAMAIS supprimer la rule `--font-sans: var(--font-geist-sans)` (ou équivalent `font-family: var(--font-geist-sans)`) dans le CSS global. Si tu réécris `layout.tsx` ou le CSS pour changer le design, recopie ces blocs intacts. **Sinon l'app tombe sur Times New Roman par défaut du browser - inacceptable.** Si tu veux vraiment changer la police, remplace Geist explicitement par une autre Google Font via `next/font` en gardant la même structure (import → instance → variable sur html → rule CSS).

---

## Étape 7 - Finalisation : CLAUDE.md, pages légales

Le script de l'Étape 2 a déjà créé un `CLAUDE.md` core et une page 404 polish. Les addons de l'Étape 5 ont déjà ajouté leurs sections dans `CLAUDE.md` via `_update-claude-md`. Cette étape complète les éléments restants : la mention du cahier des charges si fourni, la convention de communication non-technique (spécifique à hypervibe), le favicon, et les pages légales.

### 7a - Compléter `CLAUDE.md`

**Si un cahier des charges a été fourni (option A ou B à l'Étape 4)**, ajouter cette ligne juste après le titre + description du projet, avant la section `## Stack` :

```
**Cahier des charges** : `<filename>.md` - lire ce fichier pour le contexte complet du projet.
```

Utiliser un Edit direct (le helper `_update-claude-md` ne gère pas l'insertion à un endroit précis hors-section).

**Communication non-technique (spécifique hypervibe)** : invoke `_update-claude-md` with section `conventions` + ce single line :

> `- Communication : l'utilisateur de cette app est NON-TECHNIQUE. Dans tous tes récaps (ce qui a été fait, ce qui reste, problèmes rencontrés, étapes manuelles), explique en langage clair et compréhensible, **avec le terme technique correspondant entre parenthèses quand c'est possible** - l'utilisateur apprend le vocabulaire au passage. Au lieu de "j'ai patché le middleware", dire "j'ai modifié la partie du site qui décide qui voit quoi (le \"middleware\")". Au lieu de "j'ai ajouté un index sur la table users", dire "j'ai accéléré la recherche d'utilisateurs (ajout d'un \"index\" en base de données)". Garde le jargon nu uniquement dans le code et les commentaires de code.`

(Le helper est idempotent - re-runs ne dupliqueront pas.)

### 7b - Pages légales

Tout site publié en France a besoin au minimum de **Mentions Légales** et **Politique de Confidentialité**. On les crée systématiquement.

#### 7b.1 - Récolter les infos auprès de l'utilisateur

Avant de générer les pages, demander les infos suivantes à l'utilisateur (si pas déjà connues) :

**Pour les Mentions Légales :**
- Raison sociale (nom de la société ou nom personnel si auto-entrepreneur)
- Forme juridique (SASU, SAS, SARL, auto-entrepreneur, etc.)
- Numéro SIRET
- Adresse du siège social
- Numéro de TVA intracommunautaire (si assujetti)
- Nom du responsable de publication
- Email de contact
- Numéro de téléphone (optionnel mais recommandé)

**Pour la Politique de Confidentialité :**
- Quelles données personnelles sont collectées (email, nom, adresse, paiement, etc.) - Claude Code peut déduire ceci de la config du projet (auth = email/nom, Stripe = données de paiement, analytics = données de navigation)
- Utilisation de cookies (si analytics configurés)
- Durée de conservation des données
- Si un DPO (délégué à la protection des données) est désigné - pour une petite structure, généralement non

**L'hébergeur est toujours Vercel Inc.** - Claude Code connaît les infos :
- Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, USA
- https://vercel.com

#### 7b.2 - Générer la page Mentions Légales

Créer `src/app/mentions-legales/page.tsx` (ou `src/app/[locale]/mentions-legales/page.tsx` si i18n).

La page doit inclure :
- Identité de l'éditeur (raison sociale, forme juridique, SIRET, TVA, adresse, contact)
- Nom du responsable de publication
- Informations sur l'hébergeur (Vercel Inc.)
- Conditions d'utilisation du site
- Propriété intellectuelle

Style : clean, readable, Tailwind prose. Inclure un lien retour à l'accueil.

#### 7b.3 - Générer la page Politique de Confidentialité

Créer `src/app/confidentialite/page.tsx` (ou `src/app/[locale]/confidentialite/page.tsx` si i18n).

La page doit inclure :
- Identité du responsable de traitement (mêmes infos que mentions légales)
- Types de données collectées et finalités
- Base légale du traitement (consentement, exécution du contrat, intérêt légitime)
- Durée de conservation des données
- Droits des utilisateurs (accès, rectification, suppression, portabilité, opposition) - conformément au RGPD
- Comment exercer ses droits (email de contact)
- Utilisation de cookies et trackers (adapter selon les analytics configurés : Google Analytics = cookies avec consentement RGPD)
- Transferts de données hors UE (mentionner Vercel hébergé aux USA, Stripe si configuré, Resend si configuré)
- Mise à jour de la politique (date de dernière modification)

Style : same as mentions légales - clean, readable, Tailwind prose.

#### 7b.4 - Liens dans le footer

Ajouter les liens vers "Mentions légales" et "Politique de confidentialité" dans le footer ou layout du site. Si pas de footer encore, en créer un minimal.

Si i18n est configuré, ajouter les noms de pages aux fichiers de messages.

### 7c - Favicon

Le starter T3 livre un `favicon.ico` Next.js générique (le logo Next). On le remplace par un favicon propre au projet, **sans poser de question** (autonomie) : on le dérive du nom et de la palette du projet.

**Approche** : un `src/app/icon.svg`. Next.js App Router détecte automatiquement un fichier `icon.svg` (ou `icon.png`, `favicon.ico`…) placé à la racine de `src/app/` et génère tout seul les balises `<link rel="icon">`, sans aucun code à écrire dans le layout ni dans `metadata`. Le SVG est net à toutes les tailles et ne pèse rien.

**Étapes :**

1. **Choisir les initiales.** 1 lettre par défaut (première lettre du nom du projet, en majuscule), ou 2 lettres si le nom est composé de plusieurs mots (ex : "Mon Super Projet" → "MS", "hypervibe" → "H"). Garder ça court et lisible à 16×16 px.

2. **Choisir les couleurs du dégradé.** Lire `src/app/globals.css` et récupérer la couleur primaire / d'accent du projet (typiquement une CSS var `--primary`, `--accent`, ou la couleur de marque définie au bootstrap). Construire un dégradé à partir de cette couleur (de la couleur primaire vers une variante légèrement plus foncée/saturée, ou vers une 2e couleur d'accent si la palette en a une). Si aucune couleur exploitable n'est trouvée, utiliser un dégradé neutre élégant (ex : `#1A1410` → `#4B4036`). Choisir une couleur de texte (blanc `#FFFFFF` ou crème) qui contraste suffisamment avec le fond.

3. **Écrire `src/app/icon.svg`** sur ce gabarit (remplacer les `<…>`) :

   ```svg
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
     <defs>
       <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
         <stop offset="0" stop-color="<COLOR1>"/>
         <stop offset="1" stop-color="<COLOR2>"/>
       </linearGradient>
     </defs>
     <rect width="32" height="32" rx="7" fill="url(#bg)"/>
     <text x="16" y="22" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="<18 si 1 lettre, 13 si 2 lettres>" font-weight="700" fill="<TEXT_COLOR>"><INITIALES></text>
   </svg>
   ```

4. **Supprimer le favicon T3 par défaut** s'il existe, pour éviter qu'il ait priorité sur `icon.svg` :

   ```bash
   rm -f "<webDir>/src/app/favicon.ico"
   ```

   (`<webDir>` = racine de l'app détectée à l'Étape 2 ; en monorepo c'est `apps/web`.)

Ne **pas** lancer le dev server ni le preview pour vérifier le rendu (cf. règles importantes en fin de skill). Le favicon sera commité et déployé avec le reste à l'Étape 8b.

---

## Étape 8 - Audit final, commit, summary

### 8a - Audit dependencies

Run a security audit silently via `pnpm audit`. The preflight (Étape 2) guarantees pnpm 11+, on which `pnpm audit` reaches the current `advisories/bulk` endpoint (only pnpm 10 and older hit the deprecated `/audits/quick` endpoint that 410s). `--prod` restricts the audit to production dependencies. We no longer use the old `npm install --package-lock-only` dance: npm 11 crashes (`Cannot read properties of null (reading 'matches')`) when it tries to build a lockfile for a pnpm-managed project that has a `pnpm.onlyBuiltDependencies` field in package.json.

```bash
pnpm audit --prod --json 2>&1
```

Analyze the JSON output (npm-audit-compatible shape: `advisories` / `metadata.vulnerabilities`). For each vulnerability found, determine if it affects a production dependency (`--prod` already excludes devDependencies).

> ℹ️ If `pnpm audit` itself errors (e.g. an older pnpm slipped through and hit the 410 endpoint, or offline), don't block the bootstrap - note it and move on. The deploy in 8b is the real gate.

- **Production vulnerability, critical or high**: parse the JSON output to identify the offending packages + their `fixAvailable.version`, then run `pnpm update <package>@<safe-version>` for each. Do not ask the user - just fix it.
- **Moderate or low severity**: ignore silently.
- **If nothing needs fixing**: move on without saying anything.

Only mention the audit to the user if a production vulnerability was found AND could not be fixed automatically.

### 8b - Commit, push, et **vérification du déploiement final**

```bash
git add .
git commit -m "feat: build application + legal pages"
git push
```

L'auto-deploy GitHub→Vercel a déjà été vérifié à l'Étape 2 (ou réparé à l'Étape 3). Le push déclenche un build Vercel - il faut maintenant **attendre la fin du build et vérifier qu'il a réussi**, sinon un crash silencieux (TS error, prerender error, missing env var, etc.) passe sous le radar et l'user découvre le site cassé en prod.

Lance ce bloc une seule fois. Il poll l'API GitHub jusqu'à voir un état terminal (success / failure / error), 6 min max :

```bash
SHA=$(git rev-parse HEAD)
REPO=$(git remote get-url origin | sed 's|.*github.com[:/]||;s|\.git$||')

# 1) Attendre que Vercel enregistre le deployment pour ce SHA (webhook ~5-30s)
DEPLOY_ID=""
for i in $(seq 1 18); do
  DEPLOY_ID=$(gh api "repos/$REPO/deployments?sha=$SHA&per_page=1" --jq '.[0].id // empty' 2>/dev/null)
  [ -n "$DEPLOY_ID" ] && break
  sleep 5
done

if [ -z "$DEPLOY_ID" ]; then
  echo "RESULT=NO_DEPLOY_REGISTERED - Vercel n'a pas enregistré de deploy pour $SHA en ~90s. L'intégration GH↔Vercel est peut-être cassée."
else
  # 2) Poll le status jusqu'à terminal (jusqu'à ~6 min total - un build Next.js gros peut prendre 3-4 min)
  STATE=""
  LOG_URL=""
  for i in $(seq 1 72); do
    LINE=$(gh api "repos/$REPO/deployments/$DEPLOY_ID/statuses?per_page=1" --jq '.[0] | "\(.state)|\(.log_url // "")"' 2>/dev/null)
    STATE="${LINE%%|*}"
    LOG_URL="${LINE#*|}"
    case "$STATE" in
      success)            echo "RESULT=SUCCESS"; echo "LOG_URL=$LOG_URL"; break ;;
      failure|error)      echo "RESULT=$STATE"; echo "LOG_URL=$LOG_URL"; break ;;
      pending|in_progress|queued|"") sleep 5 ;;
      *)                  echo "RESULT=UNKNOWN_STATE:$STATE"; echo "LOG_URL=$LOG_URL"; break ;;
    esac
  done
  [ -z "$STATE" ] && echo "RESULT=TIMEOUT - build encore en cours après 6 min, vérifier manuellement"
fi
```

Décide selon `RESULT=` :

- **`SUCCESS`** → ✅ Continue sereinement à 8c.
- **`failure` ou `error`** → ❌ **Ne passe PAS à 8c**. Le déploiement prod est cassé. Procédure :
  1. Lis l'URL `LOG_URL` qui pointe vers la page Vercel du build - récupère le log avec :
     ```bash
     gh api "repos/$REPO/deployments/$DEPLOY_ID/statuses?per_page=1" --jq '.[0].target_url'
     ```
     Puis utilise `vercel inspect --logs <target_url>` pour lire les logs du build complet (ou `curl` le `LOG_URL` direct).
  2. Identifie l'erreur exacte (TS error, prerender error sur une page client, env var manquante, etc.).
  3. Fix la cause dans le code (par exemple : wrap `useSearchParams` dans un `<Suspense>`, corriger un type, ajouter une env var manquante via `_push-env-vars`).
  4. `git add . && git commit -m "fix: <description>" && git push`
  5. **Re-lance le bloc de vérification ci-dessus** sur le nouveau SHA. Boucle jusqu'à `SUCCESS` (max 3 itérations - au-delà demande à l'user comment procéder).
- **`NO_DEPLOY_REGISTERED`** → l'intégration GH→Vercel ne répond pas. Mentionne dans Part 2 que l'user doit aller sur https://vercel.com/integrations/github pour la réactiver, et fais un `vercel --prod` manuel pour ce projet en fallback.
- **`TIMEOUT`** → le build a dépassé 6 min. Probablement un projet lourd. Demande à l'user de vérifier manuellement sur le dashboard Vercel et de te dire si c'est ok.

⚠️ **Cette étape de vérification est NON NEGOCIABLE**. Un déploiement échoué qui n'est pas remonté à l'user est pire qu'une erreur visible : le site est cassé en prod sans que personne le sache. Si tu n'as pas vu `RESULT=SUCCESS`, le bootstrap n'est pas terminé.

### 8c - Annonce finale obligatoire

Affiche ce message exact à l'utilisateur (message de clôture du bootstrap - c'est ce qui lui confirme que tout est allé jusqu'au bout) :

> 🎉 **BOOTSTRAP TERMINÉ**
>
> Ton projet est scaffoldé, déployé, et l'application est construite. Voici le récap ci-dessous.

Puis présente un **two-part summary** à l'utilisateur :

#### Part 1 - Ce qui a été fait

List everything that was configured during bootstrap, grouped by category. Only include what actually applies:

> **Projet - Récapitulatif**
>
> **Infrastructure :**
> - Repo GitHub (privé) : `https://github.com/<user>/<project-name>`
> - Déploiement Vercel : `<deployment-url>`
> - Base de données Neon : provisionnée et connectée
> (etc.)
>
> **Application :**
> - T3 Stack scaffoldé (Next.js + tRPC + Drizzle + Tailwind + shadcn)
> - Page d'accueil + (autres pages construites)
> - Pages légales : mentions-legales, confidentialite
> - Page 404 polish
> - (list each module that was configured)
>
> **Fichiers générés :**
> - `CLAUDE.md` - contexte projet pour Claude Code (les futures sessions le liront automatiquement)
> - `.env` - variables locales (dev)

#### Part 2 - Actions que SEUL l'utilisateur peut faire

⚠️ **Règle stricte** : ne mets ici QUE des actions que tu ne peux pas faire toi-même (CLI/API non disponibles, validation OAuth dans un navigateur, création de compte tiers, sauvegarde d'un secret dans un gestionnaire de mots de passe, décision business). Si une action peut être faite via une CLI ou une API que tu maîtrises (`vercel`, `gh`, `git push`, `_push-env-vars`, `stripe`, `wrangler`, etc.), elle doit déjà avoir été faite - et apparaître dans Part 1, pas ici.

Pour les actions qui restent (genuinely manuelles), donne des instructions **step-by-step**. Numérote en ordre de priorité. N'inclus que ce qui s'applique.

**If Stripe was configured:**

> **2. Comprendre Stripe : local vs production, test vs live**
>
> Stripe a deux axes indépendants :
> - **Test mode vs Live mode** - déterminé par les clés API (`sk_test_...` = test, `sk_live_...` = live). En test, aucun vrai argent ne circule, tu utilises la carte `4242 4242 4242 4242`.
> - **Local vs Production** - où tourne ton code. En local tu utilises `stripe listen` pour recevoir les webhooks. En production c'est un vrai webhook HTTPS configuré chez Stripe.
>
> **Ce qui est déjà fait :**
> - Le code Stripe est en place (client, webhook endpoint, exemple Checkout)
> - Les clés test sont dans `.env` et sur Vercel
> - `stripe listen` est prêt pour le dev local
>
> **Ce que tu dois faire :**
>
> *a) Pour développer en local :*
> - Lancer `stripe listen --forward-to localhost:3000/api/webhooks/stripe` dans un terminal séparé avant de tester les paiements
> - Le `STRIPE_WEBHOOK_SECRET` dans `.env` correspond déjà à cette commande
>
> *b) Pour activer les paiements en production (après que le site soit déployé) :*
> - Demander à Claude Code : **"configure le webhook Stripe pour la prod sur https://<domain>"**
> - Claude Code créera le webhook via la CLI Stripe et poussera le secret sur Vercel automatiquement
>
> *c) Pour passer en live (vrai argent) - quand tu es prêt :*
> - Aller sur https://dashboard.stripe.com/apikeys
> - Désactiver le mode test (toggle en haut du dashboard)
> - Copier les clés live (`sk_live_...`, `pk_live_...`)
> - Les pousser sur Vercel en remplacement des clés test (demander à Claude Code)
> - Recréer le webhook prod avec les clés live (demander à Claude Code)

**If R2 was configured:**

> **3. Créer les clés API R2**
> 1. Aller sur https://dash.cloudflare.com/ → R2 → Manage R2 API Tokens
> 2. Create API Token → permissions : Object Read & Write
> 3. Copier Access Key ID et Secret Access Key
> 4. Les ajouter dans `.env` (`R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`)
> 5. Les pousser sur Vercel : demander à Claude Code

**If Credentials auth was configured:**

> **4. Sauvegarder le mot de passe admin prod**
> Le mot de passe admin pour la production est : `<generated password>`
> Il n'est stocké nulle part dans le code - seulement le hash. Note-le dans un endroit sécurisé (gestionnaire de mots de passe).

**If Resend was configured:**

> **5. Vérifier le sender Resend**
> Si tu utilises `onboarding@resend.dev`, les emails ne peuvent être envoyés qu'à l'adresse du propriétaire du compte. Pour envoyer à n'importe qui, ajoute et vérifie un domaine personnalisé dans le dashboard Resend (Domains → Add Domain).

**If GH↔Vercel auto-deploy was not fixed at Étape 3:**

> **6. Activer l'auto-deploy GitHub→Vercel**
> Tes futurs `git push` ne déploieront pas automatiquement. Va sur https://vercel.com/integrations/github, autorise Vercel à accéder à tes repositories, puis confirme. Une fois fait, tout `git push` déclenchera un deploy.

**Always include as the last item:**

> **Dernière étape - Voir le résultat**
> Tu veux que je lance **l'aperçu** pour voir ton projet ?
> *(Ça démarre un serveur local sur `http://localhost:3000` pour visualiser sur ton ordi. Tu peux toujours le lancer plus tard en me disant "lance l'aperçu".)*

⚠️ **NE PAS lancer le preview avant la réponse explicite de l'utilisateur.** Affiche la question, **arrête-toi**, attends sa réponse.

- Si l'user répond **"oui"** (ou "go", "ok", "vas-y", "lance", "envoie"…) → invoke le tool **`preview_start`** (Claude Preview MCP) sur le project root pour lancer le dev server Next.js. **Do NOT** également démarrer `pnpm db:studio` (outil de debug avancé, hors scope de l'aperçu). Lance **uniquement** le dev server du site/app.
- Si l'user répond **"non"** (ou ignore la question / passe à autre chose) → laisse le bootstrap se terminer là, sans rien lancer. L'user pourra demander l'aperçu plus tard avec "lance l'aperçu" / "preview".
- Toute ambiguïté (réponse vague, message qui ne mentionne pas le preview) → considère = non. **Pas de lancement par défaut.**

Cette règle est non négociable : un preview lancé sans accord de l'user vole le focus de l'écran et peut occuper un port. La validation doit être **explicite et active**.

Adapt the content and numbering based on which options were actually selected. Do not include sections for services that were not configured. Use the actual domain and URLs from the project.

---

## Important rules

- **Tu fais, tu ne fais pas faire.** Tout ce qui peut être exécuté via une CLI ou une API (vercel, gh, git, pnpm, stripe, wrangler, neonctl, `_push-env-vars`, etc.) doit être exécuté par toi, sans demander à l'utilisateur. Voir le "Principe d'autonomie" en haut du fichier. Cette règle override toutes les autres en cas de conflit.
- **Always use pnpm.** Never use npm or yarn. Use `pnpm add` to install packages, `pnpm dev` / `pnpm build` to run scripts, and `pnpm dlx` instead of `npx` when possible (sauf pour `shadcn` qui exige `npx`).
- **Env vars always go through `_push-env-vars`** (never `vercel env add` inline). The helper handles the `.env` local update + Vercel push + idempotency + the `printf` vs `echo` pitfall in a single call.
- **Never commit secrets.** Always use `.env` + `.gitignore`.
- **Stop and ask** if any CLI command fails. Do not retry blindly.
- **Explain each step** briefly as you go, so the user knows what's happening.
- **If a service requires manual action** (e.g., creating OAuth credentials in Google Console, generating R2 API tokens, autorisation OAuth dans un navigateur), clearly tell the user what to do and wait for confirmation before continuing.
- **N'INVOQUE JAMAIS `preview_start` PENDANT le bootstrap pour tester l'app**. Le preview Next.js (dev server) ne doit être lancé QU'À LA TOUTE FIN, et UNIQUEMENT après que l'user a explicitement répondu "oui" à la question "Tu veux que je lance l'aperçu ?" de l'Étape 8. Pas de "je vérifie vite que ça compile en lançant le preview" entre 2 étapes, pas de "je teste si la page rend bien" en cours de bootstrap. Pour valider que le code marche techniquement, utilise `pnpm tsc --noEmit` (typecheck) ou `pnpm lint` - **jamais** `pnpm dev` ni `preview_start`. Lancer le preview en cours de bootstrap vole le focus de l'écran, occupe un port, et brise le rythme de communication avec l'user (qui ne s'attend pas à voir son navigateur s'ouvrir tout seul au milieu de la conversation).
