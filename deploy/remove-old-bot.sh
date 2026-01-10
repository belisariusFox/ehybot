#!/bin/bash
# Script per rimuovere vecchio bot crypto e preparare server

set -e

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

echo -e "${YELLOW}⚠️  Rimozione vecchio bot crypto${NC}"
echo "================================"

# 1. Lista processi PM2
echo -e "${GREEN}[1/4] Processi PM2 attivi:${NC}"
pm2 list

echo ""
read -p "Quale processo vuoi rimuovere? (nome o 'all' per tutti) " BOT_NAME

if [ "$BOT_NAME" = "all" ]; then
    echo -e "${YELLOW}⚠️  Rimozione TUTTI i processi PM2...${NC}"
    pm2 delete all
    pm2 save
else
    pm2 stop $BOT_NAME
    pm2 delete $BOT_NAME
    pm2 save
fi

# 2. Trova directory vecchio bot
echo -e "${GREEN}[2/4] Cerca directory vecchio bot...${NC}"
echo "Directory comuni:"
find /home -type d -name "*crypto*" -o -name "*bot*" 2>/dev/null | head -10
find /opt -type d -name "*crypto*" -o -name "*bot*" 2>/dev/null | head -10

read -p "Vuoi rimuovere qualche directory? (path o 'skip') " DIR_PATH

if [ "$DIR_PATH" != "skip" ] && [ -n "$DIR_PATH" ]; then
    echo -e "${RED}⚠️  ATTENZIONE: Rimuoverai $DIR_PATH${NC}"
    read -p "Confermi? (y/n) " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        rm -rf "$DIR_PATH"
        echo "Directory rimossa"
    fi
fi

# 3. Pulisci Nginx
echo -e "${GREEN}[3/4] Configurazioni Nginx:${NC}"
ls -la /etc/nginx/sites-available/
ls -la /etc/nginx/sites-enabled/

read -p "Vuoi rimuovere qualche config Nginx? (nome file o 'skip') " NGINX_CONFIG

if [ "$NGINX_CONFIG" != "skip" ] && [ -n "$NGINX_CONFIG" ]; then
    sudo rm -f /etc/nginx/sites-enabled/$NGINX_CONFIG
    sudo rm -f /etc/nginx/sites-available/$NGINX_CONFIG
    sudo nginx -t && sudo systemctl reload nginx
    echo "Config Nginx rimossa"
fi

# 4. Pulisci log PM2
echo -e "${GREEN}[4/4] Pulizia log PM2...${NC}"
pm2 flush

echo ""
echo -e "${GREEN}✅ Pulizia completata!${NC}"
echo ""
echo "Server pronto per EhyBot!"
echo "Esegui: ./hetzner-setup.sh per iniziare"


