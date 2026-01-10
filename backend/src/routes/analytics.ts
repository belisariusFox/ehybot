import { FastifyPluginAsync } from 'fastify';
import { getBotById, getBotsByCompany } from '../services/bots.js';
import { getCompanyByOwner } from '../services/companies.js';
import { requirePlan, requireFeature, rateLimitByPlan } from '../middleware/index.js';
import db from '../db/client.js';

/**
 * Advanced Analytics Routes - Premium and Enterprise only
 */
const analyticsRoutes: FastifyPluginAsync = async (fastify) => {

    // Basic analytics (all plans)
    fastify.get('/analytics/overview', {
        preHandler: [
            fastify.authenticate,
            rateLimitByPlan({ endpoint: 'analytics' })
        ]
    }, async (request, reply) => {
        const userId = (request.user as any).userId;
        const company = await getCompanyByOwner(userId);

        if (!company) {
            return reply.code(404).send({ error: 'Company not found' });
        }

        // Basic stats available to all plans
        const bots = await getBotsByCompany(company.id);

        const stats = await db.query(`
            SELECT 
                COUNT(DISTINCT c.id) as total_conversations,
                COALESCE(SUM(c.tokens_used), 0) as total_tokens,
                COUNT(DISTINCT DATE(c.created_at)) as active_days
            FROM conversations c
            JOIN bots b ON c.bot_id = b.id
            WHERE b.company_id = $1
            AND c.created_at >= NOW() - INTERVAL '30 days'
        `, [company.id]);

        return {
            plan: company.plan,
            bots: bots.length,
            monthlyLimit: company.monthly_limit,
            usedMessages: company.used_messages,
            overview: {
                totalConversations: parseInt(stats.rows[0]?.total_conversations || '0'),
                totalTokens: parseInt(stats.rows[0]?.total_tokens || '0'),
                activeDays: parseInt(stats.rows[0]?.active_days || '0'),
            }
        };
    });

    // Advanced analytics - Premium and Enterprise only
    fastify.get('/analytics/advanced', {
        preHandler: [
            fastify.authenticate,
            requireFeature('advanced_analytics'),
            rateLimitByPlan({ endpoint: 'analytics' })
        ]
    }, async (request, reply) => {
        const userId = (request.user as any).userId;
        const company = await getCompanyByOwner(userId);

        if (!company) {
            return reply.code(404).send({ error: 'Company not found' });
        }

        // Daily breakdown
        const dailyStats = await db.query(`
            SELECT 
                DATE(c.created_at) as date,
                COUNT(*) as conversations,
                COALESCE(SUM(c.tokens_used), 0) as tokens
            FROM conversations c
            JOIN bots b ON c.bot_id = b.id
            WHERE b.company_id = $1
            AND c.created_at >= NOW() - INTERVAL '30 days'
            GROUP BY DATE(c.created_at)
            ORDER BY date DESC
        `, [company.id]);

        // Per-bot breakdown
        const botStats = await db.query(`
            SELECT 
                b.id,
                b.name,
                COUNT(c.id) as conversations,
                COALESCE(SUM(c.tokens_used), 0) as tokens,
                COUNT(DISTINCT c.session_id) as unique_users
            FROM bots b
            LEFT JOIN conversations c ON c.bot_id = b.id AND c.created_at >= NOW() - INTERVAL '30 days'
            WHERE b.company_id = $1
            GROUP BY b.id, b.name
            ORDER BY conversations DESC
        `, [company.id]);

        // Peak hours (which hours have most activity)
        const hourlyStats = await db.query(`
            SELECT 
                EXTRACT(HOUR FROM c.created_at) as hour,
                COUNT(*) as conversations
            FROM conversations c
            JOIN bots b ON c.bot_id = b.id
            WHERE b.company_id = $1
            AND c.created_at >= NOW() - INTERVAL '7 days'
            GROUP BY EXTRACT(HOUR FROM c.created_at)
            ORDER BY hour
        `, [company.id]);

        return {
            plan: company.plan,
            period: '30 days',
            dailyBreakdown: dailyStats.rows,
            botStats: botStats.rows,
            hourlyDistribution: hourlyStats.rows,
            insights: {
                averageConversationsPerDay: dailyStats.rows.length > 0
                    ? Math.round(dailyStats.rows.reduce((sum: number, row: any) => sum + parseInt(row.conversations), 0) / dailyStats.rows.length)
                    : 0,
                mostActiveBots: botStats.rows.slice(0, 3).map((b: any) => b.name),
                peakHour: hourlyStats.rows.length > 0
                    ? hourlyStats.rows.reduce((max: any, row: any) => parseInt(row.conversations) > parseInt(max.conversations) ? row : max, hourlyStats.rows[0])?.hour
                    : null,
            }
        };
    });

    // Export analytics data - Premium and Enterprise only
    fastify.get('/analytics/export', {
        preHandler: [
            fastify.authenticate,
            requireFeature('export_data'),
            rateLimitByPlan({ endpoint: 'analytics' })
        ]
    }, async (request, reply) => {
        const userId = (request.user as any).userId;
        const { format = 'json', botId, startDate, endDate } = request.query as {
            format?: 'json' | 'csv';
            botId?: string;
            startDate?: string;
            endDate?: string;
        };

        const company = await getCompanyByOwner(userId);

        if (!company) {
            return reply.code(404).send({ error: 'Company not found' });
        }

        // Build query with optional filters
        let query = `
            SELECT 
                c.id,
                b.name as bot_name,
                c.session_id,
                c.user_message,
                c.bot_response,
                c.tokens_used,
                c.created_at
            FROM conversations c
            JOIN bots b ON c.bot_id = b.id
            WHERE b.company_id = $1
        `;
        const params: any[] = [company.id];
        let paramIndex = 2;

        if (botId) {
            query += ` AND c.bot_id = $${paramIndex}`;
            params.push(botId);
            paramIndex++;
        }

        if (startDate) {
            query += ` AND c.created_at >= $${paramIndex}`;
            params.push(startDate);
            paramIndex++;
        }

        if (endDate) {
            query += ` AND c.created_at <= $${paramIndex}`;
            params.push(endDate);
            paramIndex++;
        }

        query += ' ORDER BY c.created_at DESC LIMIT 10000';

        const result = await db.query(query, params);

        if (format === 'csv') {
            // Generate CSV
            const headers = ['id', 'bot_name', 'session_id', 'user_message', 'bot_response', 'tokens_used', 'created_at'];
            const csv = [
                headers.join(','),
                ...result.rows.map((row: any) =>
                    headers.map(h => `"${String(row[h] || '').replace(/"/g, '""')}"`).join(',')
                )
            ].join('\n');

            reply.header('Content-Type', 'text/csv');
            reply.header('Content-Disposition', 'attachment; filename="analytics-export.csv"');
            return csv;
        }

        return {
            exportedAt: new Date().toISOString(),
            recordCount: result.rows.length,
            data: result.rows,
        };
    });

    // Enterprise only: Custom reports
    fastify.get('/analytics/custom-report', {
        preHandler: [
            fastify.authenticate,
            requirePlan('enterprise'),
            rateLimitByPlan({ endpoint: 'analytics' })
        ]
    }, async (request, reply) => {
        const userId = (request.user as any).userId;
        const company = await getCompanyByOwner(userId);

        if (!company) {
            return reply.code(404).send({ error: 'Company not found' });
        }

        // Enterprise-level custom analytics
        // This could include:
        // - Custom date ranges
        // - Sentiment analysis
        // - Topic clustering
        // - User journey mapping
        // etc.

        return {
            message: 'Custom report endpoint - Enterprise feature',
            company: company.name,
            plan: company.plan,
            availableReports: [
                'sentiment_analysis',
                'topic_clustering',
                'user_journey',
                'conversion_funnel',
                'comparison_report'
            ],
            note: 'Contact support to request custom reports'
        };
    });
};

export default analyticsRoutes;
