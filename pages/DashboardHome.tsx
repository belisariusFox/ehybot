import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BotConfig, Document, User } from '../types';
import { useTranslation } from 'react-i18next';
import { Users, MessageSquare, HardDrive, Activity, Zap, Trash2 } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { getBotStats, getConversations, deleteConversation, clearConversations } from '../services/api';

interface DashboardProps {
  documents: Document[];
  botConfig: BotConfig;
  user?: User | null;
}

interface BotStats {
  totalConversations: number;
  todayConversations: number;
  totalTokens: number;
  weeklyData: Array<{ day: string; count: number }>;
}

interface Conversation {
  id: string;
  user_message: string;
  bot_response: string;
  created_at: string;
}

// Helper to format time ago
const timeAgo = (dateString: string): string => {
  const now = new Date();
  const date = new Date(dateString);
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return 'adesso';
  if (diffMins < 60) return `${diffMins} min fa`;
  if (diffHours < 24) return `${diffHours} ore fa`;
  if (diffDays === 1) return 'ieri';
  return `${diffDays} giorni fa`;
};

// Helper to truncate text
const truncate = (text: string, maxLength: number): string => {
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength) + '...';
};

const DashboardHome: React.FC<DashboardProps> = ({ documents, botConfig, user }) => {
  const { t } = useTranslation();
  const [stats, setStats] = useState<BotStats | null>(null);
  const [recentConversations, setRecentConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadStats();
    loadRecentActivity();
  }, [botConfig.id]);

  const loadStats = async () => {
    try {
      const data = await getBotStats(botConfig.id);
      setStats(data.stats);
    } catch (err) {
      console.error('Error loading stats:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadRecentActivity = async () => {
    try {
      const data = await getConversations(botConfig.id);
      setRecentConversations(data.conversations?.slice(0, 10) || []);
    } catch (err) {
      console.error('Error loading conversations:', err);
    }
  };

  const handleDeleteConversation = async (id: string) => {
    if (!window.confirm(t('dashboard.recent_activity.confirm_delete_one'))) return;
    try {
      await deleteConversation(botConfig.id, id);
      setRecentConversations(prev => prev.filter(c => c.id !== id));
      loadStats(); // Refresh stats for total count
    } catch (err) {
      console.error('Error deleting conversation:', err);
    }
  };

  const handleClearAll = async () => {
    if (!window.confirm(t('dashboard.recent_activity.confirm_delete_all'))) return;
    try {
      await clearConversations(botConfig.id);
      setRecentConversations([]);
      loadStats();
    } catch (err) {
      console.error('Error clearing conversations:', err);
    }
  };

  const statCards = [
    { label: t('dashboard.stats.total_conversations'), value: stats?.totalConversations || 0, icon: MessageSquare, color: 'bg-blue-500' },
    { label: t('dashboard.stats.today'), value: stats?.todayConversations || 0, icon: Users, color: 'bg-green-500' },
    { label: t('dashboard.stats.documents'), value: documents.length, icon: HardDrive, color: 'bg-purple-500' },
    { label: t('dashboard.stats.tokens_used'), value: stats?.totalTokens?.toLocaleString() || '0', icon: Zap, color: 'bg-amber-500' },
  ];

  // Prepara dati per il grafico (usa dati reali o placeholder)
  const defaultDays = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];
  const chartData = stats?.weeklyData?.length
    ? stats.weeklyData.map(d => ({ name: d.day, chats: d.count }))
    : defaultDays.map(d => ({ name: d, chats: 0 }));

  // Check if user is "new" (created less than 1 hour ago)
  const isNewUser = user?.created_at && (new Date().getTime() - new Date(user.created_at).getTime()) < 60 * 60 * 1000;

  // Show onboarding if no documents
  const showOnboarding = documents.length === 0;

  return (
    <div className="space-y-8">
      {/* Onboarding Banner */}
      {showOnboarding && (
        <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-100 rounded-xl p-6 mb-6">
          <h2 className="text-xl font-bold text-slate-800 mb-4">{t('dashboard.onboarding.title')}</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Link to="/documents" className="bg-white p-4 rounded-lg shadow-sm border border-slate-200 hover:border-blue-400 hover:shadow-md transition-all group">
              <div className="w-10 h-10 bg-blue-100 text-blue-600 rounded-lg flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
                <HardDrive size={20} />
              </div>
              <h3 className="font-bold text-slate-900 mb-1">{t('dashboard.onboarding.step1_title')}</h3>
              <p className="text-sm text-slate-600">{t('dashboard.onboarding.step1_desc')}</p>
            </Link>

            <Link to="/test-chat" className="bg-white p-4 rounded-lg shadow-sm border border-slate-200 hover:border-green-400 hover:shadow-md transition-all group">
              <div className="w-10 h-10 bg-green-100 text-green-600 rounded-lg flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
                <MessageSquare size={20} />
              </div>
              <h3 className="font-bold text-slate-900 mb-1">{t('dashboard.onboarding.step2_title')}</h3>
              <p className="text-sm text-slate-600">{t('dashboard.onboarding.step2_desc')}</p>
            </Link>

            <Link to="/integration" className="bg-white p-4 rounded-lg shadow-sm border border-slate-200 hover:border-purple-400 hover:shadow-md transition-all group">
              <div className="w-10 h-10 bg-purple-100 text-purple-600 rounded-lg flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
                <Zap size={20} />
              </div>
              <h3 className="font-bold text-slate-900 mb-1">{t('dashboard.onboarding.step3_title')}</h3>
              <p className="text-sm text-slate-600">{t('dashboard.onboarding.step3_desc')}</p>
            </Link>
          </div>
        </div>
      )}

      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">
            {isNewUser ? t('dashboard.welcome_first') : t('dashboard.welcome')}{user?.name ? `, ${user.name}` : ''}!
          </h1>
          <p className="text-slate-500 mt-1">{t('dashboard.bot_stats', { name: botConfig.name })}</p>
        </div>
        <div className="bg-green-100 text-green-800 px-4 py-2 rounded-full text-sm font-medium flex items-center gap-2">
          <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></span>
          {t('dashboard.bot_active')}
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {statCards.map((stat, idx) => (
          <div key={idx} className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
            <div className={`p-3 rounded-lg ${stat.color} text-white`}>
              <stat.icon size={24} />
            </div>
            <div>
              <p className="text-sm text-slate-500 font-medium">{stat.label}</p>
              <p className="text-2xl font-bold text-slate-900">
                {loading ? '...' : stat.value}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Chart Area */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900 mb-6">{t('dashboard.chart.title')}</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} />
                <YAxis axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }}
                />
                <Bar dataKey="chats" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-bold text-slate-900">{t('dashboard.recent_activity.title')}</h2>
            {recentConversations.length > 0 && (
              <button
                onClick={handleClearAll}
                className="text-xs text-red-500 hover:text-red-700 font-medium flex items-center gap-1"
                title={t('dashboard.recent_activity.clear_all')}
              >
                <Trash2 size={12} />
                {t('dashboard.recent_activity.clear_all')}
              </button>
            )}
          </div>
          <div className="space-y-4">
            {recentConversations.length > 0 ? (
              recentConversations.map((conv, i) => (
                <div key={conv.id} className="flex items-start gap-3 pb-3 border-b border-slate-100 last:border-0">
                  <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-xs font-bold text-blue-600">
                    <MessageSquare size={14} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-800 truncate">
                      {truncate(conv.user_message, 40)}
                    </p>
                    <p className="text-xs text-slate-400">{timeAgo(conv.created_at)}</p>
                  </div>
                  <button
                    onClick={() => handleDeleteConversation(conv.id)}
                    className="p-1.5 text-slate-300 hover:text-red-500 transition-colors"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))
            ) : (
              <div className="text-center py-8 text-slate-400">
                <MessageSquare className="mx-auto mb-2 opacity-50" size={24} />
                <p className="text-sm">{t('dashboard.recent_activity.no_conversations')}</p>
              </div>
            )}
          </div>
          {recentConversations.length > 0 && (
            <button className="w-full mt-4 text-blue-600 text-sm font-medium hover:underline">
              {t('dashboard.recent_activity.view_all')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default DashboardHome;