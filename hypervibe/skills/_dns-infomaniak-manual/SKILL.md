<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _dns-infomaniak-manual
description: Internal - guide the user click-by-click to change an Infomaniak-registered domain's nameservers manually. Infomaniak has a clean REST API for DNS records but the registry-level nameserver change endpoint is not publicly documented - manual mode is the only reliable option as of 2026-05. Triggered by /add-domain when the registrar is Infomaniak.
user-invocable: false
allowed-tools: Read Edit Write Bash
---

# _dns-infomaniak-manual - Pointer un domaine Infomaniak vers Cloudflare (manuel)

Tu reçois en input : `<domain>`, `<ns1_cloudflare>`, `<ns2_cloudflare>`. Ton job : guider l'utilisateur pour changer les nameservers manuellement dans le Manager Infomaniak.

## Pourquoi pas d'automation pour Infomaniak

L'API Infomaniak est très propre (Bearer token, REST/JSON, OAuth 2) **mais elle ne documente pas l'endpoint pour changer les nameservers au niveau du registrar**. Vérifié 2026-05 :

- Le portail développeur (https://developer.infomaniak.com/) n'expose que `PUT /2/zones/{zone}/records/{record}` - c'est-à-dire la **gestion des records DNS dans la zone**, pas la délégation NS.
- Les libs publiques (`libdns/infomaniak`, `certbot-dns-infomaniak`, `lego/dns/infomaniak`, le client PHP Ideative) ne font que de la gestion de records - aucune ne change les nameservers.
- Le Manager web le fait clairement (cf. Étape 1 ci-dessous), mais l'endpoint XHR sous-jacent n'est pas public.

→ **Mode manuel uniquement**, le temps qu'Infomaniak publie l'endpoint. Quand ça arrivera, on transformera cette skill en `_dns-infomaniak` automatisée (en gardant le même contrat).

## Étape 1 - Guider le changement de nameservers

Afficher à l'utilisateur :

> Ton domaine est chez **Infomaniak**, qui a une API propre mais ne documente pas (encore) l'endpoint pour changer les nameservers au niveau registrar. On va le faire ensemble en quelques clics - c'est rapide :
>
> 1. Connecte-toi sur **https://manager.infomaniak.com/v3/ng/products/web/domains**
> 2. Clique sur `<domain>` dans la liste de tes domaines
> 3. Dans la barre latérale gauche, clique **Serveurs DNS** (ou *DNS Servers* en anglais)
> 4. Clique le bouton bleu **Modifier les serveurs DNS** (*Modify DNS Servers*)
> 5. Choisis **Serveurs DNS personnalisés** (*Custom Name Servers*)
> 6. Remplace les valeurs par :
>    - Nameserver 1 : `<ns1_cloudflare>`
>    - Nameserver 2 : `<ns2_cloudflare>`
> 7. (Si Infomaniak affiche des champs pour NS3/NS4, laisse-les vides)
> 8. Clique **Enregistrer** (*Save*) → confirme l'avertissement de propagation
>
> Dis-moi quand c'est fait.

Attendre confirmation explicite avant de rendre la main à `add-domain`.

## Étape 2 - Note sur la propagation Infomaniak

Infomaniak indique officiellement *"jusqu'à 48h de propagation"* dans son interface. En pratique, c'est plutôt **15 min à 2h** pour la plupart des TLDs, mais ne pas s'inquiéter si le DNS check (Étape 8 de `add-domain`) tarde - ça peut aller jusqu'à 24h chez eux selon le TLD (notamment `.ch`, `.swiss`, et certains TLDs nationaux).

## Étape 3 (optionnelle) - Setup du Personal Access Token Infomaniak

Si l'utilisateur veut **plus tard** automatiser d'autres opérations Infomaniak (gérer les DNS records, créer des mailboxes, etc.), proposer de configurer un PAT maintenant - ça lui évitera de tout refaire dans 3 mois :

> 💡 **Bonus** (optionnel) : si tu veux pouvoir automatiser d'autres trucs sur ton compte Infomaniak plus tard (DNS records, mailboxes, certificats Let's Encrypt via DNS challenge…), je peux te guider pour créer un token API maintenant. Ça prend 2 min et tu n'auras pas à y repenser.
>
> Tu veux ?

Si **oui** :

> 1. Va sur **https://manager.infomaniak.com/v3/ng/profile/user/token/list**
> 2. Clique **Créer un token** (*Create a token*)
> 3. **Nom** : `Claude Code`
> 4. **Application** : choisis *"API Infomaniak"* (générique - couvre tous les services)
> 5. **Scope** : sélectionne `domain:read`, `dns:read`, `dns:write` (au minimum)
> 6. **Validité** : choisis **Illimitée** (ou 1 an si tu préfères)
> 7. Confirme avec ton mot de passe Infomaniak
> 8. **Copie le token immédiatement** (il ne sera plus affiché ensuite)
> 9. Donne-le moi, je l'enregistre proprement.

Quand l'utilisateur a créé son token, le ranger dans le **coffre-fort** (item `INFOMANIAK`, fenêtre à saisie masquée - la valeur ne passe pas par le chat) :

```bash
VAULT="${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs"
node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" add --name INFOMANIAK --service Infomaniak --fields api_token:secret
```

Puis le charger et le valider :

```bash
export INFOMANIAK_API_TOKEN=$(node "$VAULT" get INFOMANIAK api_token)
HTTP=$(curl -s -o /dev/null -w "%{http_code}" \
  -H "Authorization: Bearer $INFOMANIAK_API_TOKEN" \
  "https://api.infomaniak.com/1/profile")
[ "$HTTP" = "200" ] && echo "VALID" || echo "INVALID (HTTP $HTTP)"
```

Si **INVALID** → ne pas bloquer, juste signaler à l'utilisateur qu'il pourra refaire le PAT plus tard (le changement de NS de l'étape 1 a déjà été fait, donc c'est l'essentiel).

## Retour à add-domain

> ✅ Nameservers du domaine `<domain>` pointés vers Cloudflare. Propagation : 15 min à 2h dans la majorité des cas (Infomaniak peut indiquer jusqu'à 48h dans son UI mais c'est très pessimiste pour les TLDs standards).
