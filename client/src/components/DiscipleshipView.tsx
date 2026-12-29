import React, { useEffect, useRef, useState } from 'react';
import { apiFetch, queueOfflineAction } from '../lib/api';
import { BibleBookMeta, User } from '../types';
import {
  BookOpen,
  Sparkles,
  ClipboardCheck,
  Brain,
  Map,
  Award,
  Image as ImageIcon,
  BarChart3,
  Plus,
  Check,
  Download,
  Printer,
  Wand2,
} from 'lucide-react';

interface Props {
  user: User;
  initialSub?: string;
  takeawayPrefill?: { refText: string; verseText: string; bookId: string; chapter: number; verse: number } | null;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

type SubTab = 'plans' | 'takeaway' | 'quizzes' | 'memorize' | 'journey' | 'seasons' | 'cards' | 'harvest';

export const DiscipleshipView: React.FC<Props> = ({ user, initialSub, takeawayPrefill, onToast }) => {
  const [sub, setSub] = useState<SubTab>((initialSub as SubTab) || 'plans');
  const isAdmin = ['super_admin', 'discipleship_lead', 'group_supervisor'].includes(user.role);

  useEffect(() => {
    if (initialSub) setSub(initialSub as SubTab);
  }, [initialSub]);

  // Shared states
  const [books, setBooks] = useState<BibleBookMeta[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [myProgress, setMyProgress] = useState<any[]>([]);
  const [groupStats, setGroupStats] = useState<Record<string, number>>({});

  // Plan creator
  const [showPlanForm, setShowPlanForm] = useState(false);
  const [planTitle, setPlanTitle] = useState('');
  const [planDesc, setPlanDesc] = useState('');
  const [planBookId, setPlanBookId] = useState('john');
  const [planDays, setPlanDays] = useState(2);
  const [planStart, setPlanStart] = useState(new Date().toISOString().slice(0, 10));

  // Takeaway
  const [takeaways, setTakeaways] = useState<any[]>([]);
  const [tkRef, setTkRef] = useState(takeawayPrefill?.refText || '');
  const [tkText, setTkText] = useState(takeawayPrefill?.verseText || '');
  const [tkReason, setTkReason] = useState('');
  const [tkReflection, setTkReflection] = useState('');
  const [tkApp, setTkApp] = useState('');
  const [tkPublic, setTkPublic] = useState(true);

  useEffect(() => {
    if (takeawayPrefill) {
      setTkRef(takeawayPrefill.refText);
      setTkText(takeawayPrefill.verseText);
      setSub('takeaway');
    }
  }, [takeawayPrefill]);

  // Quizzes
  const [quizzes, setQuizzes] = useState<any[]>([]);
  const [activeQuiz, setActiveQuiz] = useState<any | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, string>>({});
  const [quizResults, setQuizResults] = useState<any | null>(null);
  const [showQuizCreator, setShowQuizCreator] = useState(false);
  const [newQuizTitle, setNewQuizTitle] = useState('');
  const [newQuizQuestions, setNewQuizQuestions] = useState<any[]>([
    { type: 'mcq', prompt: '', options: ['', '', '', ''], correctAnswer: '', points: 2 },
  ]);

  // Memorize
  const [challenges, setChallenges] = useState<any[]>([]);
  const [memLevel, setMemLevel] = useState(1);
  const [memInput, setMemInput] = useState('');
  const [memFeedback, setMemFeedback] = useState('');

  // Seasons & Harvest
  const [seasons, setSeasons] = useState<any[]>([]);
  const [harvest, setHarvest] = useState<any>(null);
  const [certSeason, setCertSeason] = useState<any | null>(null);

  // Verse Card Canvas
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [cardVerse, setCardVerse] = useState('«أَنَا هُوَ نُورُ الْعَالَمِ. مَنْ يَتْبَعْنِي فَلاَ يَمْشِي فِي الظُّلْمَةِ بَلْ يَكُونُ لَهُ نُورُ الْحَيَاةِ».');
  const [cardRef, setCardRef] = useState('يوحنا 8: 12');
  const [cardTheme, setCardTheme] = useState<'navy' | 'gold' | 'emerald' | 'dawn'>('navy');

  const loadAll = async () => {
    try {
      const [bRes, pRes, tRes, qRes, mRes, sRes, hRes] = await Promise.all([
        apiFetch('/bible/books', { cacheKey: 'bible_books' }),
        apiFetch('/plans', { cacheKey: 'plans' }),
        apiFetch('/takeaways', { cacheKey: 'takeaways' }),
        apiFetch('/quizzes', { cacheKey: 'quizzes' }),
        apiFetch('/memorize', { cacheKey: 'memorize' }),
        apiFetch('/seasons', { cacheKey: 'seasons' }),
        apiFetch('/harvest', { cacheKey: 'harvest' }),
      ]);
      setBooks(bRes.books || []);
      setPlans(pRes.plans || []);
      setMyProgress(pRes.myProgress || []);
      setGroupStats(pRes.groupStats || {});
      setTakeaways(tRes.takeaways || []);
      setQuizzes(qRes.quizzes || []);
      setChallenges(mRes.challenges || []);
      setSeasons(sRes.seasons || []);
      setHarvest(hRes);
    } catch {
      // Cached fallback already handled inside apiFetch
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  // Draw Verse Card on Canvas
  useEffect(() => {
    if (sub !== 'cards' || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = 900;
    const h = 900;
    canvas.width = w;
    canvas.height = h;

    const grad = ctx.createLinearGradient(0, 0, w, h);
    if (cardTheme === 'navy') {
      grad.addColorStop(0, '#0B192C');
      grad.addColorStop(1, '#1A365D');
    } else if (cardTheme === 'gold') {
      grad.addColorStop(0, '#2C220B');
      grad.addColorStop(1, '#6B531B');
    } else if (cardTheme === 'emerald') {
      grad.addColorStop(0, '#06281E');
      grad.addColorStop(1, '#0F5132');
    } else {
      grad.addColorStop(0, '#1E1B4B');
      grad.addColorStop(1, '#4C1D95');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Gold border
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 8;
    ctx.strokeRect(36, 36, w - 72, h - 72);

    // Cross & Light emblem
    ctx.strokeStyle = '#F5D77F';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(w / 2, 85);
    ctx.lineTo(w / 2, 165);
    ctx.moveTo(w / 2 - 30, 118);
    ctx.lineTo(w / 2 + 30, 118);
    ctx.stroke();

    // Verse text wrapped
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 42px Cairo, Amiri, serif';
    ctx.textAlign = 'center';
    const words = cardVerse.split(' ');
    const lines: string[] = [];
    let line = '';
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > w - 160) {
        lines.push(line);
        line = word;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);

    const startY = Math.max(290, 440 - (lines.length * 60) / 2);
    lines.forEach((l, i) => {
      ctx.fillText(l, w / 2, startY + i * 68);
    });

    // Reference
    ctx.fillStyle = '#F5D77F';
    ctx.font = 'bold 34px Cairo, sans-serif';
    ctx.fillText(`— ${cardRef} —`, w / 2, startY + lines.length * 68 + 60);

    // Footer branding
    ctx.fillStyle = '#CBD5E1';
    ctx.font = 'bold 24px Cairo, sans-serif';
    ctx.fillText('تلمذني | TALMIZNI — إعداد: بشارة فريد', w / 2, h - 75);
  }, [sub, cardVerse, cardRef, cardTheme]);

  const toggleChapterDone = async (planId: string, bookId: string, chapter: number, isDone: boolean) => {
    try {
      if (navigator.onLine) {
        await apiFetch(`/plans/${planId}/progress`, {
          method: 'POST',
          body: JSON.stringify({ bookId, chapter, completed: !isDone }),
        });
      } else {
        await queueOfflineAction('reading_progress', { planId, bookId, chapter });
      }
      onToast(!isDone ? 'تم تسجيل إتمام الإصحاح' : 'تم التراجع عن الإصحاح');
      loadAll();
    } catch (err) {
      onToast((err as Error).message, 'error');
    }
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/plans', {
        method: 'POST',
        body: JSON.stringify({
          title: planTitle,
          description: planDesc,
          bookIds: [planBookId],
          totalDays: planDays,
          startDate: planStart,
        }),
      });
      onToast('تم إنشاء خطة القراءة وتوزيع الإصحاحات تلقائيًا!');
      setShowPlanForm(false);
      setPlanTitle('');
      loadAll();
    } catch (err) {
      onToast((err as Error).message, 'error');
    }
  };

  const handleSaveTakeaway = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        referenceText: tkRef,
        verseText: tkText,
        reason: tkReason,
        reflection: tkReflection,
        application: tkApp,
        isPublic: tkPublic,
      };
      if (navigator.onLine) {
        await apiFetch('/takeaways', { method: 'POST', body: JSON.stringify(payload) });
      } else {
        await queueOfflineAction('takeaway', payload);
      }
      onToast(tkPublic ? 'تم نشر الآية التي خرجت بها للمجموعة!' : 'تم الحفظ في حسابك الخاص');
      setTkRef('');
      setTkText('');
      setTkReason('');
      setTkReflection('');
      setTkApp('');
      loadAll();
    } catch (err) {
      onToast((err as Error).message, 'error');
    }
  };

  const handleSubmitQuiz = async () => {
    if (!activeQuiz) return;
    try {
      const res = await apiFetch<{ autoScore: number; maxScore: number }>(`/quizzes/${activeQuiz.id}/submit`, {
        method: 'POST',
        body: JSON.stringify({ answers: quizAnswers, startedAt: new Date().toISOString() }),
      });
      onToast(`تم تسليم الاختبار! درجتك التلقائية: ${res.autoScore} من ${res.maxScore}`);
      setActiveQuiz(null);
      setQuizAnswers({});
      loadAll();
    } catch (err) {
      onToast((err as Error).message, 'error');
    }
  };

  const handleGenerateDraftQuestions = async () => {
    try {
      const res = await apiFetch<{ draft: any[] }>('/quizzes/generate-draft', {
        method: 'POST',
        body: JSON.stringify({ bookId: 'john', chapters: [1, 3, 8] }),
      });
      setNewQuizQuestions(res.draft);
      onToast('تم توليد مسودة أسئلة للمراجعة قبل النشر');
    } catch (err) {
      onToast((err as Error).message, 'error');
    }
  };

  const handleCreateQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/quizzes', {
        method: 'POST',
        body: JSON.stringify({ title: newQuizTitle, questions: newQuizQuestions }),
      });
      onToast('تم نشر الاختبار بنجاح!');
      setShowQuizCreator(false);
      setNewQuizTitle('');
      loadAll();
    } catch (err) {
      onToast((err as Error).message, 'error');
    }
  };

  const tabs: Array<{ id: SubTab; label: string; icon: React.ReactNode }> = [
    { id: 'plans', label: 'خطط القراءة', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'takeaway', label: 'الآية التي خرجت بها', icon: <Sparkles className="w-4 h-4" /> },
    { id: 'quizzes', label: 'الاختبارات', icon: <ClipboardCheck className="w-4 h-4" /> },
    { id: 'memorize', label: 'حفظ الآيات', icon: <Brain className="w-4 h-4" /> },
    { id: 'journey', label: 'رحلتي مع الكتاب', icon: <Map className="w-4 h-4" /> },
    { id: 'seasons', label: 'مواسم التلمذة', icon: <Award className="w-4 h-4" /> },
    { id: 'cards', label: 'بطاقات الآيات', icon: <ImageIcon className="w-4 h-4" /> },
    { id: 'harvest', label: 'حصاد الأسبوع', icon: <BarChart3 className="w-4 h-4" /> },
  ];

  // Book completion set for Journey
  const completedBookIds = new Set<string>();
  const chaptersReadByBook: Record<string, Set<number>> = {};
  for (const p of myProgress) {
    if (!chaptersReadByBook[p.book_id]) chaptersReadByBook[p.book_id] = new Set();
    chaptersReadByBook[p.book_id].add(p.chapter);
  }
  for (const b of books) {
    if ((chaptersReadByBook[b.id]?.size || 0) >= b.chapters) {
      completedBookIds.add(b.id);
    }
  }

  return (
    <div className="space-y-4 pb-6">
      {/* Sub-navigation pills */}
      <div className="flex gap-2 overflow-x-auto pb-2 no-print">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setSub(t.id)}
            className={`shrink-0 px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-1.5 transition ${
              sub === t.id
                ? 'bg-[#0B192C] text-[#F5D77F] shadow-md border border-[#D4AF37]/40'
                : 'card-surface hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* 1. READING PLANS */}
      {sub === 'plans' && (
        <div className="space-y-4">
          {isAdmin && (
            <button
              onClick={() => setShowPlanForm(!showPlanForm)}
              className="px-4 py-2.5 rounded-2xl bg-[#D4AF37] text-[#0B192C] font-extrabold text-sm flex items-center gap-2 shadow"
            >
              <Plus className="w-4 h-4" />
              <span>إنشاء خطة قراءة جماعية</span>
            </button>
          )}

          {showPlanForm && (
            <form onSubmit={handleCreatePlan} className="card-surface rounded-3xl p-5 space-y-3">
              <h4 className="font-extrabold">خطة قراءة جديدة (توزيع تلقائي متوازن)</h4>
              <input
                type="text"
                required
                value={planTitle}
                onChange={(e) => setPlanTitle(e.target.value)}
                placeholder="اسم الخطة (مثال: تحدي إنجيل يوحنا)"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
              />
              <input
                type="text"
                value={planDesc}
                onChange={(e) => setPlanDesc(e.target.value)}
                placeholder="وصف مختصر للخطة"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={planBookId}
                  onChange={(e) => setPlanBookId(e.target.value)}
                  className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#07111E]"
                >
                  {books.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.chapters} إصحاح)
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={planDays}
                  onChange={(e) => setPlanDays(Number(e.target.value))}
                  placeholder="عدد الأيام"
                  className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                />
                <input
                  type="date"
                  value={planStart}
                  onChange={(e) => setPlanStart(e.target.value)}
                  className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                />
              </div>
              <button type="submit" className="px-6 py-2.5 rounded-xl bg-[#0B192C] text-white font-bold">
                حفظ وتوزيع الإصحاحات
              </button>
            </form>
          )}

          {plans.map((plan) => {
            const schedule = JSON.parse(plan.schedule_json || '[]') as Array<{
              day: number;
              date: string;
              items: Array<{ bookId: string; chapter: number }>;
            }>;
            const total = schedule.reduce((a, b) => a + b.items.length, 0);
            const doneSet = new Set(
              myProgress.filter((p) => p.plan_id === plan.id).map((p) => `${p.book_id}:${p.chapter}`)
            );
            const myPct = total > 0 ? Math.round((doneSet.size / total) * 100) : 0;

            return (
              <div key={plan.id} className="card-surface rounded-3xl p-5 space-y-4">
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-extrabold">{plan.title}</h3>
                    <p className="text-xs text-slate-500">{plan.description}</p>
                  </div>
                  <div className="flex gap-2 text-xs font-bold">
                    <span className="px-3 py-1 rounded-full bg-[#D4AF37]/20 text-[#9A7B1C] dark:text-[#F5D77F]">
                      تقدمي: {myPct}%
                    </span>
                    <span className="px-3 py-1 rounded-full bg-slate-100 dark:bg-[#07111E]">
                      المجموعة: {groupStats[plan.id] || 0}%
                    </span>
                  </div>
                </div>

                <div className="space-y-3">
                  {schedule.map((slot) => (
                    <div key={slot.day} className="p-3 rounded-2xl bg-slate-50 dark:bg-[#07111E]">
                      <p className="text-xs font-bold text-[#D4AF37] mb-2">
                        اليوم {slot.day} ({slot.date})
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {slot.items.map((item) => {
                          const key = `${item.bookId}:${item.chapter}`;
                          const isDone = doneSet.has(key);
                          const bookName = books.find((b) => b.id === item.bookId)?.name || item.bookId;
                          return (
                            <button
                              key={key}
                              onClick={() => toggleChapterDone(plan.id, item.bookId, item.chapter, isDone)}
                              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                                isDone
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-white dark:bg-[#0F1E36] border border-slate-300 dark:border-slate-700'
                              }`}
                            >
                              {isDone && <Check className="w-3.5 h-3.5" />}
                              <span>
                                {bookName} {item.chapter}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 2. TAKEAWAY VERSES */}
      {sub === 'takeaway' && (
        <div className="space-y-4">
          <form onSubmit={handleSaveTakeaway} className="card-surface rounded-3xl p-5 space-y-3">
            <h3 className="text-lg font-extrabold">الآية التي خرجت بها اليوم</h3>
            <input
              type="text"
              required
              value={tkRef}
              onChange={(e) => setTkRef(e.target.value)}
              placeholder="مرجع الآية (مثال: يوحنا 15: 5)"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            />
            <textarea
              required
              rows={2}
              value={tkText}
              onChange={(e) => setTkText(e.target.value)}
              placeholder="نص الآية..."
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            />
            <input
              type="text"
              value={tkReason}
              onChange={(e) => setTkReason(e.target.value)}
              placeholder="لماذا اخترت هذه الآية؟"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            />
            <textarea
              rows={2}
              value={tkReflection}
              onChange={(e) => setTkReflection(e.target.value)}
              placeholder="تأملي الشخصي..."
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            />
            <input
              type="text"
              value={tkApp}
              onChange={(e) => setTkApp(e.target.value)}
              placeholder="التطبيق العملي في حياتي..."
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={tkPublic}
                  onChange={(e) => setTkPublic(e.target.checked)}
                  className="w-4 h-4 accent-[#D4AF37]"
                />
                <span>نشر المشاركة لأعضاء المجموعة</span>
              </label>
              <button type="submit" className="px-6 py-2.5 rounded-xl bg-[#0B192C] text-white font-bold">
                حفظ الآية والتأمل
              </button>
            </div>
          </form>

          <div className="space-y-3">
            {takeaways.map((t) => (
              <div key={t.id} className="card-surface rounded-3xl p-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#D4AF37]">{t.author_name}</span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-[#07111E]">
                    {t.is_public ? 'منشورة للمجموعة' : 'خاصة'}
                  </span>
                </div>
                <p className="font-bible text-lg font-bold">«{t.verse_text}»</p>
                <p className="text-xs font-bold text-[#D4AF37]">{t.reference_text}</p>
                {t.reflection && <p className="text-sm">{t.reflection}</p>}
                {t.application && (
                  <p className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 p-2 rounded-xl">
                    التطبيق العملي: {t.application}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. QUIZZES */}
      {sub === 'quizzes' && (
        <div className="space-y-4">
          {isAdmin && !activeQuiz && (
            <button
              onClick={() => setShowQuizCreator(!showQuizCreator)}
              className="px-4 py-2.5 rounded-2xl bg-[#D4AF37] text-[#0B192C] font-extrabold text-sm flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>إنشاء اختبار جديد</span>
            </button>
          )}

          {showQuizCreator && (
            <form onSubmit={handleCreateQuiz} className="card-surface rounded-3xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-extrabold">إنشاء اختبار</h4>
                <button
                  type="button"
                  onClick={handleGenerateDraftQuestions}
                  className="px-3 py-1.5 rounded-xl bg-[#D4AF37]/20 text-xs font-bold flex items-center gap-1"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>توليد مسودة أسئلة من الكتاب</span>
                </button>
              </div>
              <input
                type="text"
                required
                value={newQuizTitle}
                onChange={(e) => setNewQuizTitle(e.target.value)}
                placeholder="عنوان الاختبار"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
              />
              {newQuizQuestions.map((q, idx) => (
                <div key={idx} className="p-3 rounded-2xl bg-slate-50 dark:bg-[#07111E] space-y-2">
                  <div className="flex gap-2">
                    <select
                      value={q.type}
                      onChange={(e) => {
                        const copy = [...newQuizQuestions];
                        copy[idx].type = e.target.value;
                        setNewQuizQuestions(copy);
                      }}
                      className="px-2 py-1.5 rounded-lg text-xs border bg-white dark:bg-[#0F1E36]"
                    >
                      <option value="mcq">اختيار من متعدد</option>
                      <option value="true_false">صح أو خطأ</option>
                      <option value="complete_verse">أكمل الآية</option>
                      <option value="who_said">من القائل؟</option>
                      <option value="which_book">في أي سفر وردت؟</option>
                      <option value="essay">سؤال مقالي</option>
                    </select>
                    <input
                      type="text"
                      required
                      value={q.prompt}
                      onChange={(e) => {
                        const copy = [...newQuizQuestions];
                        copy[idx].prompt = e.target.value;
                        setNewQuizQuestions(copy);
                      }}
                      placeholder="نص السؤال..."
                      className="flex-1 px-3 py-1.5 rounded-lg text-sm border bg-transparent"
                    />
                  </div>
                  <input
                    type="text"
                    value={q.correctAnswer}
                    onChange={(e) => {
                      const copy = [...newQuizQuestions];
                      copy[idx].correctAnswer = e.target.value;
                      setNewQuizQuestions(copy);
                    }}
                    placeholder="الإجابة الصحيحة (للتصحيح التلقائي)"
                    className="w-full px-3 py-1.5 rounded-lg text-xs border bg-transparent"
                  />
                </div>
              ))}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setNewQuizQuestions([
                      ...newQuizQuestions,
                      { type: 'mcq', prompt: '', options: ['', ''], correctAnswer: '', points: 1 },
                    ])
                  }
                  className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-bold"
                >
                  + إضافة سؤال
                </button>
                <button type="submit" className="px-6 py-2 rounded-xl bg-[#0B192C] text-white text-sm font-bold">
                  نشر الاختبار
                </button>
              </div>
            </form>
          )}

          {activeQuiz ? (
            <div className="card-surface rounded-3xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-extrabold">{activeQuiz.title}</h3>
                <button onClick={() => setActiveQuiz(null)} className="text-xs font-bold text-red-500">
                  إلغاء
                </button>
              </div>
              {(activeQuiz.questions || []).map((q: any, idx: number) => {
                const opts = JSON.parse(q.options_json || '[]') as string[];
                return (
                  <div key={q.id} className="p-4 rounded-2xl bg-slate-50 dark:bg-[#07111E] space-y-2">
                    <p className="font-bold text-sm">
                      {idx + 1}. {q.prompt} <span className="text-xs text-[#D4AF37]">({q.points} درجات)</span>
                    </p>
                    {opts.length > 0 ? (
                      <div className="space-y-1.5">
                        {opts.map((opt) => (
                          <label key={opt} className="flex items-center gap-2 text-sm cursor-pointer p-2 rounded-xl hover:bg-white/60 dark:hover:bg-black/20">
                            <input
                              type="radio"
                              name={q.id}
                              checked={quizAnswers[q.id] === opt}
                              onChange={() => setQuizAnswers({ ...quizAnswers, [q.id]: opt })}
                              className="accent-[#D4AF37]"
                            />
                            <span>{opt}</span>
                          </label>
                        ))}
                      </div>
                    ) : (
                      <textarea
                        rows={2}
                        value={quizAnswers[q.id] || ''}
                        onChange={(e) => setQuizAnswers({ ...quizAnswers, [q.id]: e.target.value })}
                        placeholder="اكتب إجابتك هنا..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1E36] text-sm"
                      />
                    )}
                  </div>
                );
              })}
              <button
                onClick={handleSubmitQuiz}
                className="w-full py-3.5 rounded-2xl bg-[#0B192C] text-white font-extrabold"
              >
                تسليم الاختبار
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {quizzes.map((q) => (
                <div key={q.id} className="card-surface rounded-3xl p-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="font-extrabold">{q.title}</h4>
                    <p className="text-xs text-slate-500">
                      {(q.questions || []).length} أسئلة • {q.duration_minutes} دقيقة • محاولاتك:{' '}
                      {(q.myAttempts || []).length}/{q.max_attempts}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={async () => {
                        const r = await apiFetch(`/quizzes/${q.id}/results`);
                        setQuizResults(r);
                      }}
                      className="px-4 py-2 rounded-xl border border-[#D4AF37] text-xs font-bold"
                    >
                      النتائج
                    </button>
                    <button
                      onClick={() => {
                        setActiveQuiz(q);
                        setQuizAnswers({});
                      }}
                      className="px-4 py-2 rounded-xl bg-[#0B192C] text-white text-xs font-bold"
                    >
                      ابدأ الاختبار
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {quizResults && (
            <div className="card-surface rounded-3xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-extrabold">نتائج: {quizResults.quiz?.title}</h4>
                <button onClick={() => setQuizResults(null)} className="text-xs text-[#D4AF37] font-bold">
                  إغلاق
                </button>
              </div>
              {(quizResults.attempts || []).map((a: any, i: number) => (
                <div key={a.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#07111E] text-sm">
                  <span className="font-bold">
                    {i + 1}. {a.member_name}
                  </span>
                  <span className="font-extrabold text-[#D4AF37]">
                    {a.total_score} / {a.max_score} ({a.max_score > 0 ? Math.round((a.total_score / a.max_score) * 100) : 0}%)
                  </span>
                </div>
              ))}
              {(!quizResults.attempts || quizResults.attempts.length === 0) && (
                <p className="text-xs text-slate-500">لا توجد نتائج متاحة للعرض حاليًا.</p>
              )}
            </div>
          )}
        </div>
      )}

      {/* 4. MEMORIZE CHALLENGES */}
      {sub === 'memorize' && (
        <div className="space-y-4">
          {challenges.map((c) => {
            const words = String(c.verse_text).split(' ');
            const masked = words
              .map((w, idx) => {
                if (memLevel === 1) return w;
                if (memLevel === 2 && idx % 3 === 1) return '____';
                if (memLevel === 3 && idx % 2 === 0) return '____';
                if (memLevel === 4) return '____';
                return w;
              })
              .join(' ');
            return (
              <div key={c.id} className="card-surface rounded-3xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="px-3 py-1 rounded-full bg-[#D4AF37]/20 text-[#9A7B1C] dark:text-[#F5D77F] text-xs font-bold">
                    تحدي حفظ — {c.verse_ref}
                  </span>
                  <div className="flex gap-1">
                    {[1, 2, 3, 4].map((lvl) => (
                      <button
                        key={lvl}
                        onClick={() => setMemLevel(lvl)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                          memLevel === lvl ? 'bg-[#0B192C] text-white' : 'bg-slate-100 dark:bg-[#07111E]'
                        }`}
                      >
                        مستوى {lvl}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="font-bible text-2xl leading-loose p-4 rounded-2xl bg-slate-50 dark:bg-[#07111E]">
                  {masked}
                </p>
                <textarea
                  rows={2}
                  value={memInput}
                  onChange={(e) => setMemInput(e.target.value)}
                  placeholder="اكتب الآية من ذاكرتك هنا للتحقق..."
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                />
                <div className="flex items-center justify-between">
                  <button
                    onClick={async () => {
                      const cleanTarget = String(c.verse_text).replace(/[^\u0600-\u06FF\s]/g, '').trim();
                      const cleanInput = memInput.replace(/[^\u0600-\u06FF\s]/g, '').trim();
                      const targetWords = cleanTarget.split(/\s+/);
                      const inputWords = cleanInput.split(/\s+/);
                      const matches = targetWords.filter((w, i) => inputWords[i] === w).length;
                      const pct = Math.round((matches / Math.max(1, targetWords.length)) * 100);
                      setMemFeedback(`نسبة الدقة: ${pct}% (${matches} من ${targetWords.length} كلمة صحيحة)`);
                      await apiFetch(`/memorize/${c.id}/progress`, {
                        method: 'POST',
                        body: JSON.stringify({ level: memLevel, completed: pct >= 80, score: pct }),
                      });
                    }}
                    className="px-5 py-2.5 rounded-xl bg-[#0B192C] text-white font-bold text-sm"
                  >
                    تحقق من الحفظ
                  </button>
                  {memFeedback && <span className="text-sm font-bold text-emerald-600">{memFeedback}</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 5. MY JOURNEY WITH THE BIBLE (66 BOOKS GOLD GRID) */}
      {sub === 'journey' && (
        <div className="card-surface rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-extrabold">رحلتي مع الكتاب المقدس</h3>
              <p className="text-xs text-slate-500">كل سفر تكمل قراءته يتحول لونه إلى الذهبي!</p>
            </div>
            <span className="px-3 py-1 rounded-full bg-[#D4AF37]/20 text-[#9A7B1C] dark:text-[#F5D77F] text-xs font-extrabold">
              الأسفار المكتملة: {completedBookIds.size} / 66
            </span>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {books.map((b) => {
              const readCount = chaptersReadByBook[b.id]?.size || 0;
              const isComplete = completedBookIds.has(b.id);
              const inProgress = readCount > 0 && !isComplete;
              return (
                <div
                  key={b.id}
                  className={`p-2.5 rounded-2xl text-center border transition ${
                    isComplete
                      ? 'bg-gradient-to-b from-[#D4AF37] to-[#B69121] text-[#0B192C] border-[#F5D77F] shadow-md font-extrabold'
                      : inProgress
                      ? 'bg-[#D4AF37]/15 border-[#D4AF37] font-bold'
                      : 'bg-slate-50 dark:bg-[#07111E] border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <p className="text-xs truncate">{b.name}</p>
                  <p className="text-[10px] opacity-80 mt-0.5">
                    {readCount}/{b.chapters}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 6. SEASONS & PRINTABLE CERTIFICATE */}
      {sub === 'seasons' && (
        <div className="space-y-4">
          {seasons.map((s) => (
            <div key={s.id} className="card-surface rounded-3xl p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-lg font-extrabold">{s.title}</h4>
                <p className="text-xs text-slate-500">{s.description}</p>
                <p className="text-xs text-[#D4AF37] font-bold mt-1">
                  من {s.start_date} إلى {s.end_date}
                </p>
              </div>
              <button
                onClick={() => setCertSeason(s)}
                className="px-4 py-2.5 rounded-xl bg-[#0B192C] text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Award className="w-4 h-4 text-[#D4AF37]" />
                <span>عرض شهادة الإتمام</span>
              </button>
            </div>
          ))}

          {certSeason && (
            <div className="p-8 rounded-3xl bg-white text-[#0B192C] border-8 border-double border-[#D4AF37] text-center space-y-4 shadow-2xl">
              <p className="text-xs font-bold tracking-widest text-[#D4AF37]">TALMIZNI | تلمذني</p>
              <h2 className="text-2xl font-extrabold">شهادة إتمام موسم التلمذة</h2>
              <p className="text-sm">تُمنح هذه الشهادة بكل محبة وتقدير إلى:</p>
              <p className="text-3xl font-extrabold text-[#0B192C]">{user.name}</p>
              <p className="text-sm">
                لإتمامه بنجاح متطلبات <strong>{certSeason.title}</strong>
              </p>
              <p className="text-xs text-slate-500">
                منصة تلمذني للتلمذة المسيحية — إعداد وتطوير: بشارة فريد
              </p>
              <div className="flex justify-center gap-3 pt-2 no-print">
                <button
                  onClick={() => window.print()}
                  className="px-5 py-2 rounded-xl bg-[#0B192C] text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Printer className="w-4 h-4" />
                  <span>طباعة / حفظ PDF</span>
                </button>
                <button
                  onClick={() => setCertSeason(null)}
                  className="px-4 py-2 rounded-xl bg-slate-200 text-xs font-bold"
                >
                  إغلاق
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 7. VERSE CARDS (OFFLINE STUDIO) */}
      {sub === 'cards' && (
        <div className="card-surface rounded-3xl p-5 space-y-4">
          <h3 className="text-lg font-extrabold">استوديو بطاقات الآيات (يعمل بدون إنترنت)</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-3">
              <textarea
                rows={3}
                value={cardVerse}
                onChange={(e) => setCardVerse(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                placeholder="اكتب الآية..."
              />
              <input
                type="text"
                value={cardRef}
                onChange={(e) => setCardRef(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                placeholder="المرجع الكتابي"
              />
              <div className="flex gap-2">
                {(['navy', 'gold', 'emerald', 'dawn'] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => setCardTheme(t)}
                    className={`flex-1 py-2 rounded-xl text-xs font-bold border ${
                      cardTheme === t ? 'border-[#D4AF37] bg-[#D4AF37]/20' : 'border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    {t === 'navy' ? 'كحلي' : t === 'gold' ? 'ذهبي' : t === 'emerald' ? 'زمردي' : 'فجري'}
                  </button>
                ))}
              </div>
              <button
                onClick={() => {
                  if (!canvasRef.current) return;
                  const a = document.createElement('a');
                  a.download = `talmizni-verse-${Date.now()}.png`;
                  a.href = canvasRef.current.toDataURL('image/png');
                  a.click();
                  onToast('تم حفظ بطاقة الآية كصورة بنجاح!');
                }}
                className="w-full py-3 rounded-2xl bg-[#0B192C] text-white font-bold flex items-center justify-center gap-2"
              >
                <Download className="w-5 h-5 text-[#D4AF37]" />
                <span>حفظ البطاقة كصورة (PNG)</span>
              </button>
            </div>
            <div className="flex justify-center">
              <canvas ref={canvasRef} className="w-full max-w-[340px] rounded-2xl shadow-xl border border-[#D4AF37]/30" />
            </div>
          </div>
        </div>
      )}

      {/* 8. WEEKLY HARVEST REPORT */}
      {sub === 'harvest' && harvest && (
        <div className="card-surface rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-extrabold">حصاد الأسبوع</h3>
              <p className="text-xs text-slate-500">تقرير تلقائي لإنجازات المجموعة</p>
            </div>
            <button
              onClick={() => window.print()}
              className="px-4 py-2 rounded-xl bg-[#0B192C] text-white text-xs font-bold flex items-center gap-1.5 no-print"
            >
              <Printer className="w-4 h-4 text-[#D4AF37]" />
              <span>تصدير PDF / طباعة</span>
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#07111E] text-center">
              <p className="text-2xl font-extrabold text-[#D4AF37]">{harvest.participants}</p>
              <p className="text-xs mt-1">عدد المشاركين</p>
            </div>
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#07111E] text-center">
              <p className="text-2xl font-extrabold text-[#D4AF37]">{harvest.chaptersCompleted}</p>
              <p className="text-xs mt-1">إصحاحات مكتملة</p>
            </div>
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#07111E] text-center">
              <p className="text-2xl font-extrabold text-[#D4AF37]">{harvest.reflectionsCount}</p>
              <p className="text-xs mt-1">التأملات المنشورة</p>
            </div>
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#07111E] text-center">
              <p className="text-2xl font-extrabold text-[#D4AF37]">{harvest.quizAveragePercent}%</p>
              <p className="text-xs mt-1">متوسط الاختبارات</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
