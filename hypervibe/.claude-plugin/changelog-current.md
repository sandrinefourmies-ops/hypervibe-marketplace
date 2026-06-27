<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
## v2.3.1 (23 juin 2026)

### Nouveautés
- **Double authentification (`/add-2fa`)** : ajoute la 2FA (code TOTP d'une appli d'authentification) au login d'un projet. Mode admin (login unique, 2FA obligatoire, secret + codes de secours rangés dans le coffre) ou mode utilisateurs (chacun l'active depuis sa page Compte, secrets en base). Appareil de confiance 24h et déconnexion automatique après inactivité inclus.

### Améliorations
- **2FA plus robuste** : si le projet n'a pas encore de limiteur anti-bruteforce sur le login, il est désormais créé automatiquement à l'installation de la 2FA (plus de build cassé).

### Coulisses
- **Préparation à l'open source** : README repris (licence Apache 2.0 et mention de marque), et suppression des références personnelles, e-mails et chemins en dur dans une dizaine de skills et scripts (check-deps, vault, save-project, add-cron, add-automation, add-email, etc.).
- **Nettoyage typographique** : tirets cadratin remplacés par des tirets simples dans l'ensemble du plugin.
