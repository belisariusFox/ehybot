#!/bin/bash
# Script rapido per deploy completo su Hetzner

set -e

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

echo -e "${GREEN}🚀 Quick Deploy EhyBot su Hetzner${NC}"
echo "=========================================="

# Verifica argomenti
if [ -z "$1" ]; then
    echo -e "${RED}❌ Usage: $0 <domain> [gemini_api_key]${NC}"
    echo "   Esempio: $0 ehybot.example.com"
    exit 1
fi

DOMAIN=$1
GEMINI_KEY=$2
APP_DIR="/opt/ehybot"
BACKEND_DIR="$APP_DIR/backend"

echo -e "${YELLOW}Dominio: $DOMAIN${NC}"
echo -e "${YELLOW}Directory: $APP_DIR${NC}"
echo ""

# 1. Crea directory
echo -e "${GREEN}[1/8] Creazione directory...${NC}"
mkdir -p $APP_DIR
mkdir -p $BACKEND_DIR/{uploads,chroma,logs}

# 2. Installa dipendenze sistema (se non già installate)
echo -e "${GREEN}[2/8] Verifica dipendenze sistema...${NC}"
if ! command -v node &> /dev/null; then
    echo "Installa Node.js..."
    curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
    apt install -y nodejs
fi

if ! command -v pm2 &> /dev/null; then
    echo "Installa PM2..."
    npm install -g pm2
fi

if ! command -v psql &> /dev/null; then
    echo "Installa PostgreSQL..."
    apt install -y postgresql postgresql-contrib
    systemctl start postgresql
    systemctl enable postgresql
fi

# 3. Setup database (se non esiste)
echo -e "${GREEN}[3/8] Setup database...${NC}"
DB_EXISTS=$(sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='ehybot'")
if [ "$DB_EXISTS" != "1" ]; then
    echo "Crea database..."
    sudo -u postgres psql << EOF
CREATE DATABASE ehybot;
CREATE USER ehybot WITH PASSWORD '$(openssl rand -base64 32)';
ALTER ROLE ehybot SET client_encoding TO 'utf8';
ALTER ROLE ehybot SET default_transaction_isolation TO 'read committed';
ALTER ROLE ehybot SET timezone TO 'UTC';
GRANT ALL PRIVILEGES ON DATABASE ehybot TO ehybot;
\q
EOF
    echo "Database creato!"
else
    echo "Database già esistente"
fi

# 4. Installa dipendenze backend
echo -e "${GREEN}[4/8] Installazione dipendenze backend...${NC}"
cd $BACKEND_DIR
if [ -f "package.json" ]; then
    npm install --production
else
    echo -e "${RED}❌ package.json non trovato in $BACKEND_DIR${NC}"
    echo "Assicurati di aver copiato i file del progetto"
    exit 1
fi

# 5. Configura .env
echo -e "${GREEN}[5/8] Configurazione .env...${NC}"
if [ ! -f "$BACKEND_DIR/.env" ]; then
    DB_PASSWORD=$(sudo -u postgres psql -t -c "SELECT passwd FROM pg_shadow WHERE usename='ehybot';" 2>/dev/null || echo "")
    if [ -z "$DB_PASSWORD" ]; then
        DB_PASSWORD=$(openssl rand -base64 32)
    fi
    
    JWT_SECRET=$(openssl rand -hex 32)
    
    cat > $BACKEND_DIR/.env << EOF
DATABASE_URL=postgresql://ehybot:$DB_PASSWORD@localhost:5432/ehybot
JWT_SECRET=$JWT_SECRET
GEMINI_API_KEY=${GEMINI_KEY:-CHANGE_ME}
CHROMA_PATH=$BACKEND_DIR/chroma
PORT=3000
NODE_ENV=production
ALLOWED_ORIGINS=https://$DOMAIN
UPLOAD_DIR=$BACKEND_DIR/uploads
EOF
    
    echo -e "${YELLOW}⚠️  File .env creato.${NC}"
    if [ -z "$GEMINI_KEY" ]; then
        echo -e "${YELLOW}⚠️  Aggiungi GEMINI_API_KEY in $BACKEND_DIR/.env${NC}"
    fi
else
    echo ".env già esistente"
fi

# 6. Migrazione database
echo -e "${GREEN}[6/8] Migrazione database...${NC}"
cd $BACKEND_DIR
npm run migrate || echo "Database già migrato o errore"

# 7. Avvia PM2
echo -e "${GREEN}[7/8] Avvio PM2...${NC}"
cd $BACKEND_DIR
pm2 stop ehybot-backend 2>/dev/null || true
pm2 delete ehybot-backend 2>/dev/null || true

if [ -f "ecosystem.config.js" ]; then
    pm2 start ecosystem.config.js
else
    pm2 start src/server.ts \
        --name ehybot-backend \
        --interpreter tsx \
        --instances 1 \
        --max-memory-restart 500M \
        --log logs/pm2.log \
        --error logs/pm2-error.log \
        --out logs/pm2-out.log
fi

pm2 save
pm2 startup systemd | grep -v PM2 | bash || true

# 8. Setup Nginx (se installato)
echo -e "${GREEN}[8/8] Configurazione Nginx...${NC}"
if command -v nginx &> /dev/null; then
    sudo tee /etc/nginx/sites-available/ehybot > /dev/null << EOF
server {
    listen 80;
    server_name $DOMAIN;
    return 301 https://\$server_name\$request_uri;
}

server {
    listen 443 ssl http2;
    server_name $DOMAIN;

    ssl_certificate /etc/letsencrypt/live/$DOMAIN/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/$DOMAIN/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;

    location / {
        root $APP_DIR/dist;
        try_files \$uri \$uri/ /index.html;
    }

    location /widget.js {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
    }

    location /api {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    client_max_body_size 10M;
}
EOF

    sudo ln -sf /etc/nginx/sites-available/ehybot /etc/nginx/sites-enabled/
    sudo nginx -t && sudo systemctl reload nginx || echo "Nginx config da verificare"
    
    echo ""
    echo -e "${YELLOW}⚠️  Configura SSL con:${NC}"
    echo "   sudo certbot --nginx -d $DOMAIN"
else
    echo "Nginx non installato, salta configurazione"
fi

echo ""
echo -e "${GREEN}✅ Deploy completato!${NC}"
echo ""
echo "Prossimi passi:"
echo "1. Verifica .env: nano $BACKEND_DIR/.env"
echo "2. Test backend: curl http://localhost:3000/health"
echo "3. Monitora: pm2 monit"
echo "4. Log: pm2 logs ehybot-backend"
echo ""
echo "Se tutto ok, configura SSL e builda frontend!"


