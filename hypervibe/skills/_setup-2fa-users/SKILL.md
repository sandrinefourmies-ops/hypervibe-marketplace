<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _setup-2fa-users
description: Internal. Sets up optional per-user 2FA (TOTP) on a hypervibe user-accounts auth. Each user enables 2FA from their account page (scan a QR, confirm a code), with the secret + one-off backup codes stored per-user in the database. Login asks for the code after the password only for users who enabled it. Invoked by /add-2fa when the project is in users mode. Claude-piloted (no script) because the account page and signin flow are project-specific. Not meant to be invoked directly by users.
argument-hint: ""
---

# Setup 2FA - Users mode (optionnel par utilisateur, en DB)

Met en place la 2FA **optionnelle par utilisateur** sur une auth à comptes Hypervibe. Pas de script déterministe : la page Compte et le flux de connexion varient d'un projet à l'autre, donc Claude implémente contextuellement en suivant ce guide. **Vérifie le build (`pnpm tsc --noEmit` + `pnpm lint`) après chaque gros bloc.**

**Variables en entrée** (passées par `add-2fa`) : `PROJECT_NAME`, `WEB_DIR`, `AUTH_APP`.

## Public non-tech : zéro jargon, pas de commandes à taper, langage métier.

> ⚠️ **Flux auth sensible + propre au projet.** Implémente bloc par bloc, vérifie le build entre chaque, et teste la connexion (activation 2FA → déconnexion → reconnexion avec code) avant de conclure.

---

## Step 1 - Prérequis (DB + auth users)

