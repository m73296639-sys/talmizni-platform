// Fallback engine when running on static hosting (e.g., GitHub Pages) without a live /api server.
const STORE_KEY = 'talmizni_static_store_v1';

const BOOKS = [
  { id: 'genesis', name: 'التكوين', testament: 'old', chapters: 50, author: 'موسى النبي', themes: ['الخليقة', 'الوعد', 'الآباء'], intro: 'سفر البدايات والخليقة والوعد بالفداء.', references: 'فان دايك 1865' },
  { id: 'psalms', name: 'المزامير', testament: 'old', chapters: 150, author: 'داود النبي وآخرون', themes: ['التسبيح', 'الصلاة', 'النبوات'], intro: 'كتاب صلوات الكنيسة وتسابيحها.', references: 'فان دايك 1865' },
  { id: 'proverbs', name: 'الأمثال', testament: 'old', chapters: 31, author: 'سليمان الحكيم', themes: ['مخافة الرب', 'الحكمة'], intro: 'إرشادات عملية للحياة اليومية.', references: 'فان دايك 1865' },
  { id: 'matthew', name: 'متى', testament: 'new', chapters: 28, author: 'متى الرسول', themes: ['يسوع الملك', 'الموعظة على الجبل'], intro: 'يقدم يسوع كالمسيا الملك.', references: 'فان دايك 1865' },
  { id: 'mark', name: 'مرقس', testament: 'new', chapters: 16, author: 'مرقس الرسول', themes: ['يسوع الخادم', 'الصليب'], intro: 'إنجيل يبرز عمل المسيح الخادم.', references: 'فان دايك 1865' },
  { id: 'luke', name: 'لوقا', testament: 'new', chapters: 24, author: 'لوقا الطبيب', themes: ['الرحمة', 'الصلاة'], intro: 'بشارة الرحمة والفرح لجميع البشر.', references: 'فان دايك 1865' },
  { id: 'john', name: 'يوحنا', testament: 'new', chapters: 21, author: 'يوحنا الحبيب', themes: ['ألوهية المسيح', 'الحياة الأبدية', 'المحبة'], intro: 'كُتب لنؤمن أن يسوع هو المسيح ابن الله وتكون لنا حياة باسمه.', references: 'فان دايك 1865 — يوحنا 20: 31' },
  { id: 'acts', name: 'أعمال الرسل', testament: 'new', chapters: 28, author: 'لوقا الطبيب', themes: ['الروح القدس', 'الكنيسة'], intro: 'تاريخ الكنيسة الأولى.', references: 'فان دايك 1865' },
  { id: 'romans', name: 'رومية', testament: 'new', chapters: 16, author: 'بولس الرسول', themes: ['التبرير بالإيمان', 'المحبة'], intro: 'أعمق عرض لبشارة الخلاص بالنعمة.', references: 'فان دايك 1865' },
  { id: '1corinthians', name: 'كورنثوس الأولى', testament: 'new', chapters: 16, author: 'بولس الرسول', themes: ['الوحدة', 'المحبة'], intro: 'معالجة قضايا الكنيسة بالمحبة.', references: 'فان دايك 1865' },
  { id: 'philippians', name: 'فيلبي', testament: 'new', chapters: 4, author: 'بولس الرسول', themes: ['الفرح في الرب'], intro: 'رسالة الفرح: افرحوا في الرب كل حين.', references: 'فان دايك 1865' },
  { id: 'revelation', name: 'الرؤيا', testament: 'new', chapters: 22, author: 'يوحنا الرسول', themes: ['نصرة الحمل', 'السماء الجديدة'], intro: 'رؤية نبوية تؤكد نصرة المسيح.', references: 'فان دايك 1865' },
];

