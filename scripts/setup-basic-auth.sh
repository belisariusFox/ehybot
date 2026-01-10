#!/bin/bash
# =============================================================================
# SCRIPT SETUP BASIC AUTH - Protezione Sito
# =============================================================================
# Questo script crea un utente e password per proteggere l'intero sito.
# Utile per staging o pre-lancio per nascondere il sito al pubblico.
#
# USO:
#   ./scripts/setup-basic-auth.sh <username> <password>
#
# ESEMPIO:
#   ./scripts/setup-basic-auth.sh admin supersegreto
# =============================================================================

set -e

USERNAME=$1
PASSWORD=$2

if [ -z "$USERNAME" ] || [ -z "$PASSWORD" ]; then
    echo "Uso: $0 <username> <password>"
    exit 1
fi

# Directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
NGINX_CONF="$PROJECT_DIR/deploy/nginx.prod.conf"
HTPASSWD_FILE="$PROJECT_DIR/deploy/.htpasswd"

echo "🔐 Configurazione protezione sito..."

# 1. Genera file .htpasswd (usando openssl o python per compatibilità)
# Format: user:apr1$salt$hash
if command -v openssl >/dev/null 2>&1; then
    PASS_HASH=$(openssl passwd -apr1 "$PASSWORD")
    echo "${USERNAME}:${PASS_HASH}" > "$HTPASSWD_FILE"
else
    # Fallback python
    python3 -c "import crypt; print('${USERNAME}:' + crypt.crypt('${PASSWORD}', crypt.mksalt(crypt.METHOD_MD5)))" > "$HTPASSWD_FILE"
fi

echo "✅ File credenziali creato in: $HTPASSWD_FILE"

# 2. Abilita auth_basic in nginx.conf se non è già attivo
if grep -q "#auth_basic" "$NGINX_CONF"; then
    # Scommenta le linee
    if [[ "$OSTYPE" == "darwin"* ]]; then
        sed -i '' 's/#auth_basic/auth_basic/g' "$NGINX_CONF"
    else
        sed -i 's/#auth_basic/auth_basic/g' "$NGINX_CONF"
    fi
    echo "✅ Abilitata auth_basic in nginx.prod.conf"
else
    echo "ℹ️ auth_basic sembra già attivo o non trovato in nginx.prod.conf"
fi

echo ""
echo "========================================================"
echo "  Sito PROTETTO con password!"
echo "  User: $USERNAME"
echo "  Pass: $PASSWORD"
echo "========================================================"
echo "  Per applicare: docker compose -f docker-compose.prod.yml restart frontend"
echo "  Per rimuovere: ./scripts/remove-basic-auth.sh (crealo o commenta auth_basic in nginx.conf)"
echo "========================================================"
