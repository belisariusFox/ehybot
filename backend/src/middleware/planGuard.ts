import { FastifyRequest, FastifyReply } from 'fastify';
import { getCompanyByOwner, getCompanyById } from '../services/companies.js';

// Plan hierarchy (higher index = more features)
export const PLAN_HIERARCHY = ['free', 'basic', 'premium', 'enterprise'] as const;
export type PlanType = typeof PLAN_HIERARCHY[number];

// Feature definitions per plan
export const PLAN_FEATURES: Record<PlanType, string[]> = {
    free: [
        'chat',
        'knowledge_base_limited',
        'crawler_manual',
        'groq_provider',
    ],
    basic: [
        'chat',
        'knowledge_base',
        'crawler_basic',
        'groq_provider',
        'basic_analytics',
        'email_support',
    ],
    premium: [
        'chat',
        'knowledge_base',
        'crawler_basic',
        'groq_provider',
        'basic_analytics',
        'email_support',
        'deepseek_provider',
        'advanced_analytics',
        'priority_support',
        'crawler_advanced',
        'export_data',
    ],
    enterprise: [
        'chat',
        'knowledge_base',
        'crawler_basic',
        'groq_provider',
        'basic_analytics',
        'email_support',
        'deepseek_provider',
        'advanced_analytics',
        'priority_support',
        'crawler_advanced',
        'export_data',
        'custom_integrations',
        'sla_guarantee',
        'dedicated_support',
        'white_label',
        'api_access',
        'unlimited_messages',
    ],
};

// Monthly message limits per plan
export const PLAN_LIMITS: Record<PlanType, number> = {
    free: 1000,
    basic: 5000,
    premium: 10000,
    enterprise: 1000000, // Effectively unlimited
};

// DeepSeek trial for basic users
export const DEEPSEEK_TRIAL_LIMIT = 10;

interface PlanGuardOptions {
    allowedPlans?: PlanType[];
    requiredFeature?: string;
    softBlock?: boolean; // If true, adds warning header but allows request
}

/**
 * Get company from request (supports both userId and companyId in token)
 */
async function getCompanyFromRequest(request: FastifyRequest): Promise<any | null> {
    const user = request.user as any;

    if (user.companyId) {
        return await getCompanyById(user.companyId);
    }

    if (user.userId) {
        return await getCompanyByOwner(user.userId);
    }

    return null;
}

/**
 * Check if a plan includes a specific feature
 */
export function planHasFeature(plan: PlanType, feature: string): boolean {
    return PLAN_FEATURES[plan]?.includes(feature) || false;
}

/**
 * Check if plan A is >= plan B in hierarchy
 */
export function isPlanAtLeast(currentPlan: string, requiredPlan: PlanType): boolean {
    const currentIndex = PLAN_HIERARCHY.indexOf(currentPlan as PlanType);
    const requiredIndex = PLAN_HIERARCHY.indexOf(requiredPlan);
    return currentIndex >= requiredIndex;
}

/**
 * Middleware factory: Require specific plans to access route
 */
export function requirePlan(...allowedPlans: PlanType[]) {
    return async function planGuardMiddleware(
        request: FastifyRequest,
        reply: FastifyReply
    ) {
        const company = await getCompanyFromRequest(request);

        if (!company) {
            return reply.code(404).send({
                error: 'COMPANY_NOT_FOUND',
                message: 'Nessuna azienda associata a questo account',
            });
        }

        const currentPlan = company.plan as PlanType;

        if (!allowedPlans.includes(currentPlan)) {
            const lowestRequired = allowedPlans.sort(
                (a, b) => PLAN_HIERARCHY.indexOf(a) - PLAN_HIERARCHY.indexOf(b)
            )[0];

            return reply.code(403).send({
                error: 'PLAN_REQUIRED',
                message: `Questa funzionalità richiede un piano ${lowestRequired} o superiore`,
                currentPlan,
                requiredPlans: allowedPlans,
                upgradeUrl: '/dashboard/upgrade',
                pricing: getPlanPricing(lowestRequired),
            });
        }

        // Attach company to request for downstream use
        (request as any).company = company;
    };
}

/**
 * Middleware factory: Require specific feature to access route
 */
