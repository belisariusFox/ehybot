import Stripe from 'stripe';
import db from '../db/client.js';

// Inizializza Stripe solo se la chiave è configurata
const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
let stripe: Stripe | null = null;

if (stripeSecretKey && stripeSecretKey !== 'your_stripe_secret_key') {
    stripe = new Stripe(stripeSecretKey, {
        apiVersion: '2024-12-18.acacia',
    });
}

// Prezzi dei piani (in centesimi)
const PLAN_PRICES: Record<string, { amount: number; name: string; messages: number }> = {
    basic: { amount: 1399, name: 'Starter - EhyBot', messages: 5000 },           // €13.99
    premium: { amount: 1999, name: 'Professional - EhyBot', messages: 15000 },   // €19.99
};

/**
 * Verifica se Stripe è configurato
 */
export function isStripeConfigured(): boolean {
    return stripe !== null;
}

/**
 * Create a Stripe Checkout Session for a given plan.
 * Returns the URL the frontend should redirect the user to.
 */
export async function createStripeSession(
    planId: string,
    userId: string,
    companyId: string
): Promise<{ url: string; sessionId: string }> {
    if (!stripe) {
        throw new Error('Stripe non è configurato. Aggiungi STRIPE_SECRET_KEY nelle variabili d\'ambiente.');
    }

    const plan = PLAN_PRICES[planId];
    if (!plan) {
        throw new Error(`Piano non valido: ${planId}`);
    }

    // Crea o recupera il customer Stripe
    let stripeCustomerId: string | null = null;
    
    const companyResult = await db.query(
        'SELECT stripe_customer_id, name FROM companies WHERE id = $1',
        [companyId]
    );
    
    if (companyResult.rows[0]?.stripe_customer_id) {
        stripeCustomerId = companyResult.rows[0].stripe_customer_id;
    } else {
        // Crea nuovo customer
        const userResult = await db.query('SELECT email, name FROM users WHERE id = $1', [userId]);
        const user = userResult.rows[0];
        
        const customer = await stripe.customers.create({
            email: user?.email,
            name: user?.name || companyResult.rows[0]?.name,
            metadata: { userId, companyId },
        });
        
        stripeCustomerId = customer.id;
        
        // Salva customer ID
        await db.query(
            'UPDATE companies SET stripe_customer_id = $1 WHERE id = $2',
            [stripeCustomerId, companyId]
        );
    }

    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';

    const session = await stripe.checkout.sessions.create({
        customer: stripeCustomerId,
        payment_method_types: ['card'],
        mode: 'payment', // Usa 'subscription' per pagamenti ricorrenti
        line_items: [
            {
                price_data: {
                    currency: 'eur',
                    product_data: { 
                        name: plan.name,
                        description: `Abbonamento mensile al piano ${planId}`,
                    },
                    unit_amount: plan.amount,
                },
                quantity: 1,
            },
        ],
        success_url: `${frontendUrl}/#/payment/callback?session_id={CHECKOUT_SESSION_ID}&provider=stripe&status=success`,
        cancel_url: `${frontendUrl}/#/payment/callback?provider=stripe&status=cancelled`,
        metadata: { userId, companyId, planId },
    });

    // Inserisci record subscription pending
    await db.query(`
        INSERT INTO subscriptions (user_id, company_id, plan_type, status, provider, provider_payment_id, amount_paid, currency)
        VALUES ($1, $2, $3, 'pending', 'stripe', $4, $5, 'EUR')
    `, [userId, companyId, planId, session.id, plan.amount / 100]);

    return { url: session.url!, sessionId: session.id };
}

/**
 * Verify Stripe webhook signature and update subscription
 */
export async function verifyStripeWebhook(payload: Buffer | string, sigHeader: string): Promise<void> {
    if (!stripe) {
        throw new Error('Stripe non configurato');
    }

    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!webhookSecret) {
        throw new Error('STRIPE_WEBHOOK_SECRET non configurato');
    }

    const event = stripe.webhooks.constructEvent(
        payload,
        sigHeader,
        webhookSecret
    );

    console.log(`📩 Stripe webhook: ${event.type}`);

    switch (event.type) {
        case 'checkout.session.completed': {
            const session = event.data.object as Stripe.Checkout.Session;
            await handleCheckoutCompleted(session);
            break;
        }
        case 'checkout.session.expired': {
            const session = event.data.object as Stripe.Checkout.Session;
            await handleCheckoutExpired(session);
            break;
        }
        // Aggiungi altri eventi se necessario (invoice.paid per subscriptions, etc.)
    }
}

async function handleCheckoutCompleted(session: Stripe.Checkout.Session): Promise<void> {
    const { userId, companyId, planId } = session.metadata || {};
    
    if (!userId || !companyId || !planId) {
        console.error('❌ Metadata mancanti nella session:', session.id);
        return;
    }

    // Aggiorna subscription a active
    await db.query(`
        UPDATE subscriptions 
        SET status = 'active', 
            started_at = NOW(), 
            expires_at = NOW() + INTERVAL '30 days',
            updated_at = NOW()
        WHERE provider_payment_id = $1
    `, [session.id]);

    // Aggiorna il piano della company
    const planLimits: Record<string, number> = {
        basic: 5000,
        premium: 15000,
    };

    const aiProvider = planId === 'premium' || planId === 'enterprise' ? 'deepseek' : 'groq';

    await db.query(`
        UPDATE companies 
        SET plan = $1, 
            monthly_limit = $2,
            ai_provider = $3,
            updated_at = NOW()
        WHERE id = $4
    `, [planId, planLimits[planId] || 5000, aiProvider, companyId]);

    console.log(`✅ Pagamento completato: User ${userId}, Piano ${planId}`);
}

async function handleCheckoutExpired(session: Stripe.Checkout.Session): Promise<void> {
    await db.query(`
        UPDATE subscriptions 
        SET status = 'expired', updated_at = NOW()
        WHERE provider_payment_id = $1
    `, [session.id]);
    
    console.log(`⏰ Checkout expired: ${session.id}`);
}

/**
 * Recupera lo stato di una sessione Stripe
 */
export async function getStripeSession(sessionId: string): Promise<{
    status: string;
    planId: string | null;
    amountPaid: number | null;
}> {
    if (!stripe) {
        throw new Error('Stripe non configurato');
    }

    const session = await stripe.checkout.sessions.retrieve(sessionId);
    
    return {
        status: session.payment_status === 'paid' ? 'success' : session.status || 'unknown',
        planId: session.metadata?.planId || null,
        amountPaid: session.amount_total ? session.amount_total / 100 : null,
    };
}
