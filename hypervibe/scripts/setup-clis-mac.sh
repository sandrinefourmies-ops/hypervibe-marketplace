#!/bin/bash
# Hypervibe - Setup CLIs (macOS)
# Opens a new Terminal.app window and installs + connects each CLI sequentially.
# Tracks per-CLI status and displays a dynamic rapport at the end so that
# if the user cancels a login or the install fails, the script tells them
# exactly what's still missing instead of falsely claiming success.
# Neon is handled via REST API + vault key (NEON.api_key) + run-sql helper, not via CLI or MCP.
# Wrangler (Cloudflare) is installed here, but auth = via CLOUDFLARE_API_TOKEN
# env var that /start sets BEFORE launching this script. No `wrangler login`.
#
# Why `npm install -g` and not `pnpm add -g` (despite the pnpm-only rule) :
# this script tourne pendant /start, AVANT que `pnpm setup` ait potentiellement
# été exécuté. À ce moment-là, `pnpm` peut ne pas être sur le PATH ou installer
# dans un dossier hors PATH. `npm` est livré avec Node, donc toujours dispo.
# Une fois /start terminé, les autres skills utilisent bien `pnpm add -g`.

SCRIPT='#!/bin/bash

# Status flags per CLI (KO = not ready, OK = installed + connected)
STATUS_GH=KO
STATUS_VERCEL=KO
STATUS_WRANGLER=KO

echo ""
echo "============================================"
echo " Hypervibe - Installation CLIs"
echo "============================================"

# --- [1/4] GitHub CLI ---
echo ""
echo "=== [1/4] GitHub CLI ==="
if ! command -v gh &>/dev/null; then
    echo "Installation..."
    brew install gh
fi
if ! gh auth status &>/dev/null 2>&1; then
    echo ""
    echo "Connexion GitHub..."
    gh auth login
fi
if gh auth status &>/dev/null 2>&1; then
    STATUS_GH=OK
    echo "[OK] GitHub CLI pret."
fi

# --- [2/4] Vercel CLI ---
echo ""
echo "=== [2/4] Vercel CLI ==="
if ! command -v vercel &>/dev/null; then
    echo "Installation..."
    npm install -g vercel
fi
if ! vercel whoami &>/dev/null 2>&1; then
    echo ""
    echo "Connexion Vercel..."
    vercel login
fi
if vercel whoami &>/dev/null 2>&1; then
    STATUS_VERCEL=OK
    echo "[OK] Vercel CLI pret."
fi

# (Resend CLI retiree : email envoye via API Resend avec la cle du coffre-fort.)

# --- [3/3] Wrangler CLI (Cloudflare - Workers, R2) ---
# No login: wrangler picks up CLOUDFLARE_API_TOKEN env var (set by /start before).
echo ""
echo "=== [4/4] Wrangler CLI (Cloudflare) ==="
if ! command -v wrangler &>/dev/null; then
    echo "Installation..."
    npm install -g wrangler
fi
if wrangler whoami &>/dev/null 2>&1; then
    STATUS_WRANGLER=OK
    echo "[OK] Wrangler CLI pret (token Cloudflare detecte)."
else
    echo ""
    echo "[INFO] Wrangler installe mais le token Cloudflare n'\''est pas encore detecte."
    echo "Reviens dans Claude - il configurera le token via export CLOUDFLARE_API_TOKEN."
fi

# --- Rapport final ---
echo ""
echo "============================================"
echo " Rapport final"
echo "============================================"
print_status() {
    if [ "$2" = "OK" ]; then
        echo "  [OK] $1"
    else
        echo "  [MANQUE] $1 - installation ou connexion incomplete"
    fi
}
print_status "GitHub CLI" "$STATUS_GH"
print_status "Vercel CLI" "$STATUS_VERCEL"
print_status "Wrangler CLI (token Cloudflare)" "$STATUS_WRANGLER"
echo "============================================"
echo ""

if [ "$STATUS_GH" = "OK" ] && [ "$STATUS_VERCEL" = "OK" ] && [ "$STATUS_WRANGLER" = "OK" ]; then
    echo "Tout est installe et connecte !"
    echo "Reviens dans Claude pour continuer."
else
    echo "Certains outils ne sont pas encore prets."
    echo "Reviens dans Claude - il te dira ce qui reste a faire"
    echo "et proposera de relancer ce script pour finir."
fi
echo ""
read -p "Appuie sur Entree pour fermer..."
'

TMP=$(mktemp /tmp/hypervibe-setup-clis.XXXXXX.sh)
echo "$SCRIPT" > "$TMP"
chmod +x "$TMP"
# AppleScript can't handle the bash `'\''` quote-escape idiom (it isn't in single
# quotes here - we're already inside double quotes for `osascript -e`). Pass the
# tempfile path unquoted; mktemp guarantees it's free of spaces/special chars.
osascript -e "tell application \"Terminal\" to do script \"bash $TMP\"" -e "tell application \"Terminal\" to activate"
