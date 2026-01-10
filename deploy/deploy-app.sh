#!/bin/bash
# Script di deploy applicazione EhyBot

set -e

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

APP_DIR="/opt/ehybot"
BACKEND_DIR="$APP_DIR/backend"
FRONTEND_DIR="$APP_DIR"
DOMAIN="${1:-ehybot.yourdomain.com}"

echo -e "${GREEN}🚀 Deploy EhyBot${NC}"
echo "=================="

# Verifica che siamo nella directory corretta
if [ ! -f "package.json" ]; then
    echo -e "${RED}❌ Esegui questo script dalla root del progetto${NC}"
    exit 1
fi

# 1. Copia file sul server (se eseguito localmente, altrimenti usa git)
echo -e "${GREEN}[1/7] Copia file...${NC}"
if [ -d "$APP_DIR/.git" ]; then
    echo "Aggiornamento da Git..."
    cd $APP_DIR
    git pull
else
    echo "Copia file manualmente o clona da Git"
    echo "git clone https://your-repo.git $APP_DIR"
    exit 1
fi

# 2. Installa dipendenze backend
echo -e "${GREEN}[2/7] Installazione dipendenze backend...${NC}"
cd $BACKEND_DIR
npm install --production

# 3. Installa dipendenze frontend
echo -e "${GREEN}[3/7] Installazione dipendenze frontend...${NC}"
cd $FRONTEND_DIR
npm install
npm run build

# 4. Configura .env backend (se non esiste)
echo -e "${GREEN}[4/7] Configurazione backend...${NC}"
cd $BACKEND_DIR

if [ ! -f ".env" ]; then
    echo "Creazione file .env..."
    cat > .env << EOF
DATABASE_URL=postgresql://ehybot:CHANGE_ME@localhost:5432/ehybot
JWT_SECRET=$(openssl rand -hex 32)
GEMINI_API_KEY=CHANGE_ME
CHROMA_PATH=$BACKEND_DIR/chroma
PORT=3000
NODE_ENV=production
ALLOWED_ORIGINS=https://$DOMAIN
UPLOAD_DIR=$BACKEND_DIR/uploads
EOF
    echo -e "${YELLOW}⚠️  Modifica $BACKEND_DIR/.env con i valori corretti!${NC}"
fi

# 5. Esegui migrazione database
echo -e "${GREEN}[5/7] Migrazione database...${NC}"
cd $BACKEND_DIR
npm run migrate || echo "Database già migrato o errore (controlla manualmente)"

# 6. Setup PM2
echo -e "${GREEN}[6/7] Configurazione PM2...${NC}"
cd $BACKEND_DIR

# Crea directory logs
mkdir -p logs

# Ferma processi esistenti
pm2 stop ehybot-backend 2>/dev/null || true
pm2 delete ehybot-backend 2>/dev/null || true

# Avvia backend con ecosystem config
pm2 start ecosystem.config.js

# Oppure manualmente:
# pm2 start src/server.ts \
#     --name ehybot-backend \
#     --interpreter tsx \
#     --instances 1 \
#     --max-memory-restart 500M

# Salva configurazione PM2
pm2 save

# Setup startup automatico
pm2 startup systemd | grep -v PM2 | bash || true

# 7. Configura Nginx
echo -e "${GREEN}[7/7] Configurazione Nginx...${NC}"
sudo tee /etc/nginx/sites-available/ehybot > /dev/null << EOF
server {
    listen 80;
    server_name $DOMAIN;

    # Redirect HTTP to HTTPS
    return 301 https://\$server_name\$request_uri;
}

server {
    listen 443 ssl http2;
    server_name $DOMAIN;

    ssl_certificate /etc/letsencrypt/live/$DOMAIN/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/$DOMAIN/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;

    # Frontend
    location / {
        root $FRONTEND_DIR/dist;
        try_files \$uri \$uri/ /index.html;
    }

    # Widget JS
    location /widget.js {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_cache_bypass \$http_upgrade;
    }

    # Backend API
    location /api {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_cache_bypass \$http_upgrade;
    }

    # Health check
    location /health {
        proxy_pass http://localhost:3000;
    }

    # Max upload size
    client_max_body_size 10M;
}
EOF

# Abilita sito
sudo ln -sf /etc/nginx/sites-available/ehybot /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default

# Test configurazione
sudo nginx -t

echo ""
echo -e "${GREEN}✅ Deploy completato!${NC}"
echo ""
echo "Prossimi passi:"
echo "1. Modifica $BACKEND_DIR/.env con GEMINI_API_KEY e DATABASE_URL corretti"
echo "2. Riavvia backend: pm2 restart ehybot-backend"
echo "3. Configura SSL: sudo certbot --nginx -d $DOMAIN"
echo "4. Riavvia Nginx: sudo systemctl restart nginx"
echo ""
echo "Monitora con: pm2 monit"

