# Integrazione DeepSeek - Setup Guide

## Panoramica
EhyBot ora utilizza **DeepSeek** come provider AI invece di Groq. DeepSeek offre un'API compatibile con OpenAI con modelli potenti e competitivi.

## Configurazione

### 1. Ottieni la tua API Key DeepSeek
- Vai su [DeepSeek Platform](https://platform.deepseek.com/)
- Crea un account o effettua il login
- Naviga nella sezione API Keys
- Genera una nuova API key

### 2. Configura la variabile d'ambiente

Nel file `backend/.env`, aggiungi:

```env
DEEPSEEK_API_KEY=sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

**Nota**: Sostituisci `sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx` con la tua API key reale.

### 3. Verifica la configurazione

Le seguenti modifiche sono già state applicate:

- ✅ SDK aggiornato da `groq-sdk` a `openai`
- ✅ Client configurato per usare `https://api.deepseek.com`
- ✅ Modello impostato su `deepseek-chat`
- ✅ Documentazione aggiornata

## Modelli disponibili

DeepSeek offre vari modelli. Il progetto è configurato per usare:

- **`deepseek-chat`**: Il modello principale, ottimizzato per conversazioni e completamenti generali

### Cambiare modello (opzionale)

Per usare un altro modello, modifica il file `backend/src/services/rag.ts` alla riga ~123:

```typescript
const result = await openai.chat.completions.create({
  model: 'deepseek-chat', // Cambia qui il modello
  messages,
  temperature: 0.7,
});
```

## Differenze chiave tra Groq e DeepSeek

| Aspetto | Groq | DeepSeek |
|---------|------|----------|
| **Modello** | llama-3.3-70b-versatile | deepseek-chat |
| **API** | Proprietaria Groq | OpenAI-compatible |
| **Endpoint** | https://api.groq.com | https://api.deepseek.com |
| **SDK** | groq-sdk | openai |

## Testing

Dopo aver configurato la chiave API, testa l'integrazione:

```bash
cd backend
npm run dev
```

Poi fai una richiesta di chat dal frontend e verifica che il chatbot risponda correttamente.

## Troubleshooting

### Errore: "Invalid API Key"
- Verifica che `DEEPSEEK_API_KEY` sia correttamente impostato nel file `.env`
- Assicurati che la chiave API sia valida e attiva su DeepSeek Platform

### Errore: "Module 'openai' not found"
- Esegui `npm install` nella directory `backend/`

### Rate limits o costi
- Controlla i limiti di utilizzo e i prezzi su [DeepSeek Pricing](https://platform.deepseek.com/pricing)
- Monitora l'utilizzo dal dashboard DeepSeek

## Costi

DeepSeek generalmente offre prezzi competitivi. Controlla sempre i prezzi aggiornati sulla loro piattaforma.

## Esempio di utilizzo nel codice

Il file `backend/src/services/rag.ts` contiene la configurazione:

```typescript
import OpenAI from 'openai';

const openai = new OpenAI({
  apiKey: process.env.DEEPSEEK_API_KEY!,
  baseURL: 'https://api.deepseek.com',
});

// Utilizzo
const result = await openai.chat.completions.create({
  model: 'deepseek-chat',
  messages,
  temperature: 0.7,
});
```

## Supporto

Per problemi specifici di DeepSeek, consulta:
- [DeepSeek Documentation](https://platform.deepseek.com/docs)
- [API Reference](https://platform.deepseek.com/api-docs)

## Passaggi completati nell'integrazione

1. ✅ Rimosso `groq-sdk` dal package.json
2. ✅ Aggiunto `openai` SDK (v4.77.0)
3. ✅ Aggiornato `backend/src/services/rag.ts` con la nuova configurazione
4. ✅ Modificato endpoint da `api.groq.com` a `api.deepseek.com`
5. ✅ Cambiato modello da `llama-3.3-70b-versatile` a `deepseek-chat`
6. ✅ Aggiornata documentazione DEPLOY.md
7. ✅ Creato file .env.example con le nuove variabili

## Prossimi passi

1. Ottieni la tua API key da DeepSeek Platform
2. Configura `DEEPSEEK_API_KEY` nel file `backend/.env`
3. Riavvia il server backend
4. Testa il chatbot dal frontend

Buon lavoro! 🚀
