#!/usr/bin/env node
// generate-pwa-icons.mjs
// Rasterise une source SVG (par défaut le favicon icon.svg du bootstrap) vers les
// PNG attendus par le manifest PWA :
//   icon-192.png (any), icon-512.png (any), icon-maskable-512.png (maskable, fond
//   plein + zone de sécurité), apple-touch-icon.png (180, fond plein).
//
// Usage :
//   cd <WEB_DIR> && node generate-pwa-icons.mjs --svg <src.svg> --out <dir> --bg "#1A1410" [--maskable-scale 0.8]
//
// IMPORTANT : à lancer avec le cwd À LA RACINE DU PROJET. Ce script vit dans le
// plugin, mais `sharp` est installé dans le projet (pnpm add -D sharp, fait par
// /add-pwa) : on le résout depuis le cwd via createRequire (un import ESM nu se
// résoudrait par rapport au dossier du plugin et échouerait).
//
// --bg attend une couleur HEX (#RGB ou #RRGGBB). Si la palette du projet est en
// oklch()/hsl(), convertir en hex avant d'appeler le script. Valeur invalide →
// fallback #000000 (signalé dans la sortie).

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

function arg(flag, def = null) {
  const i = process.argv.indexOf(flag);
  return i !== -1 && i + 1 < process.argv.length ? process.argv[i + 1] : def;
}

const svgPath = arg("--svg");
const outDir = arg("--out", "public/icons");
const bgHexArg = arg("--bg", "#000000");
const maskableScale = Number(arg("--maskable-scale", "0.8"));

if (!svgPath) {
  console.error(JSON.stringify({ error: "--svg requis (chemin du SVG source)." }));
  process.exit(1);
}

const requireFromProject = createRequire(path.join(process.cwd(), "package.json"));
let sharp;
try {
  sharp = requireFromProject("sharp");
} catch {
  console.error(
    JSON.stringify({
      error: "sharp introuvable dans le projet courant. Lancer depuis la racine du projet, après : pnpm add -D sharp",
    }),
  );
  process.exit(1);
}

function hexToRgb(hex) {
  const h = String(hex).replace("#", "").trim();
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  const n = parseInt(full, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, alpha: 1 };
}

let bgWarning = null;
let bg = hexToRgb(bgHexArg);
if (!bg) {
  bgWarning = `--bg "${bgHexArg}" n'est pas un hex valide, fallback #000000`;
  bg = { r: 0, g: 0, b: 0, alpha: 1 };
}

// libvips ne connaît pas les familles "system-ui" / "-apple-system" (le texte
// retomberait sur une sérif par défaut, incohérente avec le rendu navigateur).
// On les remplace par Arial, disponible partout et visuellement équivalente
// pour une initiale en gras.
const svgText = readFileSync(svgPath, "utf8")
  .replace(/-apple-system/g, "Arial")
  .replace(/system-ui/g, "Arial");
const svgBuf = Buffer.from(svgText, "utf8");
mkdirSync(outDir, { recursive: true });

// Rasterise le SVG à une taille donnée (densité élevée pour rester net), fond transparent.
async function renderIcon(size) {
  return sharp(svgBuf, { density: 2048 })
    .resize(size, size, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
}

// Icône posée sur un fond plein opaque (apple-touch, maskable), avec mise à l'échelle.
async function renderOnBackground(size, scale) {
  const iconSize = Math.round(size * scale);
  const icon = await renderIcon(iconSize);
  const offset = Math.round((size - iconSize) / 2);
  return sharp({ create: { width: size, height: size, channels: 4, background: bg } })
    .composite([{ input: icon, top: offset, left: offset }])
    .png()
    .toBuffer();
}

const results = [];
async function emit(name, buf) {
  writeFileSync(path.join(outDir, name), buf);
  results.push(name);
}

// "any" : transparent, plein cadre (le SVG du bootstrap a son propre fond arrondi)
await emit("icon-192.png", await renderIcon(192));
await emit("icon-512.png", await renderIcon(512));
// maskable : fond plein + zone de sécurité (l'OS peut rogner les bords en cercle)
await emit("icon-maskable-512.png", await renderOnBackground(512, maskableScale));
// apple-touch : fond plein (iOS n'aime pas la transparence), 180px
await emit("apple-touch-icon.png", await renderOnBackground(180, 1));

process.stdout.write(JSON.stringify({ ok: true, outDir, files: results, warning: bgWarning }));
