import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { getDb } from '../db/database.js';
import { UserRole } from '../types/index.js';

const JWT_SECRET = process.env.JWT_SECRET || 'civicsense-dev-secret-change-in-production-2026';
if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
  console.warn('⚠️  SECURITY WARNING: JWT_SECRET is not set in production. Set a strong secret environment variable.');
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  wardId?: string;
  departmentId?: string;
  contractorId?: string;
}

export interface AuthRequest extends Request {
  user?: AuthUser;
}

export function signToken(user: AuthUser): string {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      wardId: user.wardId,
      departmentId: user.departmentId,
      contractorId: user.contractorId,
    },
    JWT_SECRET,
    { expiresIn: '24h' }
  );
}

export function verifyToken(token: string): AuthUser | null {
  try {
    return jwt.verify(token, JWT_SECRET) as AuthUser;
  } catch {
    return null;
  }
}

export function authenticateOptional(req: AuthRequest, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice(7);
    const decoded = verifyToken(token);
    if (decoded) req.user = decoded;
  }
  next();
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: 'Authentication required. Please sign in.' });
  }
  const token = header.slice(7);
  const decoded = verifyToken(token);
  if (!decoded) {
    return res.status(401).json({ success: false, message: 'Invalid or expired session token.' });
  }
  req.user = decoded;
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Access denied. Required role: ${roles.join(' or ')}.`,
      });
    }
    next();
  };
}

export function logAudit(
  userId: string | undefined,
  userRole: string | undefined,
  action: string,
  entityType: string,
  entityId: string | undefined,
  details: string
): void {
  try {
    const db = getDb();
    db.prepare(`
      INSERT INTO audit_logs (id, user_id, user_role, action, entity_type, entity_id, details, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      `aud-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      userId || 'anonymous',
      userRole || 'GUEST',
      action,
      entityType,
      entityId || null,
      details,
      new Date().toISOString()
    );
  } catch (err) {
    console.warn('Audit log write warning:', err);
  }
}
