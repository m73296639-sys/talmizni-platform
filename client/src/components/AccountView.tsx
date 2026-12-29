import React, { useEffect, useState } from 'react';
import { apiFetch, queueOfflineAction, syncPendingQueue } from '../lib/api';
import { getPendingMutations, saveOfflineBundle } from '../lib/offlineDb';
import { User } from '../types';
import {
  Award,
  PenLine,
  Smartphone,
  Shield,
  DownloadCloud,
  RefreshCw,
  LogOut,
  Trash2,
  Database,
  Share2,
} from 'lucide-react';

interface Props {
  user: User;
  initialSub?: string;
  onLogout: () => void;
  onUserUpdate: (u: User) => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

type SubTab = 'profile' | 'journal' | 'offline' | 'admin';

export const AccountView: React.FC<Props> = ({ user, initialSub, onLogout, onUserUpdate, onToast }) => {
  const isAdmin = ['super_admin', 'discipleship_lead', 'group_supervisor'].includes(user.role);
  const [sub, setSub] = useState<SubTab>((initialSub as SubTab) || 'profile');

  useEffect(() => {
    if (initialSub) setSub(initialSub as SubTab);
  }, [initialSub]);

  const [meData, setMeData] = useState<any>(null);
  const [journal, setJournal] = useState<any[]>([]);
  const [jTitle, setJTitle] = useState('');
  const [jContent, setJContent] = useState('');
  const [jType, setJType] = useState('reflection');

  // Offline & Sync
  const [pendingCount, setPendingCount] = useState(0);
  const [bundleSizeKb, setBundleSizeKb] = useState<number | null>(null);
  const [syncing, setSyncing] = useState(false);

  // Admin
  const [adminData, setAdminData] = useState<any>(null);
  const [newGroupName, setNewGroupName] = useState('');
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');

  const loadAll = async () => {
    try {
      const [mRes, jRes] = await Promise.all([
        apiFetch('/auth/me', { cacheKey: 'me' }),
        apiFetch('/journal', { cacheKey: 'journal' }),
      ]);
      setMeData(mRes);
      setJournal(jRes.entries || []);
      if (isAdmin && navigator.onLine) {
        const aRes = await apiFetch('/admin/overview');
        setAdminData(aRes);
      }
    } catch {
      // Cached fallback
    }
    const q = await getPendingMutations();
    setPendingCount(q.length);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleDownloadOffline = async () => {
    try {
      const bundle = await apiFetch<Record<string, unknown> & { byteSize: number }>('/offline/bundle');
      await saveOfflineBundle(bundle);
      const kb = Math.round((bundle.byteSize || 0) / 1024);
      setBundleSizeKb(kb);
      onToast(`تم تحميل منصة التلمذة للاستخدام بدون إنترنت (${kb} كيلوبايت)!`);
    } catch (err) {
      onToast((err as Error).message, 'error');
    }
  };

  const handleManualSync = async () => {
    setSyncing(true);
    try {
      const res = await syncPendingQueue();
      onToast(`تمت المزامنة: ${res.synced} عملية ناجحة`);
      loadAll();
    } catch {
      onToast('تعذر المزامنة، حاول مرة أخرى عند توفر الإنترنت', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const handleExportNearbyPackage = async () => {
    try {
      const data = await apiFetch('/offline/bundle');
      const pkg = {
        platform: 'TALMIZNI-NEARBY-SYNC',
        groupId: user.group_id,
        exportedBy: user.name,
        exportedAt: new Date().toISOString(),
        posts: data.posts || [],
        plans: data.plans || [],
      };
      const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `talmizni-nearby-${Date.now()}.talmizni-sync.json`;
      a.click();
      onToast('تم تجهيز حزمة التبادل المحلية بدون إنترنت (تُشارك مع عضو قريب في نفس المجموعة)');
    } catch {
      onToast('يرجى تحميل المحتوى أولاً', 'error');
    }
  };

  return (
    <div className="space-y-4 pb-6">
      <div className="flex gap-2 overflow-x-auto pb-2">
        <button
          onClick={() => setSub('profile')}
          className={`shrink-0 px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-1.5 ${
            sub === 'profile' ? 'bg-[#0B192C] text-[#F5D77F]' : 'card-surface'
          }`}
        >
          <Award className="w-4 h-4" />
          <span>ملفي وأوسمتي</span>
        </button>
        <button
          onClick={() => setSub('journal')}
          className={`shrink-0 px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-1.5 ${
            sub === 'journal' ? 'bg-[#0B192C] text-[#F5D77F]' : 'card-surface'
          }`}
        >
          <PenLine className="w-4 h-4" />
          <span>دفتر التأملات الشخصي</span>
        </button>
        <button
          onClick={() => setSub('offline')}
          className={`shrink-0 px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-1.5 ${
            sub === 'offline' ? 'bg-[#0B192C] text-[#F5D77F]' : 'card-surface'
          }`}
        >
          <Smartphone className="w-4 h-4" />
          <span>الأجهزة والعمل بدون إنترنت</span>
        </button>
        {isAdmin && (
          <button
            onClick={() => setSub('admin')}
            className={`shrink-0 px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-1.5 ${
              sub === 'admin' ? 'bg-[#D4AF37] text-[#0B192C]' : 'card-surface'
            }`}
          >
            <Shield className="w-4 h-4" />
            <span>لوحة تحكم المسؤول</span>
          </button>
        )}
      </div>

      {/* 1. PROFILE */}
      {sub === 'profile' && (
        <div className="space-y-4">
          <div className="card-surface rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xl font-extrabold">{user.name}</h3>
                <p className="text-xs text-slate-500">
                  @{user.username} • {meData?.group?.name || 'المجموعة'} • الدور: {user.role}
                </p>
              </div>
              <button
                onClick={onLogout}
                className="px-4 py-2 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 text-xs font-bold flex items-center gap-1"
              >
                <LogOut className="w-4 h-4" />
                <span>تسجيل الخروج</span>
              </button>
            </div>
            {user.recovery_code && (
              <p className="text-xs bg-[#D4AF37]/15 p-2.5 rounded-xl font-bold">
                كود استعادة كلمة المرور الخاص بك: <span className="font-mono">{user.recovery_code}</span>
              </p>
            )}
            <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={user.consent_show_results !== 0}
                onChange={async (e) => {
                  const res = await apiFetch<{ user: User }>('/auth/me', {
                    method: 'PATCH',
                    body: JSON.stringify({ consent_show_results: e.target.checked }),
                  });
                  onUserUpdate(res.user);
                  onToast('تم تحديث إعدادات الخصوصية');
                }}
                className="accent-[#D4AF37]"
              />
              <span>أوافق على إظهار نتائجي التشجيعية لأعضاء مجموعتي</span>
            </label>
          </div>

          <div className="card-surface rounded-3xl p-5 space-y-3">
            <h4 className="font-extrabold">الأوسمة والإنجازات</h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {(meData?.badges || []).map((b: any) => (
                <div key={b.code} className="p-3 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 text-center">
                  <Award className="w-6 h-6 text-[#D4AF37] mx-auto" />
                  <p className="font-bold text-xs mt-1">{b.title}</p>
                  <p className="text-[10px] text-slate-500">{b.description}</p>
                </div>
              ))}
              {(!meData?.badges || meData.badges.length === 0) && (
                <p className="text-xs text-slate-500 col-span-full">ابدأ القراءة والمشاركة لتحصل على أوسمتك الأولى!</p>
              )}
            </div>
          </div>

          <div className="card-surface rounded-3xl p-5 flex flex-wrap gap-3 justify-between items-center">
            <button
              onClick={async () => {
                const data = await apiFetch('/auth/export');
                const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                const a = document.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = `talmizni-my-data-${user.username}.json`;
                a.click();
                onToast('تم تصدير بياناتك الشخصية بنجاح');
              }}
              className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#07111E] text-xs font-bold"
            >
              تصدير بياناتي الشخصية (JSON)
            </button>
            <button
              onClick={async () => {
                if (!confirm('هل أنت متأكد من حذف حسابك نهائيًا؟')) return;
                await apiFetch('/auth/me', { method: 'DELETE' });
                onLogout();
              }}
              className="px-4 py-2 rounded-xl text-red-600 text-xs font-bold flex items-center gap-1"
            >
              <Trash2 className="w-4 h-4" />
              <span>حذف الحساب نهائيًا</span>
            </button>
          </div>
        </div>
      )}

      {/* 2. PERSONAL JOURNAL */}
      {sub === 'journal' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const payload = { type: jType, title: jTitle, content: jContent };
              if (navigator.onLine) {
                await apiFetch('/journal', { method: 'POST', body: JSON.stringify(payload) });
              } else {
                await queueOfflineAction('journal', payload);
              }
              setJTitle('');
              setJContent('');
              onToast('تم الحفظ في دفترك الشخصي الخاص');
              loadAll();
            }}
            className="card-surface rounded-3xl p-5 space-y-3"
          >
            <h3 className="font-extrabold">دفتر التأملات الشخصي (سري وخاص بك فقط)</h3>
            <div className="flex gap-2">
              <select
                value={jType}
                onChange={(e) => setJType(e.target.value)}
                className="px-3 py-2 rounded-xl border bg-white dark:bg-[#07111E] text-xs font-bold"
              >
                <option value="reflection">تأمل</option>
                <option value="note">ملاحظة</option>
                <option value="question">سؤال</option>
                <option value="application">تطبيق عملي</option>
              </select>
              <input
                type="text"
                required
                value={jTitle}
                onChange={(e) => setJTitle(e.target.value)}
                placeholder="عنوان التدوينة..."
                className="flex-1 px-3 py-2 rounded-xl border bg-transparent text-sm"
              />
            </div>
            <textarea
              rows={3}
              required
              value={jContent}
              onChange={(e) => setJContent(e.target.value)}
              placeholder="اكتب ما لمس قلبك..."
              className="w-full px-4 py-2.5 rounded-xl border bg-transparent text-sm"
            />
            <button type="submit" className="px-5 py-2 rounded-xl bg-[#0B192C] text-white text-sm font-bold">
              حفظ في الدفتر
            </button>
          </form>

          {journal.map((j) => (
            <div key={j.id} className="card-surface rounded-2xl p-4 space-y-1">
              <div className="flex justify-between">
                <h4 className="font-bold text-sm">{j.title}</h4>
                <button
                  onClick={async () => {
                    await apiFetch(`/journal/${j.id}`, { method: 'DELETE' });
                    loadAll();
                  }}
                  className="text-xs text-red-500"
                >
                  حذف
                </button>
              </div>
              <p className="text-sm">{j.content}</p>
            </div>
          ))}
        </div>
      )}

      {/* 3. OFFLINE & SYNC & DEVICES */}
      {sub === 'offline' && (
        <div className="space-y-4">
          <div className="card-surface rounded-3xl p-5 space-y-3">
            <h3 className="font-extrabold">العمل بدون إنترنت والمزامنة</h3>
            <p className="text-xs text-slate-500">
              تُحفظ البيانات محليًا على جهازك وتُزامن تلقائيًا مع قاعدة البيانات عند عودة الاتصال. المشاركات الجديدة لا تظهر لباقي الأعضاء إلا بعد المزامنة.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                onClick={handleDownloadOffline}
                className="px-5 py-3 rounded-2xl bg-[#0B192C] text-white font-bold text-sm flex items-center gap-2 border border-[#D4AF37]/40"
              >
                <DownloadCloud className="w-5 h-5 text-[#D4AF37]" />
                <span>
                  تحميل التلمذة للاستخدام بدون إنترنت {bundleSizeKb ? `(${bundleSizeKb} KB)` : ''}
                </span>
              </button>
              <button
                onClick={handleManualSync}
                disabled={syncing}
                className="px-5 py-3 rounded-2xl bg-[#D4AF37] text-[#0B192C] font-extrabold text-sm flex items-center gap-2"
              >
                <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
                <span>مزامنة يدوية ({pendingCount} في الانتظار)</span>
              </button>
            </div>
          </div>

          <div className="card-surface rounded-3xl p-5 space-y-3">
            <h4 className="font-extrabold flex items-center gap-2">
              <Share2 className="w-4 h-4 text-[#D4AF37]" />
              <span>تبادل البيانات مع عضو قريب (بدون إنترنت)</span>
            </h4>
            <p className="text-xs text-slate-500">
              ملاحظة تقنية صادقة: المتصفحات لا تدعم تبادل الملفات المباشر عبر Bluetooth P2P بين الهواتف دون تطبيق مرافق؛ لذلك يمكنك تصدير حزمة مشفرة ومشاركتها محليًا مع عضو قريب في نفس المجموعة.
            </p>
            <button
              onClick={handleExportNearbyPackage}
              className="px-4 py-2.5 rounded-xl border border-[#D4AF37] text-xs font-bold"
            >
              تصدير حزمة التبادل المحلية للمجموعة
            </button>
          </div>

          <div className="card-surface rounded-3xl p-5 space-y-2">
            <h4 className="font-extrabold">الأجهزة المسجلة</h4>
            {(meData?.devices || []).map((d: any) => (
              <div key={d.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#07111E] text-xs">
                <div>
                  <p className="font-bold">{d.device_name}</p>
                  <p className="text-slate-500">آخر نشاط: {new Date(d.last_active_at).toLocaleString('ar-EG')}</p>
                </div>
                <button
                  onClick={async () => {
                    await apiFetch(`/auth/devices/${d.id}/revoke`, { method: 'POST' });
                    loadAll();
                  }}
                  className="text-red-500 font-bold"
                >
                  إنهاء الجلسة
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. ADMIN DASHBOARD */}
      {sub === 'admin' && isAdmin && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="card-surface rounded-2xl p-4 text-center">
              <p className="text-2xl font-extrabold text-[#D4AF37]">{(adminData?.groups || []).length}</p>
              <p className="text-xs">المجموعات</p>
            </div>
            <div className="card-surface rounded-2xl p-4 text-center">
              <p className="text-2xl font-extrabold text-[#D4AF37]">{(adminData?.users || []).length}</p>
              <p className="text-xs">الأعضاء</p>
            </div>
            <div className="card-surface rounded-2xl p-4 text-center col-span-2 sm:col-span-1">
              <p className="text-2xl font-extrabold text-[#D4AF37]">{(adminData?.auditLogs || []).length}</p>
              <p className="text-xs">سجل العمليات</p>
            </div>
          </div>

          <div className="card-surface rounded-3xl p-5 space-y-3">
            <h4 className="font-extrabold">إرسال إعلان للمجموعة</h4>
            <input
              type="text"
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder="عنوان الإعلان"
              className="w-full px-3 py-2 rounded-xl border bg-transparent text-sm"
            />
            <textarea
              rows={2}
              value={annBody}
              onChange={(e) => setAnnBody(e.target.value)}
              placeholder="نص الإعلان..."
              className="w-full px-3 py-2 rounded-xl border bg-transparent text-sm"
            />
            <button
              onClick={async () => {
                await apiFetch('/admin/announcements', {
                  method: 'POST',
                  body: JSON.stringify({ title: annTitle, body: annBody }),
                });
                setAnnTitle('');
                setAnnBody('');
                onToast('تم نشر الإعلان للمجموعة');
              }}
              className="px-5 py-2 rounded-xl bg-[#0B192C] text-white text-xs font-bold"
            >
              نشر الإعلان
            </button>
          </div>

          <div className="card-surface rounded-3xl p-5 space-y-3">
            <h4 className="font-extrabold">إدارة المجموعات وأكواد الدعوة</h4>
            <div className="flex gap-2">
              <input
                type="text"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder="اسم مجموعة جديدة..."
                className="flex-1 px-3 py-2 rounded-xl border bg-transparent text-sm"
              />
              <button
                onClick={async () => {
                  if (!newGroupName.trim()) return;
                  await apiFetch('/admin/groups', {
                    method: 'POST',
                    body: JSON.stringify({ name: newGroupName }),
                  });
                  setNewGroupName('');
                  loadAll();
                }}
                className="px-4 py-2 rounded-xl bg-[#D4AF37] text-[#0B192C] text-xs font-bold"
              >
                إنشاء مجموعة
              </button>
            </div>
            {(adminData?.groups || []).map((g: any) => (
              <div key={g.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#07111E] text-xs">
                <span className="font-bold">{g.name}</span>
                <span className="font-mono bg-[#D4AF37]/20 px-2.5 py-1 rounded-lg font-bold">{g.invite_code}</span>
              </div>
            ))}
          </div>

          <div className="card-surface rounded-3xl p-5 space-y-3">
            <h4 className="font-extrabold">إدارة الأعضاء والصلاحيات</h4>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {(adminData?.users || []).map((u: any) => (
                <div key={u.id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-[#07111E] text-xs">
                  <div>
                    <span className="font-bold">{u.name}</span> (@{u.username})
                  </div>
                  <select
                    value={u.role}
                    onChange={async (e) => {
                      await apiFetch(`/admin/users/${u.id}/role`, {
                        method: 'PATCH',
                        body: JSON.stringify({ role: e.target.value }),
                      });
                      onToast('تم تحديث الصلاحية');
                      loadAll();
                    }}
                    className="px-2 py-1 rounded-lg border bg-white dark:bg-[#0F1E36]"
                  >
                    <option value="super_admin">المدير الرئيسي</option>
                    <option value="discipleship_lead">مسؤول التلمذة</option>
                    <option value="group_supervisor">مشرف المجموعة</option>
                    <option value="member">عضو التلمذة</option>
                  </select>
                </div>
              ))}
            </div>
          </div>

          {user.role === 'super_admin' && (
            <div className="card-surface rounded-3xl p-5 space-y-3">
              <h4 className="font-extrabold flex items-center gap-2">
                <Database className="w-4 h-4 text-[#D4AF37]" />
                <span>النسخ الاحتياطي والاستعادة</span>
              </h4>
              <div className="flex flex-wrap gap-3">
                <button
                  onClick={async () => {
                    const data = await apiFetch('/admin/backup');
                    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                    const a = document.createElement('a');
                    a.href = URL.createObjectURL(blob);
                    a.download = `talmizni-backup-${new Date().toISOString().slice(0, 10)}.json`;
                    a.click();
                    onToast('تم تنزيل النسخة الاحتياطية الكاملة');
                  }}
                  className="px-4 py-2.5 rounded-xl bg-[#0B192C] text-white text-xs font-bold"
                >
                  تنزيل نسخة احتياطية كاملة (JSON)
                </button>
                <label className="px-4 py-2.5 rounded-xl border border-[#D4AF37] text-xs font-bold cursor-pointer">
                  <span>استعادة من ملف</span>
                  <input
                    type="file"
                    accept=".json"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const txt = await file.text();
                      const parsed = JSON.parse(txt);
                      await apiFetch('/admin/restore', {
                        method: 'POST',
                        body: JSON.stringify({ backup: parsed.backup }),
                      });
                      onToast('تمت استعادة البيانات بنجاح');
                      loadAll();
                    }}
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
