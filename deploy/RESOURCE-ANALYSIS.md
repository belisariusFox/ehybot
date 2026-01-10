# 📊 Analisi Risorse Server per EhyBot

## Server Hetzner Specifiche
- **CPU**: 2 vCPU
- **RAM**: 2 GB
- **Disk**: 40 GB SSD
- **Costo**: ~€4-5/mese

## Analisi per 10-20 Clienti

### ✅ ADEGUATO per 10-20 clienti (con alcune considerazioni)

### Breakdown Risorse per Cliente

#### Backend Node.js (per cliente attivo)
- **RAM**: ~50-100 MB per istanza
- **CPU**: Bassa (I/O bound principalmente)
- **Storage**: Dipende da documenti caricati

#### Database PostgreSQL
- **RAM**: ~200-300 MB base + ~10-20 MB per cliente
- **CPU**: Bassa per query semplici
- **Storage**: 
  - ~1-5 MB per cliente (dati base)
  - ~10-50 MB per cliente (documenti, dipende da dimensione)

#### ChromaDB (Vector Store)
- **RAM**: ~50-100 MB base + ~5-10 MB per cliente
- **Storage**: ~10-100 MB per cliente (embeddings)

#### Nginx
- **RAM**: ~10-20 MB
- **CPU**: Trascurabile

### Stima Totale per 20 Clienti

```
Backend (PM2):        100 MB  (1 istanza)
Database:             500 MB  (200 base + 15 MB × 20)
ChromaDB:            300 MB  (100 base + 10 MB × 20)
Nginx:                20 MB
Sistema OS:           300 MB
Buffer/Swap:          300 MB
─────────────────────────────────
TOTALE:              ~1.5 GB
```

**✅ 2GB RAM è sufficiente per 20 clienti**

### Limiti e Considerazioni

#### ✅ Funziona bene se:
- **Traffico moderato**: < 1000 messaggi/giorno per cliente
- **Documenti piccoli**: < 10MB per cliente
- **Concorrenza bassa**: < 5 conversazioni simultanee
- **Uso normale**: Non tutti i clienti attivi contemporaneamente

#### ⚠️ Potrebbe essere stretto se:
- **Traffico alto**: > 5000 messaggi/giorno totali
- **Documenti grandi**: > 50MB per cliente
- **Picchi simultanei**: > 10 conversazioni contemporanee
- **Molti upload simultanei**: Processing embeddings è CPU-intensive

### Raccomandazioni per 2GB RAM

1. **PM2 con 1 istanza** (già configurato)
2. **Limita upload**: Max 5MB per file invece di 10MB
3. **Monitora memoria**: `free -h` regolarmente
4. **Swap disk**: Aggiungi 1-2GB swap se necessario
5. **Cleanup periodico**: Rimuovi conversazioni vecchie (>30 giorni)
6. **ChromaDB**: Monitora dimensione, considera cleanup

### Quando Scalare

**Scala a 4GB RAM quando:**
- Memoria usata > 1.8GB costantemente
- Swap usato frequentemente
- Performance degradate (lentezza risposte)
- > 30 clienti attivi

**Scala a server più grande quando:**
- > 50 clienti
- > 10.000 messaggi/giorno
- Documenti molto grandi (>100MB totali)

## PM2: Cos'è e Alternative

### PM2 - Process Manager 2

**Cos'è:**
- Process manager per Node.js
- Mantiene app in esecuzione (auto-restart se crasha)
- Gestisce log, monitoraggio, clustering
- Startup automatico al boot

**Vantaggi:**
- ✅ Auto-restart se crasha
- ✅ Log centralizzati
- ✅ Monitoraggio real-time (`pm2 monit`)
- ✅ Startup automatico
- ✅ Zero-downtime reload
- ✅ Clustering (multi-core)

**Svantaggi:**
- ⚠️ Overhead memoria (~20-30 MB)
- ⚠️ Un altro processo da gestire

### Alternative a PM2

#### 1. **systemd** (Nativo Linux)
```bash
# Crea service file
sudo nano /etc/systemd/system/ehybot.service
```

