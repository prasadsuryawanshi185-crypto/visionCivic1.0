import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { AuthRequest, logAudit, signToken } from '../middleware/auth.middleware.js';
import { SafeUser, UserRole } from '../types/index.js';

const registerSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(6).max(100),
  phone: z.string().max(25).optional(),
  wardId: z.string().optional(),
  preferredLanguage: z.enum(['en', 'hi', 'mr']).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

function rowToSafeUser(row: Record<string, unknown>): SafeUser {
  let badges: string[] = [];
  try {
    badges = JSON.parse(String(row.badges_json || '[]'));
  } catch {
    badges = [];
  }
  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    role: String(row.role) as UserRole,
    wardId: row.ward_id ? String(row.ward_id) : undefined,
    departmentId: row.department_id ? String(row.department_id) : undefined,
    contractorId: row.contractor_id ? String(row.contractor_id) : undefined,
    phone: row.phone ? String(row.phone) : undefined,
    civicCredits: Number(row.civic_credits || 0),
    badges,
    preferredLanguage: (String(row.preferred_language || 'en') as 'en' | 'hi' | 'mr'),
    createdAt: String(row.created_at),
  };
}

export const register = (req: Request, res: Response) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: 'Invalid registration details', errors: parsed.error.flatten() });
  }
  const { name, email, password, phone, wardId, preferredLanguage } = parsed.data;
  const db = getDb();
  const existing = db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(email);
  if (existing) {
    return res.status(409).json({ success: false, message: 'An account with this email already exists.' });
  }

  const id = `usr-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const passwordHash = bcrypt.hashSync(password, 10);
  const now = new Date().toISOString();

  // Always register public sign-ups as CITIZEN to prevent privilege escalation
  db.prepare(`
    INSERT INTO users (id, name, email, password_hash, role, ward_id, phone, civic_credits, badges_json, preferred_language, created_at)
    VALUES (?, ?, ?, ?, 'CITIZEN', ?, ?, 25, ?, ?, ?)
  `).run(
    id,
    name.trim(),
    email.toLowerCase().trim(),
    passwordHash,
    wardId || 'ward-central',
    phone || null,
    JSON.stringify(['New Citizen']),
    preferredLanguage || 'en',
    now
  );

  db.prepare(`
    INSERT INTO civic_credits_ledger (id, user_id, complaint_id, points, reason, badge_unlocked, created_at)
    VALUES (?, ?, NULL, 25, 'Welcome bonus for joining CivicSense', 'New Citizen', ?)
  `).run(`crd-${Date.now()}`, id, now);

  db.prepare(`
    INSERT INTO notifications (id, user_id, role_target, title, message, type, is_read, created_at)
    VALUES (?, ?, 'CITIZEN', 'Welcome to CivicSense', 'Thank you for registering! Report your first verified infrastructure issue to earn Civic Credits.', 'info', 0, ?)
  `).run(`ntf-${Date.now()}`, id, now);

  const created = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown>;
  const safeUser = rowToSafeUser(created);
  const token = signToken(safeUser);
  logAudit(safeUser.id, safeUser.role, 'REGISTER', 'USER', safeUser.id, `Registered citizen ${safeUser.email}`);

  res.status(201).json({ success: true, data: { user: safeUser, token } });
};

export const login = (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: 'Email and password are required.' });
  }
  const { email, password } = parsed.data;
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1')
    .get(email.trim()) as Record<string, unknown> | undefined;

  if (!row || !bcrypt.compareSync(password, String(row.password_hash))) {
    return res.status(401).json({ success: false, message: 'Invalid email or password.' });
  }

  const safeUser = rowToSafeUser(row);
  const token = signToken(safeUser);
  logAudit(safeUser.id, safeUser.role, 'LOGIN', 'USER', safeUser.id, `Signed in as ${safeUser.role}`);

  res.json({ success: true, data: { user: safeUser, token } });
};

export const getMe = (req: AuthRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Not authenticated.' });
  }
  const db = getDb();
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id) as Record<string, unknown> | undefined;
  if (!row) return res.status(404).json({ success: false, message: 'User not found.' });
  res.json({ success: true, data: rowToSafeUser(row) });
};

export const updateProfile = (req: AuthRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Not authenticated.' });
  const db = getDb();
  const { name, phone, wardId, preferredLanguage } = req.body;
  const current = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id) as Record<string, unknown> | undefined;
  if (!current) return res.status(404).json({ success: false, message: 'User not found.' });

  db.prepare(`
    UPDATE users SET name = ?, phone = ?, ward_id = ?, preferred_language = ? WHERE id = ?
  `).run(
    name ? String(name).trim() : String(current.name),
    phone !== undefined ? String(phone) : (current.phone ? String(current.phone) : null),
    String(wardId || current.ward_id || 'ward-central'),
    ['en', 'hi', 'mr'].includes(preferredLanguage) ? String(preferredLanguage) : String(current.preferred_language || 'en'),
    req.user.id
  );
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id) as Record<string, unknown>;
  res.json({ success: true, data: rowToSafeUser(updated) });
};

export const forgotPassword = (req: Request, res: Response) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!email) return res.status(400).json({ success: false, message: 'Email is required.' });
  const db = getDb();
  const user = db.prepare('SELECT id, email FROM users WHERE LOWER(email) = ?').get(email);
  if (!user) {
    return res.json({
      success: true,
      message: 'If that email exists, a reset token has been generated.',
    });
  }
  const token = crypto.randomBytes(16).toString('hex');
  const expiresAt = new Date(Date.now() + 3600 * 1000).toISOString();
  db.prepare('INSERT INTO password_resets (token, email, expires_at, used) VALUES (?, ?, ?, 0)').run(
    token,
    email,
    expiresAt
  );
  res.json({
    success: true,
    message: 'Demo password reset token generated (in production this is sent via email).',
    demoResetToken: token,
  });
};

export const resetPassword = (req: Request, res: Response) => {
  const token = String(req.body?.token || '').trim();
  const newPassword = String(req.body?.newPassword || '');
  if (!token || newPassword.length < 6) {
    return res.status(400).json({ success: false, message: 'Valid token and password (min 6 chars) are required.' });
  }
  const db = getDb();
  const rec = db
    .prepare('SELECT * FROM password_resets WHERE token = ? AND used = 0 LIMIT 1')
    .get(token) as Record<string, unknown> | undefined;
  if (!rec || new Date(String(rec.expires_at)).getTime() < Date.now()) {
    return res.status(400).json({ success: false, message: 'Reset token is invalid or expired.' });
  }
  const hash = bcrypt.hashSync(newPassword, 10);
  db.prepare('UPDATE users SET password_hash = ? WHERE LOWER(email) = LOWER(?)').run(hash, String(rec.email));
  db.prepare('UPDATE password_resets SET used = 1 WHERE token = ?').run(token);
  res.json({ success: true, message: 'Password updated successfully. You may now sign in.' });
};

export const getCivicCreditsLeaderboard = (req: AuthRequest, res: Response) => {
  const db = getDb();
  const leaders = db
    .prepare(`
      SELECT id, name, ward_id, civic_credits, badges_json
      FROM users
      WHERE role = 'CITIZEN'
      ORDER BY civic_credits DESC
      LIMIT 15
    `)
    .all() as Record<string, unknown>[];

  const myHistory = req.user
    ? (db
        .prepare('SELECT * FROM civic_credits_ledger WHERE user_id = ? ORDER BY created_at DESC LIMIT 30')
        .all(req.user.id) as Record<string, unknown>[])
    : [];

  res.json({
    success: true,
    data: {
      leaderboard: leaders.map((l, idx) => ({
        rank: idx + 1,
        id: String(l.id),
        name: String(l.name),
        wardId: l.ward_id ? String(l.ward_id) : undefined,
        civicCredits: Number(l.civic_credits || 0),
        badges: JSON.parse(String(l.badges_json || '[]')),
      })),
      myHistory: myHistory.map((h) => ({
        id: String(h.id),
        complaintId: h.complaint_id ? String(h.complaint_id) : null,
        points: Number(h.points),
        reason: String(h.reason),
        badgeUnlocked: h.badge_unlocked ? String(h.badge_unlocked) : null,
        createdAt: String(h.created_at),
      })),
    },
  });
};
