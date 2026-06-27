<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: add-map
description: Add an interactive vector map to a Next.js project using MapLibre GL JS + OpenFreeMap (free, no API key, no cookies, EU servers). Supports single pin, multi-pin, route, or full map-first layouts. Can be called by /bootstrap or standalone.
argument-hint: "[brief description of what the map will display]"
---

# Add Map - MapLibre GL JS + OpenFreeMap

Ajoute une carte interactive vector au projet Next.js courant. Stack par défaut :
- **MapLibre GL JS** (lib de rendu vector - sponsor gold AWS / Microsoft, AWS Location Service bâti dessus, rock-solid)
- **OpenFreeMap** (tile provider gratuit, sans clé API, sans cookie, infra EU)
- **react-map-gl** (wrapper React idiomatique pour MapLibre)

Peut être appelée par `/bootstrap` ou en standalone. Le scaffolding deterministe est délégué à `scripts/setup-map.mjs` - la skill ne fait que la discovery + le câblage page-spécifique.

## Communication de progression

Au démarrage, affiche une checklist en langage naturel. Pendant l'exécution, annonce avec `↳ …` puis marque `✅`. **Jamais** "Step N" / "Étape N" interne dans tes messages user. **Jamais** les noms de skills internes préfixées `_` - décris en langage simple ("je sauvegarde tes clés" plutôt que "j'invoque `_push-env-vars`").

---

## Step 0 - Préflight : Map déjà installée ?

Vérifie si `src/components/site/map.tsx` existe déjà. Si oui : tu n'as PAS à re-scaffolder. Demande à l'user ce qu'il veut faire :

