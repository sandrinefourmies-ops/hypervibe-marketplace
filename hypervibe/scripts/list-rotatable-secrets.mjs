#!/usr/bin/env node
// List the rotatable secrets present in the local .env, classified by provider.
// Output format: human-friendly French menu, ready to be relayed to the user.
//
// Usage:
//   node list-rotatable-secrets.mjs [--json]
//
// --json : machine-readable output (array of {key, provider, category, autoGeneratable})

import { readFileSync, existsSync } from "node:fs";

const args = process.argv.slice(2);
const asJson = args.includes("--json");

const envPath = ".env";
if (!existsSync(envPath)) {
  if (asJson) {
    console.log("[]");
  } else {
    console.log("Aucun fichier .env trouvé dans ce projet.");
  }
  process.exit(0);
}

const content = readFileSync(envPath, "utf8");
const keys = [];
for (const line of content.split("\n")) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) continue;
  const idx = trimmed.indexOf("=");
  if (idx <= 0) continue;
  const key = trimmed.slice(0, idx).trim();
  if (key) keys.push(key);
}

// Patterns and their provider category. Order matters - first match wins.
const PATTERNS = [
  // Stripe
  { match: /^STRIPE_SECRET_KEY$/, provider: "Stripe", label: "Clé secrète serveur Stripe", category: "payments", autoGen: false },
  { match: /^STRIPE_WEBHOOK_SECRET$/, provider: "Stripe", label: "Secret webhook Stripe", category: "payments", autoGen: false },
  { match: /^STRIPE_/, provider: "Stripe", label: "Configuration Stripe", category: "payments", autoGen: false },
  // Email
  { match: /^BREVO_API_KEY$/, provider: "Brevo", label: "Clé API Brevo", category: "email", autoGen: false },
  { match: /^RESEND_API_KEY$/, provider: "Resend", label: "Clé API Resend", category: "email", autoGen: false },
  // OAuth
  { match: /^AUTH_GOOGLE_(ID|SECRET)$/, provider: "Google OAuth", label: "Connexion Google (OAuth)", category: "auth", autoGen: false, group: "google-oauth" },
  { match: /^AUTH_GITHUB_(ID|SECRET)$/, provider: "GitHub OAuth", label: "Connexion GitHub (OAuth)", category: "auth", autoGen: false, group: "github-oauth" },
  // LLM providers
  { match: /^OPENAI_API_KEY$/, provider: "OpenAI", label: "Clé API OpenAI", category: "llm", autoGen: false },
  { match: /^ANTHROPIC_API_KEY$/, provider: "Anthropic", label: "Clé API Anthropic", category: "llm", autoGen: false },
  // Self-managed (auto-generatable)
  { match: /^AUTH_SECRET$/, provider: "Interne", label: "Secret de session NextAuth", category: "internal", autoGen: true },
  { match: /^CRON_SECRET$/, provider: "Interne", label: "Token des tâches planifiées", category: "internal", autoGen: true },
  { match: /_WEBHOOK_SECRET$/, provider: "Interne", label: "Secret webhook interne", category: "internal", autoGen: true },
  { match: /^INTERNAL_/, provider: "Interne", label: "Secret interne", category: "internal", autoGen: true },
  // DB / infra (special cases)
  { match: /^DATABASE_URL$/, provider: "Neon", label: "Connexion à la base de données (Neon)", category: "infra", autoGen: false, special: "neon" },
  { match: /^CLOUDFLARE_API_TOKEN$/, provider: "Cloudflare", label: "Token Cloudflare", category: "infra", autoGen: false },
  { match: /^BLOB_READ_WRITE_TOKEN$/, provider: "Vercel Blob", label: "Token Vercel Blob", category: "infra", autoGen: false },
  { match: /^R2_/, provider: "Cloudflare R2", label: "Clé Cloudflare R2", category: "infra", autoGen: false },
];

// NEXT_PUBLIC_* keys are NOT secret (they're exposed client-side), don't list as rotatable
function isPublic(key) {
  return key.startsWith("NEXT_PUBLIC_") || key.startsWith("PUBLIC_");
}

const matched = [];
for (const key of keys) {
  if (isPublic(key)) continue;
  const pattern = PATTERNS.find((p) => p.match.test(key));
  if (pattern) {
    matched.push({ key, ...pattern, match: undefined });
  } else if (/(_SECRET|_KEY|_TOKEN|_PASSWORD)$/.test(key)) {
    // Generic secret-looking key
    matched.push({ key, provider: "Inconnu", label: key, category: "other", autoGen: false });
  }
}

// Group OAuth pairs (ID + SECRET) into one item
const grouped = [];
const seenGroups = new Set();
for (const item of matched) {
  if (item.group && seenGroups.has(item.group)) continue;
  if (item.group) {
    seenGroups.add(item.group);
    const pair = matched.filter((m) => m.group === item.group);
    grouped.push({
      ...item,
      key: pair.map((p) => p.key).join(" + "),
      keys: pair.map((p) => p.key),
    });
  } else {
    grouped.push(item);
  }
}

if (asJson) {
  console.log(JSON.stringify(grouped, null, 2));
  process.exit(0);
}

// Human output, grouped by category in French
const CATEGORY_TITLES = {
  payments: "💳 Paiements",
  email: "📧 Email",
  auth: "🔐 Connexion",
  llm: "🤖 IA / LLM",
  internal: "⚙️ Internes au projet",
  infra: "🏗️ Infrastructure",
  other: "❓ Autres",
};

const byCategory = {};
for (const item of grouped) {
  if (!byCategory[item.category]) byCategory[item.category] = [];
  byCategory[item.category].push(item);
}

const order = ["payments", "email", "auth", "llm", "internal", "infra", "other"];
let n = 0;
let out = "Voici les clés que tu peux renouveler dans ce projet :\n";
for (const cat of order) {
  const items = byCategory[cat];
  if (!items || items.length === 0) continue;
  out += `\n**${CATEGORY_TITLES[cat]}**\n`;
  for (const item of items) {
    n += 1;
    out += `  ${n}. ${item.label} (\`${item.key}\`)`;
    if (item.autoGen) out += "  *- renouvellement automatique, pas de manip user*";
    if (item.special === "neon") out += "  *- attention : coupure brève du site*";
    out += "\n";
  }
}
out += "\nDis-moi le numéro (ou le nom de la clé) à renouveler.";
console.log(out);
