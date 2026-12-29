import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { v4 as uuidv4 } from 'uuid';
import { db } from './db.js';
import {
  AuthRequest,
  authMiddleware,
  requireRole,
  signToken,
  isAdminRole,
  logAudit,
  awardPointsAndBadges,
  UserRole,
} from './auth.js';
import { BIBLE_BOOKS, BIBLE_CHAPTERS, DAILY_VERSES } from './bibleData.js';
import { broadcastToGroup, sendToUser } from './ws.js';

const uploadsDir = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => cb(null, `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_')}`),
});
const upload = multer({ storage, limits: { fileSize: 25 * 1024 * 1024 } });

export const router = Router();

// Health
router.get('/health', (_req, res) => {
  res.json({ status: 'ok', platform: 'تلمذني | TALMIZNI', creator: 'بشارة فريد' });
});

// ==================== AUTH & ACCOUNT ====================
router.post('/auth/register', (req, res) => {
  const { name, username, password, inviteCode, isMinor, deviceName } = req.body;
  if (!name || !username || !password || !inviteCode) {
    res.status(400).json({ error: 'يرجى تعبئة جميع الحقول المطلوبة وكود الدعوة' });
    return;
  }
  const cleanUser = String(username).trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(cleanUser);
  if (existing) {
    res.status(409).json({ error: 'اسم المستخدم مسجل بالفعل، اختر اسمًا آخر' });
    return;
  }
  const group = db.prepare('SELECT id, name FROM groups WHERE invite_code = ?').get(String(inviteCode).trim()) as
    | { id: string; name: string }
    | undefined;
  if (!group) {
    res.status(404).json({ error: 'كود الدعوة غير صحيح، تأكد منه من مسؤول المجموعة' });
    return;
  }

  const userId = uuidv4();
  const deviceId = uuidv4();
  const now = new Date().toISOString();
  const recoveryCode = `REC-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
  const hash = bcrypt.hashSync(password, 10);

  db.prepare(`
    INSERT INTO users (id, name, username, password_hash, role, group_id, is_minor, recovery_code, joined_at)
    VALUES (?, ?, ?, ?, 'member', ?, ?, ?, ?)
  `).run(userId, String(name).trim(), cleanUser, hash, group.id, isMinor ? 1 : 0, recoveryCode, now);

  db.prepare(`
    INSERT INTO devices (id, user_id, device_name, user_agent, last_active_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(deviceId, userId, deviceName || 'متصفح الويب', req.headers['user-agent'] || '', now, now);

  logAudit(userId, 'register', 'user', userId, `Joined group ${group.name}`);

  const token = signToken({
    id: userId,
    name: String(name).trim(),
    username: cleanUser,
    role: 'member',
    group_id: group.id,
    device_id: deviceId,
  });

  const user = db.prepare('SELECT id, name, username, role, group_id, avatar_url, bio, is_minor, points, streak_days, last_bible_book, last_bible_chapter, simplified_mode, font_scale, recovery_code, consent_show_results, joined_at FROM users WHERE id = ?').get(userId);
  res.status(201).json({ token, user, groupName: group.name });
});

router.post('/auth/login', (req, res) => {
  const { username, password, deviceName } = req.body;
  if (!username || !password) {
    res.status(400).json({ error: 'يرجى إدخال اسم المستخدم وكلمة المرور' });
    return;
  }
  const cleanUser = String(username).trim().toLowerCase();
  const row = db.prepare('SELECT * FROM users WHERE username = ?').get(cleanUser) as Record<string, unknown> | undefined;
  if (!row || !bcrypt.compareSync(password, String(row.password_hash))) {
    res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
    return;
  }

  const deviceId = uuidv4();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO devices (id, user_id, device_name, user_agent, last_active_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(deviceId, String(row.id), deviceName || 'جهاز مسجل', req.headers['user-agent'] || '', now, now);

  const token = signToken({
    id: String(row.id),
    name: String(row.name),
    username: String(row.username),
    role: row.role as UserRole,
    group_id: row.group_id ? String(row.group_id) : null,
    device_id: deviceId,
  });

  const { password_hash: _ph, ...safeUser } = row;
  res.json({ token, user: safeUser });
});

router.post('/auth/recover', (req, res) => {
  const { username, recoveryCode, newPassword } = req.body;
  if (!username || !recoveryCode || !newPassword) {
    res.status(400).json({ error: 'يرجى إدخال اسم المستخدم وكود الاستعادة وكلمة المرور الجديدة' });
    return;
  }
  const user = db
    .prepare('SELECT id FROM users WHERE username = ? AND recovery_code = ?')
    .get(String(username).trim().toLowerCase(), String(recoveryCode).trim()) as { id: string } | undefined;
  if (!user) {
    res.status(400).json({ error: 'بيانات الاستعادة غير مطابقة' });
    return;
  }
  const hash = bcrypt.hashSync(newPassword, 10);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, user.id);
  logAudit(user.id, 'password_recovered', 'user', user.id, 'Recovered via recovery code');
  res.json({ message: 'تم تحديث كلمة المرور بنجاح، يمكنك تسجيل الدخول الآن' });
});

router.get('/auth/me', authMiddleware, (req: AuthRequest, res: Response) => {
  const user = db
    .prepare('SELECT id, name, username, role, group_id, avatar_url, bio, is_minor, points, streak_days, last_read_date, last_bible_book, last_bible_chapter, simplified_mode, font_scale, recovery_code, consent_show_results, joined_at FROM users WHERE id = ?')
    .get(req.user!.id);
  const group = req.user!.group_id
    ? db.prepare('SELECT * FROM groups WHERE id = ?').get(req.user!.group_id)
    : null;
  const badges = db
    .prepare('SELECT b.*, ub.earned_at FROM user_badges ub JOIN badges b ON ub.badge_code = b.code WHERE ub.user_id = ?')
    .all(req.user!.id);
  const devices = db
    .prepare('SELECT id, device_name, user_agent, last_active_at, created_at, revoked FROM devices WHERE user_id = ? AND revoked = 0 ORDER BY last_active_at DESC')
    .all(req.user!.id);
  res.json({ user, group, badges, devices, currentDeviceId: req.user!.device_id });
});

router.patch('/auth/me', authMiddleware, (req: AuthRequest, res: Response) => {
  const { name, bio, avatar_url, simplified_mode, font_scale, consent_show_results, last_bible_book, last_bible_chapter } = req.body;
  const current = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id) as Record<string, string | number | null>;
  db.prepare(`
    UPDATE users SET
      name = ?, bio = ?, avatar_url = ?, simplified_mode = ?, font_scale = ?,
      consent_show_results = ?, last_bible_book = ?, last_bible_chapter = ?
    WHERE id = ?
  `).run(
    name ?? current.name,
    bio ?? current.bio,
    avatar_url ?? current.avatar_url,
    simplified_mode !== undefined ? (simplified_mode ? 1 : 0) : current.simplified_mode,
    font_scale ?? current.font_scale,
    consent_show_results !== undefined ? (consent_show_results ? 1 : 0) : current.consent_show_results,
    last_bible_book ?? current.last_bible_book,
    last_bible_chapter ?? current.last_bible_chapter,
    req.user!.id
  );
  const updated = db
    .prepare('SELECT id, name, username, role, group_id, avatar_url, bio, is_minor, points, streak_days, last_read_date, last_bible_book, last_bible_chapter, simplified_mode, font_scale, recovery_code, consent_show_results, joined_at FROM users WHERE id = ?')
    .get(req.user!.id);
  res.json({ user: updated });
});

router.post('/auth/devices/:deviceId/revoke', authMiddleware, (req: AuthRequest, res: Response) => {
  db.prepare('UPDATE devices SET revoked = 1 WHERE id = ? AND user_id = ?').run(String(req.params.deviceId), req.user!.id);
  res.json({ message: 'تم تسجيل الخروج من الجهاز بنجاح' });
});

