import { FastifyRequest, FastifyReply } from 'fastify';
import { getCompanyByOwner, getCompanyById } from '../services/companies.js';
import { PlanType } from './planGuard.js';

// In-memory rate limit store (in production, use Redis)
interface RateLimitEntry {
    count: number;
    resetAt: number;
}

const rateLimitStore = new Map<string, RateLimitEntry>();

// Rate limits per plan (requests per window)
export const RATE_LIMITS: Record<PlanType, { requests: number; windowMs: number }> = {
    free: {
        requests: 20,       // 20 requests
        windowMs: 60000,    // per minute
    },
    basic: {
        requests: 60,      // 60 requests
        windowMs: 60000,   // per minute
    },
    premium: {
        requests: 300,     // 300 requests
        windowMs: 60000,   // per minute
    },
    enterprise: {
        requests: 1000,    // 1000 requests
        windowMs: 60000,   // per minute
    },
};

// Endpoint-specific rate limits (more restrictive for expensive operations)
export const ENDPOINT_LIMITS: Record<string, Record<PlanType, { requests: number; windowMs: number }>> = {
    chat: {
        free: { requests: 10, windowMs: 60000 },
        basic: { requests: 30, windowMs: 60000 },
        premium: { requests: 100, windowMs: 60000 },
        enterprise: { requests: 500, windowMs: 60000 },
    },
    crawler: {
        free: { requests: 1, windowMs: 3600000 },      // 1 per hour
        basic: { requests: 5, windowMs: 3600000 },     // 5 per hour
        premium: { requests: 20, windowMs: 3600000 },  // 20 per hour
        enterprise: { requests: 100, windowMs: 3600000 },
    },
    documents: {
        free: { requests: 2, windowMs: 3600000 },      // 2 uploads per hour
        basic: { requests: 10, windowMs: 3600000 },    // 10 uploads per hour
        premium: { requests: 50, windowMs: 3600000 },
        enterprise: { requests: 200, windowMs: 3600000 },
    },
    analytics: {
        free: { requests: 5, windowMs: 60000 },
        basic: { requests: 20, windowMs: 60000 },
        premium: { requests: 100, windowMs: 60000 },
        enterprise: { requests: 500, windowMs: 60000 },
    },
};

interface RateLimiterOptions {
    endpoint?: keyof typeof ENDPOINT_LIMITS;
    keyPrefix?: string;
    skipOnError?: boolean;
}

/**
 * Get company from request
 */
async function getCompanyFromRequest(request: FastifyRequest): Promise<any | null> {
    // Check if already attached
    if ((request as any).company) {
        return (request as any).company;
    }

    const user = request.user as any;

    if (user?.companyId) {
        return await getCompanyById(user.companyId);
    }

    if (user?.userId) {
        return await getCompanyByOwner(user.userId);
    }

    return null;
}

/**
 * Clean up expired entries periodically
 */
function cleanupExpiredEntries() {
    const now = Date.now();
    for (const [key, entry] of rateLimitStore.entries()) {
        if (entry.resetAt < now) {
            rateLimitStore.delete(key);
        }
    }
}

// Run cleanup every 5 minutes
setInterval(cleanupExpiredEntries, 5 * 60 * 1000);

/**
 * Middleware factory: Rate limit by plan
 */
