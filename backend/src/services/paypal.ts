import db from '../db/client.js';

// Configurazione PayPal
const PAYPAL_CLIENT_ID = process.env.PAYPAL_CLIENT_ID;
const PAYPAL_CLIENT_SECRET = process.env.PAYPAL_CLIENT_SECRET;
const PAYPAL_MODE = process.env.PAYPAL_MODE || 'sandbox';

const PAYPAL_API_URL = PAYPAL_MODE === 'live' 
    ? 'https://api-m.paypal.com'
    : 'https://api-m.sandbox.paypal.com';

// Prezzi dei piani
const PLAN_PRICES: Record<string, { amount: string; name: string; messages: number }> = {
    basic: { amount: '13.99', name: 'Starter - EhyBot', messages: 5000 },
    premium: { amount: '19.99', name: 'Professional - EhyBot', messages: 15000 },
};

/**
 * Verifica se PayPal è configurato
 */
export function isPayPalConfigured(): boolean {
    return !!(PAYPAL_CLIENT_ID && PAYPAL_CLIENT_SECRET && 
              PAYPAL_CLIENT_ID !== 'your_paypal_client_id');
}

/**
 * Ottiene access token PayPal
 */
async function getPayPalAccessToken(): Promise<string> {
    if (!PAYPAL_CLIENT_ID || !PAYPAL_CLIENT_SECRET) {
        throw new Error('PayPal non configurato');
    }

    const auth = Buffer.from(`${PAYPAL_CLIENT_ID}:${PAYPAL_CLIENT_SECRET}`).toString('base64');
    
    const response = await fetch(`${PAYPAL_API_URL}/v1/oauth2/token`, {
        method: 'POST',
        headers: {
            'Authorization': `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: 'grant_type=client_credentials',
    });

    if (!response.ok) {
        const error = await response.text();
        throw new Error(`PayPal auth failed: ${error}`);
    }

    const data = await response.json() as { access_token: string };
    return data.access_token;
}

/**
 * Crea un ordine PayPal
 */
export async function createPayPalOrder(
    planId: string,
    userId: string,
    companyId: string
): Promise<{ url: string; orderId: string }> {
    if (!isPayPalConfigured()) {
        throw new Error('PayPal non è configurato. Aggiungi PAYPAL_CLIENT_ID e PAYPAL_CLIENT_SECRET.');
    }

    const plan = PLAN_PRICES[planId];
    if (!plan) {
        throw new Error(`Piano non valido: ${planId}`);
    }

    const accessToken = await getPayPalAccessToken();
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';

    const orderPayload = {
        intent: 'CAPTURE',
        purchase_units: [{
            reference_id: `${companyId}_${planId}`,
            description: plan.name,
            amount: {
                currency_code: 'EUR',
                value: plan.amount,
            },
        }],
        application_context: {
            brand_name: 'EhyBot',
            landing_page: 'LOGIN',
            user_action: 'PAY_NOW',
            return_url: `${frontendUrl}/#/payment/callback?provider=paypal&status=success`,
            cancel_url: `${frontendUrl}/#/payment/callback?provider=paypal&status=cancelled`,
        },
    };

    const response = await fetch(`${PAYPAL_API_URL}/v2/checkout/orders`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(orderPayload),
    });

    if (!response.ok) {
        const error = await response.text();
        throw new Error(`PayPal order creation failed: ${error}`);
    }

    const order = await response.json() as { 
        id: string; 
        links: Array<{ rel: string; href: string }>;
    };

    // Inserisci record subscription pending
    await db.query(`
        INSERT INTO subscriptions (user_id, company_id, plan_type, status, provider, provider_payment_id, amount_paid, currency)
        VALUES ($1, $2, $3, 'pending', 'paypal', $4, $5, 'EUR')
    `, [userId, companyId, planId, order.id, parseFloat(plan.amount)]);

    const approveLink = order.links.find(l => l.rel === 'approve');
    if (!approveLink) {
        throw new Error('PayPal approval link not found');
    }

    return { url: approveLink.href, orderId: order.id };
}

