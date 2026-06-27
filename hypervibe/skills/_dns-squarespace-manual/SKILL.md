<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _dns-squarespace-manual
description: Internal - guide the user click-by-click to change a Squarespace-registered domain's nameservers manually. Squarespace shut down the Google Domains API after the 2024 acquisition - there is no public API for nameserver changes. Triggered by /add-domain when the registrar is Squarespace (typically a legacy Google Domains user).
user-invocable: false
allowed-tools: Read Edit Write Bash
---

# _dns-squarespace-manual - Pointer un domaine Squarespace vers Cloudflare (manuel)

Tu reçois en input : `<domain>`, `<ns1_cloudflare>`, `<ns2_cloudflare>`. Ton job : guider l'utilisateur pour changer les nameservers manuellement dans le panel Squarespace Domains.

## Pourquoi pas d'automation pour Squarespace

Squarespace a racheté Google Domains en 2024 et a **discontinué l'API publique** qui existait du temps de Google. Depuis, aucune méthode programmatique n'est disponible pour les utilisateurs finaux - ni API REST, ni MCP, ni CLI tierce maintenue. Le seul moyen de gérer les domaines Squarespace est leur dashboard web.

→ **Mode manuel uniquement**. Si l'utilisateur veut de l'automation à terme, suggérer une migration vers Cloudflare Registrar / Porkbun / OVH (transfert payant ~10€, mais inclut une année supplémentaire - donc gratuit en pratique).

## Étape 1 - Guider le changement de nameservers

Afficher à l'utilisateur :

> Ton domaine est chez **Squarespace** (très probablement hérité de **Google Domains** racheté en 2024). Squarespace a discontinué l'API - limitation côté eux. On va le faire ensemble :
>
> 1. Connecte-toi sur **https://account.squarespace.com/domains** (ou via le dashboard principal Squarespace → **Domains**)
> 2. Clique sur `<domain>` dans la liste
> 3. Dans le menu de gauche : **DNS** → **Domain Nameservers**
> 4. Bascule de **"Use Squarespace nameservers"** vers **"Use custom nameservers"**
> 5. Si tu vois déjà des nameservers, supprime-les (icône poubelle 🗑️)
> 6. Clique **ADD NAMESERVER** et ajoute :
>    - `<ns1_cloudflare>`
>    - `<ns2_cloudflare>`
> 7. Clique **Save**
> 8. Squarespace demande **ton mot de passe Squarespace** (ou ton **2FA** si activé) - entre-le pour confirmer
>
> Dis-moi quand c'est fait.

Attendre confirmation explicite avant de rendre la main à `add-domain`.

## Étape 2 - Note sur la propagation Squarespace

Squarespace annonce dans son UI *"24-72 heures de propagation"* mais en pratique c'est plutôt **30 min à 4h** pour la plupart des TLDs. Ne pas s'inquiéter si le DNS check (Étape 8 de `add-domain`) tarde - il peut être nécessaire d'attendre jusqu'à 24h pour les TLDs plus lents (notamment pour les domaines issus de Google Domains qui sont en migration registry chez Squarespace).

## Étape 3 - Suggestion de migration (optionnel)

Une fois confirmé, proposer :

> 💡 **Suggestion** : si tu veux pouvoir gérer ce domaine de façon automatisée plus tard (et économiser sur le renouvellement - Squarespace est cher), tu peux le **transférer** vers Cloudflare Registrar (gratuit, prix de gros), Porkbun (très bon prix) ou OVH. Le transfert prend 5-7 jours et coûte ~10€, mais ajoute une année à ton renouvellement → gratuit en pratique.
>
> Pas urgent, tu peux le faire dans 6 mois. Je note dans le `CLAUDE.md` du projet pour ne pas l'oublier ?

Si oui → noter dans le CLAUDE.md du projet via `_update-claude-md` :
- `custom`:
  - heading: `## Action future - migrer le domaine hors Squarespace`
  - body: brief description (raison + procédure générale)

## Retour à add-domain

> ✅ Nameservers du domaine `<domain>` pointés vers Cloudflare. Propagation : 30 min à 4h dans la majorité des cas (Squarespace annonce jusqu'à 72h mais c'est très pessimiste).
