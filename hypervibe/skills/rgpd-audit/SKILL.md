<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: rgpd-audit
description: Audit a Next.js project's RGPD compliance. Scans the code, env vars, and dependencies to detect every third-party data processor (subprocessor) actually used, compares it with the project's privacy policy registry (`src/lib/subprocessors.json`), and reports gaps. Offers to fix the registry, generate the privacy policy page if missing, and link it from the mentions légales. Use when bootstrap was done before the registry-driven privacy policy existed, when refactoring an existing site for RGPD compliance, or to verify nothing has drifted between the code and the legal documentation.
allowed-tools: Bash Read Edit Write Glob Grep
---

# /rgpd-audit - Audit RGPD du projet

Tu auditeras la conformité RGPD du projet : détection des sous-traitants tiers réellement utilisés, comparaison avec le registre, génération/synchronisation de la page de politique de confidentialité, et lien depuis les mentions légales.

Tout doit se faire en français côté utilisateur (français = langue par défaut des projets Hypervibe). Annonce chaque grand bloc clairement.

---

## Step 0 - Préflight

Vérifie que tu es à la racine d'un projet Next.js :

```bash
test -f package.json || test -f apps/web/package.json && echo OK || echo "Pas un projet Next.js"
```

Si la sortie n'est pas `OK`, dis à l'utilisateur que `/rgpd-audit` doit être lancé depuis la racine d'un projet et stoppe.

## Step 1 - Lancer l'audit

Exécute le script bundlé :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/rgpd-audit.mjs"
```

Le script renvoie un objet JSON avec :
- `webRoot` - racine du code (apps/web pour les monorepos, racine sinon)
- `registryPath` - chemin du registre `src/lib/subprocessors.json`
- `registryExists` - booléen
- `policyPagePath` - chemin de la page de politique si trouvée, sinon `null`
- `mentionsLegalesPath` - chemin de la page de mentions légales si trouvée
- `registryKeys` - clés présentes dans le registre
- `detectedKeys` - clés détectées dans le code
- `detected` - objet `{ key: true }` pour chaque sous-traitant détecté
- `evidence` - pour chaque clé détectée, la preuve (package, env var, ou pattern source)
- `missing` - clés détectées MAIS absentes du registre (à ajouter)
- `stale` - clés présentes dans le registre MAIS plus détectées (à supprimer ou justifier)

Capture la sortie. Tu vas raisonner dessus dans les Steps suivants.

## Step 2 - Présenter le rapport à l'utilisateur

Présente le diagnostic clairement, en français. Format :

> ## 🔍 Audit RGPD
>
> **Sous-traitants détectés dans le code (X) :**
> - `<key>` - <evidence>
> - …
>
> **État du registre `subprocessors.json` :**
> - ✅ Présent : <count> entrées
> - ❌ Absent (jamais initialisé)
>
> **Page de politique de confidentialité :**
> - ✅ Trouvée : `<path>`
> - ❌ Manquante
>
> **Diff registre ↔ code :**
> - ❌ Manquants au registre : `<missing keys>` (à ajouter)
> - ⚠️ Périmés au registre : `<stale keys>` (à retirer si vraiment plus utilisés)
> - ✅ Tout est aligné (si missing.length === 0 && stale.length === 0)

## Step 3 - Proposer les actions

Demande à l'utilisateur quelles actions exécuter, sous forme de menu :

> Veux-tu que :
> 1. **Synchronise le registre** (ajoute `missing`, retire `stale`)
> 2. **Génère / rafraîchit la page** de politique de confidentialité
> 3. **Mette à jour les mentions légales** pour pointer vers la politique de confidentialité
> 4. **Tout faire** (1 + 2 + 3)
> 5. **Sortir** sans rien changer

## Step 4 - Synchroniser le registre (si demandé)

Pour chaque clé dans `missing`, appelle le helper `_update-privacy-policy` :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/update-privacy-policy.mjs" --add <key>
```

Tu peux passer plusieurs `--add` en un seul appel.

Pour chaque clé dans `stale`, demande à l'utilisateur **avant** de retirer :
> Le sous-traitant `brevo` est dans le registre mais plus détecté dans le code. Le retirer ? (o/N)

Si oui :
```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/update-privacy-policy.mjs" --remove <key>
```

Si la clé détectée n'est pas dans le catalogue du helper (rare - voudrait dire qu'on a inventé un nouveau sous-traitant), le helper rejette avec une erreur. Dans ce cas, alerte l'utilisateur - le catalogue doit être étendu dans `scripts/update-privacy-policy.mjs` côté plugin.

## Step 5 - Générer ou rafraîchir la page de politique (si demandé)

### Cas A : `policyPagePath === null` (pas de page)

Crée la page à partir du template. Le template à utiliser dépend de l'état i18n du projet :

