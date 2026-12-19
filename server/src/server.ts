import dotenv from 'dotenv';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import path from 'path';
import apiRoutes from './routes/api.routes.js';
import { getDb } from './db/database.js';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const HOST = '0.0.0.0';

// Initialize SQLite database & seed demo data on startup
getDb();

const extraOrigins = (process.env.CLIENT_ORIGIN || '')
  .split(',')
  .map((s) => s.trim().replace(/\/$/, ''))
  .filter(Boolean);

const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:4173',
  'http://localhost:3000',
  ...extraOrigins,
];

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      const clean = origin.replace(/\/$/, '');
      if (
        allowedOrigins.includes(clean) ||
        clean.endsWith('.vercel.app') ||
        process.env.NODE_ENV !== 'production'
      ) {
        return callback(null, true);
      }
      return callback(new Error(`CORS origin not allowed: ${origin}`));
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Static uploaded files (uses UPLOADS_DIR for Render Persistent Disk)
const uploadsDir = process.env.UPLOADS_DIR ? path.resolve(process.env.UPLOADS_DIR) : path.join(process.cwd(), 'uploads');
app.use('/uploads', express.static(uploadsDir));

// API routes
app.use('/api', apiRoutes);

// Health check
app.get('/health', (_req, res) => {
  res.json({
    status: 'online',
    service: 'CivicSense Infrastructure Intelligence Engine',
    database: 'sqlite (node:sqlite)',
    environment: process.env.NODE_ENV || 'development',
    geminiConfigured: !!process.env.GEMINI_API_KEY,
    geminiModel: process.env.GEMINI_MODEL || 'gemini-3.8-flash',
    timestamp: new Date().toISOString(),
  });
});

// Centralized error handler (including multer & CORS errors)
app.use((err: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
  const isCors = err.message?.startsWith('CORS origin not allowed');
  const isClientErr = isCors || err.name === 'MulterError' || err.message?.includes('Only JPG');
  const status = err.status || (isCors ? 403 : isClientErr ? 400 : 500);
  console.error(`[${status}] Server error:`, err.message);
  res.status(status).json({
    success: false,
    message:
      status === 500 && process.env.NODE_ENV === 'production'
        ? 'An internal server error occurred.'
        : err.message || 'An unexpected server error occurred.',
  });
});

app.listen(PORT, HOST, () => {
  console.log(`\n==================================================`);
  console.log(`CivicSense API Server running on http://${HOST}:${PORT}`);
  console.log(`Database Dir: ${process.env.DATA_DIR || path.join(process.cwd(), 'data')}`);
  console.log(`Uploads Dir:  ${uploadsDir}`);
  console.log(`Gemini AI: ${process.env.GEMINI_API_KEY ? `ACTIVE (${process.env.GEMINI_MODEL || 'gemini-3.8-flash'})` : 'DEMO FALLBACK MODE'}`);
  console.log(`==================================================\n`);
});
