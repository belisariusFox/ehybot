#!/bin/bash
# =============================================================================
# SCRIPT BACKUP - PostgreSQL, ChromaDB, Uploads
# =============================================================================
# Esegui backup completo di tutti i dati di EhyBot.
#
# USO:
#   chmod +x scripts/backup.sh
#   ./scripts/backup.sh              # Backup completo
#   ./scripts/backup.sh --db-only    # Solo database
#
# CONFIGURAZIONE:
#   Imposta BACKUP_DIR e BACKUP_RETENTION_DAYS in .env.production
# =============================================================================

set -e

# Colori
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

# Carica variabili d'ambiente
if [ -f "$PROJECT_DIR/.env.production" ]; then
    source "$PROJECT_DIR/.env.production"
fi

# Defaults
BACKUP_DIR=${BACKUP_DIR:-"$PROJECT_DIR/backups"}
BACKUP_RETENTION_DAYS=${BACKUP_RETENTION_DAYS:-7}
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_NAME="ehybot_backup_$TIMESTAMP"
BACKUP_PATH="$BACKUP_DIR/$BACKUP_NAME"

# Opzioni
DB_ONLY=false
if [ "$1" == "--db-only" ]; then
    DB_ONLY=true
fi

echo -e "${BLUE}"
echo "=============================================="
echo "  EhyBot - Backup"
echo "  Data: $(date)"
echo "  Destinazione: $BACKUP_PATH"
echo "=============================================="
echo -e "${NC}"

# Crea directory backup
mkdir -p "$BACKUP_PATH"

# -------------------------------------------------------------------------
# BACKUP POSTGRESQL
# -------------------------------------------------------------------------
echo -e "${BLUE}📦 Backup PostgreSQL...${NC}"

# Trova il container PostgreSQL
PG_CONTAINER=$(docker ps --filter "name=postgres" --format "{{.Names}}" | head -1)

if [ -z "$PG_CONTAINER" ]; then
    echo -e "${RED}❌ Container PostgreSQL non trovato${NC}"
    exit 1
fi

# Esegui pg_dump
docker exec "$PG_CONTAINER" pg_dump -U "${POSTGRES_USER:-ehybot}" "${POSTGRES_DB:-ehybot}" > "$BACKUP_PATH/database.sql"
gzip "$BACKUP_PATH/database.sql"

echo -e "${GREEN}✅ Database salvato: database.sql.gz${NC}"

if [ "$DB_ONLY" = true ]; then
    echo -e "${GREEN}Backup database completato!${NC}"
    echo "Path: $BACKUP_PATH"
    exit 0
fi

# -------------------------------------------------------------------------
# BACKUP CHROMADB
# -------------------------------------------------------------------------
echo -e "${BLUE}📦 Backup ChromaDB...${NC}"

# ChromaDB salva i dati in un volume Docker
docker run --rm \
    -v ehybot_chroma_data:/source:ro \
    -v "$BACKUP_PATH":/backup \
    alpine tar czf /backup/chroma_data.tar.gz -C /source . 2>/dev/null || {
        echo -e "${YELLOW}⚠️ ChromaDB backup skipped (volume non trovato)${NC}"
    }

if [ -f "$BACKUP_PATH/chroma_data.tar.gz" ]; then
    echo -e "${GREEN}✅ ChromaDB salvato: chroma_data.tar.gz${NC}"
fi

# -------------------------------------------------------------------------
# BACKUP UPLOADS
# -------------------------------------------------------------------------
echo -e "${BLUE}📦 Backup Uploads...${NC}"

docker run --rm \
    -v ehybot_uploads:/source:ro \
    -v "$BACKUP_PATH":/backup \
    alpine tar czf /backup/uploads.tar.gz -C /source . 2>/dev/null || {
        echo -e "${YELLOW}⚠️ Uploads backup skipped (volume non trovato)${NC}"
    }

if [ -f "$BACKUP_PATH/uploads.tar.gz" ]; then
    echo -e "${GREEN}✅ Uploads salvati: uploads.tar.gz${NC}"
fi

# -------------------------------------------------------------------------
# METADATA
# -------------------------------------------------------------------------
cat > "$BACKUP_PATH/metadata.json" << EOF
{
    "timestamp": "$TIMESTAMP",
    "date": "$(date -Iseconds)",
    "version": "1.0",
    "contents": {
        "database": "database.sql.gz",
        "chroma": "chroma_data.tar.gz",
        "uploads": "uploads.tar.gz"
    },
    "restore_command": "scripts/restore.sh $BACKUP_NAME"
}
EOF

# -------------------------------------------------------------------------
# PULIZIA VECCHI BACKUP
# -------------------------------------------------------------------------
echo -e "${BLUE}🧹 Pulizia backup vecchi (> $BACKUP_RETENTION_DAYS giorni)...${NC}"

find "$BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d -mtime +$BACKUP_RETENTION_DAYS -exec rm -rf {} \; 2>/dev/null

DELETED_COUNT=$(find "$BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d -mtime +$BACKUP_RETENTION_DAYS 2>/dev/null | wc -l)
echo -e "${GREEN}✅ Rimossi $DELETED_COUNT backup vecchi${NC}"

# -------------------------------------------------------------------------
# SUMMARY
# -------------------------------------------------------------------------
BACKUP_SIZE=$(du -sh "$BACKUP_PATH" | cut -f1)

echo ""
echo -e "${GREEN}=============================================="
echo "  ✅ Backup Completato!"
echo "=============================================="
echo -e "${NC}"
echo "  Path: $BACKUP_PATH"
echo "  Size: $BACKUP_SIZE"
echo ""
echo "  Contenuto:"
ls -lh "$BACKUP_PATH"
echo ""
echo "  Per ripristinare: ./scripts/restore.sh $BACKUP_NAME"
echo ""