```ini
[Unit]
Description=EhyBot Backend
After=network.target postgresql.service

[Service]
Type=simple
User=root
WorkingDirectory=/opt/ehybot/backend
ExecStart=/usr/bin/node /usr/local/bin/tsx src/server.ts
Restart=always
RestartSec=10
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable ehybot
sudo systemctl start ehybot
sudo systemctl status ehybot
```

**Pro:**
- ✅ Zero overhead (nativo sistema)
- ✅ Integrato Linux
- ✅ Più leggero di PM2

**Contro:**
- ❌ Meno features (no clustering facile)
- ❌ Log meno gestiti
- ❌ Monitoraggio meno user-friendly

#### 2. **Docker + Docker Compose**
```yaml
version: '3.8'
services:
  backend:
    build: ./backend
    restart: always
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
    depends_on:
      - postgres
```

**Pro:**
- ✅ Isolamento completo
- ✅ Facile deploy/rollback
- ✅ Portabile

**Contro:**
- ❌ Overhead Docker (~100-200 MB)
- ❌ Più complesso setup
- ❌ Non ideale per 2GB RAM

#### 3. **Forever** (Legacy)
```bash
npm install -g forever
forever start src/server.ts
```

**Pro:**
- ✅ Semplice
- ✅ Leggero

**Contro:**
- ❌ Meno features di PM2
- ❌ Meno mantenuto

#### 4. **Nohup** (Semplice)
```bash
nohup node dist/server.js > logs/app.log 2>&1 &
```

**Pro:**
- ✅ Zero overhead
- ✅ Semplice

**Contro:**
- ❌ No auto-restart
- ❌ Gestione manuale
- ❌ Non ideale produzione

### Raccomandazione per 2GB RAM

**✅ Usa PM2** perché:
1. **Auto-restart**: Critico per produzione
2. **Monitoraggio**: `pm2 monit` ti mostra memoria/CPU in tempo reale
3. **Log gestiti**: Facile debug
4. **Overhead accettabile**: ~30MB su 2GB è ok
5. **Startup automatico**: Server riavvia dopo reboot

**Configurazione ottimizzata per 2GB:**
```javascript
// ecosystem.config.js
{
  instances: 1,        // 1 invece di 2 (risparmia RAM)
  max_memory_restart: '500M',  // Riavvia se usa troppa memoria
}
```

## Confronto Metodi

| Metodo | RAM Overhead | Auto-Restart | Monitoraggio | Facilità | Raccomandato |
|--------|--------------|--------------|-------------|----------|--------------|
| **PM2** | ~30 MB | ✅ | ✅✅✅ | ⭐⭐⭐⭐⭐ | ✅ **SÌ** |
| systemd | ~0 MB | ✅ | ✅ | ⭐⭐⭐ | ✅ Alternativa |
| Docker | ~150 MB | ✅ | ✅✅ | ⭐⭐ | ❌ Troppo pesante |
| Forever | ~10 MB | ✅ | ❌ | ⭐⭐⭐ | ⚠️ Legacy |
| Nohup | ~0 MB | ❌ | ❌ | ⭐ | ❌ Non produzione |

## Conclusione

### ✅ Server 2GB è ADEGUATO per 10-20 clienti SE:

1. **Usi PM2** (già configurato) ✅
2. **Monitori risorse** regolarmente
3. **Limiti upload** a 5MB
4. **Pulizia periodica** conversazioni vecchie
5. **Traffico moderato** (< 1000 msg/giorno/cliente)

### ⚠️ Considera upgrade quando:

- Memoria costantemente > 1.8GB
- > 30 clienti attivi
- Performance degradate
- > 10.000 messaggi/giorno totali

### 💡 Ottimizzazioni Immediate:

```bash
# 1. Aggiungi swap (se non presente)
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# 2. Limita upload nel backend
# In backend/src/routes/documents.ts
# multipart limits: fileSize: 5 * 1024 * 1024  // 5MB invece di 10MB

# 3. Cleanup conversazioni vecchie (cron job)
# 0 2 * * * psql ehybot -c "DELETE FROM conversations WHERE created_at < NOW() - INTERVAL '30 days';"
```

**Verdetto: ✅ Server adeguato, PM2 consigliato!**