> Tu as déjà une carte installée (`src/components/site/map.tsx`). Qu'est-ce que tu veux faire ?
>
> 1. **Ajouter une nouvelle page avec une carte** - je câble juste un nouveau composant page
> 2. **Modifier les points affichés** sur la carte existante - dis-moi quoi
> 3. **Changer le style de la carte** (Liberty / Positron / Bright / Dark / Fiord 3D - voir map.tsx ligne du `TILE_STYLE_URL`)
> 4. **Re-scaffolder à zéro** (supprime d'abord `src/components/site/map.tsx` et `map-loader.tsx`)

Selon la réponse, saute au step pertinent. Le reste de cette skill décrit le flow d'installation initial.

---

## Step 1 - Discovery (une seule question)

**Mode standalone** (l'user lance `/add-map` lui-même) : pose UNE question, parse la réponse en langage naturel :

> Que veux-tu faire avec ta carte ? Décris-moi en quelques mots - un seul point (genre ton adresse), plusieurs points (agences, boutiques, événements), une zone, un itinéraire, ou une app map-first.

Attends la réponse. À partir du texte de l'user, infère :

| Champ inféré | Valeurs possibles | Comment l'inférer |
|---|---|---|
| `usage` | `single`, `multi`, `route`, `mapfirst` | "adresse" / "siège" → single ; "agences" / "boutiques" / "points" / "événements" → multi ; "itinéraire" / "parcours" / "trajet" → route ; "app map-first" / "carte au centre" → mapfirst |
| `placement` | `contact`, `dedicated`, `home`, `footer`, `admin` | Si une page existe (genre `/contact`), intègre dedans. Sinon crée une page dédiée (`/locations`, `/agences`, `/map` selon le contexte). Pour mapfirst : home page (`/`). |
| `layout` | `embedded`, `mapfirst` | Voir les règles d'inférence ci-dessous. C'est ce champ qui détermine le chassis CSS - pas une question en plus. |
| `interactivity` | `static`, `popup`, `search` | single → popup au clic du pin ; multi → popup + (optionnel) liste latérale ; mapfirst → popup + search + filters |
| `markers_source` | `inline`, `file`, `db` | 1-3 markers → inline JSX ; 4-30 markers → `src/lib/locations.ts` ; > 30 ou nécessite admin UI → table DB |

### Inférer `layout` automatiquement (pas de question supplémentaire)

Le champ `layout` décide quel chassis CSS générer (embedded inline vs map-first avec viewport lock + responsive sidebar/Sheet). Règle d'inférence, appliquée dans cet ordre :

1. `usage = single` → `embedded` (un point isolé est presque toujours du "où nous trouver", complément d'une page de contenu).
2. `usage = multi` et `placement = contact|footer|admin` → `embedded` (la carte est une section dans une page qui a déjà un sujet propre).
3. `usage = mapfirst` explicite → `mapfirst`.
4. `usage = multi` et `placement = home` OU (`placement = dedicated` ET la description ne mentionne pas de feature principale autre que la carte) → `mapfirst`. Signaux supplémentaires dans la description du projet : "carte de X", "X sur une carte", "explorer/découvrir X", "trouver X", "app de [X] avec une carte".
5. `usage = route` → `mapfirst` (un itinéraire prend tout l'écran).
6. Si après les 5 règles le cas reste ambigu (rare - typiquement multi+dedicated avec une autre feature principale dans le projet) → **une seule question fallback** :

   > La carte sera-t-elle le centre de la page (les visiteurs viennent **pour** la carte) ou intégrée comme une section dans une page qui a déjà son propre contenu ?

Si l'user reste flou sur le `usage` lui-même ("juste une carte"), pose UN clarification follow-up - pas plus.

**Mode orchestré par `/bootstrap`** : si `/bootstrap` t'appelle avec un `argument-hint` ou des notes du CDC (genre "carte des agences sur la page contact"), saute la question entièrement et infère directement. La description complète du projet est dispo dans le CDC ou la description courte - sers-toi-en pour appliquer les règles d'inférence du `layout`.

---

## Step 2 - Collecter les données des markers

Selon ce qui a été inféré au Step 1 :

### Si `usage = single`

Demande à l'user **adresse OU coordonnées** du point unique :

> J'ai besoin de l'emplacement du point. Tu préfères me donner :
> - **L'adresse postale** (je récupère les coordonnées via OpenStreetMap)
> - **Les coordonnées GPS** directement (`48.8566, 2.3522` par exemple)

Si adresse fournie → fais un appel à **Nominatim** (gratuit, OSM, EU) pour la geocoder :

```bash
ADDRESS_ENCODED=$(node -e "console.log(encodeURIComponent('<adresse complète>'))")
curl -sS -A "Hypervibe (https://hypervibe.fr)" \
  "https://nominatim.openstreetmap.org/search?q=$ADDRESS_ENCODED&format=json&limit=1" \
  | node -e "
    const r = JSON.parse(require('fs').readFileSync(0,'utf8'))[0];
    if (!r) { console.error('NO_RESULT'); process.exit(1); }
    console.log(JSON.stringify({ lat: parseFloat(r.lat), lng: parseFloat(r.lon), display_name: r.display_name }));
  "
```

⚠️ **Respecter le fair-use Nominatim** : max 1 requête/seconde, User-Agent identifiable obligatoire (le `-A` ci-dessus). C'est OK pour une utilisation ponctuelle au scaffolding, **pas** pour du geocoding au runtime. Si l'user veut geocoder dynamiquement (formulaire d'inscription d'agences par exemple), oriente vers une approche différente (Mapbox / Google geocoding, ou Nominatim self-hosted).

Confirme à l'user la résolution :
> J'ai trouvé : **<display_name complet retourné par Nominatim>** (`<lat>, <lng>`). C'est bien ça ?

### Si `usage = multi` ou `route`

Demande la **liste complète** d'un coup :

> Donne-moi la liste de tes <agences/boutiques/points>, un par ligne, au format :
> `Nom du point | adresse OU lat,lng | description optionnelle`
>
> Exemple :
> ```
> Lyon Part-Dieu | 1 rue de la République, 69003 Lyon | Bureau principal, ouvert 9h-18h
> Paris Châtelet | 48.8606, 2.3478
> ```

Parse la liste. Pour chaque ligne où c'est une adresse, geocode via Nominatim **avec un `sleep 1` entre chaque appel** (fair-use).

### Si `usage = mapfirst`

C'est plus libre - l'app sera centrée sur la carte. Demande à l'user :
- La zone géographique cible (pays / région / ville) → définit `center` + `zoom` par défaut
- Si les markers viennent d'une DB existante (et si oui, quelle table)
- Les filtres / catégories souhaités

Si l'app va lire les markers depuis Neon, vérifie qu'`/add-db` est installé (check `DATABASE_URL` réel, pas placeholder). Sinon → propose de lancer `/add-db` d'abord.

---

## Step 3 - Lancer le scaffolding (`setup-map.mjs`)

Invoke `_detect-project-root` pour obtenir `WEB_DIR`. Puis exécute, en passant le `layout` inféré au Step 1 :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/setup-map.mjs" --web-dir "<WEB_DIR>" --layout <layout>
```

Avec `<layout>` ∈ `embedded` (défaut) | `mapfirst`.

Le script :
1. Installe `maplibre-gl` + `react-map-gl` dans `<WEB_DIR>`
2. Copie toujours `src/components/site/map.tsx` (le MapView client, avec ResizeObserver + fitBounds + onLoad resize **baked in**) et `src/components/site/map-loader.tsx` (le wrapper SSR-safe)
3. Si `--layout=mapfirst`, copie en plus `src/components/site/map-shell.tsx` (chassis générique avec viewport lock + sidebar slot + mobile Sheet)
4. **Détecte automatiquement i18n** : si `next-intl` est en place dans le projet, le script écrit la variante i18n de `map-loader.tsx` (qui utilise `useTranslations("map")` pour le texte "Chargement de la carte…") et merge les clés `map.*` dans chaque `messages/<locale>.json`. Sinon, écrit la variante plain avec strings FR en dur.
5. Imprime un JSON `{ success, layout, mapFile, loaderFile, shellFile, actions, warnings }` parseable en dernière ligne. Si `warnings` contient `SHEET_MISSING` (le projet n'a pas le composant shadcn/ui Sheet alors qu'on est en mapfirst), invoque `npx shadcn@latest add sheet` avant de continuer le Step 5.

Si le script échoue (exit non-zéro) : lis le message d'erreur, fix, retente. Cas typique : `pnpm add` rate (pnpm pas dans le PATH) → run `_ensure-tools-path` d'abord.

### Ce que le template `map.tsx` fait pour toi (à ne pas réimplémenter)

Le template livré par le script contient déjà :

- **ResizeObserver** sur le container du Map + `onLoad` qui call `map.resize()` immédiatement → la canvas ne reste jamais coincée aux dimensions du first paint (sans ça, tiles floues / stretched dès qu'un layout flex/grid settle après mount).
- **`fitToMarkers`** (prop défaut `true`) : auto-`fitBounds` sur tous les markers au load et à chaque changement de `markers` (filters appliqués). Avec un fallback "expand 0.005°" quand il n'y a qu'un seul point.
- **`computeBounds(items)`** exporté en utilitaire si tu veux le réutiliser ailleurs.
- **`scrollZoom`** prop, défaut `false` (ne vole pas le scroll de la page en usage embedded). Toujours passer `scrollZoom={true}` en map-first où la carte EST la page.

Tu n'as donc **plus** à coder de ResizeObserver, ni de fitBounds manuel, ni de calcul de center/zoom initial pour les cas multi-markers - c'est dans le template.

---

## Step 4 - Définir la source des markers

Selon `markers_source` du Step 1 :

### Si `inline` (1-3 markers, page-spécifique)

Pas de fichier intermédiaire - les markers sont définis directement dans la page qui rend la carte (cf. Step 5).

### Si `file` (4-30 markers, app simple)

Crée `<WEB_DIR>/src/lib/locations.ts` :

```ts
import type { MapMarkerData } from "~/components/site/map-loader";

export const locations: MapMarkerData[] = [
  {
    id: "lyon-part-dieu",
    lat: 45.7607,
    lng: 4.8593,
    label: "Lyon Part-Dieu",
    description: "Bureau principal, ouvert 9h-18h",
  },
  // ... un objet par marker
];
```

Le `id` doit être un slug stable (kebab-case, unique). Le `description` est optionnel.

### Si `db` (markers gérés depuis l'admin ou évoluant souvent)

1. Vérifier qu'`/add-db` est installé (sinon, l'invoquer d'abord).
2. Ajouter une table `locations` au schema Drizzle :

```ts
// src/server/db/schema.ts
export const locations = createTable("location", {
  id: serial("id").primaryKey(),
  slug: varchar("slug", { length: 100 }).notNull().unique(),
  label: text("label").notNull(),
  description: text("description"),
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
```

3. Push schema : `cd <WEB_DIR> && npx drizzle-kit push --force`
4. Créer une tRPC procedure `locations.listActive` (public si la carte est sur une page publique).
5. (Optionnel) admin UI : page `/admin/locations` avec CRUD basique. **Hors scope v1** - propose à l'user de le construire après dans un follow-up "ajoute-moi un admin pour gérer les locations".

---

## Step 5 - Câbler la carte dans une page

Le câblage dépend du `layout` inféré au Step 1 - **pas** du `placement` seul.

### `layout = embedded` (carte intégrée comme section)

La carte est une section dans une page qui a son propre sujet (page contact, à propos, footer, page "locations" qui liste les points avec carte en haut, etc.). Pas de viewport lock - la page scroll normalement autour. Toujours inline `<MapLoader />` directement avec une `height` fixée en CSS (px ou `vh`).

Exemple pour `placement = contact` (single marker) :

```tsx
import { MapLoader } from "~/components/site/map-loader";

// ... dans le composant page :
<section className="my-12">
  <h2 className="mb-4 text-2xl font-bold">Nous trouver</h2>
  <MapLoader
    markers={[
      { id: "siege", lat: 48.8566, lng: 2.3522, label: "Notre adresse", description: "10 rue Exemple, 75001 Paris" },
    ]}
    height={420}
  />
  <noscript>
    <ul className="mt-4">
      <li>
        <strong>Notre adresse</strong> - 10 rue Exemple, 75001 Paris (
        <a href="https://www.google.com/maps/search/?api=1&query=48.8566,2.3522">voir sur Google Maps</a>
        )
      </li>
    </ul>
  </noscript>
</section>
```

Exemple pour `placement = dedicated` (multi markers sur une page qui les liste aussi en cards) :

```tsx
import { MapLoader } from "~/components/site/map-loader";
import { locations } from "~/lib/locations";

export default function LocationsPage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="mb-6 text-3xl font-bold">Nos points de vente</h1>
      <MapLoader markers={locations} height={520} />
      <ul className="mt-8 grid gap-4 sm:grid-cols-2">
        {locations.map((l) => (
          <li key={l.id} className="rounded border p-4">…</li>
        ))}
      </ul>
      <noscript>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {locations.map((l) => (
            <li key={l.id}>
              <strong>{l.label}</strong>
              {l.description && <span> - {l.description}</span>}
              <br />
              <a href={`https://www.google.com/maps/search/?api=1&query=${l.lat},${l.lng}`}>Voir sur Google Maps</a>
            </li>
          ))}
        </ul>
      </noscript>
    </main>
  );
}
```

### `layout = mapfirst` (la carte EST la page)

Utilise le chassis `MapShell` livré par le script en `mapfirst` mode. Il encode 3 invariants difficiles à réinventer correctement à la main :

- Lock à `100svh - <headerOffset>` avec `overflow-hidden` (la page ne scroll pas - la carte EST la viewport).
- `100svh` au lieu de `100vh` pour résister à la barre d'URL mobile.
- Map en `flex-1 min-h-0` (le `min-h-0` est non négociable - sans lui le flex child refuse de shrink et la layout overflow).
- Sur mobile (<md), la carte est en plein écran ; sur desktop (md+), sidebar à gauche (420px par défaut) + map à droite.
- Si `sidebar` est fourni, un CTA flottant "Liste" apparaît en bas du mobile et ouvre une bottom Sheet contenant le même contenu sidebar.

Pattern de base :

```tsx
// app/page.tsx (server component)
import { MapShell } from "~/components/site/map-shell";
import { MapLoader } from "~/components/site/map-loader";
import { locations } from "~/lib/locations";
import { LocationsSidebar } from "~/components/locations-sidebar"; // ton composant client custom

export default function HomePage() {
  return (
    <>
      <MapShell
        map={<MapLoader markers={locations} height="100%" scrollZoom />}
        sidebar={<LocationsSidebar items={locations} />}
        sidebarTriggerLabel={`Liste · ${locations.length}`}
      />
      <noscript>{/* … fallback texte … */}</noscript>
    </>
  );
}
```

**Variantes - le slot `sidebar` accepte n'importe quoi** :

- **Map + liste navigable** (cas Street Le Mans) : `sidebar={<FilterListPanel items={…} />}` - un composant client avec filtres + cards des items + sélection synchronisée avec les pins de la carte (via props/state lifted up).
- **Map + filtres only (sans liste)** : `sidebar={<FilterBar />}` - juste des chips/dropdowns qui filtrent les markers, pas de liste. Sidebar étroite, peut-être `sidebarWidth={280}`.
- **Map + panel de recherche** : `sidebar={<SearchPanel onPick={…} />}` - input de recherche d'adresse + résultats sous forme de liste.
- **Map + timeline** : `sidebar={<TimelineSlider years={…} />}` - un slider qui filtre par année/époque. Souvent on préférera mettre le slider en `position: absolute` au-dessus de la carte plutôt qu'en sidebar - dans ce cas, n'inclus PAS de sidebar et place l'overlay directement dans la column map (cf. ci-dessous).
- **Map seule** : `sidebar` omis. Le shell rend la carte full-bleed, pas de sidebar, pas de Sheet mobile.

**Overlays absolute-positioned dans la map** (pattern Google Maps : search box en haut, controls en bas-gauche, etc.) : pas besoin d'un autre template. Ajoute les enfants en `position: absolute` directement dans la column map :

```tsx
<MapShell
  map={
    <div className="relative h-full">
      <MapLoader markers={…} height="100%" scrollZoom />
      <div className="absolute left-4 top-4 z-10 w-80">
        <SearchInput />
      </div>
    </div>
  }
/>
```

### Note sur le **scrollZoom**

Le template `map.tsx` a `scrollZoom={false}` par défaut (ne vole pas le scroll de la page). En `layout = mapfirst`, **passe toujours `scrollZoom={true}`** sur le `MapLoader` : la carte EST la page, donc rouler la molette doit zoomer. En `layout = embedded`, laisse à `false`.

### Note i18n - `MapShell` props

`MapShell` accepte les strings d'interface en props (`sidebarTriggerLabel`, `sidebarTitle`, `sidebarDescription`) avec des défauts FR (`"Liste"`, `"Choisis un élément dans la liste."`). **Si le projet est en mode i18n**, dans la page qui utilise `MapShell` passe les valeurs traduites via `useTranslations("map")` :

```tsx
"use client";
import { useTranslations } from "next-intl";
import { MapShell } from "~/components/site/map-shell";
// …

export function LocationsView({ locations }) {
  const t = useTranslations("map");
  return (
    <MapShell
      map={<MapLoader markers={locations} height="100%" scrollZoom />}
      sidebar={<LocationsSidebar items={locations} />}
      sidebarTriggerLabel={`${t("listLabel")} · ${locations.length}`}
      sidebarTitle={t("sidebarTitle")}
      sidebarDescription={t("sidebarDescription")}
    />
  );
}
```

Les clés `map.listLabel`, `map.sidebarTitle`, `map.sidebarDescription` ont été mergées automatiquement dans `messages/<locale>.json` par `setup-map.mjs` quand i18n est actif. La variante i18n de `map-loader.tsx` (qui handle "Chargement de la carte…") est aussi écrite automatiquement par le script.

---

## Step 6 - Subprocessor + CLAUDE.md

Invoke `_update-privacy-policy` pour ajouter OpenFreeMap au registre :

- **name** : `OpenFreeMap`
- **purpose** : `Affichage de cartes vectorielles (tiles)`
- **dataShared** : `Adresse IP du visiteur au chargement des tiles (requis pour servir les tiles)`
- **country** : `Hongrie` (serveurs Btrfs dédiés, EU)
- **cookies** : `Non` (OpenFreeMap ne pose pas de cookie)
- **dpaUrl** : `https://openfreemap.org/` (pas de DPA formel - petit projet OSS)
- **optionalUsage** : `false` (la carte est rendue dès chargement de la page qui la contient)

Invoke `_update-claude-md` :

- `stack` : `- **Cartes** : MapLibre GL JS + OpenFreeMap (tile provider). Composant : \`src/components/site/map.tsx\` (client) wrapped by \`map-loader.tsx\` (SSR-safe).`
- `custom` (heading "## Cartes - MapLibre + OpenFreeMap") :
  ```
  La carte est rendue par <MapLoader /> (dynamic import, ssr: false). Le composant
  underlying touche `window` donc ne peut pas être SSR.

  **Tile provider** : OpenFreeMap (gratuit, sans clé API, sans cookie, infra EU,
  funding par dons - pas de SLA). Si jamais le service tombe, le swap se fait
  en 1 ligne dans `src/components/site/map.tsx` (constante `TILE_STYLE_URL` en
  haut du fichier - fallbacks documentés dans le commentaire) :
    • MapTiler         - 100K loads/mois gratuit, signup requis
    • Stadia Maps      - 200K loads/mois gratuit en dev, signup requis
    • PMTiles self-host - ~$3/mois sur Cloudflare R2
  Aucun refacto code requis pour le swap, juste l'URL.

  **SEO + a11y** : chaque page qui rend une carte DOIT avoir un `<noscript>`
  avec la liste textuelle des markers + lien `google.com/maps/search/?api=1&query=lat,lng`
  pour que Google et les screen readers aient le contenu.
  ```

---

## Step 7 - Vérifier le build local + smoke test responsive

### 7a. Compile-check

```bash
cd <WEB_DIR> && pnpm tsc --noEmit && pnpm lint
```

Si erreur TypeScript → typiquement un mauvais import path. Fix. Si lint warnings sur unused imports → corrige (les imports doivent matcher ce qui est utilisé).

⚠️ **NE PAS** lancer `pnpm build` (lent, peut conflicter avec un dev server, hors usage du flow). `tsc --noEmit` + `lint` suffit pour valider.

### 7b. Smoke test responsive (obligatoire pour `layout = mapfirst`)

`tsc --noEmit` ne capte aucun des bugs visuels classiques d'une carte (canvas stretched, fitBounds qui rate, sidebar coincée). Pour les éviter, lance un smoke test minimal via `preview_start` + `preview_eval` :

```bash
# 1. Démarrer la preview (cf. .claude/launch.json du projet)
#    Puis attendre que la page soit compilée (≥ 1 GET / 200 dans les logs).
# 2. Vérifier le rendu DESKTOP (1280×800)
```

Eval à exécuter sur la home (`preview_resize` desktop puis hard reload) :

```js
(() => {
  const canvas = document.querySelector('.maplibregl-canvas');
  const mapWrap = document.querySelector('.maplibregl-map');
  const aside = document.querySelector('aside');
  return {
    vp: { w: innerWidth, h: innerHeight },
    canvasW: canvas?.width, canvasH: canvas?.height,
    mapWrapW: mapWrap?.offsetWidth, mapWrapH: mapWrap?.offsetHeight,
    canvasMatchesContainer: canvas?.width === mapWrap?.offsetWidth && canvas?.height === mapWrap?.offsetHeight,
    asideVisible: aside ? getComputedStyle(aside).display !== 'none' : false,
    pinCount: document.querySelectorAll('.maplibregl-marker').length,
  };
})()
```

Critères de succès desktop :
- `canvasMatchesContainer === true` (sinon : ResizeObserver pas appliqué)
- `asideVisible === true` (si `sidebar` était passé)
- `pinCount >= 1`

Puis répéter en `preview_resize` mobile (375×812) + hard reload :
- `canvasW === 375` et `canvasH ≈ innerHeight - headerOffset` (full-bleed)
- `asideVisible === false` (sidebar masquée sur mobile)
- Présence du CTA flottant : `Array.from(document.querySelectorAll('button')).find(b => b.textContent?.trim().startsWith(sidebarTriggerLabel))` → truthy

Si un check rate, c'est presque toujours :
- Tu as wrappé `MapShell` à l'intérieur d'un container qui a son propre lock de hauteur → enlève les wrappers intermédiaires, `MapShell` doit être enfant direct de la page après le header.
- Tu as oublié de passer `height="100%"` au `MapLoader` interne → il défault à `420px`.
- Le `headerOffset` du `MapShell` ne matche pas la hauteur réelle du header du projet → ajuste la prop.

---

## Step 8 - Annoncer à l'utilisateur

Affiche le récap :

> ✅ **Carte ajoutée** (layout : `<embedded|mapfirst>`)
>
> **Composants créés** :
> - `src/components/site/map.tsx` (rendu client MapLibre, avec ResizeObserver + auto-fitBounds baked in)
> - `src/components/site/map-loader.tsx` (wrapper SSR-safe)
> - (si layout mapfirst) `src/components/site/map-shell.tsx` (chassis layout : viewport lock + sidebar slot + mobile Sheet)
> - (si applicable) `src/lib/locations.ts` avec tes points
> - (si applicable) table `locations` dans Drizzle + tRPC procedure
>
> **Câblée sur** : <chemin de la page> (avec fallback `<noscript>` pour SEO/a11y)
>
> **Stack** : MapLibre GL JS + OpenFreeMap (vector, gratuit, sans clé, EU).
>
> ℹ️ Pour changer le style (Liberty → Positron / Bright / Dark / Fiord 3D) : édite la constante `TILE_STYLE_URL` en haut de `src/components/site/map.tsx`.
>
> ⚠️ Si OpenFreeMap tombe un jour (maintenu par 1 personne, pas de SLA), les fallbacks sont documentés en commentaire dans le même fichier - swap en 1 ligne.

Si l'user a fait un `/add-domain` qui pousse le NEXT_PUBLIC_APP_URL, rappelle qu'aucune env var n'est requise pour la carte - c'est intentionnel.

---

## Cas non gérés en v1 (à proposer si l'user le demande explicitement)

- **Clustering** de markers (> 100 points) → MapLibre supporte via `cluster: true` sur la source GeoJSON. Refacto du composant nécessaire.
- **Geocoding au runtime** (formulaire d'inscription avec adresse libre) → Nominatim a un fair-use trop strict pour du runtime. Orienter vers Mapbox Geocoding API ou MapTiler Geocoding.
- **Directions / itinéraires routés** → OpenFreeMap ne fournit que des tiles, pas de routing. Utiliser OSRM ou GraphHopper public APIs (limites quota).
- **Style personnalisé** (au-delà des 5 styles OpenFreeMap) → MapTiler permet un éditeur de style WYSIWYG + URL custom. Migration simple via le pattern fallback documenté.
