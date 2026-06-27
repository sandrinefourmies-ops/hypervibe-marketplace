<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _generate-secret
description: Internal helper to generate a cryptographically secure random secret (API key, JWT secret, webhook secret, CRON_SECRET, etc.). Delegates to the bundled scripts/generate-secret.mjs. Shell-safe by default. Not meant to be invoked directly by users.
user-invocable: false
allowed-tools: Bash
---

# Generate Secret - Internal helper

Generate a cryptographically secure random secret. Delegates to a bundled Node script - never reimplement inline.

## Invocation

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/generate-secret.mjs" [--format FORMAT] [--length N]
```

Output : the secret on stdout, no trailing newline. Capture it with `SECRET=$(node ...)` or pipe it into the next step.

## Formats

| Format | Char set | Size rule | Typical use |
|---|---|---|---|
| `hex` (default) | `[0-9a-f]` | length = **byte** count → `2*N` chars | Webhook secrets, CRON_SECRET. Default length 32 = 256-bit entropy. |
| `base64url` | `[A-Za-z0-9_-]` | length = **byte** count → ~1.33*N chars | NextAuth `AUTH_SECRET`, URL-safe tokens. |
| `alphanumeric` | `[A-Za-z0-9]` | length = **char** count (exactly N) | Human-typeable admin passwords. Use length 24. |

⚠️ **Never use raw `base64`** (contains `/`, `+`, `=` which break URLs and env vars). Always prefer `base64url`.

## Typical usage

- `CRON_SECRET` → `node ...generate-secret.mjs` (hex, 32 bytes = 64 hex chars)
- `AUTH_SECRET` (NextAuth) → `node ...generate-secret.mjs --format base64url`
- Random admin password → prefer `_hash-password --generate` which does both generation + hashing in one go

## Rules

- **Always** use this helper (never inline `require('crypto').randomBytes(...)`).
- Never log the secret or write it to a file. Pipe it straight to `_push-env-vars` or the next operation.
