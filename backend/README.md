# EhyBot Backend

Backend API completo per il servizio chatbot aziendale EhyBot.

## Stack Tecnologico

- **Fastify** - Server HTTP veloce
- **PostgreSQL** - Database relazionale
- **ChromaDB** - Vector store per embeddings
- **Gemini API** - LLM e embeddings
- **JWT** - Autenticazione
- **TypeScript** - Type safety

## Setup

### Prerequisiti

- Node.js 18+
- PostgreSQL 14+
- npm o yarn

### 1. Installazione Dipendenze

```bash
cd backend
npm install
```

### 2. Configurazione Database

Crea un database PostgreSQL:

```sql
CREATE DATABASE ehybot;
```

### 3. Variabili d'Ambiente

Crea un file `.env` nella cartella `backend`:

```bash
# Database
DATABASE_URL=postgresql://user:password@localhost:5432/ehybot

# JWT Secret (genera una chiave casuale sicura)
JWT_SECRET=your-super-secret-jwt-key-change-in-production-min-32-chars

# Gemini API Key
GEMINI_API_KEY=your-gemini-api-key-here

# ChromaDB (opzionale, default: ./chroma)
CHROMA_PATH=./chroma

# Server
PORT=3000
NODE_ENV=development

# CORS Origins (separati da virgola)
ALLOWED_ORIGINS=http://localhost:5173,http://localhost:3000

# Upload directory
UPLOAD_DIR=./uploads
```

### 4. Migrazione Database

Esegui lo schema SQL:

```bash
npm run migrate
```

Oppure manualmente:

```bash
psql ehybot < src/db/schema.sql
```

### 5. Avvio Server

```bash
npm run dev
```

Il server sarà disponibile su `http://localhost:3000`

## API Endpoints

### Autenticazione

- `POST /api/auth/register` - Registrazione nuovo utente
- `POST /api/auth/login` - Login
- `GET /api/auth/me` - Utente corrente (autenticato)

### Bots

- `GET /api/bots` - Lista bot dell'azienda (autenticato)
- `GET /api/bots/:id` - Dettagli bot (autenticato)
- `POST /api/bots` - Crea nuovo bot (autenticato)
- `PATCH /api/bots/:id` - Aggiorna bot (autenticato)

### Documenti

- `POST /api/documents` - Upload documento (multipart/form-data, autenticato)
- `GET /api/bots/:botId/documents` - Lista documenti bot (autenticato)
- `DELETE /api/documents/:id` - Elimina documento (autenticato)

### Chat

- `POST /api/chat/:botId` - Invia messaggio (pubblico, usa publicKey)
- `GET /api/bots/:botId/conversations` - Storico conversazioni (autenticato)

### Widget

- `GET /widget.js` - Script widget embeddable

## Architettura

```
┌─────────────────┐
│  React Frontend │
└────────┬────────┘
         │ REST API
┌────────▼────────┐
│  Fastify Server │
│  - Auth (JWT)   │
│  - Rate Limit   │
└───┬──────┬──────┘
    │      │
┌───▼──┐ ┌─▼────────┐
│PostgreSQL│ │ChromaDB  │
│users     │ │embeddings│
│companies │ └──────────┘
│bots      │
│documents │
│conversations│
└──────────┘
```

## Rate Limiting

Il backend include rate limiting di base:
- 100 richieste per minuto per IP

## Billing

Il sistema include:
- Limiti mensili per azienda (configurabili per piano)
- Tracking messaggi utilizzati
- Reset automatico mensile

## Sviluppo

### Build

```bash
npm run build
```

### Produzione

```bash
npm start
```

## Note

- ChromaDB viene inizializzato automaticamente alla prima richiesta
- Gli embeddings vengono generati usando Gemini `text-embedding-004`
- I documenti vengono chunkati automaticamente (500 token con overlap 50)
- Le conversazioni vengono salvate automaticamente


