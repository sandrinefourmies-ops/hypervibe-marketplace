<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _add-keyring
description: Internal. Met en place le coffre-fort de clés (Bitwarden) sur la machine : installe l'outil, connecte le compte, ouvre la session quotidienne. Invoquée par /start (Étape 3bis) et par les skills qui découvrent un coffre absent (_ensure-vault, _get-secret…). Not meant to be invoked directly by users.
user-invocable: false
---

# _add-keyring - Le coffre-fort de tes clés d'accès

Tu mets en place un coffre-fort chiffré (Bitwarden) où vivront les **clés globales** de l'utilisateur (Cloudflare, Neon, email, etc.) - celles qu'il réutilise sur tous ses projets. Au lieu de traîner en clair dans des variables système, elles sont chiffrées et tu les lis à la demande après un déverrouillage quotidien.

Tu parles **français, simplement, sans jargon**. Pas de "API", "token", "env var" face à l'utilisateur : dis "clés d'accès", "coffre-fort", "mot de passe maître".

> **Vocabulaire de scripts** (interne) : `INSTALL="${CLAUDE_SKILL_DIR}/../../scripts/vault/install-bw.mjs"`, `VAULT="${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs"`, `LAUNCH="${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs"`.

---

## Étape 1 - Détection OS + installation de l'outil

Détecter l'OS silencieusement :
```bash
uname -s 2>/dev/null || echo "Windows"
```
`Darwin`→mac, `MINGW`/`MSYS`/`Windows`→windows, `Linux`→linux.

Installer l'outil Bitwarden (idempotent, ne fait rien s'il est déjà là) :
```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/vault/install-bw.mjs"
```
- `OK` → déjà présent, ne rien dire.
- `INSTALLED...` → dire *"J'ai installé l'outil de coffre-fort."* Le PATH peut ne pas être actif dans le terminal courant - pour la suite de CETTE session, exporter le dossier bin :
  - Windows : `export PATH="$PATH:$HOME/.hypervibe/bin:/c/Users/$USERNAME/.hypervibe/bin"`
  - mac/linux : `export PATH="$PATH:$HOME/.hypervibe/bin"`
