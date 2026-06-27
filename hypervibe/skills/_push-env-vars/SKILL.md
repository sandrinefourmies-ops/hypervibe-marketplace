<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _push-env-vars
description: Internal helper to push environment variables safely to the local .env AND to Vercel (production + preview + development). Delegates to the bundled scripts/push-env-vars.mjs. Triggered by any skill that needs to set env vars (add-db, add-auth, add-stripe, add-email, add-google-auth, add-github-auth, add-storage, add-analytics, add-cron…). Not meant to be invoked directly by users.
user-invocable: false
allowed-tools: Bash
---

# Push Env Vars - Internal helper

Push env vars to the local `.env` AND to Vercel (production + preview + development). Delegates to a bundled Node script - never reimplement the push logic inline.

## Invocation

From the **project root** (where `.vercel/project.json` lives), call :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/push-env-vars.mjs" "KEY1=value1" "KEY2=value2"
```

Pass each `KEY=VALUE` as a single shell-quoted argument. The script splits on the first `=` only, so values containing `=` are preserved.

## Rules

- **Always** use this helper (never `vercel env add` / `echo KEY=... >> .env` / `printf ... | vercel env ...` inline).
- The script handles `.env` dedup, `.gitignore` update, the 3 Vercel environments, special characters, and the CLI's preview git-branch quirk (REST API first, CLI fallback).
- If the script exits non-zero, relay the failure message to the caller - don't retry the push logic yourself.