export function requireFeature(feature: string, options: { softBlock?: boolean } = {}) {
    return async function featureGuardMiddleware(
        request: FastifyRequest,
        reply: FastifyReply
    ) {
        const company = await getCompanyFromRequest(request);

        if (!company) {
            return reply.code(404).send({
                error: 'COMPANY_NOT_FOUND',
                message: 'Nessuna azienda associata a questo account',
            });
        }

        const currentPlan = company.plan as PlanType;
        const hasFeature = planHasFeature(currentPlan, feature);

        if (!hasFeature) {
            // Find which plan unlocks this feature
            const unlockPlan = PLAN_HIERARCHY.find(plan =>
                PLAN_FEATURES[plan].includes(feature)
            );

            if (options.softBlock) {
                // Add warning header but continue
                reply.header('X-Feature-Warning', `Feature '${feature}' not in your plan`);
                reply.header('X-Upgrade-Plan', unlockPlan || 'premium');
                (request as any).company = company;
                (request as any).featureLimited = true;
                return;
            }

            return reply.code(403).send({
                error: 'FEATURE_LOCKED',
                feature,
                message: getFeatureLockedMessage(feature),
                currentPlan,
                unlockPlan,
                upgradeUrl: '/dashboard/upgrade',
                pricing: unlockPlan ? getPlanPricing(unlockPlan) : null,
            });
        }

        (request as any).company = company;
    };
}

/**
 * Check message limit for the billing cycle
 */
export function checkMessageLimit() {
    return async function messageLimitMiddleware(
        request: FastifyRequest,
        reply: FastifyReply
    ) {
        const company = await getCompanyFromRequest(request);

        if (!company) {
            return reply.code(404).send({
                error: 'COMPANY_NOT_FOUND',
                message: 'Nessuna azienda associata a questo account',
            });
        }

        const plan = company.plan as PlanType;
        const limit = company.monthly_limit || PLAN_LIMITS[plan];
        const used = company.used_messages || 0;

        if (used >= limit) {
            return reply.code(429).send({
                error: 'MESSAGE_LIMIT_EXCEEDED',
                message: `Hai raggiunto il limite mensile di ${limit.toLocaleString()} messaggi`,
                currentPlan: plan,
                limit,
                used,
                resetDate: getNextBillingDate(company.billing_cycle_start),
                upgradeUrl: '/dashboard/upgrade',
            });
        }

        // Add usage info to request
        (request as any).company = company;
        (request as any).messageUsage = {
            used,
            limit,
            remaining: limit - used,
            percentage: Math.round((used / limit) * 100),
        };

        // Warn if approaching limit (80%+)
        if (used >= limit * 0.8) {
            reply.header('X-Message-Warning', `${Math.round((used / limit) * 100)}% of limit used`);
        }
    };
}

/**
 * Get user-friendly message for locked features
 */
function getFeatureLockedMessage(feature: string): string {
    const messages: Record<string, string> = {
        deepseek_provider: 'DeepSeek AI è disponibile dal piano Premium. Offre risposte più accurate per domini complessi.',
        advanced_analytics: 'Le analitiche avanzate sono disponibili dal piano Premium.',
        custom_integrations: 'Le integrazioni personalizzate sono disponibili solo nel piano Enterprise.',
        api_access: "L'accesso API completo è disponibile solo nel piano Enterprise.",
        white_label: 'Il white labeling è disponibile solo nel piano Enterprise.',
        export_data: "L'esportazione dati è disponibile dal piano Premium.",
    };

    return messages[feature] || `La funzionalità '${feature}' non è inclusa nel tuo piano attuale.`;
}

/**
 * Get pricing info for a plan
 */
function getPlanPricing(plan: PlanType): { price: number | null; currency: string; interval: string } {
    const prices: Record<PlanType, number | null> = {
        free: 0,
        basic: 6.99,
        premium: 8.98,
        enterprise: null, // Contact sales
    };

    return {
        price: prices[plan],
        currency: 'EUR',
        interval: 'month',
    };
}

/**
 * Calculate next billing date
 */
function getNextBillingDate(billingCycleStart: string | Date | null): string {
    const start = billingCycleStart ? new Date(billingCycleStart) : new Date();
    const next = new Date(start);
    next.setMonth(next.getMonth() + 1);
    return next.toISOString().split('T')[0];
}

export default {
    requirePlan,
    requireFeature,
    checkMessageLimit,
    planHasFeature,
    isPlanAtLeast,
    PLAN_FEATURES,
    PLAN_LIMITS,
    PLAN_HIERARCHY,
};
