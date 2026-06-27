<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: add-collab
description: Manage GitHub collaborators on a project that uses the GitHub Actions deploy setup. Lists current collaborators, lets the user add or remove them, and explains how to do it manually. On first use (when the GitHub Actions deploy is not yet configured), it triggers the internal _setup-github-deploy helper to put the deploy infrastructure in place. The goal is to let any GitHub collaborator deploy without paying for a Vercel seat.
---

# Add Collab - Manage GitHub collaborators

You manage the GitHub collaborators of the current project. Tu parles en français à l'utilisateur.

This skill assumes the project is hosted on GitHub and deployed via Vercel. The first time it runs on a new project, it sets up GitHub Actions as the deploy mechanism (via the `_setup-github-deploy` helper). On subsequent runs, it skips straight to collaborator management.

---

## Communication de progression

Au démarrage, affiche une checklist en langage naturel. Pendant l'exécution, annonce avec `↳ …` puis marque `✅`. **Jamais** "Step N" / "Étape N" interne dans tes messages utilisateur. **Jamais** les noms de skills internes préfixées `_` - décris en langage simple.

---


## Step 1 - Detect whether GitHub Actions deploy is already configured

Run two checks in parallel:

```bash
# Check 1 - workflow file exists locally
test -f .github/workflows/deploy.yml && echo "workflow:yes" || echo "workflow:no"

# Check 2 - the 3 Vercel secrets exist on GitHub
gh secret list 2>/dev/null | awk '{print $1}'
```

The setup is **complete** only if **all 4 conditions** are true:
- `.github/workflows/deploy.yml` exists locally
- Secret `VERCEL_ORG_ID` is listed
- Secret `VERCEL_PROJECT_ID` is listed
- Secret `VERCEL_TOKEN` is listed

If **any** of these is missing, the setup is incomplete → invoke the **`_setup-github-deploy`** internal skill, wait for it to complete, then continue to Step 2.

If everything is in place, tell the user:
> ✅ Le déploiement collaboratif est déjà configuré sur ce projet. Je passe directement à la gestion des collaborateurs.

Then continue to Step 2.

---

## Step 2 - List current collaborators

Get the repo identifier:
```bash
gh repo view --json nameWithOwner -q .nameWithOwner
```

List all collaborators:
```bash
gh api repos/{owner}/{repo}/collaborators -q '.[] | {login, role: .role_name, permission: (if .permissions.admin then "admin" elif .permissions.push then "push" elif .permissions.triage then "triage" else "read" end)}'
```

Replace `{owner}/{repo}` with the value returned above.

Display the list to the user, in French. Format example:
> ## 👥 Collaborateurs actuels du repo `{owner}/{repo}`
>
> 1. **vous** - admin (propriétaire)
> 2. **alice** - push (peut commit, push, ouvrir des PR)
> 3. **bob** - triage (peut voir et triager les issues, pas commit)
>
> _Total : 3 collaborateurs_

If there's only the owner (you), tell the user:
> ## 👥 Collaborateurs actuels
>
> Tu es le seul collaborateur du repo `{owner}/{repo}` pour le moment.

---

## Step 3 - Ask what the user wants to do

Tell the user, in French:
> Que veux-tu faire ?
>
> - **Ajouter un collaborateur** - donne-moi son **username GitHub** (ex: `alice`).
> - **Retirer un collaborateur** - donne-moi son **username** ou son numéro dans la liste ci-dessus.
> - Tu peux faire les deux en une seule phrase, par exemple : *"Ajoute charlie et retire bob"*.
> - Ou répondre **rien** / **passe** pour sortir sans rien changer.
>
> 💡 Tu peux aussi tout faire manuellement depuis l'interface GitHub à tout moment :
> - **Ajouter** → GitHub → ton repo → **Settings** → **Collaborators and teams** → **Add people** → tape l'username → choisis le rôle.
> - **Retirer** → GitHub → ton repo → **Settings** → **Collaborators and teams** → trouve la personne → clique sur **Remove**.

Wait for the user's response.

---

## Step 4 - Process the user's request

Parse the user's natural-language response. Identify each requested action (additions and removals can be combined in one message).

### For each ADD action

```bash
gh api repos/{owner}/{repo}/collaborators/{username} -X PUT -f permission=push
```

`permission=push` is the recommended default - the collaborator can commit, push, open PRs, and trigger the deploy workflow, but **cannot** change repo settings or delete branches.

If the user explicitly asks for another role, accept these values:
- `pull` - read-only (can clone, can't push)
- `triage` - can manage issues/PRs without write access
- `push` - default (can commit and push)
- `maintain` - push + can manage some repo settings (but not destructive)
- `admin` - full control, including deleting the repo (use with caution)

After each successful add, confirm in French:
> ✅ Invitation envoyée à **{username}** (rôle : `push`). Il/elle recevra un email GitHub à accepter avant d'avoir accès au repo.

If the API call fails (user not found, already a collab, etc.), report the error and continue with the other actions.

### For each REMOVE action

If the user gave a number from the list, resolve it to a username first.

```bash
gh api repos/{owner}/{repo}/collaborators/{username} -X DELETE
```

This is silent on success (HTTP 204). Verify with:
```bash
gh api repos/{owner}/{repo}/collaborators -q '.[].login' | grep -x "{username}" || echo "removed"
```

After each successful remove, confirm in French:
> ✅ **{username}** a été retiré des collaborateurs.
>
> ⚠️ Important : il/elle ne pourra plus pusher ni déclencher de deploy. **Mais les déploiements qu'il/elle a déjà déclenchés restent en ligne** - rien n'est rollback automatiquement. Si tu veux retirer un déploiement spécifique, fais-le manuellement depuis ton dashboard Vercel.

If the user tries to remove themselves (the owner), refuse:
> ❌ Tu ne peux pas te retirer toi-même du repo dont tu es propriétaire. Si tu veux transférer la propriété, fais-le depuis GitHub → Settings → **Transfer ownership**.

---

## Step 5 - Loop or finish

After processing all the user's actions, ask:
> Veux-tu faire autre chose ? (ajouter / retirer / passer)

If yes → return to Step 2 (re-list to show the updated state).
If no → continue to Step 6.

---

## Step 6 - Final summary

Show the updated collaborator list one last time (re-run Step 2's `gh api` command), then:

> ## ✅ Terminé
>
> Voici comment gérer tes collaborateurs à l'avenir :
>
> - **Avec moi** : relance simplement `/add-collab` à tout moment.
> - **À la main sur GitHub** :
>   - **Ajouter** → Settings → Collaborators and teams → **Add people**
>   - **Retirer** → Settings → Collaborators and teams → trouve la personne → **Remove**
>
> Tous les collaborateurs ajoutés peuvent désormais déployer sans payer de seat Vercel : à chaque push sur une branche, GitHub Actions build une preview ; à chaque push sur `main`, GitHub Actions déploie en production.
