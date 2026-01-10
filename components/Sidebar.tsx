import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { LayoutDashboard, FileText, Bot, MessageSquare, Code, Server, LogOut, Zap, User as UserIcon, Star, Shield, Heart, Smile, Coffee, Hash, Globe, Mail } from 'lucide-react';
import { logout, getAvatarUrl } from '../services/api';
import logo from '../src/assets/ehybot_logo_v1.png';
import { User } from '../types';

interface SidebarProps {
  user: User | null;
}

const Sidebar: React.FC<SidebarProps> = ({ user }) => {
  const location = useLocation();
  const { t, i18n } = useTranslation();

  const isActive = (path: string) => location.pathname === path ? 'bg-blue-600 text-white' : 'text-slate-400 hover:bg-slate-800 hover:text-white';

  const icons = {
    User: UserIcon, Bot, Zap, Star, Shield, Heart, Smile, Coffee, Code, Hash, Globe, Mail
  };

  const renderAvatar = () => {
    if (user?.avatar_type === 'image' && user.avatar_url) {
      return (
        <img
          src={getAvatarUrl(user.avatar_url)}
          alt={user.name || 'User'}
          className="w-8 h-8 rounded-full object-cover ring-2 ring-slate-800 group-hover:ring-blue-500 transition-all"
        />
      );
    }

    if (user?.avatar_type === 'icon' && user.avatar_icon) {
      const IconKey = user.avatar_icon as keyof typeof icons;
      const IconComp = icons[IconKey] || UserIcon;
      return (
        <div
          className="w-8 h-8 rounded-full flex items-center justify-center text-white shadow-lg group-hover:scale-110 transition-all font-bold"
          style={{ backgroundColor: user.avatar_color || '#3b82f6' }}
        >
          <IconComp size={16} />
        </div>
      );
    }

    // Default fallback
    return (
      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white font-bold text-sm group-hover:ring-2 group-hover:ring-blue-500 transition-all">
        {user?.name?.charAt(0)?.toUpperCase() || user?.email?.charAt(0)?.toUpperCase() || '?'}
      </div>
    );
  };

  return (
    <div className="w-64 bg-slate-900 text-white flex flex-col h-screen fixed left-0 top-0 border-r border-slate-800">
      <div className="p-6 flex items-center gap-4">
        <img src={logo} alt="EhyBot Logo" className="w-12 h-12 rounded-xl object-contain shadow-lg" />
        <span className="text-2xl font-bold tracking-tight">EhyBot</span>
      </div>

      <nav className="flex-1 px-4 py-4 space-y-6">
        <div>
          <p className="px-4 text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">{t('sidebar.sections.workspace')}</p>
          <div className="space-y-1">
            <Link to="/" className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${isActive('/')}`}>
              <LayoutDashboard size={20} />
              <span className="font-medium text-sm">{t('sidebar.menu.dashboard')}</span>
            </Link>
            <Link to="/documents" className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${isActive('/documents')}`}>
              <FileText size={20} />
              <span className="font-medium text-sm">{t('sidebar.menu.knowledge_base')}</span>
            </Link>
            <Link to="/bot-settings" className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${isActive('/bot-settings')}`}>
              <Bot size={20} />
              <span className="font-medium text-sm">{t('sidebar.menu.bot_settings')}</span>
            </Link>
          </div>
        </div>

        <div>
          <p className="px-4 text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">{t('sidebar.sections.tools')}</p>
          <div className="space-y-1">
            <Link to="/test-chat" className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${isActive('/test-chat')}`}>
              <MessageSquare size={20} />
              <span className="font-medium text-sm">{t('sidebar.menu.test_chat')}</span>
            </Link>
            <Link to="/integration" className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${isActive('/integration')}`}>
              <Code size={20} />
              <span className="font-medium text-sm">{t('sidebar.menu.integration')}</span>
            </Link>
            <Link to="/backend-export" className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${isActive('/backend-export')}`}>
              <Server size={20} />
              <span className="font-medium text-sm">{t('sidebar.menu.backend_code')}</span>
            </Link>
          </div>
        </div>

        <div>
          <p className="px-4 text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">{t('sidebar.sections.account')}</p>
          <div className="space-y-1">
            <Link to="/settings" className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${isActive('/settings')}`}>
              <Zap size={20} />
              <span className="font-medium text-sm">{t('sidebar.menu.subscription')}</span>
            </Link>
            <Link to="/profile" className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${isActive('/profile')}`}>
              <UserIcon size={20} />
              <span className="font-medium text-sm">{t('sidebar.menu.profile')}</span>
            </Link>
          </div>
        </div>
      </nav>

      <div className="p-4 border-t border-slate-800 space-y-4">
        <div className="flex items-center justify-between px-2">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-widest leading-none">Lingua</span>
          <div className="flex gap-2">
            <button
              onClick={() => i18n.changeLanguage('it')}
              className={`text-[10px] font-bold px-2 py-1 rounded transition-colors ${i18n.language === 'it' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`}
            >
              IT
            </button>
            <button
              onClick={() => i18n.changeLanguage('en')}
              className={`text-[10px] font-bold px-2 py-1 rounded transition-colors ${i18n.language === 'en' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`}
            >
              EN
            </button>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Link to="/profile" className="flex items-center gap-3 flex-1 min-w-0 group">
            {renderAvatar()}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate group-hover:text-blue-400 transition-colors">{user?.name || t('sidebar.user.default_name')}</p>
              <p className="text-xs text-slate-500 truncate">{user?.email || ''}</p>
            </div>
          </Link>
          <button
            onClick={logout}
            className="p-2 text-slate-400 hover:text-red-400 hover:bg-slate-800 rounded-lg transition-colors"
            title={t('sidebar.user.logout')}
          >
            <LogOut size={18} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default Sidebar;