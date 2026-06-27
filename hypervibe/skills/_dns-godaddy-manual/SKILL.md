<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _dns-godaddy-manual
description: Internal - guide the user click-by-click to change a GoDaddy-registered domain's nameservers manually. GoDaddy's MCP is search-only (cannot manage DNS), and their Domains API is gated for new users since 2024 - manual mode is the only option. Triggered by /add-domain when the registrar is GoDaddy.
user-invocable: false
allowed-tools: Read Edit Write Bash
---

# _dns-godaddy-manual - Pointer un domaine GoDaddy vers Cloudflare (manuel)

Tu reçois en input : `<domain>`, `<ns1_cloudflare>`, `<ns2_cloudflare>`. Ton job : guider l'utilisateur pour changer les nameservers manuellement dans le panel GoDaddy.

## Pourquoi pas d'automation pour GoDaddy

Contrairement aux autres registrars, **GoDaddy n'a pas d'option d'automation viable** :
- Le **MCP officiel GoDaddy** (developer.godaddy.com/mcp) est **read-only** : il fait juste du domain search/availability check, pas de gestion DNS ni nameservers.
- L'**API Domains** est **gated depuis début 2024** : seuls les comptes existants avec gros volumes peuvent obtenir des clés API.

→ **Mode manuel uniquement**. Si l'utilisateur veut de l'automation à terme, suggérer une migration vers Hostinger / OVH / Namecheap / Cloudflare Registrar (transfert payant ~10€, mais récupéré sur l'année suivante).

## Étape 1 - Guider le changement de nameservers

Afficher à l'utilisateur :

> Ton domaine est chez **GoDaddy** qui ne supporte pas d'automation pour le DNS (limitation côté GoDaddy, pas côté nous). On va le faire ensemble en quelques clics :
>
> 1. Connecte-toi sur **https://account.godaddy.com/products**
> 2. Trouve `<domain>` dans la liste **Tous les produits et services** → **Domaines**
> 3. Clique sur **DNS** à côté de ton domaine
> 4. En haut de la page, onglet **Nameservers**
> 5. Clique **Modifier** (ou "Change")
> 6. Choisis **"Saisir mes propres nameservers"** (Custom)
> 7. Remplace par :
>    - Nameserver 1 : `<ns1_cloudflare>`
>    - Nameserver 2 : `<ns2_cloudflare>`
> 8. Clique **Enregistrer** → confirme l'avertissement
>
> Dis-moi quand c'est fait.

Attendre confirmation explicite avant de rendre la main à `add-domain`.

## Étape 2 - Suggestion de migration (optionnel)

Une fois confirmé, proposer :

> 💡 **Suggestion** : si tu veux pouvoir gérer ce domaine de façon automatisée plus tard (et économiser quelques euros sur le renouvellement), tu peux le **transférer** vers Hostinger, OVH ou Cloudflare Registrar. Le transfert prend 5-7 jours, coûte ~10€, mais l'année de transfert est ajoutée à ton renouvellement (donc gratuit en pratique).
>
> Pas urgent - tu peux le faire dans 6 mois quand tu as 5 minutes. Je le note dans le `CLAUDE.md` du projet pour qu'on ne l'oublie pas ?

Si oui → noter dans le CLAUDE.md du projet via `_update-claude-md` :
- `custom`:
  - heading: `## Action future - migrer le domaine hors GoDaddy`
  - body: brief description (raison + procédure générale)

## Retour à add-domain

> ✅ Nameservers du domaine `<domain>` pointés vers Cloudflare. Propagation : 5-30 min (parfois jusqu'à 24h chez GoDaddy).
