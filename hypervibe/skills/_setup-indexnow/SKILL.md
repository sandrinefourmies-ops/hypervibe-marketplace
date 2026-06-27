<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _setup-indexnow
description: Internal helper to set up IndexNow (proactive URL submission to Bing, Yandex, Seznam) on a Next.js project. Generates the proof key, drops the verification file in /public, creates a reusable helper, and wires the ping to the project's publication event (cron, postbuild, webhook, or manual CLI). Triggered by /geo when the user has content that publishes regularly. Not meant to be invoked directly by users.
user-invocable: false
allowed-tools: Bash, Read, Edit, Write
---

# Setup IndexNow - Internal helper

Tu configures IndexNow sur le projet courant. Tu parles en français à l'utilisateur.

IndexNow est un protocole créé par Microsoft (Bing) et adopté par Yandex, Seznam et Cloudflare. Quand une nouvelle page est publiée, le site **POST l'URL** à `api.indexnow.org`, et les moteurs participants l'indexent en quelques minutes au lieu de plusieurs jours. Bing relaie ce signal à Copilot et ChatGPT search. Google ne supporte pas IndexNow.

⚠️ **Précondition** : cette skill suppose que l'appelant (`/geo`) a déjà validé que le projet publie du contenu régulièrement. Si tu es appelée sans contexte clair, demande à l'user avant de continuer.

## Communication de progression

Au démarrage, affiche une checklist en langage naturel. Pendant l'exécution, annonce avec `↳ …` puis marque `✅`. **Jamais** "Step N" / "Étape N" interne dans tes messages utilisateur. **Jamais** les noms de skills internes préfixées `_` - décris en langage simple.

---

## Step 1 - Générer la clé et déposer le fichier de preuve

```bash
KEY=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
PUBLIC_DIR="$(test -d apps/web/public && echo apps/web/public || echo public)"
printf "%s\n" "$KEY" > "$PUBLIC_DIR/$KEY.txt"
echo "Key file: $PUBLIC_DIR/$KEY.txt"
echo "Key value: $KEY"
```

Le nom du fichier **est** la clé - c'est le mécanisme de preuve d'IndexNow. La clé est publique par design (elle prouve qu'on contrôle le domaine, ce n'est pas un secret). Le fichier est commit dans le repo.

## Step 2 - Créer un helper réutilisable

Détecter la structure :
- **Monorepo avec worker / pipeline** (ex: `packages/pipeline/`) → mettre le helper dans `packages/<pkg>/src/utils/index-now.ts`
- **Next.js single app** → mettre le helper dans `src/lib/index-now.ts` ou `apps/web/src/lib/index-now.ts`

Contenu du helper (adapter le `INDEXNOW_KEY` et le `INDEXNOW_HOST`) :

```typescript
/**
 * IndexNow - push fresh URLs to Bing, Yandex, Seznam, and other
 * participating search engines. Bing relays signals to Copilot and
 * ChatGPT search.
 *
 * Google does NOT support IndexNow - for Google we still rely on the
 * sitemap + organic crawl.
 */
const INDEXNOW_KEY = "<KEY_GENERATED_ABOVE>";
const INDEXNOW_HOST = "<your-domain.fr>";
const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";

export async function pingIndexNow(urls: string[]): Promise<void> {
  if (urls.length === 0) return;

  const payload = {
    host: INDEXNOW_HOST,
    key: INDEXNOW_KEY,
    keyLocation: `https://${INDEXNOW_HOST}/${INDEXNOW_KEY}.txt`,
    urlList: urls,
  };

  try {
    const response = await fetch(INDEXNOW_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(payload),
    });

    // 200 = accepted, 202 = accepted (async), 422 = some URLs invalid
    // (the valid ones are still queued). Any other code = batch rejected.
    if (![200, 202].includes(response.status)) {
      console.warn(`[index-now] HTTP ${response.status} for ${urls.length} URLs`);
      return;
    }
    console.log(`[index-now] Submitted ${urls.length} URL(s)`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn(`[index-now] Submission failed: ${message}`);
  }
}
```

## Step 3 - Câbler le ping à un événement de publication

Le câblage **dépend de l'archi du projet**. Détecter et proposer :

- **Pipeline / worker (cron qui publie du contenu)** → appeler `pingIndexNow([...urls])` à la fin de l'étape de publication, après que le statut "publié" est posé en DB. Inclure : home, page de section/landing, archives, et l'URL de la nouvelle page.
- **Build statique (Next.js MDX, Astro, etc.)** → ajouter un script `postbuild` qui parse le sitemap et ping toutes les URLs (ou seulement celles dont `lastmod` est récent). Exemple `package.json` : `"postbuild": "node scripts/indexnow-from-sitemap.mjs"`.
- **CMS headless avec webhook (Strapi, Sanity, Contentful)** → créer une route `/api/webhooks/published` (HMAC-protégée) qui reçoit le webhook du CMS et appelle `pingIndexNow` avec l'URL publiée.
- **Site sans publication automatisée** → fournir un script CLI `pnpm indexnow:ping <url>...` que l'user peut lancer manuellement après chaque update.

**Demander à l'user lequel s'applique** avant de câbler. Pour les projets avec une pipeline custom, **lire** le code de publication, identifier le bon point d'insertion, et proposer un patch précis avant de l'appliquer.

## Step 4 - Tester

Après wiring, faire un test :

```bash
curl -X POST https://api.indexnow.org/indexnow \
  -H "Content-Type: application/json" \
  -d '{"host":"<domain>","key":"<KEY>","keyLocation":"https://<domain>/<KEY>.txt","urlList":["https://<domain>/"]}'
```

Réponse attendue : HTTP 200 ou 202. Tout autre code = vérifier le fichier de preuve, le `host`, et la `key`.

## Step 5 - Retour à l'appelant

Confirme à l'user que IndexNow est en place et résume :
- Clé générée + fichier de preuve déposé
- Helper créé à `<chemin>`
- Câblage choisi (pipeline / postbuild / webhook / manuel)
- Test passé

Puis rends la main à `/geo` (qui continue avec 3g).
