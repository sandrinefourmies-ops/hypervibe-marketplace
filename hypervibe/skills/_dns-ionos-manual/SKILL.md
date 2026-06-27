<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _dns-ionos-manual
description: Internal - guide the user click-by-click to change an IONOS-registered domain's nameservers manually. IONOS has a clean DNS API but no publicly documented endpoint for changing nameservers at the registry level - manual mode is the only reliable option as of 2026-05. Triggered by /add-domain when the registrar is IONOS.
user-invocable: false
allowed-tools: Read Edit Write Bash
---

# _dns-ionos-manual - Pointer un domaine IONOS vers Cloudflare (manuel)

Tu reçois en input : `<domain>`, `<ns1_cloudflare>`, `<ns2_cloudflare>`. Ton job : guider l'utilisateur pour changer les nameservers manuellement dans le panel IONOS.

## Pourquoi pas d'automation pour IONOS

L'API IONOS est très propre **pour la gestion des DNS records** (zones + records) : `https://api.hosting.ionos.com/dns/v1`, auth via `X-API-Key: publicprefix.secret`, JSON propre. Vérifié 2026-05 dans des libs comme [pyonos](https://github.com/aaronlyy/pyonos), [cert-manager-webhook-ionos](https://github.com/fabmade/cert-manager-webhook-ionos), [external-dns-ionos-webhook](https://github.com/ionos-cloud/external-dns-ionos-webhook).

**MAIS** : l'API **Domains** (qui gère la délégation NS au niveau du registrar) n'est pas publiquement documentée - le portail développeur (https://developer.hosting.ionos.com/docs/domains) mentionne son existence mais le contenu est JS-rendered et inaccessible aux scripts. Aucune lib publique ne change les nameservers en API IONOS.

→ **Mode manuel uniquement** pour le changement de NS. Le panel web le fait sans souci.

## Étape 1 - Guider le changement de nameservers

Afficher à l'utilisateur :

> Ton domaine est chez **IONOS** (ex-1&1). L'API IONOS gère bien les DNS records, mais pas (publiquement) le changement de nameservers au niveau registrar. On va le faire ensemble en quelques clics :
>
> 1. Connecte-toi sur **https://www.ionos.fr/** (ou .com / .de selon ton compte)
> 2. Dans la barre de navigation : **Domaines & SSL** → **Domaines**
> 3. Clique sur `<domain>` dans la liste
> 4. Dans l'onglet **DNS** (ou directement bouton **Modifier les serveurs DNS** / "Adjust nameservers")
> 5. Choisis **Utiliser d'autres serveurs DNS** (*Use other nameservers* / *Eigene Nameserver*)
> 6. Remplace par :
>    - Nameserver 1 : `<ns1_cloudflare>`
>    - Nameserver 2 : `<ns2_cloudflare>`
> 7. Laisse NS3/NS4 vides si demandés
> 8. Clique **Enregistrer** (*Save*) → confirme l'avertissement de propagation
>
> Dis-moi quand c'est fait.

Attendre confirmation explicite avant de rendre la main à `add-domain`.

## Étape 2 - Note sur la propagation IONOS

IONOS annonce *"jusqu'à 24h"* mais en pratique c'est plutôt **15 min à 2h** pour les TLDs standards (`.fr`, `.com`, `.eu`, `.org`). Pour les TLDs nationaux plus exotiques (`.de`, `.at`, `.es`), ça peut aller jusqu'à 4h.

## Étape 3 (optionnelle) - Setup de l'API IONOS pour la suite

Si l'utilisateur veut **plus tard** automatiser des DNS records ou des certificats Let's Encrypt sur son compte IONOS, proposer de configurer la clé API maintenant - ça lui évitera de tout refaire dans 3 mois :

> 💡 **Bonus** (optionnel) : si tu veux pouvoir automatiser d'autres trucs sur ton compte IONOS plus tard (DNS records, certificats Let's Encrypt via DNS challenge, gestion zones…), je peux te guider pour créer une clé API maintenant. Ça prend 2 min et tu n'auras pas à y repenser.
>
> Tu veux ?

Si **oui** :

> 1. Va sur **https://developer.hosting.ionos.com/keys**
> 2. Clique **Create New Key**
> 3. **Name** : `Claude Code`
> 4. Clique **Next** → confirme
> 5. La page affiche **2 valeurs** :
>    - **Public Prefix** (court, ~8 caractères)
>    - **Secret** (long, ~64 caractères)
> 6. Copie les **deux immédiatement** (le secret ne sera plus affiché ensuite)
> 7. Donne-les moi.

Quand l'utilisateur a ses 2 valeurs (Public Prefix + Secret), les ranger dans le **coffre-fort** (item `IONOS`, fenêtre à saisie masquée - elles ne passent pas par le chat) :

```bash
VAULT="${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs"
node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" add --name IONOS --service IONOS --fields "prefix:text,secret:secret"
```

Puis reconstruire la clé (format IONOS = `prefix.secret`) et valider :

```bash
API_KEY="$(node "$VAULT" get IONOS prefix).$(node "$VAULT" get IONOS secret)"
HTTP=$(curl -s -o /dev/null -w "%{http_code}" \
  -H "X-API-Key: $API_KEY" \
  "https://api.hosting.ionos.com/dns/v1/zones")
[ "$HTTP" = "200" ] && echo "VALID" || echo "INVALID (HTTP $HTTP)"
```

Si **INVALID** → ne pas bloquer, juste signaler à l'utilisateur qu'il pourra refaire plus tard. Le changement de NS de l'étape 1 est déjà fait, c'est l'essentiel.

## Retour à add-domain

> ✅ Nameservers du domaine `<domain>` pointés vers Cloudflare. Propagation : 15 min à 2h dans la majorité des cas (IONOS annonce jusqu'à 24h mais c'est pessimiste pour les TLDs standards).