- **Si `src/i18n/routing.ts` existe** (projet multilingue) → utilise `${CLAUDE_SKILL_DIR}/../../templates/privacy-policy/i18n.tsx`, et lance ensuite `node ${CLAUDE_SKILL_DIR}/../../scripts/_i18n-merge-messages.mjs --web-dir <web-root> --feature privacy-policy` pour merger les clés `privacy.*` dans les fichiers `messages/<locale>.json`.
- **Sinon** (projet mono-langue) → utilise `${CLAUDE_SKILL_DIR}/../../templates/privacy-policy/plain.tsx`.

Substitue dans le template :
- `{{PROJECT_NAME}}` (lis `package.json` de la web-root)
- `{{LAST_UPDATED}}` (date du jour, format `YYYY-MM-DD`)

Emplacement de la page :
- Si `src/app/[locale]/` existe → `src/app/[locale]/politique-de-confidentialite/page.tsx`
- Sinon → `src/app/politique-de-confidentialite/page.tsx`

Crée le dossier puis écris le fichier. Vérifie que la page importe bien `~/lib/subprocessors`. Si l'alias `~/` n'est pas configuré dans le projet (rare), remplace par le chemin relatif approprié.

### Cas B : `policyPagePath !== null` (la page existe déjà)

Demande à l'utilisateur :
> Une page de politique de confidentialité existe déjà à `<path>`. Tu peux :
> 1. La **garder telle quelle** - le registre est mis à jour mais la page n'est pas modifiée
> 2. La **remplacer** par le template data-driven (la page actuelle sera écrasée - utile si la page existante est obsolète, hand-written, ou non synchronisée)

Si l'utilisateur choisit 2, fais un backup d'abord :
```bash
cp <policyPagePath> <policyPagePath>.backup
```
Puis régénère depuis le template.

## Step 6 - Mettre à jour les mentions légales (si demandé)

Si `mentionsLegalesPath !== null`, ouvre la page et vérifie qu'elle contient un lien vers `/politique-de-confidentialite`. Sinon, ajoute une mention dans la section "Données personnelles et RGPD" (ou crée-la si absente) :

```tsx
<p>
  Pour le détail complet du traitement de vos données et la liste de nos sous-traitants,
  consultez notre <Link href="/politique-de-confidentialite">politique de confidentialité</Link>.
</p>
```

Si l'utilisateur a une politique hand-written très détaillée (cas Hypervibe), ne la touche **pas** dans cette skill - c'est un refactor à part. Mentionne-le dans le summary.

## Step 7 - Vérifier UTF-8 (sanity check)

Si tu as touché un ou plusieurs `.tsx`, fais le self-check global UTF-8 :

```bash
node -e "
  const fs = require('node:fs');
  for (const f of process.argv.slice(1)) {
    const c = fs.readFileSync(f, 'utf8');
    const m = c.match(/\\\\u[0-9a-fA-F]{4}/g);
    if (m) { console.log(f, ':', m.length, 'escapes'); process.exit(1); }
  }
  console.log('UTF-8 OK');
" <files-touched>
```

Si des escapes Unicode sont remontées, corrige avec le script de recovery rapide documenté dans le CLAUDE.md global (section "Règle prioritaire UTF-8").

## Step 8 - Re-run l'audit pour vérifier

Relance le script :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/rgpd-audit.mjs" --pretty
```

Présente la sortie à l'utilisateur. Tout devrait être ✅ alignées.

## Step 9 - Résumé final

Présente un récap court :

> ## ✅ Audit RGPD terminé
>
> - Registre : <count> sous-traitants documentés
> - Page de politique : `<path>` (créée / rafraîchie / inchangée selon le cas)
> - Mentions légales : (mises à jour pour pointer vers la politique / déjà à jour)
>
> **À faire manuellement** :
> - Remplace `contact@example.com` dans la page par ton adresse de contact réelle
> - Vérifie le contenu juridique des sections 5 (droits) et 6 (cookies) - le template propose des formulations standard, mais ton cas peut nécessiter des ajustements (mineurs vs adultes, données de santé, etc.)
> - Si tu as ajouté un sous-traitant inhabituel non couvert par le catalogue, étends `scripts/update-privacy-policy.mjs` côté plugin Hypervibe

---

## Notes sur les cas particuliers

- **Projet sans aucun sous-traitant** (site purement statique) : seul Vercel sera détecté. C'est OK - la page doit quand même exister pour respecter la LCEN.
- **Faux positif détecté** : si le script remonte un sous-traitant qui n'est en réalité pas utilisé (par exemple, `@vercel/analytics` installé mais jamais importé dans le layout), informe l'utilisateur - il pourra `pnpm remove` la dépendance, ou tu peux extraire la clé du registre via `--remove`.
- **Sous-traitant hors catalogue** : le helper `_update-privacy-policy` rejette les clés inconnues. C'est volontaire pour éviter d'inventer des données juridiques. Si un projet utilise un service exotique (Mailjet, OVH Object Storage, …), étends le catalogue dans `scripts/update-privacy-policy.mjs` du plugin avec les bonnes infos juridiques (nom légal, adresse siège social, base légale, mécanisme de transfert hors UE le cas échéant).
