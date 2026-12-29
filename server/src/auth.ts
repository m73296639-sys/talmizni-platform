import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { db } from './db.js';

export const JWT_SECRET = process.env.JWT_SECRET || 'talmizni-secret-key-bishara-farid-2026';

export type UserRole = 'super_admin' | 'discipleship_lead' | 'group_supervisor' | 'member';

export interface AuthUser {
  id: string;
  name: string;
  username: string;
  role: UserRole;
  group_id: string | null;
  device_id?: string;
}

export interface AuthRequest extends Request {
  user?: AuthUser;
}

export function signToken(payload: AuthUser): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '30d' });
}

export function authMiddleware(req: AuthRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : (req.query.token as string | undefined);
  if (!token) {
    res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً' });
    return;
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as AuthUser;
    if (decoded.device_id) {
      const device = db
        .prepare('SELECT id, revoked FROM devices WHERE id = ? AND user_id = ?')
        .get(decoded.device_id, decoded.id) as { id: string; revoked: number } | undefined;
      if (device && device.revoked === 1) {
        res.status(401).json({ error: 'تم تسجيل الخروج من هذا الجهاز' });
        return;
      }
      if (device) {
        db.prepare('UPDATE devices SET last_active_at = ? WHERE id = ?').run(new Date().toISOString(), device.id);
      }
    }

    const dbUser = db
      .prepare('SELECT id, name, username, role, group_id FROM users WHERE id = ?')
      .get(decoded.id) as AuthUser | undefined;
    if (!dbUser) {
      res.status(401).json({ error: 'الحساب غير موجود' });
      return;
    }
    req.user = { ...dbUser, device_id: decoded.device_id };
    next();
  } catch {
    res.status(401).json({ error: 'انتهت صلاحية الجلسة، يرجى إعادة تسجيل الدخول' });
  }
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ error: 'غير مصرح' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: 'ليس لديك صلاحية تنفيذ هذا الإجراء' });
      return;
    }
    next();
  };
}

export function isAdminRole(role?: UserRole): boolean {
  return role === 'super_admin' || role === 'discipleship_lead' || role === 'group_supervisor';
}

export function logAudit(userId: string | null, action: string, targetType = '', targetId = '', details = '') {
  try {
    db.prepare(
      'INSERT INTO audit_logs (id, user_id, action, target_type, target_id, details, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(uuidv4(), userId, action, targetType, targetId, details, new Date().toISOString());
  } catch {
    // Non-fatal
  }
}

export function awardPointsAndBadges(userId: string, pointsToAdd: number) {
  const user = db.prepare('SELECT points, streak_days FROM users WHERE id = ?').get(userId) as
    | { points: number; streak_days: number }
    | undefined;
  if (!user) return;
  const newPoints = (user.points || 0) + pointsToAdd;
  db.prepare('UPDATE users SET points = ? WHERE id = ?').run(newPoints, userId);

  const badges = db.prepare('SELECT code, title, points_required FROM badges').all() as Array<{
    code: string;
    title: string;
    points_required: number;
  }>;
  const now = new Date().toISOString();
  for (const b of badges) {
    if (newPoints >= b.points_required) {
      const exists = db
        .prepare('SELECT id FROM user_badges WHERE user_id = ? AND badge_code = ?')
        .get(userId, b.code);
      if (!exists) {
        db.prepare('INSERT INTO user_badges (id, user_id, badge_code, earned_at) VALUES (?, ?, ?, ?)').run(
          uuidv4(),
          userId,
          b.code,
          now
        );
        db.prepare(
          'INSERT INTO notifications (id, user_id, type, title, body, is_read, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)'
        ).run(uuidv4(), userId, 'badge', 'وسام جديد!', `تهانينا! حصلت على وسام «${b.title}»`, now);
      }
    }
  }
}
