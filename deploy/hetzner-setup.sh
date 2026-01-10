#!/bin/bash
# Script di setup per server Hetzner EhyBot

set -e

echo "🚀 Setup EhyBot su Hetzner Server"
echo "===================================="

# Colori per output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Variabili
SERVER_IP="91.99.30.95"
DOMAIN="${1:-ehybot.yourdomain.com}"  # Passa dominio come argomento
APP_DIR="/opt/ehybot"
BACKEND_DIR="$APP_DIR/backend"
FRONTEND_DIR="$APP_DIR"
DB_NAME="ehybot"
DB_USER="ehybot"

echo -e "${YELLOW}⚠️  Questo script installerà:${NC}"
echo "   - Node.js 20.x"
echo "   - PostgreSQL"
echo "   - Nginx"
echo "   - PM2"
echo "   - Certbot (SSL)"
echo ""
read -p "Continuare? (y/n) " -n 1 -r
echo
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    exit 1
fi

# 1. Aggiorna sistema
echo -e "${GREEN}[1/10] Aggiornamento sistema...${NC}"
apt update && apt upgrade -y

# 2. Installa dipendenze base
echo -e "${GREEN}[2/10] Installazione dipendenze base...${NC}"
apt install -y curl wget git build-essential

# 3. Installa Node.js 20.x
echo -e "${GREEN}[3/10] Installazione Node.js 20.x...${NC}"
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs
node --version
npm --version

# 4. Installa PostgreSQL
echo -e "${GREEN}[4/10] Installazione PostgreSQL...${NC}"
apt install -y postgresql postgresql-contrib
systemctl start postgresql
systemctl enable postgresql

# Crea database e utente
echo -e "${GREEN}[5/10] Setup database...${NC}"
sudo -u postgres psql << EOF
CREATE DATABASE $DB_NAME;
CREATE USER $DB_USER WITH PASSWORD '$(openssl rand -base64 32)';
ALTER ROLE $DB_USER SET client_encoding TO 'utf8';
ALTER ROLE $DB_USER SET default_transaction_isolation TO 'read committed';
ALTER ROLE $DB_USER SET timezone TO 'UTC';
GRANT ALL PRIVILEGES ON DATABASE $DB_NAME TO $DB_USER;
\q
EOF

# Salva password DB
DB_PASSWORD=$(sudo -u postgres psql -t -c "SELECT passwd FROM pg_shadow WHERE usename='$DB_USER';" | xargs)
echo "Password DB salvata in: $APP_DIR/.db_password"

# 5. Installa PM2 globalmente
echo -e "${GREEN}[6/10] Installazione PM2...${NC}"
npm install -g pm2

# 6. Installa Nginx
echo -e "${GREEN}[7/10] Installazione Nginx...${NC}"
apt install -y nginx

# 7. Installa Certbot per SSL
echo -e "${GREEN}[8/10] Installazione Certbot...${NC}"
apt install -y certbot python3-certbot-nginx

# 8. Crea directory applicazione
echo -e "${GREEN}[9/10] Setup directory applicazione...${NC}"
mkdir -p $APP_DIR
mkdir -p $BACKEND_DIR/uploads
mkdir -p $BACKEND_DIR/chroma

# 9. Setup firewall
echo -e "${GREEN}[10/10] Configurazione firewall...${NC}"
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

echo ""
echo -e "${GREEN}✅ Setup base completato!${NC}"
echo ""
echo "Prossimi passi:"
echo "1. Clona il codice in $APP_DIR"
echo "2. Configura .env nel backend"
echo "3. Esegui migrazione database"
echo "4. Avvia con PM2"
echo "5. Configura Nginx"
echo ""
echo "Usa: ./deploy-app.sh per continuare"


