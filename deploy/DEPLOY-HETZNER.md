# 🚀 Deploy EhyBot su Server Hetzner

## Server Info
- **IP**: 91.99.30.95
- **IPv6**: 2a01:4f8:1c1a:3a7a::/64
- **Specs**: 2 vCPU, 2GB RAM, 40GB Disk

## 📋 Step 1: Preparazione Server

### Connettiti al server
```bash
ssh root@91.99.30.95
# oppure
ssh root@[2a01:4f8:1c1a:3a7a::]
```

### Rimuovi vecchio bot crypto
```bash
# Vedi processi PM2 attivi
pm2 list

# Ferma e rimuovi il vecchio bot
pm2 stop <nome-bot>
pm2 delete <nome-bot>
pm2 save

# Opzionale: rimuovi directory vecchio bot
rm -rf /path/to/old/bot
```

Oppure usa lo script:
```bash
chmod +x deploy/remove-old-bot.sh
./deploy/remove-old-bot.sh
```

## 📦 Step 2: Setup Base Sistema

### Opzione A: Script automatico (consigliato)
```bash
# Carica script sul server
scp deploy/hetzner-setup.sh root@91.99.30.95:/root/
ssh root@91.99.30.95
chmod +x hetzner-setup.sh
./hetzner-setup.sh yourdomain.com
```

### Opzione B: Manuale

#### 1. Aggiorna sistema
```bash
apt update && apt upgrade -y
```

#### 2. Installa Node.js 20.x
```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs
node --version  # Dovrebbe essere v20.x
```

#### 3. Installa PostgreSQL
```bash
apt install -y postgresql postgresql-contrib
systemctl start postgresql
systemctl enable postgresql
```

#### 4. Crea database
```bash
sudo -u postgres psql
```

```sql
CREATE DATABASE ehybot;
CREATE USER ehybot WITH PASSWORD 'password_sicura_qui';
ALTER ROLE ehybot SET client_encoding TO 'utf8';
ALTER ROLE ehybot SET default_transaction_isolation TO 'read committed';
ALTER ROLE ehybot SET timezone TO 'UTC';
GRANT ALL PRIVILEGES ON DATABASE ehybot TO ehybot;
\q
```

#### 5. Installa PM2
```bash
npm install -g pm2
```

#### 6. Installa Nginx
```bash
apt install -y nginx
```

#### 7. Installa Certbot (SSL)
```bash
apt install -y certbot python3-certbot-nginx
```

## 📥 Step 3: Deploy Applicazione

### Opzione A: Git (consigliato)
```bash
cd /opt
git clone https://github.com/tuorepo/ehybot.git
cd ehybot
```

### Opzione B: Upload file
```bash
# Dal tuo computer locale
cd /path/to/ehybot
tar -czf ehybot.tar.gz --exclude='node_modules' --exclude='.git' .
scp ehybot.tar.gz root@91.99.30.95:/opt/

# Sul server
cd /opt
tar -xzf ehybot.tar.gz
mv ehybot---corporate-ai-chatbot-platform ehybot
```

### Esegui deploy script
```bash
cd /opt/ehybot
chmod +x deploy/deploy-app.sh
./deploy/deploy-app.sh yourdomain.com
```

## ⚙️ Step 4: Configurazione

### Backend .env
```bash
cd /opt/ehybot/backend
nano .env
```

Configura con:
```env
DATABASE_URL=postgresql://ehybot:tua_password@localhost:5432/ehybot
JWT_SECRET=genera_con_openssl_rand_hex_32
GEMINI_API_KEY=la_tua_chiave_gemini
CHROMA_PATH=/opt/ehybot/backend/chroma
PORT=3000
NODE_ENV=production
ALLOWED_ORIGINS=https://yourdomain.com
UPLOAD_DIR=/opt/ehybot/backend/uploads
```

### Genera JWT_SECRET
```bash
openssl rand -hex 32
```

### Esegui migrazione database
```bash
cd /opt/ehybot/backend
npm run migrate
```

## 🚀 Step 5: Avvio Applicazione

### Avvia backend con PM2
```bash
cd /opt/ehybot/backend
pm2 start src/server.ts \
    --name ehybot-backend \
    --interpreter tsx \
    --instances 2 \
    --max-memory-restart 500M

pm2 save
pm2 startup systemd
```

### Build frontend
```bash
cd /opt/ehybot
npm install
npm run build
```

