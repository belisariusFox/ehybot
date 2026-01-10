# EhyBot - Integrazione WordPress

Questa guida ti mostra come integrare il chatbot EhyBot in un sito WordPress.

## 📋 Indice

1. [Installazione del Plugin](#installazione-del-plugin)
2. [Configurazione](#configurazione)
3. [Metodi di Utilizzo](#metodi-di-utilizzo)
4. [Personalizzazione](#personalizzazione)
5. [API Endpoint](#api-endpoint)
6. [Troubleshooting](#troubleshooting)

## 🚀 Installazione del Plugin

### Metodo 1: Upload Manuale

1. Comprimi la cartella `ehybot-chatbot` in un file ZIP
2. Vai su WordPress Admin → Plugin → Aggiungi nuovo
3. Clicca su "Carica plugin"
4. Seleziona il file ZIP e clicca "Installa ora"
5. Attiva il plugin

### Metodo 2: FTP

1. Carica la cartella `ehybot-chatbot` in `/wp-content/plugins/`
2. Vai su WordPress Admin → Plugin
3. Attiva "EhyBot Chatbot"

## ⚙️ Configurazione

### 1. Ottieni le Credenziali EhyBot

Prima di tutto, hai bisogno di:
- **Company ID**: Il tuo ID azienda su EhyBot
- **Chatbot ID**: L'ID del chatbot che vuoi integrare
- **API URL**: L'URL del server EhyBot (es: `https://api.ehybot.com`)

### 2. Configura il Plugin

1. Vai su **Impostazioni → EhyBot Chatbot**
2. Inserisci le tue credenziali:
   - **URL API EhyBot**: `https://api.ehybot.com` (o il tuo server personalizzato)
   - **Company ID**: Il tuo Company ID
   - **Chatbot ID**: Il tuo Chatbot ID
3. Personalizza le impostazioni:
   - **Posizione Chatbot**: Scegli dove posizionare il chatbot (basso a destra, sinistra, ecc.)
   - **Colore Tema**: Seleziona il colore principale del chatbot
   - **Apertura Automatica**: Decidi se il chatbot deve aprirsi automaticamente
4. Salva le modifiche

## 📱 Metodi di Utilizzo

### 1. Chatbot Globale (Consigliato)

Il chatbot apparirà automaticamente su **tutte le pagine** del sito come widget flottante nell'angolo scelto.

**Vantaggi:**
- Sempre disponibile per i visitatori
- Non richiede modifiche alle pagine
- Esperienza utente ottimale

### 2. Shortcode

Inserisci il chatbot in pagine o post specifici usando lo shortcode:

```
[ehybot_chatbot]
```

**Esempio d'uso:**
- Pagina di supporto dedicata
- Sezione FAQ
- Pagina contatti

**Come usarlo:**
1. Modifica una pagina o post
2. Aggiungi un blocco "Shortcode" (Gutenberg) o inserisci direttamente (Classic Editor)
3. Scrivi `[ehybot_chatbot]`
4. Pubblica

### 3. Widget

Aggiungi il chatbot in sidebar, footer o altre aree widget:

1. Vai su **Aspetto → Widget**
2. Trova "EhyBot Chatbot"
3. Trascinalo nell'area desiderata
4. Configura il titolo (opzionale)
5. Salva

### 4. Codice PHP (Per Sviluppatori)

Inserisci il chatbot direttamente nel tema:

```php
<?php
if (function_exists('ehybot_render_chatbot')) {
    ehybot_render_chatbot();
}
?>
```

**Esempio:** Aggiungi nel file `footer.php` del tuo tema.

## 🎨 Personalizzazione

### Stili CSS Personalizzati

Puoi personalizzare l'aspetto del chatbot aggiungendo CSS personalizzato:

```css
/* Cambia dimensione del toggle button */
.ehybot-toggle-btn {
    width: 70px !important;
    height: 70px !important;
}

/* Personalizza la finestra di chat */
.ehybot-chat-window {
    width: 400px !important;
    height: 650px !important;
}

/* Cambia colore dei messaggi utente */
.ehybot-user-message .ehybot-message-content {
    background: linear-gradient(135deg, #FF6B6B 0%, #FF8E53 100%) !important;
}
```

Aggiungi questi stili in:
- **Aspetto → Personalizza → CSS Aggiuntivo**
- Oppure nel file `style.css` del tuo tema child

### Modificare la Posizione

Puoi modificare la posizione del chatbot tramite le impostazioni del plugin, oppure con CSS:

```css
/* Posizione personalizzata */
.ehybot-chatbot-wrapper {
    bottom: 100px !important;
    right: 30px !important;
}
```

## 🔌 API Endpoint

Il plugin WordPress comunica con il backend EhyBot tramite questo endpoint:

```
POST /api/chat
```

**Payload:**
```json
{
  "message": "Messaggio dell'utente",
  "companyId": "your-company-id",
  "chatbotId": "your-chatbot-id",
  "sessionId": "wp_1234567890_abc123",
  "source": "wordpress"
}
```

**Risposta attesa:**
```json
{
  "response": "Risposta del chatbot",
  "success": true
}
```

### Configurare il Backend EhyBot

Assicurati che il tuo backend EhyBot accetti richieste dal dominio WordPress:

1. Configura CORS nel backend per permettere richieste dal tuo dominio WordPress
2. Verifica che l'endpoint `/api/chat` sia attivo e funzionante
3. Testa l'API con Postman o curl prima di integrare

**Esempio configurazione CORS (Express.js):**
```javascript
app.use(cors({
  origin: ['https://tuosito.com', 'https://www.tuosito.com'],
  credentials: true
}));
```

## 🐛 Troubleshooting

### Il chatbot non appare

**Possibili cause:**
1. Plugin non attivato → Vai su Plugin e attiva "EhyBot Chatbot"
2. Credenziali mancanti → Verifica Company ID e Chatbot ID nelle impostazioni
3. Conflitto JavaScript → Controlla la console del browser (F12) per errori

**Soluzione:**
```javascript
// Apri la console del browser (F12) e verifica se vedi errori
// Controlla che botNexusConfig sia definito
console.log(botNexusConfig);
```

### Errore "API request failed"

**Possibili cause:**
1. URL API errato
2. Server EhyBot non raggiungibile
3. Problema CORS

**Soluzione:**
1. Verifica l'URL API nelle impostazioni
2. Testa l'API con curl:
```bash
curl -X POST https://api.ehybot.com/api/chat \
  -H "Content-Type: application/json" \
  -d '{"message":"test","companyId":"your-id","chatbotId":"your-id"}'
```
3. Configura CORS sul server EhyBot

### Il chatbot risponde lentamente

**Possibili cause:**
1. Server EhyBot lento
2. Connessione internet lenta
3. Modello AI pesante

**Soluzione:**
1. Monitora i tempi di risposta dell'API
2. Considera l'uso di caching
3. Ottimizza il modello AI su EhyBot

### Conflitto con altri plugin

**Sintomi:**
- Chatbot non si apre
- Errori JavaScript
- Stili rotti

**Soluzione:**
1. Disattiva temporaneamente altri plugin uno alla volta
2. Identifica il plugin in conflitto
3. Contatta il supporto per una soluzione

### Il chatbot non si adatta al mobile

**Soluzione:**
Il plugin è già responsive, ma se hai problemi:

```css
@media (max-width: 768px) {
    .ehybot-chat-window {
        width: calc(100vw - 20px) !important;
        height: calc(100vh - 80px) !important;
    }
}
```

## 📊 Monitoraggio e Analytics

### Tracciare le conversazioni

Puoi integrare Google Analytics per tracciare le interazioni:

```javascript
// Aggiungi in assets/chatbot.js dopo l'invio del messaggio
if (typeof gtag !== 'undefined') {
    gtag('event', 'chatbot_message', {
        'event_category': 'Chatbot',
        'event_label': 'User Message Sent'
    });
}
```

### Log delle conversazioni

Le conversazioni sono memorizzate nel backend EhyBot. Accedi al pannello EhyBot per visualizzare:
- Storico conversazioni
- Metriche di utilizzo
- Feedback degli utenti

## 🔐 Sicurezza

### Best Practices

1. **Non esporre API Keys nel frontend**: Il plugin usa solo Company ID e Chatbot ID pubblici
2. **Usa HTTPS**: Assicurati che sia WordPress che EhyBot usino HTTPS
3. **Limita le richieste**: Implementa rate limiting sul backend EhyBot
4. **Valida gli input**: Il backend deve validare tutti gli input utente

### Protezione da Spam

Considera di aggiungere:
- reCAPTCHA
- Rate limiting per IP
- Filtri anti-spam nel backend

## 🚀 Performance

### Ottimizzazioni

1. **Lazy Loading**: Il chatbot si carica solo quando necessario
2. **Minificazione**: Minifica CSS e JS in produzione
3. **CDN**: Usa un CDN per servire gli asset statici
4. **Caching**: Implementa caching delle risposte comuni

### Caching delle Risposte

Esempio di implementazione nel backend:

```javascript
// Cache risposte comuni per 1 ora
const cache = new Map();

app.post('/api/chat', async (req, res) => {
    const cacheKey = `${req.body.companyId}_${req.body.message}`;
    
    if (cache.has(cacheKey)) {
        return res.json(cache.get(cacheKey));
    }
    
    const response = await generateAIResponse(req.body);
    cache.set(cacheKey, response);
    
    setTimeout(() => cache.delete(cacheKey), 3600000); // 1 ora
    
    res.json(response);
});
```

## 📞 Supporto

Per assistenza:
1. Controlla questa documentazione
2. Verifica la console del browser per errori
3. Testa l'API EhyBot separatamente
4. Contatta il supporto EhyBot

## 📝 Changelog

### v1.0.0 (2024-12-04)
- ✅ Release iniziale
- ✅ Supporto per chatbot flottante
- ✅ Shortcode e widget
- ✅ Pannello admin completo
- ✅ Design responsive
- ✅ Personalizzazione colori e posizione

## 🎯 Roadmap

Funzionalità future:
- [ ] Supporto multilingua
- [ ] Template di messaggi predefiniti
- [ ] Analytics integrato
- [ ] Notifiche push
- [ ] Integrazione con WooCommerce
- [ ] Chat proattiva basata su comportamento utente

## 📄 Licenza

GPL v2 or later

---

**Buon lavoro con EhyBot! 🚀**