router.get('/auth/export', authMiddleware, (req: AuthRequest, res: Response) => {
  const uid = req.user!.id;
  const profile = db.prepare('SELECT id, name, username, role, group_id, bio, points, streak_days, joined_at FROM users WHERE id = ?').get(uid);
  const journal = db.prepare('SELECT * FROM journal_entries WHERE user_id = ?').all(uid);
  const takeaways = db.prepare('SELECT * FROM takeaway_verses WHERE user_id = ?').all(uid);
  const highlights = db.prepare('SELECT * FROM bible_highlights WHERE user_id = ?').all(uid);
  const progress = db.prepare('SELECT * FROM reading_progress WHERE user_id = ?').all(uid);
  const quizAttempts = db.prepare('SELECT * FROM quiz_attempts WHERE user_id = ?').all(uid);
  res.json({ exportedAt: new Date().toISOString(), profile, journal, takeaways, highlights, progress, quizAttempts });
});

router.delete('/auth/me', authMiddleware, (req: AuthRequest, res: Response) => {
  const uid = req.user!.id;
  logAudit(uid, 'delete_account', 'user', uid, 'Self-deleted account');
  db.prepare('DELETE FROM users WHERE id = ?').run(uid);
  res.json({ message: 'تم حذف الحساب وجميع بياناته بنجاح' });
});

// ==================== HOME DASHBOARD ====================
router.get('/dashboard', authMiddleware, (req: AuthRequest, res: Response) => {
  const uid = req.user!.id;
  const gid = req.user!.group_id;
  const dayIdx = new Date().getDate() % DAILY_VERSES.length;
  const verseOfDay = DAILY_VERSES[dayIdx];

  const plans = gid
    ? (db.prepare('SELECT * FROM reading_plans WHERE group_id = ? ORDER BY created_at DESC').all(gid) as Array<Record<string, unknown>>)
    : [];
  const activePlan = plans[0] || null;

  let planProgressPercent = 0;
  let completedChapters: string[] = [];
  let todayReading: Array<{ bookId: string; chapter: number }> = [];

  if (activePlan) {
    const schedule = JSON.parse(String(activePlan.schedule_json)) as Array<{ day: number; date: string; items: Array<{ bookId: string; chapter: number }> }>;
    const totalChapters = schedule.reduce((acc, d) => acc + d.items.length, 0);
    const doneRows = db
      .prepare('SELECT book_id, chapter FROM reading_progress WHERE user_id = ? AND plan_id = ?')
      .all(uid, String(activePlan.id)) as Array<{ book_id: string; chapter: number }>;
    completedChapters = doneRows.map((r) => `${r.book_id}:${r.chapter}`);
    planProgressPercent = totalChapters > 0 ? Math.round((doneRows.length / totalChapters) * 100) : 0;

    const todayStr = new Date().toISOString().slice(0, 10);
    const todaySlot = schedule.find((s) => s.date === todayStr) || schedule[0];
    todayReading = todaySlot ? todaySlot.items : [];
  }

  const availableQuiz = gid
    ? db.prepare('SELECT id, title, duration_minutes, open_at, close_at FROM quizzes WHERE group_id = ? ORDER BY created_at DESC LIMIT 1').get(gid)
    : null;

  const latestPosts = gid
    ? db
        .prepare(`
          SELECT p.*, u.name as author_name, u.avatar_url as author_avatar
          FROM posts p JOIN users u ON p.user_id = u.id
          WHERE p.group_id = ? AND p.status = 'active'
          ORDER BY p.is_pinned DESC, p.created_at DESC LIMIT 3
        `)
        .all(gid)
    : [];

  const nextMeeting = gid
    ? db.prepare('SELECT * FROM meetings WHERE group_id = ? ORDER BY meeting_date ASC LIMIT 1').get(gid)
    : null;

  const notifications = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 10')
    .all(uid);

  const announcements = gid
    ? db.prepare('SELECT a.*, u.name as author_name FROM announcements a LEFT JOIN users u ON a.created_by = u.id WHERE a.group_id = ? ORDER BY a.created_at DESC LIMIT 3').all(gid)
    : [];

  res.json({
    verseOfDay,
    activePlan,
    planProgressPercent,
    completedChapters,
    todayReading,
    availableQuiz,
    latestPosts,
    nextMeeting,
    notifications,
    announcements,
  });
});

router.post('/notifications/read-all', authMiddleware, (req: AuthRequest, res: Response) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
  res.json({ ok: true });
});

// ==================== BIBLE LIBRARY ====================
router.get('/bible/books', authMiddleware, (_req, res) => {
  res.json({ books: BIBLE_BOOKS });
});

router.get('/bible/chapter/:bookId/:chapter', authMiddleware, (req: AuthRequest, res: Response) => {
  const bookId = String(req.params.bookId); const chapter = String(req.params.chapter);
  const chNum = Number(chapter);
  const book = BIBLE_BOOKS.find((b) => b.id === bookId);
  if (!book || chNum < 1 || chNum > book.chapters) {
    res.status(404).json({ error: 'السفر أو الإصحاح غير موجود' });
    return;
  }
  const verses = BIBLE_CHAPTERS[bookId]?.[chNum] || [];
  const highlights = db
    .prepare('SELECT * FROM bible_highlights WHERE user_id = ? AND book_id = ? AND chapter = ?')
    .all(req.user!.id, bookId, chNum);

  res.json({ book, chapter: chNum, verses, highlights });
});

router.get('/bible/search', authMiddleware, (req: AuthRequest, res: Response) => {
  const q = String(req.query.q || '').trim();
  if (!q) {
    res.json({ results: [] });
    return;
  }
  const results: Array<{ bookId: string; bookName: string; chapter: number; verse: number; text: string }> = [];
  for (const [bookId, chapters] of Object.entries(BIBLE_CHAPTERS)) {
    const book = BIBLE_BOOKS.find((b) => b.id === bookId);
    for (const [chStr, verses] of Object.entries(chapters)) {
      for (const v of verses) {
        if (v.text.includes(q) || book?.name.includes(q)) {
          results.push({
            bookId,
            bookName: book?.name || bookId,
            chapter: Number(chStr),
            verse: v.verse,
            text: v.text,
          });
        }
      }
    }
  }
  res.json({ results: results.slice(0, 50) });
});