## 🌐 Step 6: Configurazione Nginx

### Crea config Nginx
```bash
sudo nano /etc/nginx/sites-available/ehybot
```

Incolla:
```nginx
server {
    listen 80;
    server_name yourdomain.com;

    # Redirect HTTP to HTTPS
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name yourdomain.com;

    ssl_certificate /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;

    # Frontend
    location / {
        root /opt/ehybot/dist;
        try_files $uri $uri/ /index.html;
    }

    # Widget JS
    location /widget.js {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }

    # Backend API
    location /api {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }

    # Health check
    location /health {
        proxy_pass http://localhost:3000;
    }

    client_max_body_size 10M;
}
```

### Abilita sito
```bash
sudo ln -s /etc/nginx/sites-available/ehybot /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl restart nginx
```

## 🔒 Step 7: SSL con Let's Encrypt

```bash
sudo certbot --nginx -d yourdomain.com
```

Segui le istruzioni. Il certificato verrà rinnovato automaticamente.

## ✅ Step 8: Verifica

### Controlla PM2
```bash
pm2 list
pm2 logs ehybot-backend
pm2 monit
```

### Test API
```bash
curl http://localhost:3000/health
curl https://yourdomain.com/health
```

### Test Frontend
Apri `https://yourdomain.com` nel browser

## 🔧 Comandi Utili

### PM2
```bash
pm2 list                    # Lista processi
pm2 logs ehybot-backend   # Log backend
pm2 restart ehybot-backend # Riavvia
pm2 stop ehybot-backend    # Ferma
pm2 monit                   # Monitor real-time
```

### Database
```bash
sudo -u postgres psql ehybot
# Query utili:
SELECT * FROM users;
SELECT * FROM companies;
SELECT COUNT(*) FROM conversations;
```

### Log
```bash
# Backend logs
tail -f /opt/ehybot/backend/logs/pm2.log

# Nginx logs
tail -f /var/log/nginx/access.log
tail -f /var/log/nginx/error.log
```

### Aggiornamento
```bash
cd /opt/ehybot
git pull                    # Se usi Git
cd backend && npm install
cd .. && npm install && npm run build
pm2 restart ehybot-backend
```

## 🐛 Troubleshooting

### Backend non parte
```bash
pm2 logs ehybot-backend --lines 50
# Controlla .env, DATABASE_URL, GEMINI_API_KEY
```

### Database connection error
```bash
sudo systemctl status postgresql
sudo -u postgres psql -c "SELECT version();"
# Verifica DATABASE_URL nel .env
```

### Nginx 502 Bad Gateway
```bash
# Verifica che backend sia in esecuzione
pm2 list
curl http://localhost:3000/health

# Controlla log Nginx
tail -f /var/log/nginx/error.log
```

### Memoria esaurita (2GB RAM)
```bash
# Monitora memoria
free -h
pm2 monit

# Riduci istanze PM2
pm2 delete ehybot-backend
pm2 start src/server.ts --name ehybot-backend --interpreter tsx --instances 1
```

## 📊 Monitoraggio Risorse

Con 2GB RAM, monitora attentamente:

```bash
# Memoria
free -h

# CPU
htop

# Disco
df -h

# Processi PM2
pm2 monit
```

**Raccomandazioni per 2GB RAM:**
- PM2 con 1 istanza invece di 2
- Limita upload file a 5MB invece di 10MB
- Monitora ChromaDB (può usare memoria)
- Considera swap se necessario

## 🔄 Backup

### Database
```bash
# Backup manuale
sudo -u postgres pg_dump ehybot > backup_$(date +%Y%m%d).sql

# Restore
sudo -u postgres psql ehybot < backup_20240101.sql
```

### File uploads
```bash
tar -czf uploads_backup_$(date +%Y%m%d).tar.gz /opt/ehybot/backend/uploads
```

### ChromaDB
```bash
tar -czf chroma_backup_$(date +%Y%m%d).tar.gz /opt/ehybot/backend/chroma
```

## 🎯 Checklist Finale

- [ ] Database creato e migrato
- [ ] Backend .env configurato correttamente
- [ ] PM2 avviato e salvato
- [ ] Frontend buildato
- [ ] Nginx configurato
- [ ] SSL attivo
- [ ] Firewall configurato (porta 22, 80, 443)
- [ ] Test API funzionante
- [ ] Test frontend funzionante
- [ ] Widget caricabile

**Server pronto! 🚀**