- `_check-deps db` → si `db_ok=false`, oriente vers `/add-db` puis stop.
- Confirme que `src/server/auth.ts` contient le marker `users` et que la table `users` existe (schéma). Sinon stop (la cible est l'auth à comptes).
- Installe les libs : `cd <WEB_DIR> && pnpm add otpauth qrcode`.

---

## Step 2 - Schéma : tables 2FA par utilisateur

Ajoute à `src/server/db/schema.ts` (en t'assurant que `text, boolean, timestamp, serial` sont importés depuis `drizzle-orm/pg-core`) :

```ts
/** 2FA par utilisateur (TOTP). */
export const userTwoFactor = createTable("user_two_factor", {
  userId: text("user_id").primaryKey(),
  secret: text("secret").notNull(),
  enabled: boolean("enabled").default(false).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
export const userBackupCode = createTable("user_backup_code", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  codeHash: text("code_hash").notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
});
```

Puis `cd <WEB_DIR> && pnpm db:push`.

---

## Step 3 - Helpers TOTP + accès DB

**`src/lib/totp.ts`** (générique, le secret est passé en argument car il est par-utilisateur) :

```ts
import { TOTP, Secret } from "otpauth";
import { randomBytes } from "crypto";

export function generateTotpSecret(): string { return new Secret({ size: 20 }).base32; }
export function totpUrl(issuer: string, account: string, secret: string): string {
  return new TOTP({ issuer, label: account, algorithm: "SHA1", digits: 6, period: 30, secret: Secret.fromBase32(secret) }).toString();
}
export function verifyTotp(secret: string, token: string): boolean {
  const clean = token.replace(/\s/g, "");
  if (!/^\d{6}$/.test(clean)) return false;
  return new TOTP({ algorithm: "SHA1", digits: 6, period: 30, secret: Secret.fromBase32(secret) }).validate({ token: clean, window: 1 }) !== null;
}
export function generateBackupCodes(): string[] {
  return Array.from({ length: 8 }, () => {
    const h = randomBytes(4).toString("hex").toUpperCase();
    return `${h.slice(0, 4)}-${h.slice(4, 8)}`;
  });
}
```

**`src/lib/user-2fa.ts`** (DB ; réutilise `hashPassword`/`verifyPassword` de `~/lib/password`) :

```ts
import { eq, and, isNull } from "drizzle-orm";
import { db } from "~/server/db";
import { userTwoFactor, userBackupCode } from "~/server/db/schema";
import { hashPassword, verifyPassword } from "~/lib/password";

export async function getUser2fa(userId: string) {
  return (await db.select().from(userTwoFactor).where(eq(userTwoFactor.userId, userId)).limit(1))[0] ?? null;
}
export async function isTwoFactorEnabled(userId: string) {
  return (await getUser2fa(userId))?.enabled ?? false;
}
export async function setPendingSecret(userId: string, secret: string) {
  const existing = await getUser2fa(userId);
  if (existing) await db.update(userTwoFactor).set({ secret, enabled: false }).where(eq(userTwoFactor.userId, userId));
  else await db.insert(userTwoFactor).values({ userId, secret, enabled: false });
}
export async function enableTwoFactor(userId: string) {
  await db.update(userTwoFactor).set({ enabled: true }).where(eq(userTwoFactor.userId, userId));
}
export async function disableTwoFactor(userId: string) {
  await db.delete(userTwoFactor).where(eq(userTwoFactor.userId, userId));
  await db.delete(userBackupCode).where(eq(userBackupCode.userId, userId));
}
export async function replaceBackupCodes(userId: string, codes: string[]) {
  await db.delete(userBackupCode).where(eq(userBackupCode.userId, userId));
  for (const c of codes) await db.insert(userBackupCode).values({ userId, codeHash: await hashPassword(c.toUpperCase()) });
}
export async function consumeUserBackupCode(userId: string, code: string) {
  const norm = code.trim().toUpperCase();
  const rows = await db.select().from(userBackupCode).where(and(eq(userBackupCode.userId, userId), isNull(userBackupCode.usedAt)));
  for (const r of rows) if (await verifyPassword(norm, r.codeHash)) {
    await db.update(userBackupCode).set({ usedAt: new Date() }).where(eq(userBackupCode.id, r.id));
    return true;
  }
  return false;
}
```

---

## Step 4 - Actions serveur d'enrôlement (`src/app/account/two-factor-actions.ts`)

Génère le secret côté serveur, renvoie le **QR (SVG)** pour l'afficher dans le navigateur (jamais le chat). Remplace `<ISSUER>` par le nom du projet.

```ts
"use server";
import QRCode from "qrcode";
import { auth } from "~/server/auth";
import { generateTotpSecret, totpUrl, verifyTotp, generateBackupCodes } from "~/lib/totp";
import { getUser2fa, setPendingSecret, enableTwoFactor, disableTwoFactor, replaceBackupCodes, isTwoFactorEnabled } from "~/lib/user-2fa";

const ISSUER = "<ISSUER>";

export async function start2faSetup() {
  const s = await auth(); const userId = s?.user?.id;
  if (!userId) return { error: "unauthorized" as const };
  if (await isTwoFactorEnabled(userId)) return { error: "already_enabled" as const };
  const secret = generateTotpSecret();
  await setPendingSecret(userId, secret);
  const url = totpUrl(ISSUER, s.user.email ?? "compte", secret);
  const qrSvg = await QRCode.toString(url, { type: "svg", margin: 2, width: 200 });
  return { secret, qrSvg };
}
export async function confirm2faSetup(code: string) {
  const s = await auth(); const userId = s?.user?.id;
  if (!userId) return { error: "unauthorized" as const };
  const row = await getUser2fa(userId);
  if (!row) return { error: "no_setup" as const };
  if (!verifyTotp(row.secret, code)) return { error: "invalid_code" as const };
  await enableTwoFactor(userId);
  const backupCodes = generateBackupCodes();
  await replaceBackupCodes(userId, backupCodes);
  return { enabled: true as const, backupCodes };
}
export async function disable2fa() {
  const s = await auth(); const userId = s?.user?.id;
  if (!userId) return { error: "unauthorized" as const };
  await disableTwoFactor(userId); return { disabled: true as const };
}
export async function regenerateBackupCodes() {
  const s = await auth(); const userId = s?.user?.id;
  if (!userId || !(await isTwoFactorEnabled(userId))) return { error: "not_enabled" as const };
  const backupCodes = generateBackupCodes();
  await replaceBackupCodes(userId, backupCodes);
  return { backupCodes };
}
```

> Vérifie que la session expose `user.id` (l'auth users Hypervibe le fait). Si elle expose un `email` mais pas d'`id`, adapte les helpers pour clé = email.

---

## Step 5 - Section 2FA dans la page Compte

Crée un composant client `src/app/account/two-factor-section.tsx` (« Sécurité - Double authentification ») avec 3 états :
1. **Désactivée** : bouton « Activer ». Au clic → `start2faSetup()` → affiche le **QR (`qrSvg`)** + la clé + un champ « code à 6 chiffres » + bouton « Confirmer » → `confirm2faSetup(code)`.
2. **Confirmation OK** : affiche **une seule fois** les 8 codes de secours (dans le navigateur) avec « note-les maintenant ».
3. **Activée** : badge « activée » + boutons « Désactiver » (`disable2fa`) et « Régénérer les codes » (`regenerateBackupCodes`).

Style : reprend les composants shadcn/ui du projet (Card, Button, Input, toast). Importe la section dans `src/app/account/page.tsx` (passe au composant l'état initial `isTwoFactorEnabled(userId)` calculé côté serveur dans la page).

---

## Step 6 - Étape 2FA au login (le point sensible)

Le flux users se connecte via `signIn("credentials", …)`. Ajoute une étape 2FA **uniquement pour les comptes qui l'ont activée**. Approche recommandée (miroir du mode admin) :

1. Crée une **server action** `loginAction({ email, password, code? })` dans `src/app/signin/actions.ts` :
   - rate-limit (cf. `~/lib/rate-limit`),
   - vérifie email + mot de passe (lookup DB + `verifyPassword`) → si KO `bad_credentials`,
   - si `isTwoFactorEnabled(userId)` : exige `code` (`2fa_required` si absent), vérifie `verifyTotp(secret, code) || consumeUserBackupCode(userId, code)` → `invalid_code` sinon,
   - émet une **preuve signée** (HMAC `AUTH_SECRET`, comme le mode admin : crée un `src/lib/auth-2fa.ts` réduit avec `createLoginProof`/`verifyLoginProof`) et appelle `signIn("credentials", { email, proof, redirect: false })`.
2. Adapte le **provider Credentials** de `src/server/auth.ts` : champ `proof` au lieu de (ou en plus de) `password` ; `authorize` revérifie le mot de passe **ou** valide la preuve `verifyLoginProof`. Garde le lookup DB de l'utilisateur (id, email…).
3. Adapte `src/app/signin/page.tsx` : 2 étapes (email+mdp → si `2fa_required`, champ code), en réutilisant le patron du signin admin (états `credentials`/`2fa`).

> C'est l'unique partie qui touche le cœur de l'auth. Implémente-la avec soin, vérifie le build, et **teste de bout en bout** : activer la 2FA sur un compte test, se déconnecter, se reconnecter (le code doit être demandé), tester un mauvais code, tester un code de secours, et vérifier qu'un compte SANS 2FA se connecte toujours avec mot de passe seul.

---

## Step 7 - CLAUDE.md + résumé

`_update-claude-md` (section `## Double authentification (2FA)` côté users : optionnelle par compte, tables `user_two_factor` / `user_backup_code`, helpers `src/lib/{totp,user-2fa}.ts`, actions `account/two-factor-actions.ts`, étape 2FA au login).

Résumé à l'utilisateur :
> ## ✅ Double authentification disponible pour tes utilisateurs
> Chaque utilisateur peut l'activer depuis sa page **Compte** (« Sécurité ») : il scanne un QR dans **<AUTH_APP>**, confirme un code, et reçoit 8 codes de secours (affichés une fois dans son navigateur). À la connexion suivante, on lui demandera son code après le mot de passe. Les comptes qui ne l'activent pas continuent avec mot de passe seul.

---

## Note d'implémentation

Cette sous-skill est **pilotée par Claude** (pas de script déterministe) car la page Compte et le flux de connexion sont propres au projet. Les secrets/codes ne transitent **jamais par le chat** : l'enrôlement se fait dans le navigateur de l'utilisateur. À **tester sur un vrai projet à auth-users** avant de s'y fier en production.
