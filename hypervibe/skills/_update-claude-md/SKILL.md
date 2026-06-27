<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _update-claude-md
description: Internal helper to add or update entries in the project CLAUDE.md file idempotently. Accepts a target section (Stack, Key Commands, Conventions, Environment Variables, or a custom heading) and one or more lines to add. Detects and skips duplicates so re-running a skill doesn't add the same line twice. Creates missing sections when needed. Triggered by every add-* skill. Not meant to be invoked directly by users.
user-invocable: false
allowed-tools: Read Edit Write Bash
---

# Update CLAUDE.md - Internal helper

You add or update entries in the project `CLAUDE.md` file idempotently. Tu travailles silencieusement.

---

## Target sections

The CLAUDE.md file follows a conventional structure created by `/bootstrap`. Recognized sections:

| Section | Purpose | Example line |
|---|---|---|
| `stack` | Technologies used | `- **Database**: Neon PostgreSQL` |
| `commands` | CLI commands | `- \`pnpm db:push\` - Push schema to Neon` |
| `conventions` | Coding rules / patterns | `- DB: import from \`@<project-name>/db\`, jamais de chemin relatif cross-app.` |
| `env-vars` | Environment variables list | `- \`DATABASE_URL\` - Neon connection string` |
| `custom` | A free-form section with its own heading | `## Changer le mot de passe admin en production` |

---

## Inputs expected from the caller

The caller passes something like:

> Add to CLAUDE.md:
> - section: `stack`, line: `- **Database**: Neon PostgreSQL`
> - section: `commands`, lines: [`\`pnpm db:push\` - Push schema`, `\`pnpm db:studio\` - Open Drizzle Studio`]
> - section: `conventions`, line: `- DB: import from \`@project/db\`, jamais de chemin relatif cross-app.`

Or for a custom section:

> Add to CLAUDE.md a custom section:
> - heading: `## Configurer le webhook Stripe en production`
> - body: (multi-line text)

---

## Step 1 - Read CLAUDE.md

```bash
test -f CLAUDE.md && echo "exists" || echo "missing"
```

### If missing

Create a minimal CLAUDE.md template:

```markdown
# <project-name>

<one-line description>

## Stack

## Key Commands

## Conventions

## Environment Variables
```

Read the project name from `package.json`:
```bash
node -e "process.stdout.write(require('./package.json').name)"
```

Write the initial file, then continue to Step 2.

### If present

Read the full file content and identify existing sections.

## Step 2 - Locate the target section

For each standard section, use these heading patterns (case-insensitive):

| Section | Recognized headings |
|---|---|
| `stack` | `## Stack`, `## Tech Stack`, `## Technologies` |
| `commands` | `## Key Commands`, `## Commands`, `## Scripts` |
| `conventions` | `## Conventions`, `## Rules`, `## Guidelines` |
| `env-vars` | `## Environment Variables`, `## Env Vars`, `## Environment` |

If the target section exists → use it as the anchor for insertion.

If the target section does not exist → create it. Insert the new section **after the last existing standard section** (so Stack comes before Commands, etc., following the order `stack` → `commands` → `conventions` → `env-vars` → custom sections). If no standard section exists, append at the end.

## Step 3 - Check for duplicates (idempotency)

For each line the caller wants to add:

1. Normalize both the existing lines and the new line (trim whitespace, lowercase comparison).
2. If an **exact** match already exists in the target section → **skip** this line silently.
3. If a **partial** match exists (e.g., same key `- **Database**: ...` but different value), **replace** the existing line instead of adding a new one. This handles the case where the user swapped their DB from Postgres to SQLite.

For custom sections, check if a section with the exact same `## heading` already exists:
- If yes → **replace** the existing section's body with the new body.
- If no → append a new section at the end of the file.

## Step 4 - Apply the edit

Use the `Edit` tool with enough surrounding context to disambiguate (not just the line to change - include 1-2 lines before and after for uniqueness).

For new sections, use `Write` to append the section at the right location.

**Always preserve** the file's existing structure: don't reorder existing sections, don't reformat existing lines, don't remove unrelated content.

## Step 5 - Verify

Read the file back and confirm:
- The new line(s) are present
- No duplicate exists
- The file structure is intact (all pre-existing sections still present)

## Step 6 - Report

Report back to the caller:

> ✅ CLAUDE.md updated:
> - stack: +1 line (Database: Neon PostgreSQL)
> - commands: +2 lines
> - conventions: +1 line, 0 replaced

Or, if nothing changed (all lines already present):
> ℹ️ CLAUDE.md already up to date - no changes needed.

---

## Edge cases (gérés par les Steps ci-dessus, ici en aide-mémoire)

- **Multiple lines for the same key** : si `- **Database**: ...` apparaît **deux fois** dans Stack (bug d'un ancien plugin), dédupliquer silencieusement dans la foulée du travail.
- **Custom section avec même heading** : remplacer le body, ne pas créer un second `## heading` identique.
