#!/bin/bash
# =============================================================================
# SCRIPT GENERAZIONE SECRETS - EhyBot/BotNexus
# =============================================================================
# Questo script genera automaticamente tutti i secrets necessari per la 
# produzione e crea il file .env.production pronto all'uso.
#
# USO:
#   chmod +x scripts/generate-secrets.sh
#   ./scripts/generate-secrets.sh
#
# Dopo l'esecuzione, compila manualmente le API keys (GROQ, DEEPSEEK)
# =============================================================================

set -e  # Exit on error

# Colori per output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}"
echo "=============================================="
echo "  EhyBot - Generatore Secrets Produzione"
echo "=============================================="
echo -e "${NC}"

# Trova la directory del progetto (parent di scripts/)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
ENV_FILE="$PROJECT_DIR/.env.production"

# Controlla se il file esiste già
if [ -f "$ENV_FILE" ]; then
    echo -e "${YELLOW}⚠️  ATTENZIONE: Il file .env.production esiste già!${NC}"
    read -p "Vuoi sovrascriverlo? (s/N): " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Ss]$ ]]; then
        echo -e "${YELLOW}Operazione annullata.${NC}"
        exit 0
    fi
fi

# Genera secrets sicuri
echo -e "${BLUE}Generando secrets sicuri...${NC}"

JWT_SECRET=$(openssl rand -hex 64)
POSTGRES_PASSWORD=$(openssl rand -base64 32 | tr -d '=/+' | head -c 32)

echo -e "${GREEN}✅ JWT_SECRET generato${NC}"
echo -e "${GREEN}✅ POSTGRES_PASSWORD generato${NC}"

# Chiedi informazioni al developer
echo ""
echo -e "${YELLOW}📝 Inserisci le informazioni richieste:${NC}"
echo ""

read -p "Dominio di produzione (es: ehybot.com): " DOMAIN
DOMAIN=${DOMAIN:-"tuodominio.com"}

read -p "Email per Let's Encrypt (per notifiche SSL): " LETSENCRYPT_EMAIL
LETSENCRYPT_EMAIL=${LETSENCRYPT_EMAIL:-"admin@$DOMAIN"}

# Crea il file .env.production
cat > "$ENV_FILE" << EOF
# =============================================================================
# VARIABILI D'AMBIENTE PRODUZIONE - EhyBot/BotNexus
# =============================================================================
# Generato automaticamente il $(date '+%Y-%m-%d %H:%M:%S')
# =============================================================================

# -----------------------------------------------------------------------------
# DATABASE
# -----------------------------------------------------------------------------
POSTGRES_USER=ehybot
POSTGRES_PASSWORD=$POSTGRES_PASSWORD
POSTGRES_DB=ehybot

# -----------------------------------------------------------------------------
# AUTENTICAZIONE
# -----------------------------------------------------------------------------
JWT_SECRET=$JWT_SECRET

# -----------------------------------------------------------------------------
# AI PROVIDERS - COMPILA MANUALMENTE!
# -----------------------------------------------------------------------------
# Groq - https://console.groq.com/keys
GROQ_API_KEY=gsk-INSERISCI_LA_TUA_CHIAVE

# DeepSeek - https://platform.deepseek.com/
DEEPSEEK_API_KEY=sk-INSERISCI_LA_TUA_CHIAVE

# -----------------------------------------------------------------------------
# DOMINI E CORS
# -----------------------------------------------------------------------------
ALLOWED_ORIGINS=https://$DOMAIN,https://www.$DOMAIN
PUBLIC_URL=https://$DOMAIN

# -----------------------------------------------------------------------------
# CONFIGURAZIONE
# -----------------------------------------------------------------------------
PORT=3000
MAX_UPLOAD_SIZE_MB=10
LETSENCRYPT_EMAIL=$LETSENCRYPT_EMAIL

# -----------------------------------------------------------------------------
# BACKUP
# -----------------------------------------------------------------------------
BACKUP_DIR=/opt/ehybot/backups
BACKUP_RETENTION_DAYS=7
EOF

echo ""
echo -e "${GREEN}=============================================="
echo "  ✅ File .env.production creato con successo!"
echo "=============================================="
echo -e "${NC}"
echo ""
echo -e "${YELLOW}⚠️  AZIONE RICHIESTA:${NC}"
echo "   Apri il file .env.production e inserisci le tue API keys:"
echo ""
echo -e "   ${BLUE}GROQ_API_KEY${NC} - Ottieni da: https://console.groq.com/keys"
echo -e "   ${BLUE}DEEPSEEK_API_KEY${NC} - Ottieni da: https://platform.deepseek.com/"
echo ""
echo -e "${GREEN}Prossimi passi:${NC}"
echo "   1. nano $ENV_FILE   # Modifica le API keys"
echo "   2. docker compose -f docker-compose.prod.yml --env-file .env.production up -d"
echo ""
echo -e "${RED}⛔ IMPORTANTE: Non committare .env.production nel repository!${NC}"
echo ""

# Verifica che .env.production sia nel .gitignore
GITIGNORE="$PROJECT_DIR/.gitignore"
if [ -f "$GITIGNORE" ]; then
    if ! grep -q ".env.production" "$GITIGNORE"; then
        echo ".env.production" >> "$GITIGNORE"
        echo -e "${GREEN}✅ Aggiunto .env.production al .gitignore${NC}"
    fi
else
    echo ".env.production" > "$GITIGNORE"
    echo -e "${GREEN}✅ Creato .gitignore con .env.production${NC}"
fi

echo -e "${GREEN}Fatto! 🚀${NC}"
