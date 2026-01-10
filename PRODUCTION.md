# 🚀 Guida alla Produzione - EhyBot/BotNexus

Questa guida ti accompagna passo dopo passo per portare EhyBot in produzione in modo sicuro e professionale.

---

## 📋 Prerequisiti

Prima di iniziare, assicurati di avere:

- [ ] Un server VPS (Hetzner, DigitalOcean, AWS, etc.) con almeno 2GB RAM
- [ ] Un dominio configurato con DNS puntato all'IP del server
- [ ] Almeno una API key: [Groq](https://console.groq.com/keys) o [DeepSeek](https://platform.deepseek.com/)
- [ ] Accesso SSH al server

---

## 🔧 Fase 1: Preparazione Locale

### 1.1 Genera i Secrets

```bash
cd /path/to/botnexus
chmod +x scripts/generate-secrets.sh
./scripts/generate-secrets.sh
```

Lo script ti chiederà:
- Il tuo dominio (es: `ehybot.tuodominio.com`)
- La tua email (per notifiche SSL)

**Output**: File `.env.production` con JWT_SECRET e POSTGRES_PASSWORD già generati.

### 1.2 Configura le API Keys

Apri `.env.production` e inserisci le tue chiavi API:

```bash
nano .env.production
```

Modifica queste righe:
```
GROQ_API_KEY=gsk-LA_TUA_CHIAVE_VERA
DEEPSEEK_API_KEY=sk-LA_TUA_CHIAVE_VERA
```

### 1.3 Verifica la Configurazione Docker

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production config
```

Se non ci sono errori, sei pronto per il deploy!

---

## 🖥️ Fase 2: Setup del Server

### 2.1 Connettiti al Server

```bash
ssh root@IL_TUO_IP_SERVER
```

### 2.2 Installa Docker (se non presente)

```bash
curl -fsSL https://get.docker.com | sh
systemctl enable docker
systemctl start docker
```

### 2.3 Carica il Progetto sul Server

**Opzione A - Git (consigliato):**
```bash
cd /opt
git clone https://github.com/TUO_UTENTE/botnexus.git ehybot
```

**Opzione B - Upload manuale:**
```bash
# Dal tuo computer locale
cd /path/to/botnexus
tar -czf ehybot.tar.gz --exclude='node_modules' --exclude='.git' --exclude='dist' .
scp ehybot.tar.gz root@IL_TUO_IP_SERVER:/opt/

# Sul server
cd /opt
mkdir ehybot
tar -xzf ehybot.tar.gz -C ehybot
```

### 2.4 Carica il file .env.production

```bash
# Dal tuo computer locale
scp .env.production root@IL_TUO_IP_SERVER:/opt/ehybot/
```

---

## 🔒 Fase 3: SSL e HTTPS

### 3.1 Prima di SSL: Test con HTTP

Prima di configurare SSL, verifica che tutto funzioni:

```bash
cd /opt/ehybot
docker compose -f docker-compose.prod.yml --env-file .env.production up -d
```

Controlla i log:
```bash
docker compose -f docker-compose.prod.yml logs -f
```

### 3.2 Configura SSL

```bash
chmod +x scripts/setup-ssl.sh
./scripts/setup-ssl.sh tuodominio.com tuaemail@email.com
```

### 3.3 Riavvia con SSL

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production up -d
```

---

## ✅ Fase 4: Verifica

### 4.1 Test Health Check

```bash
curl https://tuodominio.com/health
```

Output atteso:
```json
{
  "status": "ok",
  "services": {
    "database": "connected",
    "chromadb": "connected"
  },
  "environment": "production"
}
```

### 4.2 Test Frontend

Apri `https://tuodominio.com` nel browser.

### 4.3 Test API

```bash
curl -X POST https://tuodominio.com/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@test.com","password":"test"}'
```

---

## 💾 Fase 5: Backup

### 5.1 Backup Manuale

```bash
chmod +x scripts/backup.sh
./scripts/backup.sh
```

### 5.2 Backup Automatico (Cron)

```bash
crontab -e
```

Aggiungi questa riga per backup giornaliero alle 3:00:
```
0 3 * * * /opt/ehybot/scripts/backup.sh >> /var/log/ehybot-backup.log 2>&1
```

---

## 📊 Comandi Utili

| Comando | Descrizione |
|---------|-------------|
| `docker compose -f docker-compose.prod.yml ps` | Stato container |
| `docker compose -f docker-compose.prod.yml logs -f backend` | Log backend |
| `docker compose -f docker-compose.prod.yml restart backend` | Riavvia backend |
| `docker compose -f docker-compose.prod.yml down` | Ferma tutto |
| `docker compose -f docker-compose.prod.yml pull && docker compose -f docker-compose.prod.yml up -d --build` | Aggiorna |

---

## 🐛 Troubleshooting

### Backend non parte
```bash
docker compose -f docker-compose.prod.yml logs backend
# Verifica .env.production esiste e ha le variabili corrette
```

### Database connection error
```bash
docker compose -f docker-compose.prod.yml exec postgres psql -U ehybot -d ehybot -c "SELECT 1"
```

### SSL non funziona
```bash
# Verifica che i certificati esistano
ls -la deploy/ssl/
# Verifica configurazione nginx
docker compose -f docker-compose.prod.yml exec frontend nginx -t
```

### ChromaDB non risponde
```bash
docker compose -f docker-compose.prod.yml logs chroma
curl http://localhost:8000/api/v1/heartbeat
```

---

## 🔄 Aggiornamenti

Per aggiornare l'applicazione:

```bash
cd /opt/ehybot
git pull  # Se usi Git

# Rebuild e riavvia
docker compose -f docker-compose.prod.yml --env-file .env.production down
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
```

---

## 📁 Struttura File Produzione

```
/opt/ehybot/
├── .env.production          # Variabili ambiente (NON committare!)
├── docker-compose.prod.yml  # Config Docker produzione
├── deploy/
│   ├── nginx.prod.conf      # Config Nginx
│   └── ssl/                 # Certificati SSL
│       ├── fullchain.pem
│       └── privkey.pem
├── scripts/
│   ├── generate-secrets.sh  # Genera secrets
│   ├── setup-ssl.sh         # Setup Let's Encrypt
│   └── backup.sh            # Backup automatico
└── backups/                 # Directory backup
```

---

## ⚠️ Sicurezza Checklist

- [ ] `.env.production` NON è nel repository Git
- [ ] JWT_SECRET è una stringa random di 64+ caratteri
- [ ] POSTGRES_PASSWORD è una password forte
- [ ] SSL/HTTPS è configurato
- [ ] Firewall permette solo porte 22, 80, 443
- [ ] Backup automatici attivi
- [ ] Rate limiting configurato

---

## 📞 Supporto

Se hai problemi:
1. Controlla i log: `docker compose logs -f`
2. Verifica health check: `curl https://tuodominio.com/health`
3. Controlla spazio disco: `df -h`
4. Controlla memoria: `free -h`

---

**Buon lavoro! 🚀**