router.post('/bible/highlights', authMiddleware, (req: AuthRequest, res: Response) => {
  const { bookId, chapter, verse, color, note, isFavorite, clientMutationId } = req.body;
  if (clientMutationId) {
    const dup = db.prepare('SELECT id FROM bible_highlights WHERE client_mutation_id = ?').get(clientMutationId);
    if (dup) {
      res.json({ ok: true, deduplicated: true });
      return;
    }
  }
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO bible_highlights (id, user_id, book_id, chapter, verse, color, note, is_favorite, updated_at, client_mutation_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, book_id, chapter, verse) DO UPDATE SET
      color = excluded.color,
      note = excluded.note,
      is_favorite = excluded.is_favorite,
      updated_at = excluded.updated_at
  `).run(uuidv4(), req.user!.id, bookId, Number(chapter), Number(verse), color || 'gold', note || '', isFavorite ? 1 : 0, now, clientMutationId || null);

  res.json({ ok: true });
});

router.get('/bible/highlights', authMiddleware, (req: AuthRequest, res: Response) => {
  const rows = db.prepare('SELECT * FROM bible_highlights WHERE user_id = ? ORDER BY updated_at DESC').all(req.user!.id);
  res.json({ highlights: rows });
});

// ==================== READING PLANS & PROGRESS ====================
router.get('/plans', authMiddleware, (req: AuthRequest, res: Response) => {
  const gid = req.user!.group_id;
  if (!gid) {
    res.json({ plans: [], myProgress: [], groupStats: {} });
    return;
  }
  const plans = db.prepare('SELECT * FROM reading_plans WHERE group_id = ? ORDER BY created_at DESC').all(gid);
  const myProgress = db.prepare('SELECT * FROM reading_progress WHERE user_id = ?').all(req.user!.id);
  const groupMembersCount = (db.prepare('SELECT COUNT(*) as c FROM users WHERE group_id = ?').get(gid) as { c: number }).c;

  const groupStats: Record<string, number> = {};
  for (const p of plans as Array<{ id: string; schedule_json: string }>) {
    const schedule = JSON.parse(p.schedule_json) as Array<{ items: unknown[] }>;
    const totalPerUser = schedule.reduce((a, b) => a + b.items.length, 0);
    const totalDone = (db.prepare('SELECT COUNT(*) as c FROM reading_progress WHERE plan_id = ?').get(p.id) as { c: number }).c;
    const denom = totalPerUser * Math.max(1, groupMembersCount);
    groupStats[p.id] = denom > 0 ? Math.min(100, Math.round((totalDone / denom) * 100)) : 0;
  }

  res.json({ plans, myProgress, groupStats });
});

router.post('/plans', authMiddleware, requireRole('super_admin', 'discipleship_lead', 'group_supervisor'), (req: AuthRequest, res: Response) => {
  const { title, description, bookIds, totalDays, startDate, endDate, groupId, customSchedule, seasonId } = req.body;
  const targetGroup = groupId || req.user!.group_id;
  if (!title || !bookIds?.length || !totalDays || !startDate || !targetGroup) {
    res.status(400).json({ error: 'يرجى إكمال بيانات الخطة المطلوبة' });
    return;
  }

  let schedule = customSchedule;
  if (!schedule) {
    const allChapters: Array<{ bookId: string; chapter: number }> = [];
    for (const bid of bookIds as string[]) {
      const meta = BIBLE_BOOKS.find((b) => b.id === bid);
      if (meta) {
        for (let c = 1; c <= meta.chapters; c++) {
          allChapters.push({ bookId: bid, chapter: c });
        }
      }
    }
    const days = Math.max(1, Number(totalDays));
    const perDay = Math.ceil(allChapters.length / days);
    schedule = [];
    const startMs = new Date(startDate).getTime();
    for (let d = 0; d < days; d++) {
      const slice = allChapters.slice(d * perDay, (d + 1) * perDay);
      if (slice.length > 0) {
        schedule.push({
          day: d + 1,
          date: new Date(startMs + d * 86400000).toISOString().slice(0, 10),
          items: slice,
        });
      }
    }
  }

  const planId = uuidv4();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO reading_plans (id, group_id, season_id, title, description, books_json, total_days, start_date, end_date, schedule_json, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    planId,
    targetGroup,
    seasonId || null,
    title,
    description || '',
    JSON.stringify(bookIds),
    Number(totalDays),
    startDate,
    endDate || startDate,
    JSON.stringify(schedule),
    req.user!.id,
    now
  );

  // Notify group members
  const members = db.prepare('SELECT id FROM users WHERE group_id = ?').all(targetGroup) as Array<{ id: string }>;
  for (const m of members) {
    db.prepare('INSERT INTO notifications (id, user_id, group_id, type, title, body, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      uuidv4(),
      m.id,
      targetGroup,
      'plan',
      'خطة قراءة جديدة',
      `تم نشر خطة «${title}»`,
      now
    );
  }
  broadcastToGroup(targetGroup, { type: 'plan_created', payload: { planId, title } });
  logAudit(req.user!.id, 'create_plan', 'reading_plan', planId, title);

  res.status(201).json({ id: planId, schedule });
});

router.post('/plans/:planId/progress', authMiddleware, (req: AuthRequest, res: Response) => {
  const planId = String(req.params.planId);
  const { bookId, chapter, completed, clientMutationId } = req.body;
  if (clientMutationId) {
    const dup = db.prepare('SELECT id FROM reading_progress WHERE client_mutation_id = ?').get(clientMutationId);
    if (dup) {
      res.json({ ok: true, deduplicated: true });
      return;
    }
  }
  const uid = req.user!.id;
  const now = new Date().toISOString();
  const today = now.slice(0, 10);

  if (completed === false) {
    db.prepare('DELETE FROM reading_progress WHERE user_id = ? AND plan_id = ? AND book_id = ? AND chapter = ?').run(
      uid,
      planId,
      bookId,
      Number(chapter)
    );
    res.json({ ok: true, completed: false });
    return;
  }

  db.prepare(`
    INSERT OR IGNORE INTO reading_progress (id, user_id, plan_id, book_id, chapter, completed_at, client_mutation_id)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(uuidv4(), uid, planId, bookId, Number(chapter), now, clientMutationId || null);

  const user = db.prepare('SELECT last_read_date, streak_days FROM users WHERE id = ?').get(uid) as {
    last_read_date: string;
    streak_days: number;
  };
  let newStreak = user.streak_days || 0;
  if (user.last_read_date !== today) {
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    newStreak = user.last_read_date === yesterday ? newStreak + 1 : 1;
    db.prepare('UPDATE users SET last_read_date = ?, streak_days = ? WHERE id = ?').run(today, newStreak, uid);
  }
  awardPointsAndBadges(uid, 5);
  res.json({ ok: true, completed: true, streakDays: newStreak });
});

// ==================== TAKEAWAY VERSES (الآية التي خرجت بها) ====================
router.get('/takeaways', authMiddleware, (req: AuthRequest, res: Response) => {
  const gid = req.user!.group_id;
  const uid = req.user!.id;
  const rows = db
    .prepare(`
      SELECT t.*, u.name as author_name, u.avatar_url as author_avatar
      FROM takeaway_verses t JOIN users u ON t.user_id = u.id
      WHERE t.user_id = ? OR (t.group_id = ? AND t.is_public = 1)
      ORDER BY t.created_at DESC
    `)
    .all(uid, gid || '');
  res.json({ takeaways: rows });
});