/**
 * Cattura un ordine PayPal dopo l'approvazione dell'utente
 */
export async function capturePayPalOrder(orderId: string): Promise<{
    success: boolean;
    planId: string | null;
    companyId: string | null;
}> {
    if (!isPayPalConfigured()) {
        throw new Error('PayPal non configurato');
    }

    const accessToken = await getPayPalAccessToken();

    // Cattura il pagamento
    const response = await fetch(`${PAYPAL_API_URL}/v2/checkout/orders/${orderId}/capture`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
        },
    });

    if (!response.ok) {
        const error = await response.text();
        console.error('PayPal capture error:', error);
        return { success: false, planId: null, companyId: null };
    }

    const capture = await response.json() as {
        status: string;
        purchase_units: Array<{ reference_id: string }>;
    };

    if (capture.status === 'COMPLETED') {
        // Recupera la subscription dal DB
        const subResult = await db.query(
            'SELECT user_id, company_id, plan_type FROM subscriptions WHERE provider_payment_id = $1',
            [orderId]
        );

        if (subResult.rows[0]) {
            const { user_id, company_id, plan_type } = subResult.rows[0];

            // Aggiorna subscription a active
            await db.query(`
                UPDATE subscriptions 
                SET status = 'active', 
                    started_at = NOW(), 
                    expires_at = NOW() + INTERVAL '30 days',
                    updated_at = NOW()
                WHERE provider_payment_id = $1
            `, [orderId]);

            // Aggiorna il piano della company
            const planLimits: Record<string, number> = {
                basic: 5000,
                premium: 15000,
            };

            const aiProvider = plan_type === 'premium' || plan_type === 'enterprise' ? 'deepseek' : 'groq';

            await db.query(`
                UPDATE companies 
                SET plan = $1, 
                    monthly_limit = $2,
                    ai_provider = $3,
                    updated_at = NOW()
                WHERE id = $4
            `, [plan_type, planLimits[plan_type] || 5000, aiProvider, company_id]);

            console.log(`✅ PayPal pagamento completato: Company ${company_id}, Piano ${plan_type}`);

            return { success: true, planId: plan_type, companyId: company_id };
        }
    }

    return { success: false, planId: null, companyId: null };
}

/**
 * Verifica webhook PayPal (semplificato)
 */
export async function verifyPayPalWebhook(payload: Buffer | string, headers: any): Promise<void> {
    // In produzione dovresti verificare la firma del webhook
    // Per ora processiamo direttamente l'evento
    
    const event = typeof payload === 'string' ? JSON.parse(payload) : JSON.parse(payload.toString());
    
    console.log(`📩 PayPal webhook: ${event.event_type}`);

    if (event.event_type === 'CHECKOUT.ORDER.APPROVED') {
        const orderId = event.resource?.id;
        if (orderId) {
            await capturePayPalOrder(orderId);
        }
    } else if (event.event_type === 'PAYMENT.CAPTURE.COMPLETED') {
        // Pagamento completato, già gestito in capturePayPalOrder
        console.log('PayPal payment captured:', event.resource?.id);
    }
}

/**
 * Ottiene lo stato di un ordine PayPal
 */
export async function getPayPalOrder(orderId: string): Promise<{
    status: string;
    planId: string | null;
}> {
    if (!isPayPalConfigured()) {
        throw new Error('PayPal non configurato');
    }

    const accessToken = await getPayPalAccessToken();

    const response = await fetch(`${PAYPAL_API_URL}/v2/checkout/orders/${orderId}`, {
        headers: {
            'Authorization': `Bearer ${accessToken}`,
        },
    });

    if (!response.ok) {
        throw new Error('Could not retrieve PayPal order');
    }

    const order = await response.json() as {
        status: string;
        purchase_units: Array<{ reference_id: string }>;
    };

    // Estrai planId dal reference_id (formato: companyId_planId)
    const referenceId = order.purchase_units?.[0]?.reference_id || '';
    const planId = referenceId.split('_')[1] || null;

    return {
        status: order.status,
        planId,
    };
}
