import dotenv from 'dotenv';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import path from 'path';
import apiRoutes from './routes/api.routes.js';
import { getDb } from './db/database.js';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const app = express();
const PORT = Number(process.env.PORT) || 5000;

// Initialize SQLite database & seed demo data on startup
getDb();

const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:4173',
  'http://localhost:3000',
  process.env.CLIENT_ORIGIN,
].filter(Boolean) as string[];

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (
        allowedOrigins.includes(origin) ||
        origin.endsWith('.vercel.app') ||
        process.env.NODE_ENV !== 'production'
      ) {
        return callback(null, true);
      }
      return callback(new Error('CORS origin not allowed'));
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Static uploaded files
const uploadsDir = path.join(process.cwd(), 'uploads');
app.use('/uploads', express.static(uploadsDir));

// API routes
app.use('/api', apiRoutes);

// Health check
app.get('/health', (_req, res) => {
  res.json({
    status: 'online',
    service: 'CivicSense Infrastructure Intelligence Engine',
    database: 'sqlite (node:sqlite)',
    geminiConfigured: !!process.env.GEMINI_API_KEY,
    timestamp: new Date().toISOString(),
  });
});

// Centralized error handler (including multer validation errors)
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Server error:', err.message);
  res.status(400).json({
    success: false,
    message: err.message || 'An unexpected server error occurred.',
  });
});

app.listen(PORT, () => {
  console.log(`\n==================================================`);
  console.log(`CivicSense API Server running on http://localhost:${PORT}`);
  console.log(`Database: SQLite (data/civicsense.db)`);
  console.log(`Gemini AI: ${process.env.GEMINI_API_KEY ? `ACTIVE (${process.env.GEMINI_MODEL || 'gemini-3.8-flash'})` : 'DEMO FALLBACK MODE'}`);
  console.log(`==================================================\n`);
});
