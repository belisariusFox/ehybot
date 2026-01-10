#!/bin/bash
# =============================================================================
# SCRIPT SETUP SSL - Let's Encrypt
# =============================================================================
# Questo script configura SSL con Let's Encrypt per il tuo dominio.
#
# USO (sul server di produzione):
#   chmod +x scripts/setup-ssl.sh
#   ./scripts/setup-ssl.sh tuodominio.com tuaemail@email.com
#
# PREREQUISITI:
# - Server con accesso root
# - Dominio puntato all'IP del server
# - Porta 80 e 443 aperte nel firewall
# =============================================================================

set -e

# Colori
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Argomenti
DOMAIN=${1:-""}
EMAIL=${2:-""}

# Validazione
if [ -z "$DOMAIN" ]; then
    echo -e "${RED}❌ Errore: Dominio richiesto${NC}"
    echo "Uso: $0 <dominio> <email>"
    echo "Esempio: $0 ehybot.com admin@ehybot.com"
    exit 1
fi

if [ -z "$EMAIL" ]; then
    echo -e "${RED}❌ Errore: Email richiesta${NC}"
    echo "Uso: $0 <dominio> <email>"
    exit 1
fi

echo -e "${BLUE}"
echo "=============================================="
echo "  Setup SSL Let's Encrypt"
echo "  Dominio: $DOMAIN"
echo "  Email: $EMAIL"
echo "=============================================="
echo -e "${NC}"

# Directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
SSL_DIR="$PROJECT_DIR/deploy/ssl"

# Verifica se certbot è installato
if ! command -v certbot &> /dev/null; then
    echo -e "${YELLOW}Installando Certbot...${NC}"
    apt update
    apt install -y certbot
fi

# Crea directory per webroot challenge
mkdir -p /var/www/certbot

# Ferma temporaneamente i container per liberare la porta 80
echo -e "${BLUE}Fermando container...${NC}"
cd "$PROJECT_DIR"
docker compose -f docker-compose.prod.yml down 2>/dev/null || true

# Ottieni certificato
echo -e "${BLUE}Richiedendo certificato SSL...${NC}"
certbot certonly \
    --standalone \
    --preferred-challenges http \
    -d "$DOMAIN" \
    -d "www.$DOMAIN" \
    --email "$EMAIL" \
    --agree-tos \
    --non-interactive

# Verifica successo
if [ $? -eq 0 ]; then
    echo -e "${GREEN}✅ Certificato ottenuto con successo!${NC}"
    
    # Copia certificati nella directory del progetto
    mkdir -p "$SSL_DIR"
    cp /etc/letsencrypt/live/$DOMAIN/fullchain.pem "$SSL_DIR/"
    cp /etc/letsencrypt/live/$DOMAIN/privkey.pem "$SSL_DIR/"
    chmod 644 "$SSL_DIR/fullchain.pem"
    chmod 600 "$SSL_DIR/privkey.pem"
    
    echo -e "${GREEN}✅ Certificati copiati in $SSL_DIR${NC}"
    
    # Setup auto-renewal
    echo -e "${BLUE}Configurando auto-rinnovo...${NC}"
    
    # Crea script di rinnovo
    cat > /etc/cron.d/certbot-ehybot << EOF
# Rinnovo automatico SSL per EhyBot
0 3 * * * root certbot renew --quiet --post-hook "cp /etc/letsencrypt/live/$DOMAIN/*.pem $SSL_DIR/ && docker restart ehybot_frontend"
EOF
    
    echo -e "${GREEN}✅ Auto-rinnovo configurato (ogni notte alle 3:00)${NC}"
else
    echo -e "${RED}❌ Errore durante la richiesta del certificato${NC}"
    exit 1
fi

# Aggiorna nginx.conf con il dominio corretto
sed -i "s/server_name _;/server_name $DOMAIN www.$DOMAIN;/g" "$PROJECT_DIR/deploy/nginx.prod.conf"

echo ""
echo -e "${GREEN}=============================================="
echo "  ✅ SSL Configurato con successo!"
echo "=============================================="
echo -e "${NC}"
echo ""
echo "Prossimi passi:"
echo "  1. Riavvia i container: docker compose -f docker-compose.prod.yml --env-file .env.production up -d"
echo "  2. Verifica: curl -I https://$DOMAIN"
echo ""
