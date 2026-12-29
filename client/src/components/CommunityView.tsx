import React, { useEffect, useState } from 'react';
import { apiFetch, queueOfflineAction } from '../lib/api';
import { User } from '../types';
import {
  MessageSquare,
  HelpCircle,
  Send,
  Calendar,
  FolderOpen,
  Heart,
  Pin,
  Flag,
  Trash2,
  CheckCircle2,
  Upload,
  Download,
} from 'lucide-react';

interface Props {
  user: User;
  initialSub?: string;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

type SubTab = 'wall' | 'qa' | 'chat' | 'meetings' | 'library';

export const CommunityView: React.FC<Props> = ({ user, initialSub, onToast }) => {
  const [sub, setSub] = useState<SubTab>((initialSub as SubTab) || 'wall');
  const isAdmin = ['super_admin', 'discipleship_lead', 'group_supervisor'].includes(user.role);

  useEffect(() => {
    if (initialSub) setSub(initialSub as SubTab);
  }, [initialSub]);

  // Wall
  const [posts, setPosts] = useState<any[]>([]);
  const [postType, setPostType] = useState<'reflection' | 'verse' | 'question' | 'prayer'>('reflection');
  const [postContent, setPostContent] = useState('');
  const [postVerse, setPostVerse] = useState('');
  const [commentText, setCommentText] = useState<Record<string, string>>({});

  // Q&A
  const [questions, setQuestions] = useState<any[]>([]);
  const [qaTitle, setQaTitle] = useState('');
  const [qaBody, setQaBody] = useState('');
  const [qaAnon, setQaAnon] = useState(false);
  const [qaSearch, setQaSearch] = useState('');
  const [answerText, setAnswerText] = useState<Record<string, string>>({});

  // Chat
  const [messages, setMessages] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [msgText, setMsgText] = useState('');
  const [msgVerse, setMsgVerse] = useState('');
  const [recipientId, setRecipientId] = useState('');

  // Meetings & Library
  const [meetings, setMeetings] = useState<any[]>([]);
  const [libraryItems, setLibraryItems] = useState<any[]>([]);
  const [libTitle, setLibTitle] = useState('');
  const [libCat, setLibCat] = useState('pdf');
  const [libFile, setLibFile] = useState<File | null>(null);

  const loadAll = async () => {
    try {
      const [pRes, qRes, cRes, mRes, lRes] = await Promise.all([
        apiFetch('/posts', { cacheKey: 'posts' }),
        apiFetch('/qa', { cacheKey: 'qa' }),
        apiFetch('/messages', { cacheKey: 'messages' }),
        apiFetch('/meetings', { cacheKey: 'meetings' }),
        apiFetch('/library', { cacheKey: 'library' }),
      ]);
      setPosts(pRes.posts || []);
      setQuestions(qRes.questions || []);
      setMessages(cRes.messages || []);
      setMembers(cRes.members || []);
      setMeetings(mRes.meetings || []);
      setLibraryItems(lRes.items || []);
    } catch {
      // Offline fallback handled
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postContent.trim()) return;
    try {
      const payload = { type: postType, content: postContent, verseRef: postVerse };
      if (navigator.onLine) {
        await apiFetch('/posts', { method: 'POST', body: JSON.stringify(payload) });
      } else {
        await queueOfflineAction('post', payload);
      }
      onToast(navigator.onLine ? 'تم نشر المشاركة على حائط التلمذة' : 'تم الحفظ محليًا — سيُرفع عند عودة الإنترنت');
      setPostContent('');
      setPostVerse('');
      loadAll();
    } catch (err) {
      onToast((err as Error).message, 'error');
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgText.trim()) return;
    try {
      const payload = { content: msgText, verseRef: msgVerse, recipientId: recipientId || null };
      if (navigator.onLine) {
        await apiFetch('/messages', { method: 'POST', body: JSON.stringify(payload) });
      } else {
        await queueOfflineAction('message', payload);
      }
      setMsgText('');
      setMsgVerse('');
      onToast(navigator.onLine ? 'تم الإرسال' : 'أُضيفت لقائمة الانتظار وستُرسل عند الاتصال');
      loadAll();
    } catch (err) {
      onToast((err as Error).message, 'error');
    }
  };

  const handleUploadLibrary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!libTitle || !libFile) return;
    const fd = new FormData();
    fd.append('title', libTitle);
    fd.append('category', libCat);
    fd.append('file', libFile);
    try {
      await apiFetch('/library', { method: 'POST', body: fd });
      onToast('تم رفع الملف إلى مكتبة المحتوى');
      setLibTitle('');
      setLibFile(null);
      loadAll();
    } catch (err) {
      onToast((err as Error).message, 'error');
    }
  };

  const subTabs: Array<{ id: SubTab; label: string; icon: React.ReactNode }> = [
    { id: 'wall', label: 'حائط التلمذة', icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'qa', label: 'اسأل وافهم', icon: <HelpCircle className="w-4 h-4" /> },
    { id: 'chat', label: 'المحادثات', icon: <Send className="w-4 h-4" /> },
    { id: 'meetings', label: 'الاجتماعات', icon: <Calendar className="w-4 h-4" /> },
    { id: 'library', label: 'مكتبة المحتوى', icon: <FolderOpen className="w-4 h-4" /> },
  ];

  const filteredQA = questions.filter(
    (q) => !qaSearch.trim() || q.title.includes(qaSearch) || q.body.includes(qaSearch)
  );

  return (
    <div className="space-y-4 pb-6">
      <div className="flex gap-2 overflow-x-auto pb-2">
        {subTabs.map((t) => (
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

      {/* 1. SOCIAL WALL */}
      {sub === 'wall' && (
        <div className="space-y-4">
          <form onSubmit={handleCreatePost} className="card-surface rounded-3xl p-5 space-y-3">
            <div className="flex gap-2 flex-wrap">
              {[
                { id: 'reflection', label: 'تأمل' },
                { id: 'verse', label: 'آية' },
                { id: 'question', label: 'سؤال' },
                { id: 'prayer', label: 'طلب صلاة' },
              ].map((t) => (
                <button
                  type="button"
                  key={t.id}
                  onClick={() => setPostType(t.id as any)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                    postType === t.id ? 'bg-[#D4AF37] text-[#0B192C]' : 'bg-slate-100 dark:bg-[#07111E]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              required
              value={postContent}
              onChange={(e) => setPostContent(e.target.value)}
              placeholder="شارك إخوتك بتأمل، آية، سؤال، أو طلب صلاة..."
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={postVerse}
                onChange={(e) => setPostVerse(e.target.value)}
                placeholder="مرجع آية (اختياري)"
                className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-xs"
              />
              <button type="submit" className="px-6 py-2 rounded-xl bg-[#0B192C] text-white text-sm font-bold">
                نشر
              </button>
            </div>
          </form>

          {posts.map((p) => (
            <div key={p.id} className="card-surface rounded-3xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-extrabold text-sm">{p.author_name}</span>
                  <span className="text-[11px] text-slate-400 mr-2">
                    {new Date(p.created_at).toLocaleDateString('ar-EG')}
                  </span>
                  {p.is_pinned === 1 && (
                    <span className="mr-2 px-2 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#9A7B1C] dark:text-[#F5D77F] text-[10px] font-bold">
                      مثبت
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {isAdmin && (
                    <button
                      onClick={async () => {
                        await apiFetch(`/posts/${p.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ isPinned: p.is_pinned !== 1 }),
                        });
                        loadAll();
                      }}
                      className="text-slate-400 hover:text-[#D4AF37]"
                      title="تثبيت"
                    >
                      <Pin className="w-4 h-4" />
                    </button>
                  )}
                  {(p.user_id === user.id || isAdmin) && (
                    <button
                      onClick={async () => {
                        await apiFetch(`/posts/${p.id}`, { method: 'DELETE' });
                        loadAll();
                      }}
                      className="text-slate-400 hover:text-red-500"
                      title="حذف"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    onClick={async () => {
                      await apiFetch(`/posts/${p.id}/report`, { method: 'POST' });
                      onToast('تم الإبلاغ عن المشاركة للمراجعة');
                    }}
                    className="text-slate-400 hover:text-amber-500"
                    title="إبلاغ"
                  >
                    <Flag className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {p.verse_ref && <p className="text-xs font-bold text-[#D4AF37]">{p.verse_ref}</p>}
              <p className="text-sm leading-relaxed">{p.content}</p>

              <div className="flex items-center gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  onClick={async () => {
                    await apiFetch(`/posts/${p.id}/react`, {
                      method: 'POST',
                      body: JSON.stringify({ reaction: 'amen' }),
                    });
                    loadAll();
                  }}
                  className="text-xs font-bold flex items-center gap-1 text-rose-600 dark:text-rose-400"
                >
                  <Heart className="w-4 h-4" />
                  <span>آمين ({(p.reactions || []).length})</span>
                </button>
              </div>

              {/* Comments */}
              <div className="space-y-2 pt-2">
                {(p.comments || []).map((c: any) => (
                  <div key={c.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#07111E] text-xs">
                    <span className="font-bold text-[#D4AF37]">{c.author_name}: </span>
                    <span>{c.content}</span>
                  </div>
                ))}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={commentText[p.id] || ''}
                    onChange={(e) => setCommentText({ ...commentText, [p.id]: e.target.value })}
                    placeholder="اكتب تعليقًا..."
                    className="flex-1 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#07111E] text-xs border border-slate-200 dark:border-slate-700"
                  />
                  <button
                    onClick={async () => {
                      const txt = commentText[p.id];
                      if (!txt?.trim()) return;
                      await apiFetch(`/posts/${p.id}/comments`, {
                        method: 'POST',
                        body: JSON.stringify({ content: txt }),
                      });
                      setCommentText({ ...commentText, [p.id]: '' });
                      loadAll();
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#0B192C] text-white text-xs font-bold"
                  >
                    إرسال
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 2. Q&A BOX (اسأل وافهم) */}
      {sub === 'qa' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiFetch('/qa', {
                method: 'POST',
                body: JSON.stringify({ title: qaTitle, body: qaBody, isAnonymous: qaAnon }),
              });
              setQaTitle('');
              setQaBody('');
              onToast('تم نشر سؤالك في صندوق اسأل وافهم');
              loadAll();
            }}
            className="card-surface rounded-3xl p-5 space-y-3"
          >
            <h3 className="font-extrabold">اسأل وافهم — اطرح سؤالك الكتابي</h3>
            <input
              type="text"
              required
              value={qaTitle}
              onChange={(e) => setQaTitle(e.target.value)}
              placeholder="عنوان السؤال..."
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            />
            <textarea
              rows={2}
              required
              value={qaBody}
              onChange={(e) => setQaBody(e.target.value)}
              placeholder="تفاصيل سؤالك..."
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            />
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={qaAnon}
                  onChange={(e) => setQaAnon(e.target.checked)}
                  className="accent-[#D4AF37]"
                />
                <span>إخفاء اسمي عند النشر</span>
              </label>
              <button type="submit" className="px-5 py-2 rounded-xl bg-[#0B192C] text-white text-sm font-bold">
                إرسال السؤال
              </button>
            </div>
          </form>

          <input
            type="text"
            value={qaSearch}
            onChange={(e) => setQaSearch(e.target.value)}
            placeholder="ابحث في الأسئلة السابقة..."
            className="w-full px-4 py-2.5 rounded-2xl card-surface text-sm"
          />

          {filteredQA.map((q) => (
            <div key={q.id} className="card-surface rounded-3xl p-5 space-y-3">
              <div className="flex justify-between text-xs text-slate-500">
                <span className="font-bold text-[#D4AF37]">{q.author_name}</span>
                <span>{q.topic}</span>
              </div>
              <h4 className="font-extrabold">{q.title}</h4>
              <p className="text-sm">{q.body}</p>
              <div className="space-y-2">
                {(q.answers || []).map((a: any) => (
                  <div
                    key={a.id}
                    className={`p-3 rounded-2xl text-sm ${
                      a.is_approved
                        ? 'bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800'
                        : 'bg-slate-50 dark:bg-[#07111E]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-bold">{a.author_name}</span>
                      {a.is_approved === 1 && (
                        <span className="text-emerald-700 dark:text-emerald-300 font-bold flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> إجابة معتمدة
                        </span>
                      )}
                    </div>
                    <p>{a.body}</p>
                    {a.references_text && (
                      <p className="text-xs text-[#D4AF37] mt-1">المراجع: {a.references_text}</p>
                    )}
                  </div>
                ))}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={answerText[q.id] || ''}
                    onChange={(e) => setAnswerText({ ...answerText, [q.id]: e.target.value })}
                    placeholder="أضف ردًا أو مرجعًا كتابيًا..."
                    className="flex-1 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#07111E] text-xs border"
                  />
                  <button
                    onClick={async () => {
                      const txt = answerText[q.id];
                      if (!txt?.trim()) return;
                      await apiFetch(`/qa/${q.id}/answers`, {
                        method: 'POST',
                        body: JSON.stringify({ body: txt }),
                      });
                      setAnswerText({ ...answerText, [q.id]: '' });
                      loadAll();
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#0B192C] text-white text-xs font-bold"
                  >
                    رد
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 3. CHAT */}
      {sub === 'chat' && (
        <div className="card-surface rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-extrabold">محادثة المجموعة والتواصل</h3>
            <select
              value={recipientId}
              onChange={(e) => setRecipientId(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#07111E] text-xs font-bold"
            >
              <option value="">محادثة المجموعة العامة</option>
              {members
                .filter((m) => m.id !== user.id)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    رسالة خاصة إلى: {m.name}
                  </option>
                ))}
            </select>
          </div>

          <div className="space-y-2.5 max-h-[360px] overflow-y-auto p-2 bg-slate-50 dark:bg-[#07111E] rounded-2xl">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`p-3 rounded-2xl max-w-[85%] ${
                  m.sender_id === user.id
                    ? 'mr-auto bg-[#0B192C] text-white'
                    : 'ml-auto bg-white dark:bg-[#0F1E36] border border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-3 text-[11px] opacity-80 mb-1">
                  <span className="font-bold text-[#D4AF37]">
                    {m.sender_name}
                    {m.recipient_name ? ` ← ${m.recipient_name} (خاص)` : ''}
                  </span>
                  {m.is_pinned === 1 && <span>📌</span>}
                </div>
                <p className="text-sm">{m.content}</p>
                {m.verse_ref && <p className="text-xs text-[#F5D77F] mt-1">📖 {m.verse_ref}</p>}
              </div>
            ))}
          </div>

          <form onSubmit={handleSendMessage} className="space-y-2">
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={msgText}
                onChange={(e) => setMsgText(e.target.value)}
                placeholder="اكتب رسالتك... (يمكنك إرسال آية معها)"
                className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
              <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#0B192C] text-white font-bold text-sm">
                إرسال
              </button>
            </div>
            <input
              type="text"
              value={msgVerse}
              onChange={(e) => setMsgVerse(e.target.value)}
              placeholder="إرفاق مرجع آية (اختياري، مثال: مزمور 23: 1)"
              className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent text-xs"
            />
          </form>
        </div>
      )}

      {/* 4. MEETINGS */}
      {sub === 'meetings' && (
        <div className="space-y-3">
          {meetings.map((m) => {
            const qs = JSON.parse(m.discussion_questions_json || '[]') as string[];
            return (
              <div key={m.id} className="card-surface rounded-3xl p-5 space-y-3">
                <h4 className="text-lg font-extrabold">{m.title}</h4>
                <p className="text-xs text-[#D4AF37] font-bold">
                  {new Date(m.meeting_date).toLocaleString('ar-EG')} • {m.location}
                </p>
                <p className="text-sm">
                  <strong>الموضوع:</strong> {m.topic}
                </p>
                <p className="text-sm">
                  <strong>القراءة المطلوبة:</strong> {m.required_reading}
                </p>
                {qs.length > 0 && (
                  <div className="p-3 rounded-2xl bg-slate-50 dark:bg-[#07111E] text-xs space-y-1">
                    <p className="font-bold">أسئلة المناقشة:</p>
                    {qs.map((q, i) => (
                      <p key={i}>• {q}</p>
                    ))}
                  </div>
                )}
                <div className="flex gap-2">
                  {[
                    { id: 'attending', label: 'سأحضر ✓' },
                    { id: 'maybe', label: 'ربما' },
                    { id: 'not_attending', label: 'أعتذر' },
                  ].map((r) => (
                    <button
                      key={r.id}
                      onClick={async () => {
                        await apiFetch(`/meetings/${m.id}/rsvp`, {
                          method: 'POST',
                          body: JSON.stringify({ status: r.id }),
                        });
                        onToast('تم تسجيل حالة حضورك للاجتماع');
                        loadAll();
                      }}
                      className="px-4 py-2 rounded-xl bg-[#0B192C] text-white text-xs font-bold"
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 5. CONTENT LIBRARY */}
      {sub === 'library' && (
        <div className="space-y-4">
          {isAdmin && (
            <form onSubmit={handleUploadLibrary} className="card-surface rounded-3xl p-5 space-y-3">
              <h4 className="font-extrabold flex items-center gap-2">
                <Upload className="w-4 h-4 text-[#D4AF37]" />
                <span>رفع محتوى تعليمي (PDF / صوتيات / كتب)</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={libTitle}
                  onChange={(e) => setLibTitle(e.target.value)}
                  placeholder="عنوان الملف"
                  className="px-3 py-2 rounded-xl border bg-transparent text-sm"
                />
                <select
                  value={libCat}
                  onChange={(e) => setLibCat(e.target.value)}
                  className="px-3 py-2 rounded-xl border bg-white dark:bg-[#07111E] text-sm"
                >
                  <option value="pdf">ملف PDF</option>
                  <option value="book">كتاب</option>
                  <option value="audio">تسجيل صوتي</option>
                  <option value="sermon">عظة</option>
                  <option value="notes">مذكرة دراسة</option>
                </select>
                <input
                  type="file"
                  required
                  onChange={(e) => setLibFile(e.target.files?.[0] || null)}
                  className="text-xs"
                />
              </div>
              <button type="submit" className="px-5 py-2 rounded-xl bg-[#0B192C] text-white text-sm font-bold">
                رفع للمكتبة
              </button>
            </form>
          )}

          <div className="space-y-2.5">
            {libraryItems.map((item) => (
              <div key={item.id} className="card-surface rounded-2xl p-4 flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-sm">{item.title}</h4>
                  <p className="text-xs text-slate-500">
                    {item.category} • {Math.round((item.file_size || 0) / 1024)} KB
                  </p>
                </div>
                <a
                  href={item.file_url}
                  download
                  className="px-3.5 py-2 rounded-xl bg-[#D4AF37]/20 text-[#9A7B1C] dark:text-[#F5D77F] text-xs font-bold flex items-center gap-1"
                >
                  <Download className="w-4 h-4" />
                  <span>تحميل</span>
                </a>
              </div>
            ))}
            {libraryItems.length === 0 && (
              <div className="card-surface rounded-3xl p-6 text-center text-sm text-slate-500">
                لا توجد ملفات مرفوعة في المكتبة بعد.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