const CHAPTERS: Record<string, Record<number, Array<{ verse: number; text: string }>>> = {
  john: {
    1: [
      { verse: 1, text: 'فِي الْبَدْءِ كَانَ الْكَلِمَةُ، وَالْكَلِمَةُ كَانَ عِنْدَ اللهِ، وَكَانَ الْكَلِمَةُ اللهَ.' },
      { verse: 12, text: 'وَأَمَّا كُلُّ الَّذِينَ قَبِلُوهُ فَأَعْطَاهُمْ سُلْطَانًا أَنْ يَصِيرُوا أَوْلاَدَ اللهِ، أَيِ الْمُؤْمِنُونَ بِاسْمِهِ.' },
      { verse: 14, text: 'وَالْكَلِمَةُ صَارَ جَسَدًا وَحَلَّ بَيْنَنَا، وَرَأَيْنَا مَجْدَهُ، مَجْدًا كَمَا لِوَحِيدٍ مِنَ الآبِ، مَمْلُوءًا نِعْمَةً وَحَقًّا.' },
    ],
    3: [
      { verse: 16, text: 'لأَنَّهُ هكَذَا أَحَبَّ اللهُ الْعَالَمَ حَتَّى بَذَلَ ابْنَهُ الْوَحِيدَ، لِكَيْ لاَ يَهْلِكَ كُلُّ مَنْ يُؤْمِنُ بِهِ، بَلْ تَكُونُ لَهُ الْحَيَاةُ الأَبَدِيَّةُ.' },
    ],
    8: [
      { verse: 12, text: '«أَنَا هُوَ نُورُ الْعَالَمِ. مَنْ يَتْبَعْنِي فَلاَ يَمْشِي فِي الظُّلْمَةِ بَلْ يَكُونُ لَهُ نُورُ الْحَيَاةِ».' },
    ],
    14: [
      { verse: 6, text: 'قَالَ لَهُ يَسُوعُ: «أَنَا هُوَ الطَّرِيقُ وَالْحَقُّ وَالْحَيَاةُ. لَيْسَ أَحَدٌ يَأْتِي إِلَى الآبِ إِلاَّ بِي.' },
    ],
    15: [
      { verse: 5, text: 'أَنَا الْكَرْمَةُ وَأَنْتُمُ الأَغْصَانُ. الَّذِي يَثْبُتُ فِيَّ وَأَنَا فِيهِ هذَا يَأْتِي بِثَمَرٍ كَثِيرٍ.' },
    ],
  },
  psalms: {
    23: [
      { verse: 1, text: 'اَلرَّبُّ رَاعِيَّ فَلاَ يُعْوِزُنِي شَيْءٌ.' },
      { verse: 2, text: 'فِي مَرَاعٍ خُضْرٍ يُرْبِضُنِي. إِلَى مِيَاهِ الرَّاحَةِ يُورِدُنِي.' },
    ],
  },
  philippians: {
    4: [
      { verse: 4, text: 'اِفْرَحُوا فِي الرَّبِّ كُلَّ حِينٍ، وَأَقُولُ أَيْضًا: افْرَحُوا.' },
      { verse: 13, text: 'أَسْتَطِيعُ كُلَّ شَيْءٍ فِي الْمَسِيحِ الَّذِي يُقَوِّينِي.' },
    ],
  },
};

