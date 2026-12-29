import React, { useEffect, useState } from 'react';
import { apiFetch, queueOfflineAction } from '../lib/api';
import { NavTab, SyncState, User } from '../types';
import {
  BookOpen,
  CheckCircle2,
  Sparkles,
  PenLine,
  ClipboardCheck,
  MessageSquare,
  Calendar,
  Bell,
  Flame,
  Megaphone,
} from 'lucide-react';

interface Props {
  user: User;
  syncState: SyncState;
  simplifiedMode: boolean;
  onNavigate: (tab: NavTab, sub?: string, payload?: unknown) => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

export const HomeView: React.FC<Props> = ({
  user,
  syncState,
  simplifiedMode,
  onNavigate,
  onToast,
}) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = async () => {
    try {
      const res = await apiFetch('/dashboard', { cacheKey: 'dashboard' });
      setData(res);
    } catch {
      // Fallback handled by apiFetch cache if available
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const handleQuickCompleteToday = async () => {
    if (!data?.activePlan || !data?.todayReading?.length) {
      onToast('لا توجد قراءة محددة لليوم حاليًا', 'error');
      return;
    }
    try {
      for (const item of data.todayReading) {
        if (navigator.onLine) {
          await apiFetch(`/plans/${data.activePlan.id}/progress`, {
            method: 'POST',
            body: JSON.stringify({ bookId: item.bookId, chapter: item.chapter, completed: true }),
          });
        } else {
          await queueOfflineAction('reading_progress', {
            planId: data.activePlan.id,
            bookId: item.bookId,
            chapter: item.chapter,
          });
        }
      }
      onToast(
        navigator.onLine
          ? 'تم تسجيل إتمام قراءة اليوم بنجاح! باركك الرب'
          : 'تم الحفظ على الجهاز — ستتم المزامنة عند عودة الإنترنت'
      );
      loadDashboard();
    } catch (err) {
      onToast((err as Error).message, 'error');
    }
  };

  const unreadCount = (data?.notifications || []).filter((n: any) => !n.is_read).length;

  return (
    <div className="space-y-5 pb-6">
      {/* Welcome Banner */}
      <div className="rounded-3xl p-6 bg-gradient-to-l from-[#0B192C] to-[#163158] text-white shadow-xl border border-[#D4AF37]/30">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[#F5D77F] text-sm font-bold">سلام ونعمة،</p>
            <h2 className="text-2xl sm:text-3xl font-extrabold mt-1">أهلاً يا {user.name}</h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
              نقاط التشجيع: <span className="text-[#F5D77F] font-bold">{user.points}</span> • المواظبة:{' '}
              <span className="inline-flex items-center gap-1 text-[#F5D77F] font-bold">
                <Flame className="w-4 h-4" /> {user.streak_days} أيام
              </span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-3 py-1.5 rounded-full text-xs font-bold bg-white/10 border border-white/20">
              {syncState === 'online'
                ? '🟢 متصل بالإنترنت'
                : syncState === 'offline'
                ? '🟠 وضع بدون إنترنت'
                : syncState === 'syncing'
                ? '🔄 جاري المزامنة...'
                : '💾 محفوظ محليًا'}
            </span>
          </div>
        </div>

        {/* Verse of the Day */}
        {data?.verseOfDay && (
          <div className="mt-5 p-4 rounded-2xl bg-white/10 backdrop-blur-sm border border-[#D4AF37]/25">
            <div className="flex items-center gap-2 text-[#F5D77F] text-xs font-bold mb-1">
              <Sparkles className="w-4 h-4" />
              <span>آية اليوم — {data.verseOfDay.ref}</span>
            </div>
            <p className="font-bible text-lg sm:text-xl text-white leading-relaxed">
              {data.verseOfDay.text}
            </p>
          </div>
        )}
      </div>

      {/* Main Primary CTA */}
      <div className="card-surface rounded-3xl p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <span className="text-xs font-bold text-[#D4AF37]">خطة القراءة الحالية</span>
            <h3 className="text-lg font-extrabold">
              {loading ? 'جاري التحميل...' : data?.activePlan?.title || 'ابدأ خطة قراءة جديدة'}
            </h3>
          </div>
          {data?.activePlan && (
            <span className="px-3 py-1 rounded-full bg-[#D4AF37]/15 text-[#9A7B1C] dark:text-[#F5D77F] text-sm font-extrabold">
              {data.planProgressPercent || 0}% مكتمل
            </span>
          )}
        </div>

        {data?.activePlan && (
          <div className="w-full h-3 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden mb-4">
            <div
              className="h-full bg-gradient-to-l from-[#D4AF37] to-[#F5D77F] transition-all duration-500"
              style={{ width: `${data.planProgressPercent || 0}%` }}
            />
          </div>
        )}

        <button
          onClick={() => {
            const first = data?.todayReading?.[0];
            onNavigate('bible', 'reader', first ? { bookId: first.bookId, chapter: first.chapter } : undefined);
          }}
          className="w-full py-4 px-6 rounded-2xl bg-[#0B192C] hover:bg-[#13294B] text-white font-extrabold text-lg flex items-center justify-center gap-3 shadow-lg border border-[#D4AF37]/50 transition active:scale-[0.99]"
        >
          <BookOpen className="w-6 h-6 text-[#D4AF37]" />
          <span>ابدأ قراءة اليوم</span>
        </button>

        {/* Quick Actions */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 mt-4">
          <button
            onClick={handleQuickCompleteToday}
            className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 text-xs font-bold transition"
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>أكملت القراءة</span>
          </button>
          <button
            onClick={() => onNavigate('discipleship', 'takeaway')}
            className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-xs font-bold transition"
          >
            <Sparkles className="w-5 h-5" />
            <span>اكتب الآية التي اخترتها</span>
          </button>
          <button
            onClick={() => onNavigate('account', 'journal')}
            className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/40 text-sky-800 dark:text-sky-300 text-xs font-bold transition"
          >
            <PenLine className="w-5 h-5" />
            <span>اكتب تأملي</span>
          </button>
          <button
            onClick={() => onNavigate('discipleship', 'quizzes')}
            className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl bg-purple-50 dark:bg-purple-950/40 hover:bg-purple-100 dark:hover:bg-purple-900/40 text-purple-800 dark:text-purple-300 text-xs font-bold transition"
          >
            <ClipboardCheck className="w-5 h-5" />
            <span>ادخل الاختبار</span>
          </button>
          <button
            onClick={() => onNavigate('community', 'wall')}
            className="col-span-2 sm:col-span-1 flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold transition"
          >
            <MessageSquare className="w-5 h-5 text-[#D4AF37]" />
            <span>مشاركات المجموعة</span>
          </button>
        </div>
      </div>

      {/* Announcements */}
      {!simplifiedMode && data?.announcements?.length > 0 && (
        <div className="card-surface rounded-3xl p-5">
          <div className="flex items-center gap-2 font-extrabold text-base mb-3">
            <Megaphone className="w-5 h-5 text-[#D4AF37]" />
            <span>إعلانات المجموعة</span>
          </div>
          <div className="space-y-2">
            {data.announcements.map((a: any) => (
              <div key={a.id} className="p-3 rounded-2xl bg-[#D4AF37]/10 border border-[#D4AF37]/20">
                <h4 className="font-bold text-sm">{a.title}</h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{a.body}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Grid: Quiz, Meeting, Notifications */}
      {!simplifiedMode && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data?.availableQuiz && (
            <div className="card-surface rounded-3xl p-5 flex flex-col justify-between">
              <div>
                <span className="text-xs font-bold text-[#D4AF37]">اختبار متاح الآن</span>
                <h4 className="text-base font-extrabold mt-1">{data.availableQuiz.title}</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  المدة: {data.availableQuiz.duration_minutes} دقيقة
                </p>
              </div>
              <button
                onClick={() => onNavigate('discipleship', 'quizzes')}
                className="mt-4 py-2.5 px-4 rounded-xl bg-[#0B192C] text-white text-sm font-bold hover:bg-[#13294B] transition"
              >
                فتح الاختبار
              </button>
            </div>
          )}

          {data?.nextMeeting && (
            <div className="card-surface rounded-3xl p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#D4AF37]">
                  <Calendar className="w-4 h-4" />
                  <span>الاجتماع القادم</span>
                </div>
                <h4 className="text-base font-extrabold mt-1">{data.nextMeeting.title}</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {new Date(data.nextMeeting.meeting_date).toLocaleDateString('ar-EG', {
                    weekday: 'long',
                    month: 'long',
                    day: 'numeric',
                  })}{' '}
                  • {data.nextMeeting.location}
                </p>
              </div>
              <button
                onClick={() => onNavigate('community', 'meetings')}
                className="mt-4 py-2.5 px-4 rounded-xl border border-[#D4AF37] text-sm font-bold hover:bg-[#D4AF37]/10 transition"
              >
                تفاصيل الاجتماع وتأكيد الحضور
              </button>
            </div>
          )}
        </div>
      )}

      {/* Latest Posts & Notifications */}
      {!simplifiedMode && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="card-surface rounded-3xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h4 className="font-extrabold text-base">آخر مشاركات المجموعة</h4>
              <button
                onClick={() => onNavigate('community', 'wall')}
                className="text-xs font-bold text-[#D4AF37]"
              >
                عرض الكل
              </button>
            </div>
            <div className="space-y-2.5">
              {(data?.latestPosts || []).map((p: any) => (
                <div key={p.id} className="p-3 rounded-2xl bg-slate-50 dark:bg-[#07111E]">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-bold text-[#0B192C] dark:text-[#F5D77F]">{p.author_name}</span>
                    <span>{p.verse_ref}</span>
                  </div>
                  <p className="text-sm mt-1 line-clamp-2">{p.content}</p>
                </div>
              ))}
              {(!data?.latestPosts || data.latestPosts.length === 0) && (
                <p className="text-sm text-slate-500">لا توجد مشاركات بعد.</p>
              )}
            </div>
          </div>

          <div className="card-surface rounded-3xl p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 font-extrabold text-base">
                <Bell className="w-5 h-5 text-[#D4AF37]" />
                <span>الإشعارات ({unreadCount})</span>
              </div>
              {unreadCount > 0 && (
                <button
                  onClick={async () => {
                    await apiFetch('/notifications/read-all', { method: 'POST' });
                    loadDashboard();
                  }}
                  className="text-xs font-bold text-[#D4AF37]"
                >
                  تحديد كمقروء
                </button>
              )}
            </div>
            <div className="space-y-2">
              {(data?.notifications || []).slice(0, 4).map((n: any) => (
                <div
                  key={n.id}
                  className={`p-3 rounded-2xl text-sm ${
                    n.is_read ? 'bg-slate-50 dark:bg-[#07111E] opacity-75' : 'bg-[#D4AF37]/10 border border-[#D4AF37]/30'
                  }`}
                >
                  <p className="font-bold text-xs">{n.title}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{n.body}</p>
                </div>
              ))}
              {(!data?.notifications || data.notifications.length === 0) && (
                <p className="text-sm text-slate-500">لا توجد إشعارات جديدة.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
