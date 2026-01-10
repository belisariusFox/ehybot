import React, { useState } from 'react';
import { User, Mail, Shield, Key, Save, AlertCircle, CheckCircle, Upload, Bot, Zap, Star, Heart, Smile, Coffee, Code, Hash, Globe, Image as ImageIcon, Palette } from 'lucide-react';
import { updateProfile, changePassword, getAvatarUrl } from '../services/api';
import { User as UserType } from '../types';

interface ProfileProps {
    user: UserType | null;
    onUpdateUser: (user: UserType) => void;
}

const Profile: React.FC<ProfileProps> = ({ user, onUpdateUser }) => {
    const [name, setName] = useState(user?.name || '');
    const [email, setEmail] = useState(user?.email || '');
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');

    const [updatingProfile, setUpdatingProfile] = useState(false);
    const [changingPassword, setChangingPassword] = useState(false);
    const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);

    // Avatar state
    const [avatarType, setAvatarType] = useState<'image' | 'icon'>(user?.avatar_type || 'icon');
    const [avatarColor, setAvatarColor] = useState(user?.avatar_color || '#3b82f6');
    const [avatarIcon, setAvatarIcon] = useState(user?.avatar_icon || 'User');
    const [avatarFile, setAvatarFile] = useState<File | null>(null);
    const [avatarPreview, setAvatarPreview] = useState<string | null>(user?.avatar_url ? getAvatarUrl(user.avatar_url) : null);

    const icons = {
        User, Bot, Zap, Star, Shield, Heart, Smile, Coffee, Code, Hash, Globe, Mail
    };

    const colors = [
        '#3b82f6', '#8b5cf6', '#ec4899', '#ef4444', '#f59e0b', '#10b981', '#06b6d4', '#64748b'
    ];

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            const file = e.target.files[0];
            setAvatarFile(file);
            setAvatarType('image');
            const reader = new FileReader();
            reader.onloadend = () => {
                setAvatarPreview(reader.result as string);
            };
            reader.readAsDataURL(file);
        }
    };

    const handleUpdateProfile = async (e: React.FormEvent) => {
        e.preventDefault();
        setUpdatingProfile(true);
        setMessage(null);
        try {
            let result;
            if (avatarFile && avatarType === 'image') {
                const formData = new FormData();
                formData.append('name', name);
                formData.append('email', email);
                formData.append('avatar', avatarFile);
                formData.append('avatar_type', 'image');
                result = await updateProfile(formData);
            } else {
                result = await updateProfile({
                    name,
                    email,
                    avatar_type: avatarType,
                    avatar_icon: avatarIcon,
                    avatar_color: avatarColor
                });
            }
            onUpdateUser(result.user);
            setMessage({ type: 'success', text: 'Profilo aggiornato con successo' });
        } catch (err: any) {
            setMessage({ type: 'error', text: err.message || 'Errore durante l\'aggiornamento' });
        } finally {
            setUpdatingProfile(false);
        }
    };

    const handleChangePassword = async (e: React.FormEvent) => {
        e.preventDefault();
        if (newPassword !== confirmPassword) {
            setMessage({ type: 'error', text: 'Le password non coincidono' });
            return;
        }
        setChangingPassword(true);
        setMessage(null);
        try {
            await changePassword(currentPassword, newPassword);
            setMessage({ type: 'success', text: 'Password modificata con successo' });
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
        } catch (err: any) {
            setMessage({ type: 'error', text: err.message || 'Errore durante il cambio password' });
        } finally {
            setChangingPassword(false);
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between mb-8">
                <div>
                    <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Profilo Utente</h1>
                    <p className="text-slate-500 mt-1">Gestisci le tue informazioni personali e la sicurezza</p>
                </div>
            </div>

            {
                message && (
                    <div className={`p-4 rounded-xl flex items-center gap-3 ${message.type === 'success' ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'
                        }`}>
                        {message.type === 'success' ? <CheckCircle size={20} /> : <AlertCircle size={20} />}
                        <span className="font-medium text-sm">{message.text}</span>
                    </div>
                )
            }

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Avatar e Personalizzazione */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden h-fit">
                    <div className="p-6 border-b border-slate-100 flex items-center gap-3">
                        <div className="p-2 bg-pink-50 text-pink-600 rounded-lg">
                            <Palette size={20} />
                        </div>
                        <h2 className="text-lg font-semibold text-slate-800">Avatar e Design</h2>
                    </div>
                    <div className="p-6 space-y-6">
                        {/* Preview */}
                        <div className="flex flex-col items-center gap-4 py-4">
                            <div
                                className="w-32 h-32 rounded-full flex items-center justify-center overflow-hidden shadow-inner border-4 border-slate-50"
                                style={{
                                    backgroundColor: avatarType === 'icon' ? avatarColor : 'transparent',
                                    color: 'white'
                                }}
                            >
                                {avatarType === 'image' && avatarPreview ? (
                                    <img src={avatarPreview} alt="Avatar Preview" className="w-full h-full object-cover" />
                                ) : (
                                    React.createElement(icons[avatarIcon as keyof typeof icons] || User, { size: 64 })
                                )}
                            </div>
                            <div className="flex gap-2">
                                <button
                                    onClick={() => setAvatarType('icon')}
                                    className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${avatarType === 'icon' ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                                >
                                    Genera Icona
                                </button>
                                <label className={`px-3 py-1.5 rounded-lg text-sm font-medium cursor-pointer transition-all ${avatarType === 'image' ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
                                    <input type="file" className="hidden" accept="image/*" onChange={handleFileChange} />
                                    Carica Foto
                                </label>
                            </div>
                        </div>

                        {avatarType === 'icon' && (
                            <div className="space-y-6 animate-in fade-in duration-300">
                                <div>
                                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">Scegli un simbolo</label>
                                    <div className="grid grid-cols-6 gap-2">
                                        {Object.keys(icons).map((iconName) => {
                                            const IconComp = icons[iconName as keyof typeof icons];
                                            return (
                                                <button
                                                    key={iconName}
                                                    onClick={() => setAvatarIcon(iconName)}
                                                    className={`p-2.5 rounded-xl flex items-center justify-center transition-all ${avatarIcon === iconName ? 'bg-blue-50 text-blue-600 ring-2 ring-blue-500' : 'bg-slate-50 text-slate-400 hover:bg-slate-100'}`}
                                                >
                                                    <IconComp size={20} />
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">Colore di sfondo</label>
                                    <div className="flex flex-wrap gap-2">
                                        {colors.map((color) => (
                                            <button
                                                key={color}
                                                onClick={() => setAvatarColor(color)}
                                                className={`w-8 h-8 rounded-full transition-all ${avatarColor === color ? 'ring-2 ring-offset-2 ring-slate-400' : 'hover:scale-110'}`}
                                                style={{ backgroundColor: color }}
                                            />
                                        ))}
                                    </div>
                                </div>
                            </div>
                        )}

                        {avatarType === 'image' && (
                            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 animate-in fade-in duration-300">
                                <div className="flex items-center gap-3 text-slate-600">
                                    <ImageIcon size={20} />
                                    <div className="text-sm">
                                        <p className="font-medium">Immagine personalizzata</p>
                                        <p className="text-xs text-slate-400">Trascina o seleziona un file JPG/PNG</p>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Informazioni Personali */}
                <div className="space-y-8">
                    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                        <div className="p-6 border-b border-slate-100 flex items-center gap-3">
                            <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
                                <User size={20} />
                            </div>
                            <h2 className="text-lg font-semibold text-slate-800">Dati Account</h2>
                        </div>
                        <form onSubmit={handleUpdateProfile} className="p-6 space-y-4">
                            <div className="grid grid-cols-1 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1.5">Nome Completo</label>
                                    <div className="relative">
                                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                                            <User size={18} />
                                        </div>
                                        <input
                                            type="text"
                                            value={name}
                                            onChange={(e) => setName(e.target.value)}
                                            className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all outline-none"
                                            placeholder="Il tuo nome"
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1.5">Indirizzo Email</label>
                                    <div className="relative">
                                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                                            <Mail size={18} />
                                        </div>
                                        <input
                                            type="email"
                                            value={email}
                                            onChange={(e) => setEmail(e.target.value)}
                                            className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all outline-none"
                                            placeholder="la-tua-email@esempio.com"
                                        />
                                    </div>
                                </div>
                            </div>
                            <div className="pt-2">
                                <button
                                    type="submit"
                                    disabled={updatingProfile}
                                    className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2.5 px-4 rounded-xl transition-all shadow-lg shadow-blue-500/20 disabled:opacity-50"
                                >
                                    {updatingProfile ? 'Aggiornamento...' : <><Save size={18} /> Salva Profilo</>}
                                </button>
                            </div>
                        </form>
                    </div>

                    {/* Sicurezza e Password */}
                    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                        <div className="p-6 border-b border-slate-100 flex items-center gap-3">
                            <div className="p-2 bg-purple-50 text-purple-600 rounded-lg">
                                <Shield size={20} />
                            </div>
                            <h2 className="text-lg font-semibold text-slate-800">Sicurezza</h2>
                        </div>
                        <form onSubmit={handleChangePassword} className="p-6 space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1.5">Password Attuale</label>
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                                        <Key size={18} />
                                    </div>
                                    <input
                                        type="password"
                                        value={currentPassword}
                                        onChange={(e) => setCurrentPassword(e.target.value)}
                                        className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 transition-all outline-none"
                                        placeholder="••••••••"
                                    />
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1.5">Nuova Password</label>
                                    <input
                                        type="password"
                                        value={newPassword}
                                        onChange={(e) => setNewPassword(e.target.value)}
                                        className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 transition-all outline-none"
                                        placeholder="••••••••"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1.5">Conferma Nuova</label>
                                    <input
                                        type="password"
                                        value={confirmPassword}
                                        onChange={(e) => setConfirmPassword(e.target.value)}
                                        className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 transition-all outline-none"
                                        placeholder="••••••••"
                                    />
                                </div>
                            </div>
                            <div className="pt-2">
                                <button
                                    type="submit"
                                    disabled={changingPassword}
                                    className="w-full flex items-center justify-center gap-2 bg-slate-900 hover:bg-black text-white font-semibold py-2.5 px-4 rounded-xl transition-all shadow-lg shadow-slate-900/10 disabled:opacity-50"
                                >
                                    {changingPassword ? 'Modifica...' : <><Key size={18} /> Cambia Password</>}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Profile;
