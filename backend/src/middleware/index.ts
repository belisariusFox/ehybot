/**
 * EhyBot Middleware Module
 * Centralized export for all middleware functions
 */

// Plan & Feature Guards
export {
    requirePlan,
    requireFeature,
    checkMessageLimit,
    planHasFeature,
    isPlanAtLeast,
    PLAN_FEATURES,
    PLAN_LIMITS,
    PLAN_HIERARCHY,
    type PlanType,
} from './planGuard.js';

// Provider Guards
export {
    requireProvider,
    validateProviderSelection,
    DEEPSEEK_TRIAL_LIMIT,
} from './providerGuard.js';

// Rate Limiting
export {
    rateLimitByPlan,
    rateLimitByIP,
    RATE_LIMITS,
    ENDPOINT_LIMITS,
} from './rateLimiter.js';

/**
 * Common middleware combinations for convenience
 */
export const middleware = {
    /**
     * Standard protected route: auth + rate limit
     */
    protected: ['authenticate', 'rateLimitByPlan()'],

    /**
     * Premium features: auth + plan check + rate limit
     */
    premium: ['authenticate', 'requirePlan("premium", "enterprise")', 'rateLimitByPlan()'],

    /**
     * Enterprise only: auth + enterprise plan + rate limit
     */
    enterprise: ['authenticate', 'requirePlan("enterprise")', 'rateLimitByPlan()'],

    /**
     * Chat endpoint: auth + message limit + chat rate limit
     */
    chat: ['authenticate', 'checkMessageLimit()', 'rateLimitByPlan({ endpoint: "chat" })'],

    /**
     * DeepSeek provider: auth + provider check (with trial)
     */
    deepseek: ['authenticate', 'requireProvider("deepseek")'],
};
