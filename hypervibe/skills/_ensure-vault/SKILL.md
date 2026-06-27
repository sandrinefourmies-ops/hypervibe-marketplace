<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _ensure-vault
description: Internal preflight - make sure the Bitwarden vault is unlocked before a skill reads any global key. Run at the start of every skill that will consume a vault secret (Cloudflare, Neon, Resend/Brevo, Hostinger, Anthropic…), so the unlock window pops once up-front instead of a key-read silently failing mid-flow. Not meant to be invoked directly by users.
user-invocable: false
---

# _ensure-vault - préflight "le coffre est ouvert"

À exécuter **au début** de toute skill qui va lire une clé du coffre-fort. But : ouvrir la fenêtre de déverrouillage **une fois en amont** plutôt que de laisser une lecture de clé échouer silencieusement plus tard (cas notamment des scripts qui passent par `readUserEnv`, qui renvoie `null` sans signaler "verrouillé").

Comme le coffre reste ouvert 12h, ce préflight ne déclenche une fenêtre qu'**une fois par jour**, au premier besoin.

## Snippet (à exécuter tel quel)

```bash
VAULT="${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs"
ST=$(node "$VAULT" status 2>/dev/null)
echo "vault:$ST"
```

Selon `ST` :

- **`unlocked`** → coffre prêt, continuer la skill normalement.
- **`locked` ou `expired`** → prévenir l'user dans le chat, puis ouvrir la fenêtre de déverrouillage (bloquante), puis re-vérifier :
  > "Ton coffre-fort de clés est fermé - une fenêtre va s'ouvrir pour ton mot de passe maître (une fois par jour)."
  ```bash
  node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" unlock
  node "$VAULT" status   # doit renvoyer "unlocked"
  ```
- **Sortie vide / erreur** (pas de `bw`, aucun compte connecté → coffre jamais configuré) → le coffre n'existe pas encore : **déléguer à `_add-keyring`** (installe bw + crée le compte + login + unlock), puis re-vérifier. Si l'user refuse de configurer le coffre, le signaler et arrêter proprement (la skill ne pourra pas récupérer ses clés).

## Quand l'utiliser

Toute skill qui, directement ou via un script (`check-deps`, `setup-db`, `setup-email`, `wrangler-env-init`, `quotas-fetch`, `count-cf-cron-slots`, `gsc-token`, `run-sql`…), va avoir besoin d'une clé globale (Cloudflare, Neon, Resend/Brevo, Hostinger, Anthropic). Le faire **avant** le gros du travail.

(Note : les helpers de lecture restent non-interactifs - ils n'ouvrent jamais de fenêtre eux-mêmes. C'est ce préflight, orchestré par Claude, qui garantit que le coffre est ouvert au bon moment.)
