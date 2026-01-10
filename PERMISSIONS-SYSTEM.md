# 🔐 Sistema di Permessi e Piani - EhyBot

## Panoramica

EhyBot utilizza un sistema di permessi a 3 livelli basato su:

1. **Piani di abbonamento** (Basic, Premium, Enterprise)
2. **Feature gating** (funzionalità specifiche per piano)
3. **Rate limiting** (limiti differenziati per piano)
4. **Provider AI gating** (Groq per tutti, DeepSeek per Premium+)

---

## 📊 Matrice Piani e Funzionalità

| Funzionalità | Free (€0) | Basic (€6.99) | Premium (€8.98) | Enterprise |
|-------------|------------|---------------|-----------------|------------|
| **Messaggi/mese** | 1,000 | 5,000 | 10,000 | Illimitato |
| **AI Provider: Groq** | ✅ | ✅ | ✅ | ✅ |
| **AI Provider: DeepSeek** | ⚠️ 10 trial | ⚠️ 10 trial | ✅ | ✅ |
| **Knowledge Base** | ⚠️ Limited | ✅ | ✅ | ✅ |
| **Website Crawler** | ⚠️ Manual | ✅ | ✅ | ✅ |
| **Analytics Base** | ✅ | ✅ | ✅ | ✅ |
| **Analytics Avanzate** | ❌ | ❌ | ✅ | ✅ |
| **Export Dati** | ❌ | ❌ | ✅ | ✅ |
| **Integrazioni Custom** | ❌ | ❌ | ❌ | ✅ |
| **White Label** | ❌ | ❌ | ❌ | ✅ |
| **API Access** | ❌ | ❌ | ❌ | ✅ |

---

## 🛠️ Utilizzo Middleware

### 1. Proteggere un endpoint per Piano

```typescript
import { requirePlan, rateLimitByPlan } from '../middleware/index.js';

// Solo Premium e Enterprise
fastify.get('/api/analytics/advanced', {
    preHandler: [
        fastify.authenticate,
        requirePlan('premium', 'enterprise'),
        rateLimitByPlan({ endpoint: 'analytics' })
    ]
}, handler);
```

### 2. Proteggere per Feature

```typescript
import { requireFeature } from '../middleware/index.js';

// Richiede feature 'export_data'
fastify.get('/api/analytics/export', {
    preHandler: [
        fastify.authenticate,
        requireFeature('export_data')
    ]
}, handler);
```

### 3. Rate Limiting per Piano

```typescript
import { rateLimitByPlan, rateLimitByIP } from '../middleware/index.js';

// Rate limit basato sul piano dell'utente
fastify.post('/api/documents', {
    preHandler: [
        fastify.authenticate,
        rateLimitByPlan({ endpoint: 'documents' })
    ]
}, handler);

// Rate limit per IP (endpoint pubblici)
fastify.post('/api/chat/:botId', {
    preHandler: [rateLimitByIP(30, 60000)] // 30 req/min
}, handler);
```

### 4. Provider Guard (DeepSeek con Trial)

```typescript
import { requireProvider } from '../middleware/index.js';

// Richiede accesso a DeepSeek (con trial per Basic)
fastify.post('/api/chat/premium', {
    preHandler: [
        fastify.authenticate,
        requireProvider('deepseek', { allowTrial: true, trialLimit: 10 })
    ]
}, handler);
```

---

## 📋 Rate Limits per Piano

### Limiti Generali
| Piano | Richieste/minuto |
|-------|-----------------|
| Basic | 60 |
| Premium | 300 |
| Enterprise | 1,000 |

### Limiti per Endpoint

| Endpoint | Basic | Premium | Enterprise |
|----------|-------|---------|------------|
| Chat | 30/min | 100/min | 500/min |
| Crawler | 5/ora | 20/ora | 100/ora |
| Documents | 10/ora | 50/ora | 200/ora |
| Analytics | 20/min | 100/min | 500/min |

---

## 🔄 Risposta Errori Standard

### Piano Richiesto (403)
```json
{
    "error": "PLAN_REQUIRED",
    "message": "Questa funzionalità richiede un piano premium o superiore",
    "currentPlan": "basic",
    "requiredPlans": ["premium", "enterprise"],
    "upgradeUrl": "/dashboard/upgrade",
    "pricing": { "price": 8.98, "currency": "EUR", "interval": "month" }
}
```

### Feature Bloccata (403)
```json
{
    "error": "FEATURE_LOCKED",
    "feature": "advanced_analytics",
    "message": "Le analitiche avanzate sono disponibili dal piano Premium.",
    "currentPlan": "basic",
    "unlockPlan": "premium",
    "upgradeUrl": "/dashboard/upgrade"
}
```

### Trial Esaurito (403)
```json
{
    "error": "TRIAL_EXPIRED",
    "provider": "deepseek",
    "message": "Hai esaurito le 10 prove gratuite di DeepSeek. Passa a Premium per continuare.",
    "trialUsed": 10,
    "trialLimit": 10,
    "upgradeRequired": true,
    "pricing": {
        "plan": "premium",
        "price": 8.98,
        "savings": "Solo +€1.99/mese rispetto al piano Basic"
    }
}
```

### Rate Limit Superato (429)
```json
{
    "error": "RATE_LIMIT_EXCEEDED",
    "message": "Hai inviato troppi messaggi. Attendi qualche secondo prima di riprovare.",
    "currentPlan": "basic",
    "limit": 30,
    "window": "60 seconds",
    "retryAfter": 45,
    "upgradeUrl": "/dashboard/upgrade"
}
```

---

## 🗄️ Tabelle Database

### feature_usage
Traccia l'utilizzo di feature con limiti (es. trial DeepSeek)

```sql
CREATE TABLE feature_usage (
  id UUID PRIMARY KEY,
  company_id UUID REFERENCES companies(id),
  feature_name VARCHAR(100) NOT NULL,
  usage_count INTEGER DEFAULT 0,
  max_limit INTEGER DEFAULT NULL,
  billing_period_start DATE DEFAULT CURRENT_DATE,
  UNIQUE(company_id, feature_name)
);
```

### plan_history
Storico cambi piano (per billing/audit)

```sql
CREATE TABLE plan_history (
  id UUID PRIMARY KEY,
  company_id UUID REFERENCES companies(id),
  old_plan VARCHAR(50),
  new_plan VARCHAR(50) NOT NULL,
  changed_by UUID REFERENCES users(id),
  reason TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);
```

---

## 🚀 Best Practices

1. **Usa sempre `fastify.authenticate` prima dei guard** - I guard richiedono un utente autenticato

2. **Combina rate limiting con feature guard** - Proteggi sia dall'abuso che dall'accesso non autorizzato

3. **Usa soft block per upsell** - Mostra preview invece di bloccare completamente
   ```typescript
   requireFeature('advanced_analytics', { softBlock: true })
   ```

4. **Headers di risposta** - I middleware aggiungono automaticamente:
   - `X-RateLimit-Limit`
   - `X-RateLimit-Remaining`
   - `X-RateLimit-Reset`
   - `X-Message-Usage`
   - `X-Provider-Trial`

5. **Logging** - Tutti gli errori di autorizzazione vengono loggati per analisi

---

## 📁 File del Sistema

```
backend/src/middleware/
├── index.ts          # Export centralizzato
├── planGuard.ts      # Guard per piani e features
├── providerGuard.ts  # Guard per provider AI (DeepSeek trial)
└── rateLimiter.ts    # Rate limiting per piano

backend/src/routes/
├── analytics.ts      # Esempio route protette per piano
├── plans.ts          # Gestione piani e upgrade
└── ...
```
