# 🚀 Guida Setup Completa EhyBot

## Checklist Pre-Setup

- [ ] Node.js 18+ installato
- [ ] PostgreSQL 14+ installato e in esecuzione
- [ ] Chiave API Gemini ottenuta da [Google AI Studio](https://makersuite.google.com/app/apikey)

## Step 1: Setup Database

```bash
# Crea database
createdb ehybot

# Oppure con psql
psql -U postgres
CREATE DATABASE ehybot;
\q
```

## Step 2: Setup Backend

```bash
cd backend

# Installa dipendenze
npm install

# Crea file .env
cat > .env << EOF
DATABASE_URL=postgresql://tuouser:tuaPassword@localhost:5432/ehybot
JWT_SECRET=$(openssl rand -hex 32)
GEMINI_API_KEY=la_tua_chiave_gemini
CHROMA_PATH=./chroma
PORT=3000
NODE_ENV=development
ALLOWED_ORIGINS=http://localhost:5173,http://localhost:3000
UPLOAD_DIR=./uploads
EOF

# Esegui migrazione database
npm run migrate

# Avvia server (in un terminale separato)
npm run dev
```

Verifica che il backend funzioni:
```bash
curl http://localhost:3000/health
# Dovrebbe rispondere: {"status":"ok","timestamp":"..."}
```

## Step 3: Setup Frontend

```bash
# Dalla root del progetto
npm install

# Crea .env.local (opzionale, default è http://localhost:3000)
echo "VITE_API_URL=http://localhost:3000" > .env.local

# Avvia frontend (in un altro terminale)
npm run dev
```

Apri `http://localhost:5173` nel browser.

## Step 4: Prima Configurazione

1. **Registrazione**: Clicca su "Registrati" e crea un account
   - Viene creata automaticamente un'azienda
   - Viene creato un bot di default

2. **Carica Documenti**: 
   - Vai su "Knowledge Base"
   - Carica PDF o file di testo
   - Attendi l'indicizzazione (status diventa "Indexed")

3. **Configura Bot**:
   - Vai su "Bot Settings"
   - Personalizza nome, tono, istruzioni
   - Salva

4. **Testa Chat**:
   - Vai su "Test Chat"
   - Fai una domanda basata sui documenti caricati

5. **Integrazione Widget**:
   - Vai su "Integration"
   - Copia il codice script
   - Incollalo in una pagina HTML di test

## Step 5: Test Widget

Crea un file `test-widget.html`:

```html
<!DOCTYPE html>
<html>
<head>
    <title>Test EhyBot Widget</title>
</head>
<body>
    <h1>Test Widget</h1>
    <p>Apri la chat in basso a destra!</p>
    
    <script 
        src="http://localhost:3000/widget.js" 
        data-bot-id="pk_xxxxx"
        data-api-url="http://localhost:3000/api/chat"
    ></script>
</body>
</html>
```

Sostituisci `pk_xxxxx` con il `public_key` del tuo bot (lo trovi nella dashboard o nel database).

## 🔍 Verifica Funzionamento

### Backend
- ✅ Server risponde su `http://localhost:3000/health`
- ✅ Database connesso (controlla log backend)
- ✅ ChromaDB inizializzato (cartella `backend/chroma` creata)

### Frontend
- ✅ Login/Registrazione funziona
- ✅ Upload documenti funziona
- ✅ Chat test funziona
- ✅ Widget si carica

### Database
```sql
-- Verifica dati inseriti
SELECT * FROM users;
SELECT * FROM companies;
SELECT * FROM bots;
SELECT * FROM documents;
```

## 🐛 Problemi Comuni

### "Database connection error"
- Verifica che PostgreSQL sia in esecuzione: `pg_isready`
- Controlla `DATABASE_URL` nel `.env`
- Verifica permessi utente database

### "GEMINI_API_KEY not found"
- Aggiungi la chiave nel file `.env` del backend
- Riavvia il server backend

### "ChromaDB error"
- Verifica che la directory `CHROMA_PATH` sia scrivibile
- Controlla permessi filesystem

### "CORS error" nel browser
- Aggiungi l'URL del frontend in `ALLOWED_ORIGINS` nel `.env` backend
- Riavvia il server backend

### Widget non si carica
- Verifica che il `data-bot-id` sia corretto
- Controlla console browser per errori
- Verifica che il backend sia raggiungibile dall'URL del widget

## 📊 Monitoraggio

### Log Backend
I log di Fastify mostrano tutte le richieste API.

### Database Queries
```sql
-- Messaggi utilizzati questo mese
SELECT c.name, c.used_messages, c.monthly_limit 
FROM companies c;

-- Conversazioni recenti
SELECT b.name, c.user_message, c.created_at 
FROM conversations c
JOIN bots b ON c.bot_id = b.id
ORDER BY c.created_at DESC
LIMIT 10;
```

## 🚀 Produzione

### Backend
1. Imposta `NODE_ENV=production`
2. Usa un JWT_SECRET sicuro (min 32 caratteri)
3. Configura SSL/TLS (nginx reverse proxy)
4. Usa variabili d'ambiente sicure
5. Backup database regolari

### Frontend
1. Build: `npm run build`
2. Servi con nginx o simile
3. Configura CORS correttamente

### Widget
1. Hosta `widget.js` su CDN o server statico
2. Aggiorna `data-api-url` con URL produzione
3. Configura CORS nel backend

## 📝 Note Finali

- Il sistema è multi-tenant: ogni utente ha la sua azienda e bot
- I documenti vengono processati in background (asincrono)
- Le conversazioni vengono salvate automaticamente
- Il rate limiting è configurato a 100 req/min per IP
- I limiti mensili vengono resettati automaticamente

Buon lavoro! 🎉


