import React, { useState } from 'react';
import { apiFetch, setToken } from '../lib/api';
import { User } from '../types';
import { TalmizniLogo } from './Logo';
import { KeyRound, LogIn, UserPlus, ShieldCheck } from 'lucide-react';

interface Props {
  onSuccess: (user: User) => void;
}

export const AuthScreen: React.FC<Props> = ({ onSuccess }) => {
  const [mode, setMode] = useState<'login' | 'register' | 'recover'>('login');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('SHABAB-2026');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [isMinor, setIsMinor] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await apiFetch<{ token: string; user: User }>('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ username, password, deviceName: navigator.platform || 'متصفح شخصي' }),
        });
        setToken(res.token);
        onSuccess(res.user);
      } else if (mode === 'register') {
        const res = await apiFetch<{ token: string; user: User }>('/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            name,
            username,
            password,
            inviteCode,
            isMinor,
            deviceName: navigator.platform || 'متصفح شخصي',
          }),
        });
        setToken(res.token);
        onSuccess(res.user);
      } else {
        const res = await apiFetch<{ message: string }>('/auth/recover', {
          method: 'POST',
          body: JSON.stringify({ username, recoveryCode, newPassword: password }),
        });
        setMessage(res.message);
        setMode('login');
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const quickFill = (u: string) => {
    setMode('login');
    setUsername(u);
    setPassword('talmizni123');
  };

  return (
    <div className="min-h-screen flex flex-col justify-center items-center p-4 bg-gradient-to-b from-[#0B192C] via-[#102542] to-[#07111E] text-white">
      <div className="w-full max-w-md bg-white dark:bg-[#0F1E36] text-[#0B192C] dark:text-white rounded-3xl shadow-2xl p-6 sm:p-8 border border-[#D4AF37]/30">
        <div className="flex flex-col items-center text-center mb-6">
          <TalmizniLogo size={64} showText={false} />
          <h1 className="text-2xl font-extrabold mt-3">تلمذني | TALMIZNI</h1>
          <p className="text-sm text-slate-500 dark:text-slate-300 mt-1">
            منصة التلمذة المسيحية المتكاملة للكنائس
          </p>
          <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D4AF37]/15 text-[#9A7B1C] dark:text-[#F5D77F] text-xs font-bold">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>إعداد وتطوير: بشارة فريد</span>
          </div>
        </div>

        <div className="flex gap-2 mb-5 bg-slate-100 dark:bg-[#07111E] p-1 rounded-2xl">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition ${
              mode === 'login' ? 'bg-[#0B192C] text-white shadow' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            تسجيل الدخول
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition ${
              mode === 'register' ? 'bg-[#0B192C] text-white shadow' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            حساب جديد
          </button>
          <button
            type="button"
            onClick={() => setMode('recover')}
            className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition ${
              mode === 'recover' ? 'bg-[#0B192C] text-white shadow' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            استعادة
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-sm font-semibold">
            {error}
          </div>
        )}
        {message && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-sm font-semibold">
            {message}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label className="block text-sm font-bold mb-1">الاسم الكامل</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثال: مارك جرجس"
                className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#07111E] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-bold mb-1">اسم المستخدم</label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="مثال: bishara"
              className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#07111E] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
            />
          </div>

          {mode === 'recover' && (
            <div>
              <label className="block text-sm font-bold mb-1">كود الاستعادة الشخصي</label>
              <input
                type="text"
                required
                value={recoveryCode}
                onChange={(e) => setRecoveryCode(e.target.value)}
                placeholder="مثال: REC-BISHARA-2026"
                className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#07111E] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-bold mb-1">
              {mode === 'recover' ? 'كلمة المرور الجديدة' : 'كلمة المرور'}
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#07111E] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
            />
          </div>

          {mode === 'register' && (
            <>
              <div>
                <label className="block text-sm font-bold mb-1">كود دعوة المجموعة</label>
                <input
                  type="text"
                  required
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  placeholder="SHABAB-2026"
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#07111E] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isMinor}
                  onChange={(e) => setIsMinor(e.target.checked)}
                  className="w-4 h-4 accent-[#D4AF37]"
                />
                <span>حساب قاصر (تفعيل ضوابط الخصوصية الإضافية ومنع الرسائل الخاصة)</span>
              </label>
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-2xl bg-[#0B192C] hover:bg-[#13294B] text-white font-bold text-base flex items-center justify-center gap-2 border border-[#D4AF37]/50 shadow-lg transition disabled:opacity-60"
          >
            {mode === 'login' && <LogIn className="w-5 h-5 text-[#D4AF37]" />}
            {mode === 'register' && <UserPlus className="w-5 h-5 text-[#D4AF37]" />}
            {mode === 'recover' && <KeyRound className="w-5 h-5 text-[#D4AF37]" />}
            <span>
              {loading
                ? 'جاري المعالجة...'
                : mode === 'login'
                ? 'دخول إلى المنصة'
                : mode === 'register'
                ? 'إنشاء الحساب والانضمام'
                : 'تحديث كلمة المرور'}
            </span>
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-700">
          <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-2 text-center">
            حسابات جاهزة لاختبار الصلاحيات (كلمة المرور: talmizni123):
          </p>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              type="button"
              onClick={() => quickFill('bishara')}
              className="p-2 rounded-xl bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 text-[#8A6D1B] dark:text-[#F5D77F] font-bold"
            >
              المدير الرئيسي (بشارة فريد)
            </button>
            <button
              type="button"
              onClick={() => quickFill('mina_lead')}
              className="p-2 rounded-xl bg-slate-100 dark:bg-[#07111E] hover:bg-slate-200 dark:hover:bg-slate-800 font-semibold"
            >
              مسؤول التلمذة
            </button>
            <button
              type="button"
              onClick={() => quickFill('marina_sup')}
              className="p-2 rounded-xl bg-slate-100 dark:bg-[#07111E] hover:bg-slate-200 dark:hover:bg-slate-800 font-semibold"
            >
              مشرف المجموعة
            </button>
            <button
              type="button"
              onClick={() => quickFill('kerolos')}
              className="p-2 rounded-xl bg-slate-100 dark:bg-[#07111E] hover:bg-slate-200 dark:hover:bg-slate-800 font-semibold"
            >
              عضو التلمذة
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
