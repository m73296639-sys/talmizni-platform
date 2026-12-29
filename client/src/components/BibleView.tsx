import React, { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { BibleBookMeta, User } from '../types';
import { Search, Star, Bookmark, Info, ChevronRight, ChevronLeft, Highlighter, StickyNote } from 'lucide-react';

interface Props {
  user: User;
  initialTarget?: { bookId: string; chapter: number };
  onToast: (msg: string, type?: 'success' | 'error') => void;
  onSelectTakeaway?: (refText: string, verseText: string, bookId: string, chapter: number, verse: number) => void;
}

export const BibleView: React.FC<Props> = ({ user, initialTarget, onToast, onSelectTakeaway }) => {
  const [books, setBooks] = useState<BibleBookMeta[]>([]);
  const [testament, setTestament] = useState<'new' | 'old'>('new');
  const [selectedBook, setSelectedBook] = useState<BibleBookMeta | null>(null);
  const [chapter, setChapter] = useState<number>(initialTarget?.chapter || user.last_bible_chapter || 1);
  const [verses, setVerses] = useState<Array<{ verse: number; text: string }>>([]);
  const [highlights, setHighlights] = useState<Record<number, { color: string; note: string; is_favorite: number }>>({});
  const [showIntro, setShowIntro] = useState(false);
  const [searchQ, setSearchQ] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [activeVerse, setActiveVerse] = useState<number | null>(null);
  const [noteInput, setNoteInput] = useState('');

  useEffect(() => {
    apiFetch<{ books: BibleBookMeta[] }>('/bible/books', { cacheKey: 'bible_books' }).then((res) => {
      setBooks(res.books);
      const targetId = initialTarget?.bookId || user.last_bible_book || 'john';
      const found = res.books.find((b) => b.id === targetId) || res.books.find((b) => b.id === 'john');
      if (found) {
        setSelectedBook(found);
        setTestament(found.testament);
      }
    });
  }, []);

  useEffect(() => {
    if (!selectedBook) return;
    apiFetch<{ verses: Array<{ verse: number; text: string }>; highlights: any[] }>(
      `/bible/chapter/${selectedBook.id}/${chapter}`,
      { cacheKey: `bible_${selectedBook.id}_${chapter}` }
    )
      .then((res) => {
        setVerses(res.verses || []);
        const map: Record<number, { color: string; note: string; is_favorite: number }> = {};
        for (const h of res.highlights || []) {
          map[h.verse] = { color: h.color, note: h.note, is_favorite: h.is_favorite };
        }
        setHighlights(map);
        if (navigator.onLine) {
          apiFetch('/auth/me', {
            method: 'PATCH',
            body: JSON.stringify({ last_bible_book: selectedBook.id, last_bible_chapter: chapter }),
          }).catch(() => {});
        }
      })
      .catch(() => {});
  }, [selectedBook?.id, chapter]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQ.trim()) return;
    try {
      const res = await apiFetch<{ results: any[] }>(`/bible/search?q=${encodeURIComponent(searchQ)}`);
      setSearchResults(res.results);
    } catch {
      onToast('البحث متاح عند توفر الاتصال أو في النصوص المحملة', 'error');
    }
  };

  const saveHighlight = async (verse: number, updates: { color?: string; note?: string; isFavorite?: boolean }) => {
    if (!selectedBook) return;
    const prev = highlights[verse] || { color: 'gold', note: '', is_favorite: 0 };
    const next = {
      color: updates.color ?? prev.color,
      note: updates.note ?? prev.note,
      is_favorite: updates.isFavorite !== undefined ? (updates.isFavorite ? 1 : 0) : prev.is_favorite,
    };
    setHighlights({ ...highlights, [verse]: next });
    try {
      await apiFetch('/bible/highlights', {
        method: 'POST',
        body: JSON.stringify({
          bookId: selectedBook.id,
          chapter,
          verse,
          color: next.color,
          note: next.note,
          isFavorite: next.is_favorite === 1,
        }),
      });
      onToast('تم حفظ التظليل والملاحظة');
    } catch {
      onToast('تم الحفظ مؤقتًا على الجهاز');
    }
  };

  const filteredBooks = books.filter((b) => b.testament === testament);

  return (
    <div className="space-y-4 pb-6">
      {/* Search Bar */}
      <form onSubmit={handleSearch} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="w-5 h-5 absolute right-3.5 top-3.5 text-slate-400" />
          <input
            type="text"
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder="ابحث في الكتاب المقدس بكلمة أو اسم سفر..."
            className="w-full pr-11 pl-4 py-3 rounded-2xl card-surface focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
          />
        </div>
        <button
          type="submit"
          className="px-5 py-3 rounded-2xl bg-[#0B192C] text-white font-bold hover:bg-[#13294B]"
        >
          بحث
        </button>
      </form>

      {searchResults.length > 0 && (
        <div className="card-surface rounded-3xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-sm">نتائج البحث ({searchResults.length})</h4>
            <button onClick={() => setSearchResults([])} className="text-xs text-[#D4AF37] font-bold">
              إغلاق
            </button>
          </div>
          {searchResults.map((r, idx) => (
            <button
              key={idx}
              onClick={() => {
                const b = books.find((bk) => bk.id === r.bookId);
                if (b) {
                  setSelectedBook(b);
                  setChapter(r.chapter);
                  setSearchResults([]);
                }
              }}
              className="w-full text-right p-3 rounded-xl bg-slate-50 dark:bg-[#07111E] hover:bg-[#D4AF37]/10 transition"
            >
              <span className="text-xs font-bold text-[#D4AF37]">
                {r.bookName} {r.chapter}: {r.verse}
              </span>
              <p className="font-bible text-base mt-0.5">{r.text}</p>
            </button>
          ))}
        </div>
      )}

      {/* Testament & Book Selector */}
      <div className="card-surface rounded-3xl p-4 space-y-3">
        <div className="flex gap-2">
          <button
            onClick={() => setTestament('new')}
            className={`flex-1 py-2.5 rounded-xl font-bold text-sm transition ${
              testament === 'new' ? 'bg-[#0B192C] text-white' : 'bg-slate-100 dark:bg-[#07111E]'
            }`}
          >
            العهد الجديد (27 سفرًا)
          </button>
          <button
            onClick={() => setTestament('old')}
            className={`flex-1 py-2.5 rounded-xl font-bold text-sm transition ${
              testament === 'old' ? 'bg-[#0B192C] text-white' : 'bg-slate-100 dark:bg-[#07111E]'
            }`}
          >
            العهد القديم (39 سفرًا)
          </button>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {filteredBooks.map((b) => (
            <button
              key={b.id}
              onClick={() => {
                setSelectedBook(b);
                setChapter(1);
              }}
              className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                selectedBook?.id === b.id
                  ? 'bg-[#D4AF37] text-[#0B192C] shadow'
                  : 'bg-slate-100 dark:bg-[#07111E] hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              {b.name}
            </button>
          ))}
        </div>
      </div>

      {/* Chapter Reader */}
      {selectedBook && (
        <div className="card-surface rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="text-xl font-extrabold flex items-center gap-2">
                <span>
                  سفر {selectedBook.name} — الإصحاح {chapter}
                </span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                الكاتب: {selectedBook.author} • {selectedBook.chapters} إصحاحًا
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowIntro(!showIntro)}
                className="px-3 py-2 rounded-xl bg-[#D4AF37]/15 text-[#9A7B1C] dark:text-[#F5D77F] text-xs font-bold flex items-center gap-1"
              >
                <Info className="w-4 h-4" />
                <span>مقدمة السفر</span>
              </button>
              <select
                value={chapter}
                onChange={(e) => setChapter(Number(e.target.value))}
                className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#07111E] text-sm font-bold"
              >
                {Array.from({ length: selectedBook.chapters }, (_, i) => i + 1).map((c) => (
                  <option key={c} value={c}>
                    إصحاح {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {showIntro && (
            <div className="p-4 rounded-2xl bg-[#0B192C]/5 dark:bg-[#07111E] border border-[#D4AF37]/30 space-y-2 text-sm">
              <p>
                <strong>مقدمة السفر:</strong> {selectedBook.intro}
              </p>
              <p>
                <strong>أهم الموضوعات:</strong> {selectedBook.themes.join(' • ')}
              </p>
              <p className="text-xs text-slate-500">
                <strong>المرجع الموثق:</strong> {selectedBook.references}
              </p>
            </div>
          )}

          {verses.length > 0 ? (
            <div className="space-y-3">
              {verses.map((v) => {
                const hl = highlights[v.verse];
                const bgClass =
                  hl?.color === 'gold'
                    ? 'bg-[#D4AF37]/20 border-r-4 border-[#D4AF37]'
                    : hl?.color === 'green'
                    ? 'bg-emerald-500/15 border-r-4 border-emerald-500'
                    : hl?.color === 'blue'
                    ? 'bg-sky-500/15 border-r-4 border-sky-500'
                    : '';

                return (
                  <div key={v.verse} className={`p-3 rounded-2xl transition ${bgClass}`}>
                    <div
                      onClick={() => {
                        setActiveVerse(activeVerse === v.verse ? null : v.verse);
                        setNoteInput(hl?.note || '');
                      }}
                      className="cursor-pointer font-bible text-xl sm:text-2xl leading-loose"
                    >
                      <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#0B192C] text-[#F5D77F] text-xs font-sans font-bold ml-2">
                        {v.verse}
                      </span>
                      <span>{v.text}</span>
                      {hl?.is_favorite === 1 && (
                        <Star className="inline w-4 h-4 text-[#D4AF37] fill-[#D4AF37] mr-2" />
                      )}
                    </div>

                    {hl?.note && (
                      <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 bg-white/60 dark:bg-black/20 p-2 rounded-lg">
                        📝 ملاحظتي: {hl.note}
                      </p>
                    )}

                    {activeVerse === v.verse && (
                      <div className="mt-3 p-3 rounded-2xl bg-slate-100 dark:bg-[#07111E] space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold flex items-center gap-1">
                            <Highlighter className="w-3.5 h-3.5" /> تظليل:
                          </span>
                          {['gold', 'green', 'blue'].map((c) => (
                            <button
                              key={c}
                              onClick={() => saveHighlight(v.verse, { color: c })}
                              className={`w-6 h-6 rounded-full border-2 ${
                                c === 'gold' ? 'bg-[#D4AF37]' : c === 'green' ? 'bg-emerald-500' : 'bg-sky-500'
                              }`}
                            />
                          ))}
                          <button
                            onClick={() => saveHighlight(v.verse, { isFavorite: hl?.is_favorite !== 1 })}
                            className="px-3 py-1 rounded-lg bg-white dark:bg-[#0F1E36] text-xs font-bold flex items-center gap-1"
                          >
                            <Star className="w-3.5 h-3.5 text-[#D4AF37]" />
                            <span>{hl?.is_favorite === 1 ? 'إزالة من المفضلة' : 'حفظ في المفضلة'}</span>
                          </button>
                          {onSelectTakeaway && (
                            <button
                              onClick={() =>
                                onSelectTakeaway(
                                  `${selectedBook.name} ${chapter}: ${v.verse}`,
                                  v.text,
                                  selectedBook.id,
                                  chapter,
                                  v.verse
                                )
                              }
                              className="px-3 py-1 rounded-lg bg-[#0B192C] text-white text-xs font-bold flex items-center gap-1"
                            >
                              <Bookmark className="w-3.5 h-3.5 text-[#D4AF37]" />
                              <span>الآية التي خرجت بها</span>
                            </button>
                          )}
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={noteInput}
                            onChange={(e) => setNoteInput(e.target.value)}
                            placeholder="اكتب ملاحظة شخصية على هذه الآية..."
                            className="flex-1 px-3 py-1.5 rounded-xl bg-white dark:bg-[#0F1E36] text-xs border border-slate-300 dark:border-slate-700"
                          />
                          <button
                            onClick={() => saveHighlight(v.verse, { note: noteInput })}
                            className="px-3 py-1.5 rounded-xl bg-[#D4AF37] text-[#0B192C] text-xs font-bold flex items-center gap-1"
                          >
                            <StickyNote className="w-3.5 h-3.5" />
                            <span>حفظ</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-6 rounded-2xl bg-slate-50 dark:bg-[#07111E] text-center space-y-2">
              <p className="font-bold text-base">
                سفر {selectedBook.name} — الإصحاح {chapter}
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                النص الكامل للإصحاحات المضمنة حاليًا متوفر في الأناجيل والمزامير والرسائل المختارة (مثل كامل إنجيل يوحنا 1–21، التكوين 1، المزامير 23 و91، متى 5، رومية 8، كورنثوس الأولى 13، فيلبي 4).
              </p>
            </div>
          )}

          {/* Next / Prev Chapter */}
          <div className="flex justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              disabled={chapter <= 1}
              onClick={() => setChapter((c) => Math.max(1, c - 1))}
              className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#07111E] text-sm font-bold flex items-center gap-1 disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" />
              <span>الإصحاح السابق</span>
            </button>
            <button
              disabled={chapter >= selectedBook.chapters}
              onClick={() => setChapter((c) => Math.min(selectedBook.chapters, c + 1))}
              className="px-4 py-2 rounded-xl bg-[#0B192C] text-white text-sm font-bold flex items-center gap-1 disabled:opacity-40"
            >
              <span>الإصحاح التالي</span>
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
