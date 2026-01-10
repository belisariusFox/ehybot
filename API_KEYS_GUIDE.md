# 🔑 Guida Configurazione Chiavi API AI

Questa guida spiega come aggiornare le chiavi API (Groq, DeepSeek, OpenAI) sul server di produzione **ehybot.com**.

## 1. Accedi al Server
Apri il terminale (o Prompt dei comandi su Windows) ed entra nel server:

```bash
ssh root@91.99.30.95
# Password: vxjbUKkb9jsw
```

## 2. Modifica il file .env
Una volta dentro, apri il file di configurazione con l'editor `nano`:

```bash
nano /opt/ehybot/.env.production
```

## 3. Inserisci le Chiavi
Scorri giù con le frecce della tastiera fino alla sezione **AI PROVIDERS**.
Sostituisci i valori attuali con le tue chiavi vere.

Esempio:
```ini
# ...
GROQ_API_KEY=gsk_8F7d6g5... (la tua chiave vera)
DEEPSEEK_API_KEY=sk-384729... (la tua chiave vera)
# ...
```

> **Nota**: Non cancellare il resto del file. Modifica solo le linee delle chiavi.

## 4. Salva e Esci
1.  Premi `Ctrl + O` (Salva) -> Premi `Invio` per confermare.
2.  Premi `Ctrl + X` (Esci).

## 5. Riavvia per Applicare
Affinché le modifiche abbiano effetto, devi riavviare il backend:

```bash
docker compose -f /opt/ehybot/docker-compose.prod.yml restart backend
```

## ✅ Test
Prova a chattare con il bot sul sito. Se risponde, le chiavi sono corrette!