- `ERROR: ...` → signaler à l'utilisateur et proposer l'install manuelle officielle (https://bitwarden.com/help/cli/), non bloquant. **Ne JAMAIS improviser toi-même un téléchargement de `bw`/`bw.exe`** (PowerShell `Invoke-WebRequest` ad-hoc, `curl` direct, etc.) : exécuter un binaire externe non scripté déclenche une demande d'autorisation et n'est pas fiable. Si tu penses que l'install a échoué pour une raison transitoire (réseau), relance **le même** `install-bw.mjs` une fois ; sinon, route vers l'install manuelle officielle.

---

## Étape 2 - État actuel du coffre

⚠️ **Deux indicateurs existent, ne les confonds pas** :
- **`node "$VAULT" status`** (la session Hypervibe) = **SEULE source de vérité pour savoir si le coffre est OUVERT** (`unlocked` / `locked` / `expired`). C'est ce qui compte pour lire/écrire des clés.
- **`bw status`** (Bitwarden natif) sert **uniquement** à savoir si un **compte est connecté** sur la machine (`unauthenticated` ou non). ⚠️ Il affiche **toujours `locked`** même quand le coffre Hypervibe est ouvert (le démon `bw` n'a pas de session déverrouillée propre) : **ne JAMAIS s'en servir pour décider si le coffre est ouvert**, sinon tu relancerais un déverrouillage inutile.

**Vérifie D'ABORD si le coffre est déjà ouvert** (le cas le plus fréquent en cours de journée) :
```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" status 2>/dev/null
```
- `unlocked` → **le coffre est déjà ouvert, c'est prêt** : va directement à l'**Étape 6** (ne propose NI login NI unlock).
- `locked` ou `expired` → le coffre n'est pas ouvert : il faut déterminer s'il manque la connexion ou juste le déverrouillage → continue ci-dessous.

**Ensuite seulement**, regarde l'état du compte (login) avec `bw status` (résous le binaire par chemin absolu, le PATH n'est pas garanti) :
```bash
BW="$HOME/.hypervibe/bin/bw.exe"; [ -x "$BW" ] || BW="$HOME/.hypervibe/bin/bw"; [ -x "$BW" ] || BW="$HOME/bin/bw.exe"; [ -x "$BW" ] || BW="bw"
"$BW" status 2>/dev/null
```
- `unauthenticated` → aucun compte connecté sur cette machine (cela ne dit PAS si un compte existe ailleurs) → **Étape 3** (login).
- tout autre statut (`locked`, etc.) → un compte est **déjà connecté**, il manque juste le déverrouillage → **Étape 5** (déverrouillage). **Ne refais PAS de login.**
- sortie **vide / erreur** → l'outil `bw` n'est pas joignable ici. Passe quand même à la suite : les fenêtres (`launch.mjs login/unlock/add`) **réinstallent l'outil automatiquement** s'il manque. Si ça persiste, refaire l'**Étape 1** manuellement.

---

## Étape 3 - A-t-il déjà un compte ? (demander AVANT d'ouvrir quoi que ce soit)

Le statut `unauthenticated` signifie seulement « pas connecté sur cette machine », pas « pas de compte ». **Ne PAS ouvrir la page d'inscription d'office.** D'abord, poser la question via l'outil **AskUserQuestion** :

> **Question** : « As-tu déjà un compte Bitwarden (le coffre-fort) ? »
> - **Oui, en Europe** : compte créé sur `vault.bitwarden.eu` (cas le plus courant). → on passe directement à la connexion (Étape 4, serveur EU).
> - **Oui, aux États-Unis** : compte créé sur `vault.bitwarden.com`. → connexion Étape 4, serveur US.
> - **Non, je n'en ai pas encore** : → on crée le compte (Étape 3bis), puis connexion.
> - **Je ne sais pas** : traiter comme « Non » (on crée un compte EU ; si la connexion échoue plus tard parce qu'un compte existait, on ajustera).

Mémoriser la **région** choisie : elle fixe le `--server` du login.
- Europe ou nouveau compte → `https://vault.bitwarden.eu`
- États-Unis → `https://vault.bitwarden.com`

Selon la réponse :
- **Déjà un compte (EU ou US)** → aller directement à l'**Étape 4** avec le bon serveur.
- **Pas de compte / ne sait pas** → faire l'**Étape 3bis** ci-dessous, puis l'Étape 4 (serveur EU).

---

## Étape 3bis - Créer le compte (uniquement si l'utilisateur n'en a pas)

> **On va te créer un coffre-fort pour tes clés d'accès.** C'est gratuit et ça prend 2 minutes.
>
> 1. Je t'ouvre la page d'inscription. Crée ton compte avec ton email.
> 2. Choisis un **mot de passe maître** solide. Très important : c'est la seule clé du coffre. Si tu l'oublies, personne (même pas Bitwarden) ne peut le récupérer, et tout le contenu serait perdu. **Note-le quelque part hors-ligne** (un papier dans un tiroir).
> 3. Active la **double authentification** (Settings, Security, Two-step Login, via une app type Google Authenticator) : recommandé, ce coffre contient des accès sensibles.

Ouvrir la page d'inscription (région EU, données hébergées en Europe) :
```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/open-url.mjs" "https://vault.bitwarden.eu/#/register" 2>/dev/null
```

Attendre que l'utilisateur confirme avoir créé son compte (et activé la 2FA). Région du compte = EU.

---

## Étape 4 - Connexion (fenêtre dédiée)

> Une fenêtre va s'ouvrir pour te connecter à ton coffre. Saisis ton email puis ton mot de passe maître (tu verras des étoiles s'afficher). **Ces infos restent dans la fenêtre, je ne les vois jamais.**
>
> Si la **double authentification** est activée, un **code** te sera demandé juste après : selon ta configuration il arrive dans ton **appli d'authentification** (Google Authenticator, etc.) ou **par email** (le mail part au moment de la connexion, regarde ta boîte). Recopie le code dans la fenêtre.

Lancer la connexion avec le serveur de la région mémorisée à l'Étape 3 (EU par défaut ; US seulement si l'utilisateur a dit avoir un compte américain) :
```bash
# Europe / nouveau compte :
node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" login --server https://vault.bitwarden.eu
# (compte US : remplacer par --server https://vault.bitwarden.com)
```
La commande **bloque jusqu'à fermeture de la fenêtre et renvoie maintenant le vrai code de sortie** (0 = succès, non-zéro = échec : mauvais mot de passe ou mauvais code 2FA). **Ne JAMAIS supposer la réussite sur la seule fermeture de la fenêtre.** Toujours revérifier avec `bw status` :
- `status` ≠ `unauthenticated` (donc `locked` ou `unlocked`) → connexion réussie, passer à l'Étape 5.
- toujours `unauthenticated` → la connexion a échoué : l'expliquer à l'utilisateur et reproposer (mauvais identifiants ou mauvais code 2FA ; ou mauvaise région : s'il pensait être en EU sans y arriver, retenter avec le serveur US). **Ne pas enchaîner sur l'Étape 5 tant que `bw status` ne confirme pas la connexion.**

---

## Étape 5 - Premier déverrouillage (fenêtre dédiée)

> Dernière étape : on ouvre le coffre pour la journée. Une fenêtre va s'ouvrir - tape ton **mot de passe maître**. Le coffre reste ouvert 12h, donc tu ne le retapes qu'une fois par jour.

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" unlock
```
Bloque jusqu'à fermeture. La fenêtre **s'auto-répare et revérifie l'état avant de déverrouiller** : si l'outil `bw` manque, elle le réinstalle automatiquement ; si elle affiche « Aucun compte connecté » (`bw status` = `unauthenticated`), **ne reboucle PAS sur l'unlock**, retourne à l'**Étape 3** (login) d'abord. Puis confirmer le résultat :
```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" status
```
- `unlocked` → ✅ succès.
- `locked`/`expired` → le déverrouillage n'a pas abouti (mauvais mot de passe) : reproposer l'Étape 5 **une fois**. S'il échoue encore avec « pas connecté », c'est un problème de login (Étape 3), pas d'unlock : ne pas insister sur l'unlock.

---

## Étape 6 - Conclusion

> ✅ **Ton coffre-fort est prêt !**
>
> À partir de maintenant, tes clés d'accès importantes (Cloudflare, base de données, email…) y seront rangées en sécurité. Quand j'en ai besoin, je les lis directement - tu n'as rien à recopier. Une seule chose : **chaque jour, je te demanderai une fois ton mot de passe maître** pour ouvrir le coffre (une petite fenêtre s'ouvrira).

Si `/add-keyring` a été appelée par `/start`, rendre la main à `/start`. Sinon, c'est terminé.

---

## Notes techniques (pour Claude, pas pour l'utilisateur)

- Le coffre stocke **uniquement les clés globales** (réutilisées entre projets). Les secrets propres à UN projet (`DATABASE_URL`, `AUTH_SECRET`…) restent dans le `.env` + Vercel - ne pas les mettre ici.
- Pour LIRE une clé ensuite : suivre le pattern de la skill `_get-secret` (lecture en variable shell + auto-unlock, jamais d'affichage de la valeur).
- Pour AJOUTER une clé : `node "$LAUNCH" add --name <ITEM> --service <S> --fields "f1:secret,f2:text"` (saisie dans la fenêtre, jamais via Claude).
- Session par-utilisateur : `~/.hypervibe/bw-session` (hors dossier plugin, survit aux updates).
