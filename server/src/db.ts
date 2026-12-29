import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

export const dbPath = path.join(dataDir, 'talmizni.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS groups (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      cover_url TEXT DEFAULT '',
      invite_code TEXT UNIQUE NOT NULL,
      supervisor_id TEXT,
      allow_private_messages INTEGER DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('super_admin', 'discipleship_lead', 'group_supervisor', 'member')),
      group_id TEXT REFERENCES groups(id) ON DELETE SET NULL,
      avatar_url TEXT DEFAULT '',
      bio TEXT DEFAULT '',
      is_minor INTEGER DEFAULT 0,
      points INTEGER DEFAULT 0,
      streak_days INTEGER DEFAULT 0,
      last_read_date TEXT DEFAULT '',
      last_bible_book TEXT DEFAULT 'john',
      last_bible_chapter INTEGER DEFAULT 1,
      simplified_mode INTEGER DEFAULT 0,
      font_scale REAL DEFAULT 1.0,
      recovery_code TEXT DEFAULT '',
      consent_show_results INTEGER DEFAULT 1,
      joined_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS devices (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      device_name TEXT NOT NULL,
      user_agent TEXT DEFAULT '',
      last_active_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      revoked INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS seasons (
      id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      cover_color TEXT DEFAULT '#0B192C',
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      badge_title TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reading_plans (
      id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
      season_id TEXT REFERENCES seasons(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      books_json TEXT NOT NULL,
      total_days INTEGER NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      schedule_json TEXT NOT NULL,
      quiz_id TEXT,
      quiz_open_at TEXT,
      quiz_close_at TEXT,
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reading_progress (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      plan_id TEXT NOT NULL REFERENCES reading_plans(id) ON DELETE CASCADE,
      book_id TEXT NOT NULL,
      chapter INTEGER NOT NULL,
      completed_at TEXT NOT NULL,
      client_mutation_id TEXT UNIQUE,
      UNIQUE(user_id, plan_id, book_id, chapter)
    );

    CREATE TABLE IF NOT EXISTS bible_highlights (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      book_id TEXT NOT NULL,
      chapter INTEGER NOT NULL,
      verse INTEGER NOT NULL,
      color TEXT DEFAULT 'gold',
      note TEXT DEFAULT '',
      is_favorite INTEGER DEFAULT 0,
      updated_at TEXT NOT NULL,
      client_mutation_id TEXT UNIQUE,
      UNIQUE(user_id, book_id, chapter, verse)
    );

    CREATE TABLE IF NOT EXISTS takeaway_verses (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
      plan_id TEXT REFERENCES reading_plans(id) ON DELETE SET NULL,
      book_id TEXT NOT NULL,
      chapter INTEGER NOT NULL,
      verse INTEGER NOT NULL,
      reference_text TEXT NOT NULL,
      verse_text TEXT NOT NULL,
      reason TEXT DEFAULT '',
      reflection TEXT DEFAULT '',
      application TEXT DEFAULT '',
      is_public INTEGER DEFAULT 1,
      created_at TEXT NOT NULL,
      client_mutation_id TEXT UNIQUE
    );

    CREATE TABLE IF NOT EXISTS posts (
      id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK(type IN ('verse', 'reflection', 'question', 'prayer')),
      title TEXT DEFAULT '',
      content TEXT NOT NULL,
      verse_ref TEXT DEFAULT '',
      is_pinned INTEGER DEFAULT 0,
      status TEXT DEFAULT 'active' CHECK(status IN ('active', 'pending', 'hidden')),
      reports_count INTEGER DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      client_mutation_id TEXT UNIQUE
    );

    CREATE TABLE IF NOT EXISTS post_comments (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      parent_id TEXT,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL,
      client_mutation_id TEXT UNIQUE
    );

    CREATE TABLE IF NOT EXISTS post_reactions (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reaction TEXT NOT NULL DEFAULT 'amen',
      created_at TEXT NOT NULL,
      UNIQUE(post_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS qa_questions (
      id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      is_anonymous INTEGER DEFAULT 0,
      book_id TEXT DEFAULT '',
      topic TEXT DEFAULT 'عام',
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL,
      client_mutation_id TEXT UNIQUE
    );

    CREATE TABLE IF NOT EXISTS qa_answers (
      id TEXT PRIMARY KEY,
      question_id TEXT NOT NULL REFERENCES qa_questions(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      references_text TEXT DEFAULT '',
      is_approved INTEGER DEFAULT 0,
      is_pinned INTEGER DEFAULT 0,
      created_at TEXT NOT NULL,
      client_mutation_id TEXT UNIQUE
    );

    CREATE TABLE IF NOT EXISTS quizzes (
      id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
      plan_id TEXT REFERENCES reading_plans(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      duration_minutes INTEGER DEFAULT 15,
      max_attempts INTEGER DEFAULT 2,
      shuffle_questions INTEGER DEFAULT 0,
      result_visibility TEXT DEFAULT 'group_consent' CHECK(result_visibility IN ('member_only', 'admin_only', 'group_consent', 'after_close')),
      open_at TEXT,
      close_at TEXT,
      show_leaderboard INTEGER DEFAULT 1,
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS quiz_questions (
      id TEXT PRIMARY KEY,
      quiz_id TEXT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      prompt TEXT NOT NULL,
      options_json TEXT DEFAULT '[]',
      correct_answer TEXT DEFAULT '',
      points INTEGER DEFAULT 1,
      order_index INTEGER DEFAULT 0,
      explanation TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS quiz_attempts (
      id TEXT PRIMARY KEY,
      quiz_id TEXT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      answers_json TEXT NOT NULL,
      auto_score REAL DEFAULT 0,
      manual_score REAL DEFAULT 0,
      total_score REAL DEFAULT 0,
      max_score REAL DEFAULT 0,
      status TEXT DEFAULT 'submitted' CHECK(status IN ('in_progress', 'submitted', 'graded')),
      attempt_number INTEGER DEFAULT 1,
      started_at TEXT NOT NULL,
      submitted_at TEXT,
      client_mutation_id TEXT UNIQUE
    );

    CREATE TABLE IF NOT EXISTS memorize_challenges (
      id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
      verse_ref TEXT NOT NULL,
      verse_text TEXT NOT NULL,
      period_type TEXT DEFAULT 'daily' CHECK(period_type IN ('daily', 'weekly')),
      active_date TEXT NOT NULL,
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS memorize_progress (
      id TEXT PRIMARY KEY,
      challenge_id TEXT NOT NULL REFERENCES memorize_challenges(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      level INTEGER DEFAULT 1,
      completed INTEGER DEFAULT 0,
      score INTEGER DEFAULT 0,
      updated_at TEXT NOT NULL,
      UNIQUE(challenge_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS journal_entries (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK(type IN ('reflection', 'note', 'question', 'verse', 'application')),
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      verse_ref TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      client_mutation_id TEXT UNIQUE
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
      sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      recipient_id TEXT REFERENCES users(id) ON DELETE CASCADE,
      reply_to_id TEXT,
      content TEXT NOT NULL,
      verse_ref TEXT DEFAULT '',
      mentions_json TEXT DEFAULT '[]',
      is_pinned INTEGER DEFAULT 0,
      reports_count INTEGER DEFAULT 0,
      created_at TEXT NOT NULL,
      client_mutation_id TEXT UNIQUE
    );

    CREATE TABLE IF NOT EXISTS blocked_users (
      id TEXT PRIMARY KEY,
      blocker_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      blocked_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      UNIQUE(blocker_id, blocked_id)
    );

    CREATE TABLE IF NOT EXISTS meetings (
      id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      meeting_date TEXT NOT NULL,
      location TEXT DEFAULT '',
      topic TEXT DEFAULT '',
      required_reading TEXT DEFAULT '',
      discussion_questions_json TEXT DEFAULT '[]',
      previous_summary TEXT DEFAULT '',
      attachment_url TEXT DEFAULT '',
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS meeting_rsvps (
      id TEXT PRIMARY KEY,
      meeting_id TEXT NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL CHECK(status IN ('attending', 'maybe', 'not_attending')),
      updated_at TEXT NOT NULL,
      UNIQUE(meeting_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS library_items (
      id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('pdf', 'book', 'audio', 'sermon', 'notes', 'image')),
      description TEXT DEFAULT '',
      file_url TEXT NOT NULL,
      file_size INTEGER DEFAULT 0,
      uploaded_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS announcements (
      id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS badges (
      code TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      icon TEXT NOT NULL,
      points_required INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS user_badges (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      badge_code TEXT NOT NULL REFERENCES badges(code) ON DELETE CASCADE,
      earned_at TEXT NOT NULL,
      UNIQUE(user_id, badge_code)
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      group_id TEXT,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      is_read INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      action TEXT NOT NULL,
      target_type TEXT DEFAULT '',
      target_id TEXT DEFAULT '',
      details TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );
  `);
}

export function seedInitialData() {
  const userCount = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
  if (userCount > 0) return;

  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

  // Groups
  const g1 = 'grp-youth';
  const g2 = 'grp-servants';
  const g3 = 'grp-beginners';
  const g4 = 'grp-bible';

  const insertGroup = db.prepare(
    'INSERT INTO groups (id, name, description, cover_url, invite_code, allow_private_messages, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  insertGroup.run(g1, 'تلمذة الشباب', 'مجموعة شباب الكنيسة للنمو في كلمة الله والشركة الحية', '', 'SHABAB-2026', 1, now);
  insertGroup.run(g2, 'تلمذة الخدام', 'تعمق كتابي وإعداد قيادات التلمذة والخدمة', '', 'KHODAM-2026', 1, now);
  insertGroup.run(g3, 'تلمذة المبتدئين', 'خطوات التأسيس الأولى في الإيمان وقراءة الكتاب المقدس', '', 'NEW-2026', 1, now);
  insertGroup.run(g4, 'تلمذة دراسة الكتاب المقدس', 'دراسة تفسيرية متأنية لأسفار العهدين القديم والجديد', '', 'BIBLE-2026', 1, now);

  // Users
  const passHash = bcrypt.hashSync('talmizni123', 10);
  const insertUser = db.prepare(`
    INSERT INTO users (id, name, username, password_hash, role, group_id, bio, points, streak_days, last_read_date, recovery_code, joined_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertUser.run('usr-bishara', 'بشارة فريد', 'bishara', passHash, 'super_admin', g1, 'مؤسس ومطور منصة تلمذني للتلمذة المسيحية', 150, 7, today, 'REC-BISHARA-2026', now);
  insertUser.run('usr-lead', 'مينا عادل', 'mina_lead', passHash, 'discipleship_lead', g1, 'مسؤول التلمذة العام بالكنيسة', 120, 5, today, 'REC-MINA-2026', now);
  insertUser.run('usr-sup', 'مارينا سامي', 'marina_sup', passHash, 'group_supervisor', g1, 'مشرفة مجموعة تلمذة الشباب', 95, 4, today, 'REC-MARINA-2026', now);
  insertUser.run('usr-member', 'كيرلس مجدي', 'kerolos', passHash, 'member', g1, 'عضو في مجموعة تلمذة الشباب', 45, 3, today, 'REC-KEROLOS-2026', now);

  db.prepare('UPDATE groups SET supervisor_id = ? WHERE id = ?').run('usr-sup', g1);

  // Badges
  const insertBadge = db.prepare('INSERT INTO badges (code, title, description, icon, points_required) VALUES (?, ?, ?, ?, ?)');
  insertBadge.run('journey_start', 'بداية الرحلة', 'أكملت أول قراءة لك في المنصة', 'sparkles', 10);
  insertBadge.run('faithful_reader', 'قارئ مواظب', 'حافظت على سلسلة قراءة منتظمة', 'book-open', 30);
  insertBadge.run('first_gospel', 'إتمام أول إنجيل', 'أتممت قراءة سفر كامل من الأناجيل', 'award', 50);
  insertBadge.run('verse_keeper', 'حافظ الآيات', 'أتممت تحدي حفظ الآيات بنجاح', 'heart', 40);
  insertBadge.run('seven_days', 'سبعة أيام قراءة', 'قرأت لمدة 7 أيام متواصلة', 'flame', 70);
  insertBadge.run('thirty_days', 'ثلاثون يومًا من المواظبة', 'مواظبة شهر كامل في كلمة الله', 'crown', 200);
  insertBadge.run('active_sharer', 'مشارك مميز', 'شاركت تأملاتك وآياتك مع المجموعة', 'message-circle', 35);
  insertBadge.run('season_complete', 'إتمام موسم التلمذة', 'أكملت موسم تلمذة بالكامل', 'trophy', 150);

  db.prepare('INSERT INTO user_badges (id, user_id, badge_code, earned_at) VALUES (?, ?, ?, ?)').run(uuidv4(), 'usr-bishara', 'journey_start', now);
  db.prepare('INSERT INTO user_badges (id, user_id, badge_code, earned_at) VALUES (?, ?, ?, ?)').run(uuidv4(), 'usr-bishara', 'seven_days', now);

  // Season
  const seasonId = 'season-gospels';
  db.prepare(`
    INSERT INTO seasons (id, group_id, title, description, cover_color, start_date, end_date, badge_title, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(seasonId, g1, 'موسم الأناجيل', 'رحلة تلمذة عبر البشائر الأربع للتعرف على شخص المسيح وتعاليمه', '#0B192C', today, nextWeek, 'سفير الإنجيل', now);

  // Reading Plan: تحدي إنجيل يوحنا خلال يومين
  const planId = 'plan-john-2days';
  const johnSchedule = [
    { day: 1, date: today, items: Array.from({ length: 11 }, (_, i) => ({ bookId: 'john', chapter: i + 1 })) },
    { day: 2, date: tomorrow, items: Array.from({ length: 10 }, (_, i) => ({ bookId: 'john', chapter: i + 12 })) },
  ];
  const quizId = 'quiz-john-1';

  db.prepare(`
    INSERT INTO reading_plans (id, group_id, season_id, title, description, books_json, total_days, start_date, end_date, schedule_json, quiz_id, quiz_open_at, quiz_close_at, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    planId,
    g1,
    seasonId,
    'تحدي إنجيل يوحنا خلال يومين',
    'قراءة متكاملة لإنجيل يوحنا: اليوم الأول من الإصحاح 1 إلى 11، واليوم الثاني من 12 إلى 21',
    JSON.stringify(['john']),
    2,
    today,
    tomorrow,
    JSON.stringify(johnSchedule),
    quizId,
    now,
    new Date(Date.now() + 14 * 86400000).toISOString(),
    'usr-lead',
    now
  );

  // Quiz
  db.prepare(`
    INSERT INTO quizzes (id, group_id, plan_id, title, description, duration_minutes, max_attempts, shuffle_questions, result_visibility, open_at, close_at, show_leaderboard, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    quizId,
    g1,
    planId,
    'اختبار إنجيل يوحنا — الإصحاحات الأولى',
    'اختبار تفاعلي يقيس الفهم والتأمل في إنجيل يوحنا',
    15,
    3,
    0,
    'group_consent',
    now,
    new Date(Date.now() + 14 * 86400000).toISOString(),
    1,
    'usr-lead',
    now
  );

  const insertQ = db.prepare(`
    INSERT INTO quiz_questions (id, quiz_id, type, prompt, options_json, correct_answer, points, order_index, explanation)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertQ.run(uuidv4(), quizId, 'mcq', 'في بدء إنجيل يوحنا، ماذا كان الكلمة؟', JSON.stringify(['عند الله وكان الكلمة الله', 'ملاكًا مرسلًا', 'نبيًا من أنبياء العهد القديم', 'شريعة مكتوبة']), 'عند الله وكان الكلمة الله', 2, 1, 'يوحنا 1: 1 — في البدء كان الكلمة والكلمة كان عند الله وكان الكلمة الله.');
  insertQ.run(uuidv4(), quizId, 'true_false', 'أول معجزة صنعها الرب يسوع في إنجيل يوحنا كانت في عرس قانا الجليل.', JSON.stringify(['صح', 'خطأ']), 'صح', 1, 2, 'يوحنا 2: 11 — هذه بداية الآيات فعلها يسوع في قانا الجليل.');
  insertQ.run(uuidv4(), quizId, 'complete_verse', 'أكمل الآية: «لأَنَّهُ هكَذَا أَحَبَّ اللهُ الْعَالَمَ حَتَّى بَذَلَ ابْنَهُ _____» (يوحنا 3: 16)', JSON.stringify([]), 'الوحيد', 2, 3, 'يوحنا 3: 16 — حتى بذل ابنه الوحيد لكي لا يهلك كل من يؤمن به.');
  insertQ.run(uuidv4(), quizId, 'who_said', 'من القائل: «هُوَذَا حَمَلُ اللهِ الَّذِي يَرْفَعُ خَطِيَّةَ الْعَالَمِ»؟', JSON.stringify(['يوحنا المعمدان', 'بطرس الرسول', 'أندراوس', 'فيلبس']), 'يوحنا المعمدان', 2, 4, 'يوحنا 1: 29 — شهادة يوحنا المعمدان عن الرب يسوع.');
  insertQ.run(uuidv4(), quizId, 'essay', 'ما أكثر درس عملي لمسك في حديث الرب يسوع مع المرأة السامرية (يوحنا 4)؟', JSON.stringify([]), '', 3, 5, 'سؤال تأملي يُصحح يدويًا بواسطة المشرف.');

  // Memorize Challenge
  db.prepare(`
    INSERT INTO memorize_challenges (id, group_id, verse_ref, verse_text, period_type, active_date, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(uuidv4(), g1, 'يوحنا 3: 16', 'لأنه هكذا أحب الله العالم حتى بذل ابنه الوحيد لكي لا يهلك كل من يؤمن به بل تكون له الحياة الأبدية', 'daily', today, 'usr-sup', now);

  // Posts
  db.prepare(`
    INSERT INTO posts (id, group_id, user_id, type, title, content, verse_ref, is_pinned, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'post-welcome',
    g1,
    'usr-bishara',
    'reflection',
    'أهلاً بكم في منصة تلمذني!',
    'نبدأ معًا رحلة التلمذة في إنجيل يوحنا. شاركونا كل يوم بالآية التي لمست قلوبكم والتطبيق العملي لحياتكم.',
    'يوحنا 1: 14',
    1,
    'active',
    now,
    now
  );

  // Meeting
  db.prepare(`
    INSERT INTO meetings (id, group_id, title, meeting_date, location, topic, required_reading, discussion_questions_json, previous_summary, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    uuidv4(),
    g1,
    'الاجتماع الأسبوعي لتلمذة الشباب',
    new Date(Date.now() + 3 * 86400000).toISOString(),
    'قاعة مارمرقس — الدور الثاني بالكنيسة',
    'نور العالم والولادة الجديدة (يوحنا 1 - 3)',
    'إنجيل يوحنا الإصحاحات 1 إلى 3',
    JSON.stringify(['ماذا يعني أن الكلمة صار جسدًا وحل بيننا؟', 'كيف نختبر الولادة من الماء والروح في حياتنا اليومية؟']),
    'في الاجتماع السابق تعرفنا على أهداف موسم الأناجيل ووزعنا خطة القراءة.',
    'usr-sup',
    now
  );

  // Announcement
  db.prepare(`
    INSERT INTO announcements (id, group_id, title, body, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(uuidv4(), g1, 'انطلاق تحدي إنجيل يوحنا', 'يسعدنا انطلاق خطة قراءة إنجيل يوحنا خلال يومين. لا تنسوا تحميل المحتوى للاستخدام بدون إنترنت!', 'usr-lead', now);

  // Q&A
  const qId = uuidv4();
  db.prepare(`
    INSERT INTO qa_questions (id, group_id, user_id, is_anonymous, book_id, topic, title, body, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(qId, g1, 'usr-member', 0, 'john', 'التفسير', 'لماذا بدأ يوحنا إنجيله بعبارة «في البدء كان الكلمة»؟', 'نلاحظ أن متى ولوقا بدأا بالميلاد، بينما يوحنا بدأ بالأزلية. ما الحكمة من ذلك؟', now);
  db.prepare(`
    INSERT INTO qa_answers (id, question_id, user_id, body, references_text, is_approved, is_pinned, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(uuidv4(), qId, 'usr-sup', 'كتب يوحنا إنجيله ليؤكد ألوهية المسيح منذ الأزل وأنه الخالق الذي تجسد ليمنحنا الحياة الأبدية.', 'يوحنا 1: 1-3، يوحنا 20: 31', 1, 1, now);

  // Initial Chat Message
  db.prepare(`
    INSERT INTO messages (id, group_id, sender_id, content, verse_ref, is_pinned, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(uuidv4(), g1, 'usr-sup', 'سلام ونعمة يا شباب! مستعدين لتحدي قراءة إنجيل يوحنا؟ ربنا يبارك وقتكم في الكلمة.', 'يوحنا 15: 5', 1, now);
}
