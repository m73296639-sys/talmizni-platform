import React, { useEffect, useState } from 'react';
import { apiFetch, getToken, setToken, syncPendingQueue } from './lib/api';
import { NavTab, SyncState, User } from './types';
import { AuthScreen } from './components/AuthScreen';
import { TalmizniLogo } from './components/Logo';
import { HomeView } from './components/HomeView';
import { BibleView } from './components/BibleView';
import { DiscipleshipView } from './components/DiscipleshipView';
import { CommunityView } from './components/CommunityView';
import { AccountView } from './components/AccountView';
import {
  Home,
  BookOpen,
  Compass,
  MessageCircle,
  User as UserIcon,
  Sun,
  Moon,
  Sparkles,
  ArrowRight,
  HelpCircle,
} from 'lucide-react';

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState(true);
  const [tab, setTab] = useState<NavTab>('home');
  const [subTab, setSubTab] = useState<string | undefined>(undefined);
  const [historyStack, setHistoryStack] = useState<NavTab[]>([]);
  const [bibleTarget, setBibleTarget] = useState<{ bookId: string; chapter: number } | undefined>(undefined);
  const [takeawayPrefill, setTakeawayPrefill] = useState<any>(null);

  const [dark, setDark] = useState(() => localStorage.getItem('talmizni_dark') === '1');
  const [fontScale, setFontScale] = useState<number>(() => Number(localStorage.getItem('talmizni_font') || 1));
  const [simplifiedMode, setSimplifiedMode] = useState(false);
  const [syncState, setSyncState] = useState<SyncState>(navigator.onLine ? 'online' : 'offline');
  const [showOnboarding, setShowOnboarding] = useState(() => !localStorage.getItem('talmizni_onboarded'));
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('talmizni_dark', dark ? '1' : '0');
  }, [dark]);

  useEffect(() => {
    document.documentElement.style.fontSize = `${Math.round(16 * fontScale)}px`;
    localStorage.setItem('talmizni_font', String(fontScale));
  }, [fontScale]);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setBooting(false);
      return;
    }
    apiFetch<{ user: User }>('/auth/me', { cacheKey: 'me' })
      .then((res) => {
        setUser(res.user);
        setSimplifiedMode(res.user.simplified_mode === 1);
      })
      .catch(() => {
        setToken(null);
      })
      .finally(() => setBooting(false));
  }, []);

  // Online / Offline & WebSocket listeners
  useEffect(() => {
    const onOnline = async () => {
      setSyncState('syncing');
      try {
        const res = await syncPendingQueue();
        if (res.synced > 0) showToast(`تمت مزامنة ${res.synced} عملية محفوظة تلقائيًا`);
        setSyncState('online');
      } catch {
        setSyncState('sync_error');
      }
    };
    const onOffline = () => setSyncState('offline');
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    let ws: WebSocket | null = null;
    const token = getToken();
    if (user && token && navigator.onLine) {
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${proto}//${location.host}/ws?token=${encodeURIComponent(token)}`);
      ws.onmessage = (ev) => {
        try {
          const data = JSON.parse(ev.data);
          if (data.type === 'announcement') {
            showToast(`إعلان جديد: ${data.payload?.title || ''}`);
          }
        } catch {
          // ignore
        }
      };
    }

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      ws?.close();
    };
  }, [user?.id]);

  const navigate = (nextTab: NavTab, nextSub?: string, payload?: any) => {
    if (nextTab !== tab) setHistoryStack((prev) => [...prev.slice(-10), tab]);
    setTab(nextTab);
    setSubTab(nextSub);
    if (nextTab === 'bible' && payload?.bookId) setBibleTarget(payload);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goBack = () => {
    const last = historyStack[historyStack.length - 1];
    if (last) {
      setHistoryStack((prev) => prev.slice(0, -1));
      setTab(last);
      setSubTab(undefined);
    }
  };

  if (booting) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#0B192C] text-white gap-3">
        <TalmizniLogo size={64} showText={false} />
        <p className="font-bold text-sm text-[#F5D77F]">جاري تحميل منصة تلمذني...</p>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onSuccess={(u) => setUser(u)} />;
  }

  return (
    <div className="min-h-screen flex flex-col pb-24">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-[#0B192C]/95 backdrop-blur-md border-b border-slate-200 dark:border-[#1E3A5F] no-print">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {historyStack.length > 0 && (
              <button
                onClick={goBack}
                className="p-2 rounded-xl bg-slate-100 dark:bg-[#13294B] hover:bg-slate-200"
                title="العودة للصفحة السابقة"
              >
                <ArrowRight className="w-5 h-5" />
              </button>
            )}
            <TalmizniLogo size={38} />
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setFontScale((s) => Math.min(1.3, Number((s + 0.1).toFixed(1))))}
              className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-[#13294B] text-xs font-extrabold"
              title="تكبير الخط"
            >
              A+
            </button>
            <button
              onClick={() => setFontScale((s) => Math.max(0.85, Number((s - 0.1).toFixed(1))))}
              className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-[#13294B] text-xs font-extrabold"
              title="تصغير الخط"
            >
              A-
            </button>
            <button
              onClick={() => setSimplifiedMode(!simplifiedMode)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 ${
                simplifiedMode ? 'bg-[#D4AF37] text-[#0B192C]' : 'bg-slate-100 dark:bg-[#13294B]'
              }`}
              title="الوضع المبسط"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">مبسط</span>
            </button>
            <button
              onClick={() => setDark(!dark)}
              className="p-2 rounded-xl bg-slate-100 dark:bg-[#13294B]"
              title="تبديل الوضع الليلي والنهاري"
            >
              {dark ? <Sun className="w-4 h-4 text-[#F5D77F]" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              onClick={() => setShowOnboarding(true)}
              className="p-2 rounded-xl bg-slate-100 dark:bg-[#13294B]"
              title="دليل الاستخدام السريع"
            >
              <HelpCircle className="w-4 h-4 text-[#D4AF37]" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 pt-5">
        {tab === 'home' && (
          <HomeView
            user={user}
            syncState={syncState}
            simplifiedMode={simplifiedMode}
            onNavigate={navigate}
            onToast={showToast}
          />
        )}
        {tab === 'bible' && (
          <BibleView
            user={user}
            initialTarget={bibleTarget}
            onToast={showToast}
            onSelectTakeaway={(refText, verseText, bookId, chapter, verse) => {
              setTakeawayPrefill({ refText, verseText, bookId, chapter, verse });
              navigate('discipleship', 'takeaway');
            }}
          />
        )}
        {tab === 'discipleship' && (
          <DiscipleshipView
            user={user}
            initialSub={subTab}
            takeawayPrefill={takeawayPrefill}
            onToast={showToast}
          />
        )}
        {tab === 'community' && <CommunityView user={user} initialSub={subTab} onToast={showToast} />}
        {tab === 'account' && (
          <AccountView
            user={user}
            initialSub={subTab}
            onLogout={() => {
              setToken(null);
              setUser(null);
            }}
            onUserUpdate={(u) => setUser(u)}
            onToast={showToast}
          />
        )}
      </main>

      {/* Footer credit */}
      <footer className="text-center text-xs text-slate-500 py-4 no-print">
        منصة <strong>تلمذني | TALMIZNI</strong> — إعداد وتطوير: <strong className="text-[#D4AF37]">بشارة فريد</strong>
      </footer>

      {/* 5-Tab Bottom Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#0B192C]/95 backdrop-blur-md border-t border-slate-200 dark:border-[#1E3A5F] no-print">
        <div className="max-w-5xl mx-auto grid grid-cols-5">
          {[
            { id: 'home' as NavTab, label: 'الرئيسية', icon: <Home className="w-5 h-5" /> },
            { id: 'bible' as NavTab, label: 'الكتاب المقدس', icon: <BookOpen className="w-5 h-5" /> },
            { id: 'discipleship' as NavTab, label: 'التلمذة', icon: <Compass className="w-5 h-5" /> },
            { id: 'community' as NavTab, label: 'التواصل', icon: <MessageCircle className="w-5 h-5" /> },
            { id: 'account' as NavTab, label: 'حسابي', icon: <UserIcon className="w-5 h-5" /> },
          ].map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => navigate(item.id)}
                className={`py-2.5 flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition ${
                  active
                    ? 'text-[#0B192C] dark:text-[#F5D77F] border-t-2 border-[#D4AF37]'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Onboarding Modal */}
      {showOnboarding && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white dark:bg-[#0F1E36] rounded-3xl p-6 space-y-4 shadow-2xl border border-[#D4AF37]/40">
            <h3 className="text-xl font-extrabold text-center">مرحبًا بك في منصة تلمذني!</h3>
            <ul className="space-y-2 text-sm">
              <li>1️⃣ اضغط <strong>«ابدأ قراءة اليوم»</strong> من الرئيسية لقراءة الإصحاح المطلوب.</li>
              <li>2️⃣ شارك <strong>«الآية التي خرجت بها»</strong> وتأملك مع مجموعتك.</li>
              <li>3️⃣ حل <strong>الاختبارات</strong> وتحديات <strong>حفظ الآيات</strong> واجمع الأوسمة.</li>
              <li>4️⃣ حمّل المحتوى من <strong>حسابي ← العمل بدون إنترنت</strong> للقراءة في أي وقت.</li>
            </ul>
            <button
              onClick={() => {
                localStorage.setItem('talmizni_onboarded', '1');
                setShowOnboarding(false);
              }}
              className="w-full py-3 rounded-2xl bg-[#0B192C] text-white font-bold"
            >
              فهمت، لنبدأ!
            </button>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div
          className={`fixed top-16 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl shadow-xl text-sm font-bold text-white ${
            toast.type === 'error' ? 'bg-red-600' : 'bg-emerald-600'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}

export default App;
