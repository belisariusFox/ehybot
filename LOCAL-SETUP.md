# 💻 Setup Locale EhyBot

## 🏗️ Stack Tecnologico

### Frontend
- **React 19** - Framework UI
- **TypeScript** - Type safety
- **Vite** - Build tool e dev server
- **React Router** - Routing
- **Tailwind CSS** (implicito, classi utility)

### Backend
- **Node.js 18+** - Runtime JavaScript
- **Fastify** - Web framework (alternativa a Express, più veloce)
- **TypeScript** - Type safety
- **PostgreSQL** - Database relazionale
- **ChromaDB** - Vector database per embeddings
- **Gemini API** - LLM e embeddings (Google)

### Database & Storage
- **PostgreSQL** - Utenti, aziende, bot, documenti, conversazioni
- **ChromaDB** - Vector store per embeddings (file-based)
- **File System** - Upload documenti

## 📋 Prerequisiti

### Obbligatori
- **Node.js 18+** ([Download](https://nodejs.org/))
- **npm** (viene con Node.js)
- **PostgreSQL 14+** ([Download](https://www.postgresql.org/download/))

### Opzionali (ma consigliati)
- **Git** - Per clonare il progetto
- **VS Code** - Editor consigliato

## 🚀 Setup Locale Completo

### Step 1: Clona/Prepara Progetto

```bash
# Se hai già il progetto
cd ehybot---corporate-ai-chatbot-platform

# Oppure clona da Git (se hai un repo)
git clone https://your-repo.git ehybot
cd ehybot
```

### Step 2: Installa PostgreSQL

#### macOS (Homebrew)
```bash
brew install postgresql@14
brew services start postgresql@14
```

#### Linux (Ubuntu/Debian)
```bash
sudo apt update
sudo apt install postgresql postgresql-contrib
sudo systemctl start postgresql
```

#### Windows
- Scarica installer da [postgresql.org](https://www.postgresql.org/download/windows/)
- Installa e avvia servizio

#### Crea Database
```bash
# macOS/Linux
createdb ehybot

# Oppure con psql
psql postgres
CREATE DATABASE ehybot;
\q
```

### Step 3: Setup Backend

```bash
cd backend

# Installa dipendenze
npm install

# Crea file .env
cp .env.example .env
# Oppure crea manualmente:
```

Crea `backend/.env`:
```env
DATABASE_URL=postgresql://tuouser:tuapassword@localhost:5432/ehybot
JWT_SECRET=dev-secret-key-change-in-production
GEMINI_API_KEY=la_tua_chiave_gemini_qui
CHROMA_PATH=./chroma
PORT=3000
NODE_ENV=development
ALLOWED_ORIGINS=http://localhost:5173,http://localhost:3000
UPLOAD_DIR=./uploads
```

**Nota**: 
- Sostituisci `tuouser` e `tuapassword` con le tue credenziali PostgreSQL
- Ottieni chiave Gemini da [Google AI Studio](https://makersuite.google.com/app/apikey)

```bash
# Esegui migrazione database
npm run migrate

# Avvia backend (in un terminale)
npm run dev
```

Backend sarà su: `http://localhost:3000`

### Step 4: Setup Frontend

```bash
# Dalla root del progetto (non da backend/)
cd ..

# Installa dipendenze
npm install

# Crea .env.local (opzionale, default è http://localhost:3000)
echo "VITE_API_URL=http://localhost:3000" > .env.local

# Avvia frontend (in un altro terminale)
npm run dev
```

Frontend sarà su: `http://localhost:5173`

### Step 5: Test

1. Apri `http://localhost:5173`
2. Registra un account
3. Carica un documento
4. Testa la chat

## 🎯 Comandi Utili

### Backend
```bash
cd backend

npm run dev          # Development con hot reload
npm run build        # Build produzione
npm start           # Avvia build produzione
npm run migrate     # Esegui migrazione database
```

### Frontend
```bash
# Dalla root
npm run dev         # Development server
npm run build       # Build produzione
npm run preview     # Preview build
```

### Database
```bash
# Connetti a database
psql ehybot

# Query utili
SELECT * FROM users;
SELECT * FROM companies;
SELECT * FROM bots;
SELECT COUNT(*) FROM conversations;
```

## 🔧 Troubleshooting

### "Cannot find module"
```bash
# Reinstalla dipendenze
rm -rf node_modules package-lock.json
npm install
```

### "Database connection error"
```bash
# Verifica PostgreSQL in esecuzione
# macOS
brew services list

# Linux
sudo systemctl status postgresql

# Verifica DATABASE_URL nel .env
```

### "Port 3000 already in use"
```bash
# Trova processo
lsof -i :3000
# Kill processo
kill -9 <PID>

# Oppure cambia porta in .env
PORT=3001
```

### "GEMINI_API_KEY not found"
- Aggiungi chiave in `backend/.env`
- Riavvia backend

### Frontend non si connette al backend
- Verifica che backend sia su `http://localhost:3000`
- Controlla `VITE_API_URL` in `.env.local`
- Verifica CORS in `backend/.env` (`ALLOWED_ORIGINS`)

## 📁 Struttura Progetto

```
ehybot/
├── backend/              # Backend Node.js
│   ├── src/
│   │   ├── db/          # Database
│   │   ├── routes/      # API routes
│   │   ├── services/    # Business logic
│   │   └── server.ts    # Entry point
│   ├── .env             # Config backend
│   └── package.json
├── pages/                # React pages
├── services/
│   └── api.ts           # Frontend API client
├── public/
│   └── widget.js        # Widget embeddable
├── .env.local           # Config frontend (opzionale)
└── package.json
```

## 🎨 Sviluppo

### Hot Reload
- **Backend**: `npm run dev` usa `tsx watch` - auto-reload su cambi file
- **Frontend**: Vite ha hot reload automatico

### Debug
```bash
# Backend logs
cd backend
npm run dev  # Vedi log in console

# Frontend
# Apri DevTools browser (F12)
# Console mostra errori API
```

### Test API
```bash
# Health check
curl http://localhost:3000/health

# Test registrazione
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"test@test.com","password":"test123","name":"Test"}'
```

## 🚀 Produzione Locale (Test)

### Build Frontend
```bash
npm run build
# Output in: dist/
```

### Avvia Backend Produzione
```bash
cd backend
npm run build
npm start
```

### Servi Frontend
```bash
# Con Vite preview
npm run preview

# Oppure con server statico
npx serve dist
```

## 📝 Note

- **ChromaDB**: Si crea automaticamente in `backend/chroma/` alla prima richiesta
- **Upload**: File salvati in `backend/uploads/`
- **Log**: Backend logga in console (PM2 in produzione)
- **Database**: SQLite non supportato, serve PostgreSQL

## ✅ Checklist Setup

- [ ] Node.js 18+ installato
- [ ] PostgreSQL installato e in esecuzione
- [ ] Database `ehybot` creato
- [ ] Backend `.env` configurato
- [ ] Chiave Gemini API aggiunta
- [ ] Dipendenze backend installate (`cd backend && npm install`)
- [ ] Migrazione database eseguita (`npm run migrate`)
- [ ] Backend avviato (`npm run dev`)
- [ ] Dipendenze frontend installate (`npm install`)
- [ ] Frontend avviato (`npm run dev`)
- [ ] Test registrazione/login funziona

**Pronto per sviluppare! 🎉**