function getStore() {
  const raw = localStorage.getItem(STORE_KEY);
  if (raw) return JSON.parse(raw);
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const initial = {
    groups: [
      { id: 'grp-youth', name: 'تلمذة الشباب', description: 'مجموعة شباب الكنيسة', invite_code: 'SHABAB-2026', allow_private_messages: 1 },
      { id: 'grp-servants', name: 'تلمذة الخدام', description: 'إعداد قيادات التلمذة', invite_code: 'KHODAM-2026', allow_private_messages: 1 },
    ],
    users: [
      { id: 'usr-bishara', name: 'بشارة فريد', username: 'bishara', role: 'super_admin', group_id: 'grp-youth', points: 150, streak_days: 7, recovery_code: 'REC-BISHARA-2026', consent_show_results: 1, joined_at: now },
      { id: 'usr-lead', name: 'مينا عادل', username: 'mina_lead', role: 'discipleship_lead', group_id: 'grp-youth', points: 120, streak_days: 5, recovery_code: 'REC-MINA-2026', consent_show_results: 1, joined_at: now },
      { id: 'usr-sup', name: 'مارينا سامي', username: 'marina_sup', role: 'group_supervisor', group_id: 'grp-youth', points: 95, streak_days: 4, recovery_code: 'REC-MARINA-2026', consent_show_results: 1, joined_at: now },
      { id: 'usr-member', name: 'كيرلس مجدي', username: 'kerolos', role: 'member', group_id: 'grp-youth', points: 45, streak_days: 3, recovery_code: 'REC-KEROLOS-2026', consent_show_results: 1, joined_at: now },
    ],
    plans: [
      {
        id: 'plan-john-2days',
        group_id: 'grp-youth',
        title: 'تحدي إنجيل يوحنا خلال يومين',
        description: 'اليوم الأول: يوحنا 1 إلى 11 — اليوم الثاني: يوحنا 12 إلى 21',
        total_days: 2,
        start_date: today,
        end_date: tomorrow,
        schedule_json: JSON.stringify([
          { day: 1, date: today, items: Array.from({ length: 11 }, (_, i) => ({ bookId: 'john', chapter: i + 1 })) },
          { day: 2, date: tomorrow, items: Array.from({ length: 10 }, (_, i) => ({ bookId: 'john', chapter: i + 12 })) },
        ]),
      },
    ],
    progress: [] as Array<{ user_id: string; plan_id: string; book_id: string; chapter: number }>,
    posts: [
      { id: 'post-1', group_id: 'grp-youth', user_id: 'usr-bishara', author_name: 'بشارة فريد', type: 'reflection', content: 'أهلاً بكم في منصة تلمذني! شاركونا كل يوم بالآية التي لمست قلوبكم.', verse_ref: 'يوحنا 1: 14', is_pinned: 1, created_at: now, comments: [], reactions: [] },
    ],
    takeaways: [] as any[],
    quizzes: [
      {
        id: 'quiz-john-1',
        group_id: 'grp-youth',
        title: 'اختبار إنجيل يوحنا — الإصحاحات الأولى',
        duration_minutes: 15,
        max_attempts: 3,
        questions: [
          { id: 'q1', type: 'mcq', prompt: 'في بدء إنجيل يوحنا، ماذا كان الكلمة؟', options_json: JSON.stringify(['عند الله وكان الكلمة الله', 'ملاكًا مرسلًا']), correct_answer: 'عند الله وكان الكلمة الله', points: 2 },
          { id: 'q2', type: 'true_false', prompt: 'أول معجزة صنعها الرب يسوع في إنجيل يوحنا كانت في عرس قانا الجليل.', options_json: JSON.stringify(['صح', 'خطأ']), correct_answer: 'صح', points: 1 },
        ],
        myAttempts: [] as any[],
      },
    ],
    memorize: [
      { id: 'mem-1', verse_ref: 'يوحنا 3: 16', verse_text: 'لأنه هكذا أحب الله العالم حتى بذل ابنه الوحيد لكي لا يهلك كل من يؤمن به بل تكون له الحياة الأبدية', period_type: 'daily' },
    ],
    qa: [
      { id: 'qa-1', author_name: 'كيرلس مجدي', topic: 'التفسير', title: 'لماذا بدأ يوحنا إنجيله بعبارة «في البدء كان الكلمة»؟', body: 'ما الحكمة من البدء بالأزلية؟', answers: [{ id: 'a1', author_name: 'مارينا سامي', body: 'ليؤكد ألوهية المسيح منذ الأزل.', references_text: 'يوحنا 1: 1-3', is_approved: 1 }] },
    ],
    messages: [
      { id: 'm1', sender_id: 'usr-sup', sender_name: 'مارينا سامي', content: 'سلام ونعمة يا شباب! مستعدين لتحدي إنجيل يوحنا؟', verse_ref: 'يوحنا 15: 5', is_pinned: 1, created_at: now },
    ],
    meetings: [
      { id: 'mt1', title: 'الاجتماع الأسبوعي لتلمذة الشباب', meeting_date: new Date(Date.now() + 3 * 86400000).toISOString(), location: 'قاعة مارمرقس بالكنيسة', topic: 'نور العالم (يوحنا 1 - 3)', required_reading: 'يوحنا 1 إلى 3', discussion_questions_json: JSON.stringify(['ماذا يعني أن الكلمة صار جسدًا؟']) },
    ],
    seasons: [
      { id: 's1', title: 'موسم الأناجيل', description: 'رحلة تلمذة عبر البشائر الأربع', start_date: today, end_date: tomorrow },
    ],
    journal: [] as any[],
    announcements: [
      { id: 'ann1', title: 'انطلاق منصة تلمذني', body: 'مرحبًا بكم في منصة تلمذني للتلمذة المسيحية — إعداد وتطوير: بشارة فريد' },
    ],
  };
  localStorage.setItem(STORE_KEY, JSON.stringify(initial));
  return initial;
}

function saveStore(s: any) {
  localStorage.setItem(STORE_KEY, JSON.stringify(s));
}