export function rateLimitByPlan(options: RateLimiterOptions = {}) {
    const { endpoint, keyPrefix = 'rl', skipOnError = true } = options;

    return async function rateLimitMiddleware(
        request: FastifyRequest,
        reply: FastifyReply
    ) {
        try {
            const company = await getCompanyFromRequest(request);

            if (!company) {
                // If no company, apply strictest limits based on IP
                const ip = request.ip;
                const key = `${keyPrefix}:ip:${ip}`;
                const limit = RATE_LIMITS.basic;

                const result = checkRateLimit(key, limit.requests, limit.windowMs);
                setRateLimitHeaders(reply, result);

                if (!result.allowed) {
                    return reply.code(429).send({
                        error: 'RATE_LIMIT_EXCEEDED',
                        message: 'Troppe richieste. Riprova più tardi.',
                        retryAfter: Math.ceil(result.resetIn / 1000),
                    });
                }
                return;
            }

            const plan = company.plan as PlanType;
            const companyId = company.id;

            // Determine rate limit based on endpoint or general
            const limits = endpoint
                ? (ENDPOINT_LIMITS[endpoint]?.[plan] || RATE_LIMITS[plan])
                : RATE_LIMITS[plan];

            const key = endpoint
                ? `${keyPrefix}:${endpoint}:${companyId}`
                : `${keyPrefix}:general:${companyId}`;

            const result = checkRateLimit(key, limits.requests, limits.windowMs);
            setRateLimitHeaders(reply, result);

            if (!result.allowed) {
                return reply.code(429).send({
                    error: 'RATE_LIMIT_EXCEEDED',
                    message: getRateLimitMessage(plan, endpoint),
                    currentPlan: plan,
                    limit: limits.requests,
                    window: `${limits.windowMs / 1000} seconds`,
                    retryAfter: Math.ceil(result.resetIn / 1000),
                    upgradeUrl: plan !== 'enterprise' ? '/dashboard/upgrade' : undefined,
                    upgradeBenefit: plan !== 'enterprise'
                        ? `Passa a ${plan === 'basic' ? 'Premium' : 'Enterprise'} per limiti più alti`
                        : undefined,
                });
            }

            (request as any).company = company;
            (request as any).rateLimit = result;

        } catch (error) {
            console.error('Rate limit middleware error:', error);
            if (!skipOnError) {
                throw error;
            }
            // Continue on error if skipOnError is true
        }
    };
}

/**
 * Check rate limit for a key
 */
function checkRateLimit(
    key: string,
    maxRequests: number,
    windowMs: number
): {
    allowed: boolean;
    remaining: number;
    resetIn: number;
    total: number;
} {
    const now = Date.now();
    const entry = rateLimitStore.get(key);

    if (!entry || entry.resetAt < now) {
        // New window
        rateLimitStore.set(key, {
            count: 1,
            resetAt: now + windowMs,
        });
        return {
            allowed: true,
            remaining: maxRequests - 1,
            resetIn: windowMs,
            total: maxRequests,
        };
    }

    if (entry.count >= maxRequests) {
        return {
            allowed: false,
            remaining: 0,
            resetIn: entry.resetAt - now,
            total: maxRequests,
        };
    }

    entry.count++;
    return {
        allowed: true,
        remaining: maxRequests - entry.count,
        resetIn: entry.resetAt - now,
        total: maxRequests,
    };
}

/**
 * Set standard rate limit headers
 */
function setRateLimitHeaders(
    reply: FastifyReply,
    result: { remaining: number; resetIn: number; total: number }
) {
    reply.header('X-RateLimit-Limit', String(result.total));
    reply.header('X-RateLimit-Remaining', String(result.remaining));
    reply.header('X-RateLimit-Reset', String(Math.ceil(result.resetIn / 1000)));
}

/**
 * Get user-friendly rate limit message
 */
function getRateLimitMessage(plan: PlanType, endpoint?: string): string {
    if (endpoint === 'chat') {
        return 'Hai inviato troppi messaggi. Attendi qualche secondo prima di riprovare.';
    }
    if (endpoint === 'crawler') {
        return 'Hai avviato troppi crawl. Attendi prima di avviarne un altro.';
    }
    if (endpoint === 'documents') {
        return 'Hai caricato troppi documenti. Riprova più tardi.';
    }
    return 'Troppe richieste. Riprova tra qualche secondo.';
}

/**
 * Simple IP-based rate limiter for public endpoints (no auth required)
 */
export function rateLimitByIP(
    requests: number = 30,
    windowMs: number = 60000
) {
    return async function ipRateLimitMiddleware(
        request: FastifyRequest,
        reply: FastifyReply
    ) {
        const ip = request.ip;
        const key = `rl:ip:${ip}`;

        const result = checkRateLimit(key, requests, windowMs);
        setRateLimitHeaders(reply, result);

        if (!result.allowed) {
            return reply.code(429).send({
                error: 'RATE_LIMIT_EXCEEDED',
                message: 'Troppe richieste. Riprova più tardi.',
                retryAfter: Math.ceil(result.resetIn / 1000),
            });
        }
    };
}

export default {
    rateLimitByPlan,
    rateLimitByIP,
    RATE_LIMITS,
    ENDPOINT_LIMITS,
};
