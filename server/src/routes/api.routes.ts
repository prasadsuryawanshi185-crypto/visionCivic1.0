import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { rateLimit } from 'express-rate-limit';
import {
  register,
  login,
  getMe,
  updateProfile,
  forgotPassword,
  resetPassword,
  getCivicCreditsLeaderboard,
} from '../controllers/auth.controller.js';
import {
  getAllIssues,
  getIssueById,
  createIssue,
  uploadImage,
  analyzeImage,
  previewPriority,
  updateIssueStatus,
  verifyRepairDecision,
  getDashboardStats,
} from '../controllers/issue.controller.js';
import {
  getReferenceData,
  getIntelligenceOverview,
  getClusters,
  refreshIntelligence,
  getWorkOrders,
  respondToWorkOrder,
  getContractorsAndScores,
  getWarranties,
  getBudgets,
  getMaintenanceSchedules,
  createMaintenanceSchedule,
  getWeather,
  switchWeatherScenario,
  refreshLiveWeather,
  getSocialSignals,
  addSocialSignal,
  getNotifications,
  markNotificationsRead,
  askCopilot,
  detectFromVehicleFrame,
  getAuditLogs,
  resetDemoData,
  getPublicTransparency,
} from '../controllers/platform.controller.js';
import { authenticateOptional, requireAuth, requireRole } from '../middleware/auth.middleware.js';

const router = Router();

// Configure multer with strict file type & size validation
const uploadsDir = process.env.UPLOADS_DIR ? path.resolve(process.env.UPLOADS_DIR) : path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const allowedMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext) ? ext : '.jpg';
    cb(null, `civicsense-${Date.now()}-${Math.round(Math.random() * 1e9)}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (allowedMimeTypes.has(file.mimetype)) cb(null, true);
    else cb(new Error('Only JPG, PNG, WEBP, and GIF image files are allowed.'));
  },
});

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 60, standardHeaders: true, legacyHeaders: false });
const aiLimiter = rateLimit({ windowMs: 5 * 60 * 1000, max: 40, standardHeaders: true, legacyHeaders: false });

// --- Auth ---
router.post('/auth/register', authLimiter, register);
router.post('/auth/login', authLimiter, login);
router.post('/auth/forgot-password', authLimiter, forgotPassword);
router.post('/auth/reset-password', authLimiter, resetPassword);
router.get('/auth/me', requireAuth, getMe);
router.patch('/auth/profile', requireAuth, updateProfile);

// --- Reference & Public Transparency ---
router.get('/reference', getReferenceData);
router.get('/public/transparency', getPublicTransparency);

// --- Complaints / Issues ---
router.get('/issues', authenticateOptional, getAllIssues);
router.get('/issues/:id', authenticateOptional, getIssueById);
router.post('/issues/preview-priority', authenticateOptional, previewPriority);
router.post('/issues', authenticateOptional, createIssue);
router.post('/upload', upload.array('images', 5), uploadImage);
router.post('/analyze', aiLimiter, upload.single('image'), analyzeImage);
router.patch('/issues/:id/status', requireAuth, requireRole('AUTHORITY', 'CONTRACTOR'), updateIssueStatus);
router.post('/issues/:id/verify', requireAuth, requireRole('AUTHORITY'), verifyRepairDecision);

// --- Dashboard & Intelligence ---
router.get('/dashboard/stats', getDashboardStats);
router.get('/intelligence/overview', getIntelligenceOverview);
router.get('/intelligence/clusters', getClusters);
router.post('/intelligence/refresh', requireAuth, requireRole('AUTHORITY'), refreshIntelligence);
router.post('/copilot/ask', aiLimiter, requireAuth, requireRole('AUTHORITY'), askCopilot);
router.post('/vehicle-detect', aiLimiter, requireAuth, requireRole('AUTHORITY'), upload.single('image'), detectFromVehicleFrame);

// --- Work Orders, Contractors & Warranties ---
router.get('/work-orders', requireAuth, getWorkOrders);
router.patch('/work-orders/:id/respond', requireAuth, requireRole('CONTRACTOR', 'AUTHORITY'), respondToWorkOrder);
router.get('/contractors/scorecards', getContractorsAndScores);
router.get('/warranties', authenticateOptional, getWarranties);

// --- Governance, Budgets, Calendar, Weather, Signals ---
router.get('/budgets', getBudgets);
router.get('/schedules', getMaintenanceSchedules);
router.post('/schedules', requireAuth, requireRole('AUTHORITY'), createMaintenanceSchedule);
router.get('/weather', getWeather);
router.post('/weather/scenario', requireAuth, requireRole('AUTHORITY'), switchWeatherScenario);
router.post('/weather/sync-live', requireAuth, requireRole('AUTHORITY'), refreshLiveWeather);
router.get('/signals', getSocialSignals);
router.post('/signals', authenticateOptional, addSocialSignal);

// --- Notifications & Credits ---
router.get('/notifications', requireAuth, getNotifications);
router.post('/notifications/read', requireAuth, markNotificationsRead);
router.get('/credits', authenticateOptional, getCivicCreditsLeaderboard);

// --- Admin Audit & Reset ---
router.get('/audit-logs', requireAuth, requireRole('AUTHORITY'), getAuditLogs);
router.post('/admin/reset-demo', requireAuth, requireRole('AUTHORITY'), resetDemoData);

export default router;
