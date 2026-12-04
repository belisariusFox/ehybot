# EhyBot - Piattaforma Chatbot Aziendale

> solo una prova, niente di più.

Piattaforma completa per creare e gestire chatbot aziendali basati su RAG (Retrieval Augmented Generation).

## 🎯 Caratteristiche

- ✅ **Backend API completo** (Node.js + Fastify)
- ✅ **Database PostgreSQL** con schema multi-tenant
- ✅ **ChromaDB** per vector search e embeddings
- ✅ **Widget JS embeddable** per siti web
- ✅ **Dashboard React** per gestione bot
- ✅ **Autenticazione JWT**
- ✅ **Upload documenti** (PDF, TXT) con estrazione automatica
- ✅ **Rate limiting** e billing base
- ✅ **Conversazioni salvate**

## 🏗️ Architettura

```
┌─────────────────┐
│  React Frontend │  (Dashboard)
└────────┬────────┘
         │ REST API
┌────────▼────────┐
│  Fastify Server │  (Backend API)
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

## 🚀 Setup Rapido

### Prerequisiti

- Node.js 18+
- PostgreSQL 14+
- npm o yarn

### 1. Setup Backend

```bash
cd backend
npm install

# Crea database PostgreSQL
createdb ehybot

# Configura .env (vedi backend/.env.example)
cp .env.example .env
# Modifica DATABASE_URL, JWT_SECRET, GEMINI_API_KEY

# Esegui migrazione
npm run migrate

# Avvia server
npm run dev
```

Il backend sarà disponibile su `http://localhost:3000`

### 2. Setup Frontend

```bash
# Dalla root del progetto
npm install

# Crea .env.local (opzionale, default: http://localhost:3000)
echo "VITE_API_URL=http://localhost:3000" > .env.local

# Avvia frontend
npm run dev
```

Il frontend sarà disponibile su `http://localhost:5173`

### 3. Prima Configurazione

1. Apri `http://localhost:5173`
2. Registra un nuovo account
3. Viene creato automaticamente:
   - Un'azienda (company)
   - Un bot di default
4. Carica documenti nella Knowledge Base
5. Testa la chat
6. Copia il codice widget dalla pagina Integration

## 📦 Struttura Progetto

```
ehybot/
├── backend/              # Backend API
│   ├── src/
│   │   ├── db/          # Database schema e client
│   │   ├── routes/      # API routes
│   │   ├── services/    # Business logic
│   │   └── server.ts    # Entry point
│   └── package.json
├── public/
│   └── widget.js        # Widget JS embeddable
├── pages/               # React pages
├── services/
│   └── api.ts           # Frontend API client
└── package.json
```

## 🔑 Variabili d'Ambiente

### Backend (.env)

```env
DATABASE_URL=postgresql://user:password@localhost:5432/ehybot
JWT_SECRET=your-secret-key-min-32-chars
GEMINI_API_KEY=your-gemini-api-key
CHROMA_PATH=./chroma
PORT=3000
ALLOWED_ORIGINS=http://localhost:5173
UPLOAD_DIR=./uploads
```

### Frontend (.env.local)

```env
VITE_API_URL=http://localhost:3000
```

## 📡 API Endpoints

### Autenticazione
- `POST /api/auth/register` - Registrazione
- `POST /api/auth/login` - Login
- `GET /api/auth/me` - Utente corrente

### Bots
- `GET /api/bots` - Lista bot
- `GET /api/bots/:id` - Dettagli bot
- `POST /api/bots` - Crea bot
- `PATCH /api/bots/:id` - Aggiorna bot

### Documenti
- `POST /api/documents` - Upload documento
- `GET /api/bots/:botId/documents` - Lista documenti
- `DELETE /api/documents/:id` - Elimina documento

### Chat
- `POST /api/chat/:botId` - Invia messaggio (pubblico)
- `GET /api/bots/:botId/conversations` - Storico conversazioni

### Widget
- `GET /widget.js` - Script widget

## 🎨 Widget Integration

Aggiungi al tuo sito web:

```html
<script 
  src="http://localhost:3000/widget.js" 
  data-bot-id="pk_xxxxx"
  data-api-url="http://localhost:3000/api/chat"
></script>
```

Il widget si caricherà automaticamente con una chat bubble.

## 💰 Billing e Limiti

Il sistema include:
- Limiti mensili per azienda (configurabili per piano)
- Tracking messaggi utilizzati
- Reset automatico mensile

Piani predefiniti:
- **Free**: 1000 messaggi/mese
- **Starter**: 5000 messaggi/mese
- **Pro**: 50000 messaggi/mese
- **Enterprise**: 1000000 messaggi/mese

## 🔧 Sviluppo

### Backend

```bash
cd backend
npm run dev      # Development con hot reload
npm run build    # Build produzione
npm start        # Avvia produzione
```

### Frontend

```bash
npm run dev      # Development
npm run build    # Build produzione
npm run preview  # Preview build
```

## 📝 Note

- ChromaDB viene inizializzato automaticamente
- Gli embeddings usano Gemini `text-embedding-004`
- I documenti vengono chunkati automaticamente (500 token, overlap 50)
- Le conversazioni vengono salvate automaticamente
- Il widget supporta sessioni persistenti via sessionStorage

## 🐛 Troubleshooting

### Database non si connette
- Verifica `DATABASE_URL` nel `.env`
- Assicurati che PostgreSQL sia in esecuzione
- Controlla permessi utente database

### Embeddings non funzionano
- Verifica `GEMINI_API_KEY` nel `.env`
- Controlla che la chiave API sia valida
- Verifica che ChromaDB possa scrivere nella directory `CHROMA_PATH`

### Widget non si carica
- Verifica CORS nel backend (`ALLOWED_ORIGINS`)
- Controlla che il `data-bot-id` sia corretto
- Apri console browser per errori

## 📄 Licenza

MIT
