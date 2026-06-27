#!/usr/bin/env node
// generate-vapid-keys.mjs
// Génère une paire de clés VAPID pour le Web Push et l'imprime en JSON sur stdout :
//   { "publicKey": "...", "privateKey": "..." }
//
// IMPORTANT : à lancer avec le cwd À LA RACINE DU PROJET (cd <WEB_DIR> && node ...).
// Ce script vit dans le plugin, mais `web-push` est installé dans le projet : on le
// résout donc depuis le cwd via createRequire (un import ESM nu se résoudrait par
// rapport au dossier du plugin et échouerait).
//
// Les clés sont ensuite poussées dans .env + Vercel via _push-env-vars :
//   NEXT_PUBLIC_VAPID_PUBLIC_KEY=<publicKey>
//   VAPID_PRIVATE_KEY=<privateKey>
// Ce sont des secrets PROPRES au projet (comme AUTH_SECRET) : .env / Vercel, jamais
// le coffre global.

import { createRequire } from "node:module";
import path from "node:path";

const requireFromProject = createRequire(path.join(process.cwd(), "package.json"));

let webpush;
try {
  webpush = requireFromProject("web-push");
} catch {
  console.error(
    JSON.stringify({
      error:
        "web-push introuvable dans le projet courant. Lancer depuis la racine du projet, après : pnpm add web-push",
    }),
  );
  process.exit(1);
}

const keys = webpush.generateVAPIDKeys();
process.stdout.write(JSON.stringify({ publicKey: keys.publicKey, privateKey: keys.privateKey }));
