# ⚡ Quick Start Locale

## Stack Tecnologico

**Frontend:**
- React 19 + TypeScript + Vite
- Porta: `5173`

**Backend:**
- Node.js + Fastify + TypeScript
- Porta: `3000`
- Database: PostgreSQL
- Vector DB: ChromaDB (file-based)

## 🚀 Setup Rapido (5 minuti)

### 1. Prerequisiti
```bash
# Verifica Node.js
node --version  # Deve essere 18+

# Installa PostgreSQL (se non presente)
# macOS:
brew install postgresql@14
brew services start postgresql@14

# Linux:
sudo apt install postgresql postgresql-contrib
```

### 2. Database
```bash
createdb ehybot
```

### 3. Backend
```bash
cd backend

# Installa
npm install

# Crea .env
cat > .env << EOF
DATABASE_URL=postgresql://$(whoami)@localhost:5432/ehybot
JWT_SECRET=dev-secret-key
GEMINI_API_KEY=la_tua_chiave_gemini
CHROMA_PATH=./chroma
PORT=3000
NODE_ENV=development
ALLOWED_ORIGINS=http://localhost:5173
UPLOAD_DIR=./uploads
EOF

# Migra database
npm run migrate

# Avvia (terminal 1)
npm run dev
```

### 4. Frontend
```bash
# Dalla root (non da backend/)
cd ..

# Installa
npm install

# Avvia (terminal 2)
npm run dev
```

### 5. Apri Browser
```
http://localhost:5173
```

## ✅ Verifica

- Backend: `http://localhost:3000/health` → `{"status":"ok"}`
- Frontend: `http://localhost:5173` → Dashboard

## 📝 Note

- **Gemini API Key**: Ottieni da [Google AI Studio](https://makersuite.google.com/app/apikey)
- **Porte**: Frontend 5173, Backend 3000
- **Database**: PostgreSQL obbligatorio (non SQLite)

Guida completa: vedi `LOCAL-SETUP.md`