router.post('/takeaways', authMiddleware, (req: AuthRequest, res: Response) => {
  const { planId, bookId, chapter, verse, referenceText, verseText, reason, reflection, application, isPublic, clientMutationId } = req.body;
  if (clientMutationId) {
    const dup = db.prepare('SELECT id FROM takeaway_verses WHERE client_mutation_id = ?').get(clientMutationId);
    if (dup) {
      res.json({ ok: true, deduplicated: true });
      return;
    }
  }
  if (!referenceText || !verseText) {
    res.status(400).json({ error: 'يرجى تحديد الآية ومرجعها' });
    return;
  }
  const id = uuidv4();
  const now = new Date().toISOString();
  const gid = req.user!.group_id || 'grp-youth';
  db.prepare(`
    INSERT INTO takeaway_verses (id, user_id, group_id, plan_id, book_id, chapter, verse, reference_text, verse_text, reason, reflection, application, is_public, created_at, client_mutation_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    req.user!.id,
    gid,
    planId || null,
    bookId || 'john',
    Number(chapter || 1),
    Number(verse || 1),
    referenceText,
    verseText,
    reason || '',
    reflection || '',
    application || '',
    isPublic ? 1 : 0,
    now,
    clientMutationId || null
  );
  awardPointsAndBadges(req.user!.id, 10);
  if (isPublic) {
    broadcastToGroup(gid, { type: 'takeaway_created', payload: { id } });
  }
  res.status(201).json({ id });
});

// ==================== SOCIAL WALL (حائط التلمذة) ====================
router.get('/posts', authMiddleware, (req: AuthRequest, res: Response) => {
  const gid = req.user!.group_id;
  if (!gid) {
    res.json({ posts: [] });
    return;
  }
  const posts = db
    .prepare(`
      SELECT p.*, u.name as author_name, u.avatar_url as author_avatar, u.role as author_role
      FROM posts p JOIN users u ON p.user_id = u.id
      WHERE p.group_id = ? AND p.status = 'active'
      ORDER BY p.is_pinned DESC, p.created_at DESC
    `)
    .all(gid) as Array<Record<string, unknown>>;

  for (const post of posts) {
    post.comments = db
      .prepare(`
        SELECT c.*, u.name as author_name, u.avatar_url as author_avatar
        FROM post_comments c JOIN users u ON c.user_id = u.id
        WHERE c.post_id = ? ORDER BY c.created_at ASC
      `)
      .all(String(post.id));
    post.reactions = db.prepare('SELECT user_id, reaction FROM post_reactions WHERE post_id = ?').all(String(post.id));
  }
  res.json({ posts });
});

router.post('/posts', authMiddleware, (req: AuthRequest, res: Response) => {
  const { type, title, content, verseRef, clientMutationId } = req.body;
  if (clientMutationId) {
    const dup = db.prepare('SELECT id FROM posts WHERE client_mutation_id = ?').get(clientMutationId);
    if (dup) {
      res.json({ ok: true, deduplicated: true });
      return;
    }
  }
  if (!content) {
    res.status(400).json({ error: 'محتوى المشاركة مطلوب' });
    return;
  }
  const id = uuidv4();
  const now = new Date().toISOString();
  const gid = req.user!.group_id || 'grp-youth';
  db.prepare(`
    INSERT INTO posts (id, group_id, user_id, type, title, content, verse_ref, created_at, updated_at, client_mutation_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, gid, req.user!.id, type || 'reflection', title || '', content, verseRef || '', now, now, clientMutationId || null);

  awardPointsAndBadges(req.user!.id, 8);
  broadcastToGroup(gid, { type: 'post_created', payload: { id } });
  res.status(201).json({ id });
});

router.patch('/posts/:id', authMiddleware, (req: AuthRequest, res: Response) => {
  const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(String(req.params.id)) as Record<string, string | number | null> | undefined;
  if (!post) {
    res.status(404).json({ error: 'المشاركة غير موجودة' });
    return;
  }
  const isOwner = post.user_id === req.user!.id;
  const admin = isAdminRole(req.user!.role);
  if (!isOwner && !admin) {
    res.status(403).json({ error: 'غير مصرح' });
    return;
  }
  const { content, title, isPinned, status } = req.body;
  db.prepare('UPDATE posts SET content = ?, title = ?, is_pinned = ?, status = ?, updated_at = ? WHERE id = ?').run(
    content ?? post.content,
    title ?? post.title,
    admin && isPinned !== undefined ? (isPinned ? 1 : 0) : post.is_pinned,
    admin && status ? status : post.status,
    new Date().toISOString(),
    String(req.params.id)
  );
  res.json({ ok: true });
});

router.delete('/posts/:id', authMiddleware, (req: AuthRequest, res: Response) => {
  const post = db.prepare('SELECT user_id FROM posts WHERE id = ?').get(String(req.params.id)) as { user_id: string } | undefined;
  if (!post) {
    res.status(404).json({ error: 'غير موجود' });
    return;
  }
  if (post.user_id !== req.user!.id && !isAdminRole(req.user!.role)) {
    res.status(403).json({ error: 'غير مصرح' });
    return;
  }
  db.prepare('DELETE FROM posts WHERE id = ?').run(String(req.params.id));
  res.json({ ok: true });
});

router.post('/posts/:id/comments', authMiddleware, (req: AuthRequest, res: Response) => {
  const { content, parentId, clientMutationId } = req.body;
  if (clientMutationId) {
    const dup = db.prepare('SELECT id FROM post_comments WHERE client_mutation_id = ?').get(clientMutationId);
    if (dup) {
      res.json({ ok: true, deduplicated: true });
      return;
    }
  }
  if (!content) {
    res.status(400).json({ error: 'التعليق فارغ' });
    return;
  }
  const id = uuidv4();
  const now = new Date().toISOString();
  db.prepare('INSERT INTO post_comments (id, post_id, user_id, parent_id, content, created_at, client_mutation_id) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
    id,
    String(req.params.id),
    req.user!.id,
    parentId || null,
    content,
    now,
    clientMutationId || null
  );
  const post = db.prepare('SELECT user_id, group_id FROM posts WHERE id = ?').get(String(req.params.id)) as { user_id: string; group_id: string } | undefined;
  if (post && post.user_id !== req.user!.id) {
    db.prepare('INSERT INTO notifications (id, user_id, group_id, type, title, body, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      uuidv4(),
      post.user_id,
      post.group_id,
      'comment',
      'تعليق جديد على مشاركتك',
      `${req.user!.name} علّق: ${String(content).slice(0, 60)}`,
      now
    );
    sendToUser(post.user_id, { type: 'notification', payload: { title: 'تعليق جديد' } });
  }
  res.status(201).json({ id });
});

router.post('/posts/:id/react', authMiddleware, (req: AuthRequest, res: Response) => {
  const reaction = req.body.reaction || 'amen';
  const existing = db.prepare('SELECT id, reaction FROM post_reactions WHERE post_id = ? AND user_id = ?').get(String(req.params.id), req.user!.id) as
    | { id: string; reaction: string }
    | undefined;
  if (existing && existing.reaction === reaction) {
    db.prepare('DELETE FROM post_reactions WHERE id = ?').run(existing.id);
    res.json({ active: false });
    return;
  }
  db.prepare(`
    INSERT INTO post_reactions (id, post_id, user_id, reaction, created_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(post_id, user_id) DO UPDATE SET reaction = excluded.reaction
  `).run(uuidv4(), String(req.params.id), req.user!.id, reaction, new Date().toISOString());
  res.json({ active: true, reaction });
});

router.post('/posts/:id/report', authMiddleware, (req: AuthRequest, res: Response) => {
  db.prepare('UPDATE posts SET reports_count = reports_count + 1 WHERE id = ?').run(String(req.params.id));
  res.json({ message: 'تم إرسال البلاغ للمشرفين للمراجعة' });
});

// ==================== QUIZZES (الاختبارات) ====================
router.get('/quizzes', authMiddleware, (req: AuthRequest, res: Response) => {
  const gid = req.user!.group_id;
  if (!gid) {
    res.json({ quizzes: [] });
    return;
  }
  const quizzes = db.prepare('SELECT * FROM quizzes WHERE group_id = ? ORDER BY created_at DESC').all(gid) as Array<Record<string, unknown>>;
  for (const q of quizzes) {
    q.questions = db.prepare('SELECT * FROM quiz_questions WHERE quiz_id = ? ORDER BY order_index ASC').all(String(q.id));
    q.myAttempts = db
      .prepare('SELECT * FROM quiz_attempts WHERE quiz_id = ? AND user_id = ? ORDER BY attempt_number DESC')
      .all(String(q.id), req.user!.id);
  }
  res.json({ quizzes });
});

router.post('/quizzes', authMiddleware, requireRole('super_admin', 'discipleship_lead', 'group_supervisor'), (req: AuthRequest, res: Response) => {
  const { title, description, planId, durationMinutes, maxAttempts, shuffleQuestions, resultVisibility, openAt, closeAt, showLeaderboard, questions } = req.body;
  if (!title || !questions?.length) {
    res.status(400).json({ error: 'يرجى إدخال عنوان الاختبار وسؤال واحد على الأقل' });
    return;
  }
  const gid = req.user!.group_id || 'grp-youth';
  const quizId = uuidv4();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO quizzes (id, group_id, plan_id, title, description, duration_minutes, max_attempts, shuffle_questions, result_visibility, open_at, close_at, show_leaderboard, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    quizId,
    gid,
    planId || null,
    title,
    description || '',
    Number(durationMinutes || 15),
    Number(maxAttempts || 2),
    shuffleQuestions ? 1 : 0,
    resultVisibility || 'group_consent',
    openAt || now,
    closeAt || new Date(Date.now() + 14 * 86400000).toISOString(),
    showLeaderboard !== false ? 1 : 0,
    req.user!.id,
    now
  );

  const insertQ = db.prepare(`
    INSERT INTO quiz_questions (id, quiz_id, type, prompt, options_json, correct_answer, points, order_index, explanation)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  (questions as Array<Record<string, unknown>>).forEach((q, idx) => {
    insertQ.run(
      uuidv4(),
      quizId,
      String(q.type || 'mcq'),
      String(q.prompt),
      JSON.stringify(q.options || []),
      String(q.correctAnswer || ''),
      Number(q.points || 1),
      idx + 1,
      String(q.explanation || '')
    );
  });

  const members = db.prepare('SELECT id FROM users WHERE group_id = ?').all(gid) as Array<{ id: string }>;
  for (const m of members) {
    db.prepare('INSERT INTO notifications (id, user_id, group_id, type, title, body, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      uuidv4(),
      m.id,
      gid,
      'quiz',
      'اختبار جديد متاح',
      `تم فتح اختبار «${title}»`,
      now
    );
  }
  broadcastToGroup(gid, { type: 'quiz_created', payload: { quizId, title } });
  res.status(201).json({ id: quizId });
});

router.post('/quizzes/generate-draft', authMiddleware, requireRole('super_admin', 'discipleship_lead', 'group_supervisor'), (req: AuthRequest, res: Response) => {
  const { bookId, chapters } = req.body as { bookId: string; chapters: number[] };
  const book = BIBLE_BOOKS.find((b) => b.id === bookId);
  const draft: Array<Record<string, unknown>> = [];
  for (const ch of chapters || [1]) {
    const verses = BIBLE_CHAPTERS[bookId]?.[ch] || [];
    if (verses.length > 0) {
      const v = verses[0];
      draft.push({
        type: 'which_book',
        prompt: `في أي سفر وردت هذه الآية: «${v.text}»؟`,
        options: [book?.name || bookId, 'متى', 'المزامير', 'رومية'],
        correctAnswer: book?.name || bookId,
        points: 2,
        explanation: `${book?.name || bookId} ${ch}: ${v.verse}`,
      });
      if (verses.length > 1) {
        const v2 = verses[1];
        const words = v2.text.split(' ');
        const lastWord = words[words.length - 1]?.replace(/[.,«»]/g, '') || '';
        draft.push({
          type: 'complete_verse',
          prompt: `أكمل الآية من ${book?.name || bookId} ${ch}: «${words.slice(0, -1).join(' ')} _____»`,
          options: [],
          correctAnswer: lastWord,
          points: 2,
          explanation: v2.text,
        });
      }
    }
  }
  res.json({ draft });
});

router.post('/quizzes/:quizId/submit', authMiddleware, (req: AuthRequest, res: Response) => {
  const quizId = String(req.params.quizId);
  const { answers, startedAt, clientMutationId } = req.body;
  if (clientMutationId) {
    const dup = db.prepare('SELECT id FROM quiz_attempts WHERE client_mutation_id = ?').get(clientMutationId);
    if (dup) {
      res.json({ ok: true, deduplicated: true });
      return;
    }
  }

  const quiz = db.prepare('SELECT * FROM quizzes WHERE id = ?').get(quizId) as Record<string, unknown> | undefined;
  if (!quiz) {
    res.status(404).json({ error: 'الاختبار غير موجود' });
    return;
  }
  const prevAttempts = (db.prepare('SELECT COUNT(*) as c FROM quiz_attempts WHERE quiz_id = ? AND user_id = ?').get(quizId, req.user!.id) as { c: number }).c;
  if (prevAttempts >= Number(quiz.max_attempts)) {
    res.status(400).json({ error: 'استنفدت الحد الأقصى لمحاولات هذا الاختبار' });
    return;
  }

  const questions = db.prepare('SELECT * FROM quiz_questions WHERE quiz_id = ?').all(quizId) as Array<Record<string, unknown>>;
  let autoScore = 0;
  let maxScore = 0;
  let hasManual = false;

  for (const q of questions) {
    const pts = Number(q.points || 1);
    maxScore += pts;
    const userAns = String((answers as Record<string, string>)?.[String(q.id)] || '').trim();
    if (q.type === 'essay' || q.type === 'comprehension') {
      hasManual = true;
    } else if (userAns && userAns === String(q.correct_answer).trim()) {
      autoScore += pts;
    }
  }

  const attemptId = uuidv4();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO quiz_attempts (id, quiz_id, user_id, answers_json, auto_score, manual_score, total_score, max_score, status, attempt_number, started_at, submitted_at, client_mutation_id)
    VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    attemptId,
    quizId,
    req.user!.id,
    JSON.stringify(answers || {}),
    autoScore,
    autoScore,
    maxScore,
    hasManual ? 'submitted' : 'graded',
    prevAttempts + 1,
    startedAt || now,
    now,
    clientMutationId || null
  );

  awardPointsAndBadges(req.user!.id, 15);
  res.status(201).json({ id: attemptId, autoScore, maxScore, status: hasManual ? 'submitted' : 'graded' });
});

router.get('/quizzes/:quizId/results', authMiddleware, (req: AuthRequest, res: Response) => {
  const quizId = String(req.params.quizId);
  const quiz = db.prepare('SELECT * FROM quizzes WHERE id = ?').get(quizId) as Record<string, unknown> | undefined;
  if (!quiz) {
    res.status(404).json({ error: 'الاختبار غير موجود' });
    return;
  }
  const admin = isAdminRole(req.user!.role);
  const visibility = String(quiz.result_visibility);
  const closed = quiz.close_at ? new Date() > new Date(String(quiz.close_at)) : true;

  let attempts = db
    .prepare(`
      SELECT a.*, u.name as member_name, u.consent_show_results
      FROM quiz_attempts a JOIN users u ON a.user_id = u.id
      WHERE a.quiz_id = ?
      ORDER BY a.total_score DESC, a.submitted_at ASC
    `)
    .all(quizId) as Array<Record<string, unknown>>;

  if (!admin) {
    if (visibility === 'admin_only') {
      attempts = [];
    } else if (visibility === 'member_only' || (visibility === 'after_close' && !closed)) {
      attempts = attempts.filter((a) => a.user_id === req.user!.id);
    } else if (visibility === 'group_consent') {
      attempts = attempts.filter((a) => a.user_id === req.user!.id || a.consent_show_results === 1);
    }
  }

  res.json({ quiz, attempts });
});

router.post('/quizzes/attempts/:attemptId/grade', authMiddleware, requireRole('super_admin', 'discipleship_lead', 'group_supervisor'), (req: AuthRequest, res: Response) => {
  const { manualScore } = req.body;
  const attempt = db.prepare('SELECT auto_score FROM quiz_attempts WHERE id = ?').get(String(req.params.attemptId)) as { auto_score: number } | undefined;
  if (!attempt) {
    res.status(404).json({ error: 'المحاولة غير موجودة' });
    return;
  }
  const total = attempt.auto_score + Number(manualScore || 0);
  db.prepare("UPDATE quiz_attempts SET manual_score = ?, total_score = ?, status = 'graded' WHERE id = ?").run(
    Number(manualScore || 0),
    total,
    String(req.params.attemptId)
  );
  res.json({ ok: true, totalScore: total });
});

// ==================== MEMORIZE CHALLENGES (تحديات حفظ الآيات) ====================
router.get('/memorize', authMiddleware, (req: AuthRequest, res: Response) => {
  const gid = req.user!.group_id || 'grp-youth';
  const challenges = db.prepare('SELECT * FROM memorize_challenges WHERE group_id = ? ORDER BY created_at DESC').all(gid);
  const progress = db.prepare('SELECT * FROM memorize_progress WHERE user_id = ?').all(req.user!.id);
  res.json({ challenges, progress });
});

router.post('/memorize', authMiddleware, requireRole('super_admin', 'discipleship_lead', 'group_supervisor'), (req: AuthRequest, res: Response) => {
  const { verseRef, verseText, periodType } = req.body;
  if (!verseRef || !verseText) {
    res.status(400).json({ error: 'المرجع ونص الآية مطلوبان' });
    return;
  }
  const id = uuidv4();
  const now = new Date().toISOString();
  db.prepare('INSERT INTO memorize_challenges (id, group_id, verse_ref, verse_text, period_type, active_date, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
    id,
    req.user!.group_id || 'grp-youth',
    verseRef,
    verseText,
    periodType || 'daily',
    now.slice(0, 10),
    req.user!.id,
    now
  );
  res.status(201).json({ id });
});

router.post('/memorize/:id/progress', authMiddleware, (req: AuthRequest, res: Response) => {
  const { level, completed, score } = req.body;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO memorize_progress (id, challenge_id, user_id, level, completed, score, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(challenge_id, user_id) DO UPDATE SET
      level = excluded.level, completed = excluded.completed, score = excluded.score, updated_at = excluded.updated_at
  `).run(uuidv4(), String(req.params.id), req.user!.id, Number(level || 1), completed ? 1 : 0, Number(score || 0), now);
  if (completed) awardPointsAndBadges(req.user!.id, 15);
  res.json({ ok: true });
});

// ==================== Q&A BOX (اسأل وافهم) ====================
router.get('/qa', authMiddleware, (req: AuthRequest, res: Response) => {
  const gid = req.user!.group_id || 'grp-youth';
  const questions = db
    .prepare(`
      SELECT q.*, CASE WHEN q.is_anonymous = 1 THEN 'عضو مجهول' ELSE u.name END as author_name
      FROM qa_questions q JOIN users u ON q.user_id = u.id
      WHERE q.group_id = ? ORDER BY q.created_at DESC
    `)
    .all(gid) as Array<Record<string, unknown>>;

  for (const q of questions) {
    q.answers = db
      .prepare(`
        SELECT a.*, u.name as author_name, u.role as author_role
        FROM qa_answers a JOIN users u ON a.user_id = u.id
        WHERE a.question_id = ? ORDER BY a.is_pinned DESC, a.is_approved DESC, a.created_at ASC
      `)
      .all(String(q.id));
  }
  res.json({ questions });
});

router.post('/qa', authMiddleware, (req: AuthRequest, res: Response) => {
  const { title, body, bookId, topic, isAnonymous, clientMutationId } = req.body;
  if (clientMutationId) {
    const dup = db.prepare('SELECT id FROM qa_questions WHERE client_mutation_id = ?').get(clientMutationId);
    if (dup) {
      res.json({ ok: true, deduplicated: true });
      return;
    }
  }
  if (!title || !body) {
    res.status(400).json({ error: 'عنوان السؤال وتفاصيله مطلوبان' });
    return;
  }
  const id = uuidv4();
  db.prepare('INSERT INTO qa_questions (id, group_id, user_id, is_anonymous, book_id, topic, title, body, created_at, client_mutation_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
    id,
    req.user!.group_id || 'grp-youth',
    req.user!.id,
    isAnonymous ? 1 : 0,
    bookId || '',
    topic || 'عام',
    title,
    body,
    new Date().toISOString(),
    clientMutationId || null
  );
  res.status(201).json({ id });
});

router.post('/qa/:id/answers', authMiddleware, (req: AuthRequest, res: Response) => {
  const { body, referencesText, clientMutationId } = req.body;
  if (!body) {
    res.status(400).json({ error: 'نص الإجابة مطلوب' });
    return;
  }
  const admin = isAdminRole(req.user!.role);
  const id = uuidv4();
  db.prepare('INSERT INTO qa_answers (id, question_id, user_id, body, references_text, is_approved, is_pinned, created_at, client_mutation_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
    id,
    String(req.params.id),
    req.user!.id,
    body,
    referencesText || '',
    admin ? 1 : 0,
    0,
    new Date().toISOString(),
    clientMutationId || null
  );
  res.status(201).json({ id });
});

router.patch('/qa/answers/:answerId/approve', authMiddleware, requireRole('super_admin', 'discipleship_lead', 'group_supervisor'), (req: AuthRequest, res: Response) => {
  const { isApproved, isPinned } = req.body;
  db.prepare('UPDATE qa_answers SET is_approved = ?, is_pinned = ? WHERE id = ?').run(
    isApproved ? 1 : 0,
    isPinned ? 1 : 0,
    String(req.params.answerId)
  );
  res.json({ ok: true });
});

// ==================== CHAT & MESSAGES (التواصل) ====================
router.get('/messages', authMiddleware, (req: AuthRequest, res: Response) => {
  const gid = req.user!.group_id;
  if (!gid) {
    res.json({ messages: [], members: [] });
    return;
  }
  const blocked = db.prepare('SELECT blocked_id FROM blocked_users WHERE blocker_id = ?').all(req.user!.id) as Array<{ blocked_id: string }>;
  const blockedSet = new Set(blocked.map((b) => b.blocked_id));

  const messages = (db
    .prepare(`
      SELECT m.*, u.name as sender_name, u.role as sender_role, r.name as recipient_name
      FROM messages m
      JOIN users u ON m.sender_id = u.id
      LEFT JOIN users r ON m.recipient_id = r.id
      WHERE m.group_id = ? AND (m.recipient_id IS NULL OR m.sender_id = ? OR m.recipient_id = ?)
      ORDER BY m.created_at ASC
    `)
    .all(gid, req.user!.id, req.user!.id) as Array<Record<string, unknown>>)
    .filter((m) => !blockedSet.has(String(m.sender_id)));

  const members = db.prepare('SELECT id, name, username, role, is_minor FROM users WHERE group_id = ?').all(gid);
  res.json({ messages, members });
});

router.post('/messages', authMiddleware, (req: AuthRequest, res: Response) => {
  const { content, recipientId, replyToId, verseRef, mentions, clientMutationId } = req.body;
  if (clientMutationId) {
    const dup = db.prepare('SELECT id FROM messages WHERE client_mutation_id = ?').get(clientMutationId);
    if (dup) {
      res.json({ ok: true, deduplicated: true });
      return;
    }
  }
  if (!content) {
    res.status(400).json({ error: 'الرسالة فارغة' });
    return;
  }
  const gid = req.user!.group_id || 'grp-youth';
  if (recipientId) {
    const group = db.prepare('SELECT allow_private_messages FROM groups WHERE id = ?').get(gid) as { allow_private_messages: number } | undefined;
    const me = db.prepare('SELECT is_minor FROM users WHERE id = ?').get(req.user!.id) as { is_minor: number };
    const target = db.prepare('SELECT is_minor FROM users WHERE id = ?').get(recipientId) as { is_minor: number } | undefined;
    if (group?.allow_private_messages === 0 || me.is_minor === 1 || target?.is_minor === 1) {
      res.status(403).json({ error: 'الرسائل الخاصة مقيدة لحماية الخصوصية والقاصرين في هذه المجموعة' });
      return;
    }
  }

  const id = uuidv4();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO messages (id, group_id, sender_id, recipient_id, reply_to_id, content, verse_ref, mentions_json, created_at, client_mutation_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, gid, req.user!.id, recipientId || null, replyToId || null, content, verseRef || '', JSON.stringify(mentions || []), now, clientMutationId || null);

  if (recipientId) {
    sendToUser(recipientId, { type: 'message_received', payload: { id, senderName: req.user!.name } });
  } else {
    broadcastToGroup(gid, { type: 'message_received', payload: { id, senderName: req.user!.name } });
  }
  res.status(201).json({ id });
});

router.post('/messages/:id/pin', authMiddleware, requireRole('super_admin', 'discipleship_lead', 'group_supervisor'), (req: AuthRequest, res: Response) => {
  const { isPinned } = req.body;
  db.prepare('UPDATE messages SET is_pinned = ? WHERE id = ?').run(isPinned ? 1 : 0, String(req.params.id));
  res.json({ ok: true });
});

router.post('/users/:targetId/block', authMiddleware, (req: AuthRequest, res: Response) => {
  db.prepare('INSERT OR IGNORE INTO blocked_users (id, blocker_id, blocked_id, created_at) VALUES (?, ?, ?, ?)').run(
    uuidv4(),
    req.user!.id,
    String(req.params.targetId),
    new Date().toISOString()
  );
  res.json({ message: 'تم حظر المستخدم بنجاح' });
});

// ==================== PERSONAL JOURNAL (دفتر التأملات) ====================
router.get('/journal', authMiddleware, (req: AuthRequest, res: Response) => {
  const entries = db.prepare('SELECT * FROM journal_entries WHERE user_id = ? ORDER BY updated_at DESC').all(req.user!.id);
  res.json({ entries });
});

router.post('/journal', authMiddleware, (req: AuthRequest, res: Response) => {
  const { type, title, content, verseRef, clientMutationId } = req.body;
  if (clientMutationId) {
    const dup = db.prepare('SELECT id FROM journal_entries WHERE client_mutation_id = ?').get(clientMutationId);
    if (dup) {
      res.json({ ok: true, deduplicated: true });
      return;
    }
  }
  if (!title || !content) {
    res.status(400).json({ error: 'العنوان والمحتوى مطلوبان' });
    return;
  }
  const id = uuidv4();
  const now = new Date().toISOString();
  db.prepare('INSERT INTO journal_entries (id, user_id, type, title, content, verse_ref, created_at, updated_at, client_mutation_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
    id,
    req.user!.id,
    type || 'reflection',
    title,
    content,
    verseRef || '',
    now,
    now,
    clientMutationId || null
  );
  res.status(201).json({ id });
});

router.delete('/journal/:id', authMiddleware, (req: AuthRequest, res: Response) => {
  db.prepare('DELETE FROM journal_entries WHERE id = ? AND user_id = ?').run(String(req.params.id), req.user!.id);
  res.json({ ok: true });
});

// ==================== MEETINGS (اجتماعات التلمذة) ====================
router.get('/meetings', authMiddleware, (req: AuthRequest, res: Response) => {
  const gid = req.user!.group_id || 'grp-youth';
  const meetings = db.prepare('SELECT * FROM meetings WHERE group_id = ? ORDER BY meeting_date ASC').all(gid) as Array<Record<string, unknown>>;
  for (const m of meetings) {
    m.rsvps = db.prepare('SELECT r.*, u.name FROM meeting_rsvps r JOIN users u ON r.user_id = u.id WHERE r.meeting_id = ?').all(String(m.id));
  }
  res.json({ meetings });
});

router.post('/meetings', authMiddleware, requireRole('super_admin', 'discipleship_lead', 'group_supervisor'), (req: AuthRequest, res: Response) => {
  const { title, meetingDate, location, topic, requiredReading, discussionQuestions, previousSummary } = req.body;
  const id = uuidv4();
  db.prepare(`
    INSERT INTO meetings (id, group_id, title, meeting_date, location, topic, required_reading, discussion_questions_json, previous_summary, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    req.user!.group_id || 'grp-youth',
    title,
    meetingDate,
    location || '',
    topic || '',
    requiredReading || '',
    JSON.stringify(discussionQuestions || []),
    previousSummary || '',
    req.user!.id,
    new Date().toISOString()
  );
  res.status(201).json({ id });
});

router.post('/meetings/:id/rsvp', authMiddleware, (req: AuthRequest, res: Response) => {
  const { status } = req.body;
  db.prepare(`
    INSERT INTO meeting_rsvps (id, meeting_id, user_id, status, updated_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(meeting_id, user_id) DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at
  `).run(uuidv4(), String(req.params.id), req.user!.id, status || 'attending', new Date().toISOString());
  res.json({ ok: true });
});

// ==================== CONTENT LIBRARY ====================
router.get('/library', authMiddleware, (req: AuthRequest, res: Response) => {
  const gid = req.user!.group_id || 'grp-youth';
  const items = db.prepare('SELECT l.*, u.name as uploader_name FROM library_items l LEFT JOIN users u ON l.uploaded_by = u.id WHERE l.group_id = ? ORDER BY l.created_at DESC').all(gid);
  res.json({ items });
});

router.post('/library', authMiddleware, requireRole('super_admin', 'discipleship_lead', 'group_supervisor'), upload.single('file'), (req: AuthRequest, res: Response) => {
  const { title, category, description, externalUrl } = req.body;
  const fileUrl = req.file ? `/uploads/${req.file.filename}` : externalUrl;
  if (!title || !fileUrl) {
    res.status(400).json({ error: 'العنوان والملف مطلوبان' });
    return;
  }
  const id = uuidv4();
  db.prepare('INSERT INTO library_items (id, group_id, title, category, description, file_url, file_size, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
    id,
    req.user!.group_id || 'grp-youth',
    title,
    category || 'pdf',
    description || '',
    fileUrl,
    req.file?.size || 0,
    req.user!.id,
    new Date().toISOString()
  );
  res.status(201).json({ id, fileUrl });
});

// ==================== SEASONS & WEEKLY HARVEST ====================
router.get('/seasons', authMiddleware, (req: AuthRequest, res: Response) => {
  const gid = req.user!.group_id || 'grp-youth';
  const seasons = db.prepare('SELECT * FROM seasons WHERE group_id = ? ORDER BY start_date DESC').all(gid);
  res.json({ seasons });
});

router.post('/seasons', authMiddleware, requireRole('super_admin', 'discipleship_lead'), (req: AuthRequest, res: Response) => {
  const { title, description, coverColor, startDate, endDate, badgeTitle } = req.body;
  const id = uuidv4();
  db.prepare('INSERT INTO seasons (id, group_id, title, description, cover_color, start_date, end_date, badge_title, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
    id,
    req.user!.group_id || 'grp-youth',
    title,
    description || '',
    coverColor || '#0B192C',
    startDate,
    endDate,
    badgeTitle || 'شهادة إتمام الموسم',
    new Date().toISOString()
  );
  res.status(201).json({ id });
});

router.get('/harvest', authMiddleware, (req: AuthRequest, res: Response) => {
  const gid = req.user!.group_id || 'grp-youth';
  const participants = (db.prepare('SELECT COUNT(*) as c FROM users WHERE group_id = ?').get(gid) as { c: number }).c;
  const chaptersCompleted = (db.prepare('SELECT COUNT(*) as c FROM reading_progress rp JOIN users u ON rp.user_id = u.id WHERE u.group_id = ?').get(gid) as { c: number }).c;
  const reflectionsCount = (db.prepare("SELECT COUNT(*) as c FROM posts WHERE group_id = ? AND type = 'reflection'").get(gid) as { c: number }).c;
  const topVerses = db.prepare('SELECT reference_text, COUNT(*) as count FROM takeaway_verses WHERE group_id = ? GROUP BY reference_text ORDER BY count DESC LIMIT 5').all(gid);
  const avgRow = db.prepare('SELECT AVG(CASE WHEN max_score > 0 THEN (total_score * 100.0 / max_score) ELSE 0 END) as avg_pct FROM quiz_attempts qa JOIN users u ON qa.user_id = u.id WHERE u.group_id = ?').get(gid) as { avg_pct: number | null };
  const nextPlan = db.prepare('SELECT title, start_date, end_date FROM reading_plans WHERE group_id = ? ORDER BY start_date DESC LIMIT 1').get(gid);

  res.json({
    participants,
    chaptersCompleted,
    reflectionsCount,
    topVerses,
    quizAveragePercent: Math.round(avgRow?.avg_pct || 0),
    nextPlan,
    generatedAt: new Date().toISOString(),
  });
});

// ==================== OFFLINE BUNDLE & SYNC ====================
router.get('/offline/bundle', authMiddleware, (req: AuthRequest, res: Response) => {
  const gid = req.user!.group_id || 'grp-youth';
  const bundle = {
    version: '1.0.0',
    downloadedAt: new Date().toISOString(),
    books: BIBLE_BOOKS,
    chapters: BIBLE_CHAPTERS,
    plans: db.prepare('SELECT * FROM reading_plans WHERE group_id = ?').all(gid),
    quizzes: db.prepare('SELECT * FROM quizzes WHERE group_id = ?').all(gid),
    quizQuestions: db.prepare('SELECT qq.* FROM quiz_questions qq JOIN quizzes q ON qq.quiz_id = q.id WHERE q.group_id = ?').all(gid),
    memorizeChallenges: db.prepare('SELECT * FROM memorize_challenges WHERE group_id = ?').all(gid),
    posts: db.prepare("SELECT p.*, u.name as author_name FROM posts p JOIN users u ON p.user_id = u.id WHERE p.group_id = ? AND p.status = 'active' ORDER BY p.created_at DESC LIMIT 50").all(gid),
    meetings: db.prepare('SELECT * FROM meetings WHERE group_id = ?').all(gid),
    journal: db.prepare('SELECT * FROM journal_entries WHERE user_id = ?').all(req.user!.id),
    myProgress: db.prepare('SELECT * FROM reading_progress WHERE user_id = ?').all(req.user!.id),
    myHighlights: db.prepare('SELECT * FROM bible_highlights WHERE user_id = ?').all(req.user!.id),
  };
  const byteSize = Buffer.byteLength(JSON.stringify(bundle), 'utf8');
  res.json({ ...bundle, byteSize });
});

router.post('/sync/push', authMiddleware, (req: AuthRequest, res: Response) => {
  const { mutations } = req.body as {
    mutations: Array<{ id: string; type: string; payload: Record<string, unknown>; createdAt: string }>;
  };
  const results: Array<{ id: string; status: 'synced' | 'error'; error?: string }> = [];
  const uid = req.user!.id;
  const gid = req.user!.group_id || 'grp-youth';
  const now = new Date().toISOString();

  for (const m of mutations || []) {
    try {
      const p = m.payload;
      if (m.type === 'reading_progress') {
        db.prepare('INSERT OR IGNORE INTO reading_progress (id, user_id, plan_id, book_id, chapter, completed_at, client_mutation_id) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
          uuidv4(),
          uid,
          String(p.planId),
          String(p.bookId),
          Number(p.chapter),
          m.createdAt || now,
          m.id
        );
      } else if (m.type === 'post') {
        db.prepare('INSERT OR IGNORE INTO posts (id, group_id, user_id, type, title, content, verse_ref, created_at, updated_at, client_mutation_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
          uuidv4(),
          gid,
          uid,
          String(p.type || 'reflection'),
          String(p.title || ''),
          String(p.content),
          String(p.verseRef || ''),
          m.createdAt || now,
          now,
          m.id
        );
      } else if (m.type === 'message') {
        db.prepare('INSERT OR IGNORE INTO messages (id, group_id, sender_id, recipient_id, content, verse_ref, created_at, client_mutation_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
          uuidv4(),
          gid,
          uid,
          p.recipientId ? String(p.recipientId) : null,
          String(p.content),
          String(p.verseRef || ''),
          m.createdAt || now,
          m.id
        );
      } else if (m.type === 'journal') {
        db.prepare('INSERT OR IGNORE INTO journal_entries (id, user_id, type, title, content, verse_ref, created_at, updated_at, client_mutation_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
          uuidv4(),
          uid,
          String(p.type || 'reflection'),
          String(p.title),
          String(p.content),
          String(p.verseRef || ''),
          m.createdAt || now,
          now,
          m.id
        );
      } else if (m.type === 'takeaway') {
        db.prepare('INSERT OR IGNORE INTO takeaway_verses (id, user_id, group_id, book_id, chapter, verse, reference_text, verse_text, reason, reflection, application, is_public, created_at, client_mutation_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
          uuidv4(),
          uid,
          gid,
          String(p.bookId || 'john'),
          Number(p.chapter || 1),
          Number(p.verse || 1),
          String(p.referenceText),
          String(p.verseText),
          String(p.reason || ''),
          String(p.reflection || ''),
          String(p.application || ''),
          p.isPublic ? 1 : 0,
          m.createdAt || now,
          m.id
        );
      }
      results.push({ id: m.id, status: 'synced' });
    } catch (err) {
      results.push({ id: m.id, status: 'error', error: (err as Error).message });
    }
  }
  res.json({ results, syncedAt: now });
});

// ==================== ADMIN PANEL ====================
router.get('/admin/overview', authMiddleware, requireRole('super_admin', 'discipleship_lead', 'group_supervisor'), (req: AuthRequest, res: Response) => {
  const isSuper = req.user!.role === 'super_admin' || req.user!.role === 'discipleship_lead';
  const groups = isSuper
    ? db.prepare('SELECT * FROM groups ORDER BY created_at DESC').all()
    : db.prepare('SELECT * FROM groups WHERE id = ?').all(req.user!.group_id || '');
  const users = isSuper
    ? db.prepare('SELECT id, name, username, role, group_id, points, streak_days, is_minor, joined_at FROM users ORDER BY joined_at DESC').all()
    : db.prepare('SELECT id, name, username, role, group_id, points, streak_days, is_minor, joined_at FROM users WHERE group_id = ? ORDER BY joined_at DESC').all(req.user!.group_id || '');
  const auditLogs = db.prepare('SELECT a.*, u.name as actor_name FROM audit_logs a LEFT JOIN users u ON a.user_id = u.id ORDER BY a.created_at DESC LIMIT 50').all();
  res.json({ groups, users, auditLogs });
});

router.post('/admin/groups', authMiddleware, requireRole('super_admin', 'discipleship_lead'), (req: AuthRequest, res: Response) => {
  const { name, description, allowPrivateMessages } = req.body;
  if (!name) {
    res.status(400).json({ error: 'اسم المجموعة مطلوب' });
    return;
  }
  const id = uuidv4();
  const inviteCode = `TAL-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
  db.prepare('INSERT INTO groups (id, name, description, invite_code, allow_private_messages, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
    id,
    name,
    description || '',
    inviteCode,
    allowPrivateMessages !== false ? 1 : 0,
    new Date().toISOString()
  );
  logAudit(req.user!.id, 'create_group', 'group', id, name);
  res.status(201).json({ id, inviteCode });
});

router.patch('/admin/users/:userId/role', authMiddleware, requireRole('super_admin', 'discipleship_lead'), (req: AuthRequest, res: Response) => {
  const { role, groupId } = req.body;
  db.prepare('UPDATE users SET role = COALESCE(?, role), group_id = COALESCE(?, group_id) WHERE id = ?').run(role || null, groupId || null, String(req.params.userId));
  logAudit(req.user!.id, 'update_user_role', 'user', String(req.params.userId), `role=${role} group=${groupId}`);
  res.json({ ok: true });
});

router.post('/admin/announcements', authMiddleware, requireRole('super_admin', 'discipleship_lead', 'group_supervisor'), (req: AuthRequest, res: Response) => {
  const { title, body, groupId } = req.body;
  const gid = groupId || req.user!.group_id || 'grp-youth';
  const id = uuidv4();
  const now = new Date().toISOString();
  db.prepare('INSERT INTO announcements (id, group_id, title, body, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
    id,
    gid,
    title,
    body,
    req.user!.id,
    now
  );
  broadcastToGroup(gid, { type: 'announcement', payload: { id, title, body } });
  res.status(201).json({ id });
});

router.get('/admin/backup', authMiddleware, requireRole('super_admin'), (req: AuthRequest, res: Response) => {
  const tables = ['groups', 'users', 'seasons', 'reading_plans', 'reading_progress', 'takeaway_verses', 'posts', 'post_comments', 'qa_questions', 'qa_answers', 'quizzes', 'quiz_questions', 'quiz_attempts', 'memorize_challenges', 'meetings', 'library_items', 'announcements'];
  const backup: Record<string, unknown[]> = {};
  for (const t of tables) {
    backup[t] = db.prepare(`SELECT * FROM ${t}`).all();
  }
  logAudit(req.user!.id, 'export_backup', 'system', 'all', 'Full JSON backup exported');
  res.json({ exportedAt: new Date().toISOString(), creator: 'بشارة فريد', backup });
});

router.post('/admin/restore', authMiddleware, requireRole('super_admin'), (req: AuthRequest, res: Response) => {
  const { backup } = req.body as { backup: Record<string, Array<Record<string, unknown>>> };
  if (!backup || !backup.groups || !backup.users) {
    res.status(400).json({ error: 'ملف النسخة الاحتياطية غير صالح' });
    return;
  }
  try {
    db.exec('PRAGMA foreign_keys = OFF;');
    for (const [table, rows] of Object.entries(backup)) {
      if (!Array.isArray(rows)) continue;
      db.exec(`DELETE FROM ${table};`);
      for (const row of rows) {
        const cols = Object.keys(row);
        const placeholders = cols.map(() => '?').join(',');
        const stmt = db.prepare(`INSERT INTO ${table} (${cols.join(',')}) VALUES (${placeholders})`);
        stmt.run(...cols.map((c) => row[c] as string | number | null));
      }
    }
    db.exec('PRAGMA foreign_keys = ON;');
    logAudit(req.user!.id, 'restore_backup', 'system', 'all', 'Full backup restored');
    res.json({ message: 'تمت استعادة النسخة الاحتياطية بنجاح' });
  } catch (err) {
    db.exec('PRAGMA foreign_keys = ON;');
    res.status(500).json({ error: `فشلت الاستعادة: ${(err as Error).message}` });
  }
});