export async function handleStaticFallback(path: string, options: RequestInit = {}): Promise<any> {
  const s = getStore();
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body && typeof options.body === 'string' ? JSON.parse(options.body) : {};
  const token = localStorage.getItem('talmizni_token');
  const currentUser = s.users.find((u: any) => u.id === token) || s.users[0];

  if (path === '/auth/login' && method === 'POST') {
    const u = s.users.find((x: any) => x.username === String(body.username).trim().toLowerCase());
    if (!u || body.password !== 'talmizni123') throw new Error('اسم المستخدم أو كلمة المرور غير صحيحة');
    return { token: u.id, user: u };
  }
  if (path === '/auth/register' && method === 'POST') {
    const newUser = { id: `usr-${Date.now()}`, name: body.name, username: String(body.username).toLowerCase(), role: 'member', group_id: 'grp-youth', points: 0, streak_days: 0, recovery_code: 'REC-NEW-2026', consent_show_results: 1, joined_at: new Date().toISOString() };
    s.users.push(newUser);
    saveStore(s);
    return { token: newUser.id, user: newUser };
  }
  if (path === '/auth/me') {
    return { user: currentUser, group: s.groups[0], badges: [], devices: [] };
  }
  if (path === '/dashboard') {
    const activePlan = s.plans[0];
    const done = s.progress.filter((p: any) => p.user_id === currentUser.id && p.plan_id === activePlan.id);
    const schedule = JSON.parse(activePlan.schedule_json);
    const total = schedule.reduce((a: number, b: any) => a + b.items.length, 0);
    return {
      verseOfDay: { ref: 'يوحنا 8: 12', text: '«أَنَا هُوَ نُورُ الْعَالَمِ. مَنْ يَتْبَعْنِي فَلاَ يَمْشِي فِي الظُّلْمَةِ بَلْ يَكُونُ لَهُ نُورُ الْحَيَاةِ».' },
      activePlan,
      planProgressPercent: total ? Math.round((done.length / total) * 100) : 0,
      todayReading: schedule[0]?.items || [],
      availableQuiz: s.quizzes[0],
      latestPosts: s.posts.slice(0, 3),
      nextMeeting: s.meetings[0],
      notifications: [],
      announcements: s.announcements,
    };
  }
  if (path === '/bible/books') return { books: BOOKS };
  if (path.startsWith('/bible/chapter/')) {
    const [, , , bookId, ch] = path.split('/');
    const book = BOOKS.find((b) => b.id === bookId) || BOOKS[0];
    return { book, chapter: Number(ch), verses: CHAPTERS[bookId]?.[Number(ch)] || [], highlights: [] };
  }
  if (path.startsWith('/bible/search')) return { results: [] };
  if (path === '/plans' && method === 'GET') return { plans: s.plans, myProgress: s.progress, groupStats: { 'plan-john-2days': 25 } };
  if (path.includes('/progress') && method === 'POST') {
    s.progress.push({ user_id: currentUser.id, plan_id: path.split('/')[2], book_id: body.bookId, chapter: body.chapter });
    saveStore(s);
    return { ok: true };
  }
  if (path === '/takeaways' && method === 'GET') return { takeaways: s.takeaways };
  if (path === '/takeaways' && method === 'POST') {
    s.takeaways.unshift({ id: `tk-${Date.now()}`, author_name: currentUser.name, reference_text: body.referenceText, verse_text: body.verseText, reflection: body.reflection, application: body.application, is_public: body.isPublic ? 1 : 0 });
    saveStore(s);
    return { ok: true };
  }
  if (path === '/posts' && method === 'GET') return { posts: s.posts };
  if (path === '/posts' && method === 'POST') {
    s.posts.unshift({ id: `p-${Date.now()}`, user_id: currentUser.id, author_name: currentUser.name, type: body.type, content: body.content, verse_ref: body.verseRef, is_pinned: 0, created_at: new Date().toISOString(), comments: [], reactions: [] });
    saveStore(s);
    return { ok: true };
  }
  if (path === '/quizzes') return { quizzes: s.quizzes };
  if (path.includes('/submit') && method === 'POST') return { autoScore: 3, maxScore: 3 };
  if (path.includes('/results')) return { quiz: s.quizzes[0], attempts: [{ id: 'a1', member_name: currentUser.name, total_score: 3, max_score: 3 }] };
  if (path === '/memorize') return { challenges: s.memorize, progress: [] };
  if (path === '/qa' && method === 'GET') return { questions: s.qa };
  if (path === '/qa' && method === 'POST') {
    s.qa.unshift({ id: `qa-${Date.now()}`, author_name: body.isAnonymous ? 'عضو مجهول' : currentUser.name, topic: 'عام', title: body.title, body: body.body, answers: [] });
    saveStore(s);
    return { ok: true };
  }
  if (path === '/messages' && method === 'GET') return { messages: s.messages, members: s.users };
  if (path === '/messages' && method === 'POST') {
    s.messages.push({ id: `m-${Date.now()}`, sender_id: currentUser.id, sender_name: currentUser.name, content: body.content, verse_ref: body.verseRef, created_at: new Date().toISOString() });
    saveStore(s);
    return { ok: true };
  }
  if (path === '/meetings') return { meetings: s.meetings };
  if (path === '/library') return { items: [] };
  if (path === '/seasons') return { seasons: s.seasons };
  if (path === '/harvest') return { participants: s.users.length, chaptersCompleted: s.progress.length, reflectionsCount: s.posts.length, quizAveragePercent: 90 };
  if (path === '/journal' && method === 'GET') return { entries: s.journal };
  if (path === '/journal' && method === 'POST') {
    s.journal.unshift({ id: `j-${Date.now()}`, title: body.title, content: body.content, type: body.type });
    saveStore(s);
    return { ok: true };
  }
  if (path === '/admin/overview') return { groups: s.groups, users: s.users, auditLogs: [] };
  if (path === '/offline/bundle') return { books: BOOKS, chapters: CHAPTERS, plans: s.plans, byteSize: 32000 };
  return { ok: true };
}
