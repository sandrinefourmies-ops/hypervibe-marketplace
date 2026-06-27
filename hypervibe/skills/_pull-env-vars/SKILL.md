<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _pull-env-vars
description: Internal helper to pull environment variables from Vercel for a given target (production, preview, development) and return them as JSON or merge them into the local .env.local. Delegates to the bundled scripts/pull-env-vars.mjs. Used by skills that need to read current Vercel state - rotate-secret (verify before rotation), debug flows ("why is this var weird in prod"), disaster recovery (restore .env.local from Vercel). Not meant to be invoked directly by users.
user-invocable: false
allowed-tools: Bash
---

# Pull Env Vars - Internal helper

Pull env vars FROM Vercel for inspection or restoration. Delegates to a bundled Node script - never reimplement the pull logic inline.

## Invocation

From the **project root** (where `.vercel/project.json` lives), call :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/pull-env-vars.mjs" --target=<env> [--keys=KEY1,KEY2] [--write-to-local] [--json]
```

### Flags

- `--target=production|preview|development` - **required**. Which Vercel environment to read from.
- `--keys=KEY1,KEY2,...` - optional. Filter the output to only these keys. If omitted, returns all env vars from that environment.
- `--write-to-local` - optional. Merge the pulled values into `.env.local` (preserves existing keys not in the pull, adds new ones, updates values for keys present in both).
- `--json` - optional. Output machine-readable JSON `{KEY: value, ...}`. Default is human-readable text suitable for relay to the user (without showing the values for sensitive keys, only key names + presence).

### Output modes

**Default (text, safe to relay) :**
```
3 variables récupérées depuis production :
  - STRIPE_SECRET_KEY (✅ présente)
  - DATABASE_URL (✅ présente)
  - BREVO_API_KEY (✅ présente)
```

**With `--json` (full values, NOT to relay verbatim to chat) :**
```json
{"STRIPE_SECRET_KEY":"sk_live_xxx","DATABASE_URL":"postgresql://..."}
```

⚠️ **Si tu utilises `--json`, capture la sortie en variable shell, traite-la, NE LA RELAYE JAMAIS en clair au user.** L'output JSON est destiné à un usage programmatique côté script (par exemple : comparer une valeur avant/après rotation, restaurer un `.env.local` perdu).

## Rules

- **Always** use this helper (never `vercel env pull` inline) so the merge logic and quoting are uniform.
- Requires `vercel` CLI installed and authenticated. The script abort-clean si Vercel n'est pas linké au projet (pas de `.vercel/project.json`).
- Le merge `--write-to-local` ne **supprime jamais** de clés présentes dans `.env.local` mais absentes du pull. Les disparitions se gèrent à la main si besoin.
- Si le script échoue, relaie le message d'erreur - n'essaie pas de réimplémenter.

## Sécurité

Les valeurs pullées sont écrites uniquement :
- Dans un fichier temporaire (`os.tmpdir()`, supprimé à la fin) pendant le traitement
- Dans `.env.local` si `--write-to-local` (ce fichier est `.gitignore` par défaut)
- Sur stdout en JSON si `--json` (à manipuler avec précaution)

Jamais affichées en clair sur stderr ni dans les logs.
