import { Request, Response } from 'express';
import { getDb, resetDemoDatabase } from '../db/database.js';
import { AuthRequest, logAudit } from '../middleware/auth.middleware.js';
import {
  buildCopilotContextAndAnswer,
  computeContractorScorecards,
  computeDependencyGraph,
  computeEmergencyRouteRisks,
  computeHotspots,
  computePredictiveRisks,
  computeRootCauseRecords,
  computeSeasonalForecast,
  computeWardHealthScores,
} from '../services/intelligence.service.js';
import { loadAssets, loadWards, queryComplaints } from '../services/issue.mapper.js';
import { getActiveWeather, listWeatherScenarios, setWeatherScenario, syncLiveWeather } from '../services/weather.service.js';
import { syncClustersToDb } from '../services/clustering.service.js';
import { analyzeImageWithGemini, generateCopilotResponse } from '../services/gemini.service.js';
import { departmentForCategory, normalizeCategory } from '../utils/geo.js';
import { WeatherScenario } from '../types/index.js';

export const getReferenceData = (_req: Request, res: Response) => {
  const db = getDb();
  const wards = loadWards();
  const departments = db.prepare('SELECT * FROM departments ORDER BY name ASC').all();
  const contractors = db.prepare('SELECT * FROM contractors ORDER BY name ASC').all();
  const assets = loadAssets();
  const weather = getActiveWeather();
  res.json({
    success: true,
    data: { wards, departments, contractors, assets, weather },
  });
};

export const getIntelligenceOverview = (_req: Request, res: Response) => {
  const predictiveRisks = computePredictiveRisks();
  const rootCauses = computeRootCauseRecords();
  const seasonalForecast = computeSeasonalForecast();
  const dependencyGraph = computeDependencyGraph();
  const hotspots = computeHotspots();
  const emergencyRoutes = computeEmergencyRouteRisks();
  const wardHealth = computeWardHealthScores();
  const clusters = syncClustersToDb();
  const weather = getActiveWeather();
  res.json({
    success: true,
    data: {
      predictiveRisks,
      rootCauses,
      seasonalForecast,
      dependencyGraph,
      hotspots,
      emergencyRoutes,
      wardHealth,
      clusters,
      weather,
      persistedTables: ['complaint_clusters', 'infrastructure_risks', 'root_cause_records'],
      refreshedAt: new Date().toISOString(),
    },
  });
};

export const getClusters = (_req: Request, res: Response) => {
  const clusters = syncClustersToDb();
  res.json({ success: true, count: clusters.length, data: clusters });
};

export const refreshIntelligence = (req: AuthRequest, res: Response) => {
  const clusters = syncClustersToDb();
  const predictiveRisks = computePredictiveRisks();
  const rootCauses = computeRootCauseRecords();
  logAudit(
    req.user?.id,
    req.user?.role,
    'REFRESH_INTELLIGENCE',
    'INTELLIGENCE',
    'sqlite',
    `Persisted ${clusters.length} clusters, ${predictiveRisks.length} risks, ${rootCauses.patternInsights.length} root-cause records.`
  );
  res.json({
    success: true,
    message: 'Intelligence layer recomputed and persisted to SQLite.',
    data: {
      clustersCount: clusters.length,
      risksCount: predictiveRisks.length,
      rootCausesCount: rootCauses.patternInsights.length,
      refreshedAt: new Date().toISOString(),
    },
  });
};

export const getWorkOrders = (req: AuthRequest, res: Response) => {
  const db = getDb();
  const contractorFilter = req.user?.role === 'CONTRACTOR' ? req.user.contractorId : (req.query.contractorId as string | undefined);
  let sql = `
    SELECT wo.*, w.name as ward_name, d.name as department_name, ct.name as contractor_name
    FROM work_orders wo
    LEFT JOIN wards w ON w.id = wo.ward_id
    LEFT JOIN departments d ON d.id = wo.department_id
    LEFT JOIN contractors ct ON ct.id = wo.contractor_id
  `;
  const params: unknown[] = [];
  if (contractorFilter) {
    sql += ' WHERE wo.contractor_id = ?';
    params.push(contractorFilter);
  }
  sql += ' ORDER BY wo.priority_score DESC, wo.updated_at DESC';

  const rows = db.prepare(sql).all(...(params as (string | number | null)[])) as Record<string, unknown>[];
  res.json({
    success: true,
    data: rows.map((r) => ({
      id: String(r.id),
      clusterId: String(r.cluster_id),
      title: String(r.title),
      category: String(r.category),
      wardId: String(r.ward_id),
      wardName: String(r.ward_name || r.ward_id),
      departmentId: String(r.department_id),
      departmentName: String(r.department_name || r.department_id),
      contractorId: r.contractor_id ? String(r.contractor_id) : null,
      contractorName: r.contractor_name ? String(r.contractor_name) : null,
      status: String(r.status),
      priorityScore: Number(r.priority_score),
      complaintIds: JSON.parse(String(r.complaint_ids_json || '[]')),
      totalReports: Number(r.total_reports),
      scheduledDate: r.scheduled_date ? String(r.scheduled_date) : null,
      contractorResponse: String(r.contractor_response),
      rejectionReason: r.rejection_reason ? String(r.rejection_reason) : null,
      progressPercent: Number(r.progress_percent),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    })),
  });
};

export const respondToWorkOrder = (req: AuthRequest, res: Response) => {
  const db = getDb();
  const { id } = req.params;
  const { response, reason, progressPercent } = req.body || {};
  const wo = db.prepare('SELECT * FROM work_orders WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!wo) return res.status(404).json({ success: false, message: 'Work order not found' });

  if (req.user?.role === 'CONTRACTOR' && wo.contractor_id && String(wo.contractor_id) !== req.user.contractorId) {
    return res.status(403).json({ success: false, message: 'Access denied. This work order is assigned to another contractor.' });
  }

  const now = new Date().toISOString();
  const newResp = ['ACCEPTED', 'REJECTED'].includes(response) ? response : String(wo.contractor_response);
  const newPct = progressPercent !== undefined ? Math.min(100, Math.max(0, Number(progressPercent))) : Number(wo.progress_percent);
  const newStatus = newResp === 'REJECTED' ? 'UNDER_REVIEW' : newPct === 100 ? 'VERIFICATION_PENDING' : newPct > 0 ? 'IN_PROGRESS' : String(wo.status);

  db.prepare(`
    UPDATE work_orders SET contractor_response = ?, rejection_reason = ?, progress_percent = ?, status = ?, updated_at = ?
    WHERE id = ?
  `).run(newResp, reason || null, newPct, newStatus, now, id);

  logAudit(req.user?.id, req.user?.role, 'WORK_ORDER_RESPONSE', 'WORK_ORDER', id, `${newResp} (${newPct}%)`);
  res.json({ success: true, message: 'Work order updated.', data: { id, contractorResponse: newResp, progressPercent: newPct, status: newStatus } });
};

export const getContractorsAndScores = (_req: Request, res: Response) => {
  res.json({ success: true, data: computeContractorScorecards() });
};

export const getWarranties = (req: AuthRequest, res: Response) => {
  const db = getDb();
  const contractorFilter = req.user?.role === 'CONTRACTOR' ? req.user.contractorId : (req.query.contractorId as string | undefined);
  let sql = `
    SELECT wa.*, ct.name as contractor_name, wd.name as ward_name
    FROM warranties wa
    LEFT JOIN contractors ct ON ct.id = wa.contractor_id
    LEFT JOIN wards wd ON wd.id = wa.ward_id
  `;
  const params: unknown[] = [];
  if (contractorFilter) {
    sql += ' WHERE wa.contractor_id = ?';
    params.push(contractorFilter);
  }
  sql += " ORDER BY CASE wa.status WHEN 'BREACHED' THEN 0 ELSE 1 END, wa.end_date ASC";
  const rows = db.prepare(sql).all(...(params as (string | number | null)[])) as Record<string, unknown>[];
  res.json({
    success: true,
    data: rows.map((r) => ({
      id: String(r.id),
      repairId: String(r.repair_id),
      complaintId: String(r.complaint_id),
      contractorId: String(r.contractor_id),
      contractorName: String(r.contractor_name || r.contractor_id),
      wardName: String(r.ward_name || r.ward_id),
      locationName: String(r.location_name),
      repairType: String(r.repair_type),
      repairDate: String(r.repair_date),
      startDate: String(r.start_date),
      endDate: String(r.end_date),
      status: String(r.status),
      breachComplaintId: r.breach_complaint_id ? String(r.breach_complaint_id) : null,
    })),
  });
};

export const getBudgets = (_req: Request, res: Response) => {
  const db = getDb();
  const rows = db
    .prepare(`
      SELECT b.*, d.name as department_name, w.name as ward_name
      FROM budgets b
      LEFT JOIN departments d ON d.id = b.department_id
      LEFT JOIN wards w ON w.id = b.ward_id
      ORDER BY b.allocated_inr DESC
    `)
    .all() as Record<string, unknown>[];

  const items = rows.map((r) => ({
    id: String(r.id),
    fiscalYear: String(r.fiscal_year),
    departmentId: r.department_id ? String(r.department_id) : null,
    departmentName: String(r.department_name || 'Municipal Wide'),
    wardId: r.ward_id ? String(r.ward_id) : null,
    wardName: String(r.ward_name || 'All Wards'),
    projectName: String(r.project_name),
    allocatedInr: Number(r.allocated_inr),
    utilizedInr: Number(r.utilized_inr),
    remainingInr: Number(r.allocated_inr) - Number(r.utilized_inr),
    utilizationPct: Math.round((Number(r.utilized_inr) / Math.max(1, Number(r.allocated_inr))) * 100),
    category: String(r.category),
    status: String(r.status),
    isSimulated: Number(r.is_simulated) === 1,
  }));

  const totalAllocated = items.reduce((s, b) => s + b.allocatedInr, 0);
  const totalUtilized = items.reduce((s, b) => s + b.utilizedInr, 0);
  res.json({
    success: true,
    data: {
      summary: {
        totalAllocated,
        totalUtilized,
        totalRemaining: totalAllocated - totalUtilized,
        overallPct: Math.round((totalUtilized / Math.max(1, totalAllocated)) * 100),
        isSimulated: true,
      },
      items,
    },
  });
};

export const getMaintenanceSchedules = (_req: Request, res: Response) => {
  const db = getDb();
  const rows = db
    .prepare(`
      SELECT ms.*, w.name as ward_name, d.name as department_name, ct.name as contractor_name
      FROM maintenance_schedules ms
      LEFT JOIN wards w ON w.id = ms.ward_id
      LEFT JOIN departments d ON d.id = ms.department_id
      LEFT JOIN contractors ct ON ct.id = ms.contractor_id
      ORDER BY ms.scheduled_date ASC
    `)
    .all() as Record<string, unknown>[];

  res.json({
    success: true,
    data: rows.map((r) => ({
      id: String(r.id),
      title: String(r.title),
      type: String(r.type),
      wardId: String(r.ward_id),
      wardName: String(r.ward_name || r.ward_id),
      departmentId: String(r.department_id),
      departmentName: String(r.department_name || r.department_id),
      contractorName: r.contractor_name ? String(r.contractor_name) : null,
      complaintId: r.complaint_id ? String(r.complaint_id) : null,
      scheduledDate: String(r.scheduled_date),
      status: String(r.status),
      notes: String(r.notes || ''),
    })),
  });
};

export const createMaintenanceSchedule = (req: AuthRequest, res: Response) => {
  const db = getDb();
  const { title, type, wardId, departmentId, contractorId, complaintId, scheduledDate, notes } = req.body || {};
  if (!title || !scheduledDate) {
    return res.status(400).json({ success: false, message: 'Title and scheduledDate are required.' });
  }
  const id = `sch-${Date.now()}`;
  db.prepare(`
    INSERT INTO maintenance_schedules (id, title, type, ward_id, department_id, contractor_id, complaint_id, scheduled_date, status, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'SCHEDULED', ?)
  `).run(id, title, type || 'PREVENTIVE_MAINTENANCE', wardId || 'ward-central', departmentId || 'dept-pwd', contractorId || null, complaintId || null, scheduledDate, notes || '');
  logAudit(req.user?.id, req.user?.role, 'CREATE_SCHEDULE', 'SCHEDULE', id, title);
  res.status(201).json({ success: true, data: { id, title, scheduledDate } });
};

export const getWeather = (_req: Request, res: Response) => {
  res.json({
    success: true,
    data: { active: getActiveWeather(), scenarios: listWeatherScenarios() },
  });
};

export const switchWeatherScenario = (req: AuthRequest, res: Response) => {
  const scenario = String(req.body?.scenario || 'NORMAL') as WeatherScenario;
  const active = setWeatherScenario(scenario);
  // Immediately recompute & persist predictive risks so Monsoon Mode, Predictive Risk & Copilot stay in sync
  const risks = computePredictiveRisks();
  logAudit(req.user?.id, req.user?.role, 'SWITCH_WEATHER', 'WEATHER', active.id, `Scenario=${scenario}, RisksRefreshed=${risks.length}`);
  res.json({ success: true, data: { active, scenarios: listWeatherScenarios(), risksRefreshed: risks.length } });
};

export const refreshLiveWeather = async (_req: Request, res: Response) => {
  const result = await syncLiveWeather();
  res.json({ success: true, data: { ...result, scenarios: listWeatherScenarios() } });
};

export const getSocialSignals = (_req: Request, res: Response) => {
  const db = getDb();
  const rows = db
    .prepare('SELECT s.*, w.name as ward_name FROM social_signals s LEFT JOIN wards w ON w.id = s.ward_id ORDER BY s.reported_at DESC')
    .all() as Record<string, unknown>[];
  res.json({
    success: true,
    data: rows.map((r) => ({
      id: String(r.id),
      source: String(r.source),
      sourceLabel: String(r.source_label),
      rawText: String(r.raw_text),
      category: String(r.category),
      locationText: String(r.location_text),
      wardName: r.ward_name ? String(r.ward_name) : 'Unassigned',
      confidence: Number(r.confidence),
      status: String(r.status),
      reportedAt: String(r.reported_at),
    })),
  });
};

export const addSocialSignal = (req: AuthRequest, res: Response) => {
  const db = getDb();
  const { rawText, sourceLabel, locationText, wardId } = req.body || {};
  if (!rawText) return res.status(400).json({ success: false, message: 'Signal text is required.' });
  const category = normalizeCategory(String(rawText));
  const id = `sig-${Date.now()}`;
  db.prepare(`
    INSERT INTO social_signals (id, source, source_label, raw_text, category, location_text, ward_id, latitude, longitude, confidence, status, reported_at)
    VALUES (?, 'MANUAL_ENTRY', ?, ?, ?, ?, ?, 12.9716, 77.5946, 0.79, 'PENDING_REVIEW', ?)
  `).run(id, sourceLabel || 'Manual Public Report', String(rawText), category, locationText || 'Detected from text', wardId || 'ward-central', new Date().toISOString());
  res.status(201).json({ success: true, data: { id, category, status: 'PENDING_REVIEW' } });
};

export const getNotifications = (req: AuthRequest, res: Response) => {
  const db = getDb();
  if (!req.user) return res.json({ success: true, data: [] });
  const rows = db
    .prepare(`
      SELECT * FROM notifications
      WHERE user_id = ? OR (user_id IS NULL AND role_target = ?)
      ORDER BY created_at DESC
      LIMIT 40
    `)
    .all(req.user.id, req.user.role) as Record<string, unknown>[];

  res.json({
    success: true,
    data: rows.map((r) => ({
      id: String(r.id),
      complaintId: r.complaint_id ? String(r.complaint_id) : null,
      title: String(r.title),
      message: String(r.message),
      type: String(r.type),
      isRead: Number(r.is_read) === 1,
      createdAt: String(r.created_at),
    })),
  });
};

export const markNotificationsRead = (req: AuthRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Auth required' });
  const db = getDb();
  const { id } = req.body || {};
  if (id) {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(id);
  } else {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ? OR (user_id IS NULL AND role_target = ?)').run(
      req.user.id,
      req.user.role
    );
  }
  res.json({ success: true });
};

export const askCopilot = async (req: AuthRequest, res: Response) => {
  const question = String(req.body?.question || '').trim();
  if (!question) {
    return res.status(400).json({ success: false, message: 'Please enter a question for AI Copilot.' });
  }
  const { contextText, deterministicAnswer } = buildCopilotContextAndAnswer(question);
  const ai = await generateCopilotResponse(question, contextText);

  res.json({
    success: true,
    data: {
      question,
      answer: ai.answer || deterministicAnswer,
      isDemoMode: ai.isDemoMode,
      fallbackReason: ai.fallbackReason,
      provider: ai.isDemoMode ? 'data-grounded-fallback' : (process.env.GEMINI_MODEL || 'gemini-3.8-flash'),
      dataSources: ai.dataSources,
      contextSnapshotUsed: contextText.trim(),
      timestamp: new Date().toISOString(),
    },
  });
};

export const detectFromVehicleFrame = async (req: AuthRequest, res: Response) => {
  try {
    const file = req.file;
    const hint = String(req.body?.hint || 'pothole');
    const locationName = String(req.body?.locationName || 'Outer Ring Road Survey Frame #04');
    const wardId = String(req.body?.wardId || 'ward-east');
    const analysis = await analyzeImageWithGemini(file?.path, file?.mimetype || 'image/jpeg', hint);
    const dept = departmentForCategory(analysis.issueType);
    const db = getDb();

    const draftId = `DFT-${Math.floor(2000 + Math.random() * 7999)}`;
    const now = new Date().toISOString();
    const imgUrl = file ? `/uploads/${file.filename}` : 'https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=800&q=80';

    db.prepare(`
      INSERT INTO complaints (
        id, title, category, latitude, longitude, location_name, address, ward_id,
        severity, confidence, priority_score, priority_level, priority_explanation, priority_breakdown_json,
        status, reports, department_id, contractor_id, assigned_officer, cluster_id,
        is_repeat_failure, previous_repair_id, warranty_flag, escalation_level, sla_deadline,
        citizen_id, citizen_name, description, recommended_action, risk_factors_json, visible_damage_json,
        images_json, is_draft, source_type, is_demo, created_at, updated_at
      ) VALUES (
        ?, ?, ?, 12.9562, 77.7011, ?, ?, ?,
        ?, ?, ?, ?, 'Draft generated by Vehicle Camera Detector — requires authority confirmation.', '[]',
        'AI_ANALYSED', 1, ?, NULL, 'Field Survey Team', NULL,
        0, NULL, 0, 1, ?,
        NULL, 'Patrol Vehicle #CAM-04', ?, ?, ?, ?,
        ?, 1, 'VEHICLE_CAM', 1, ?, ?
      )
    `).run(
      draftId,
      `[DRAFT] ${analysis.title}`,
      analysis.issueType,
      locationName,
      locationName,
      wardId,
      analysis.severity,
      analysis.confidence,
      analysis.riskScore,
      analysis.riskScore >= 80 ? 'CRITICAL' : analysis.riskScore >= 60 ? 'HIGH' : 'MEDIUM',
      dept.id,
      new Date(Date.now() + 72 * 3600 * 1000).toISOString(),
      analysis.description,
      analysis.recommendedAction,
      JSON.stringify(analysis.riskFactors),
      JSON.stringify(analysis.visibleDamage),
      JSON.stringify([imgUrl]),
      now,
      now
    );

    res.status(201).json({
      success: true,
      data: {
        draftId,
        analysis,
        image: imgUrl,
        note: 'Saved as unverified DRAFT record. Must be approved by a municipal authority before publishing.',
      },
    });
  } catch (err) {
    console.error('Vehicle detection error:', err);
    res.status(500).json({ success: false, message: 'Vehicle frame detection failed.' });
  }
};

export const getAuditLogs = (_req: Request, res: Response) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 60').all();
  res.json({ success: true, data: rows });
};

export const resetDemoData = (req: AuthRequest, res: Response) => {
  resetDemoDatabase();
  logAudit(req.user?.id, req.user?.role, 'RESET_DEMO_DATA', 'DATABASE', 'civicsense.db', 'Demo database reset to initial state.');
  res.json({ success: true, message: 'Demo database successfully reset to initial Bengaluru dataset.' });
};

export const getPublicTransparency = (_req: Request, res: Response) => {
  const issues = queryComplaints({ includeDetails: false });
  const wardHealth = computeWardHealthScores();
  const db = getDb();
  const budgets = db.prepare('SELECT SUM(allocated_inr) as alloc, SUM(utilized_inr) as util FROM budgets').get() as {
    alloc: number;
    util: number;
  };
  const open = issues.filter((i) => !['RESOLVED', 'VERIFIED', 'REJECTED'].includes(i.status));
  const resolved = issues.filter((i) => i.status === 'RESOLVED' || i.status === 'VERIFIED');
  const overdue = open.filter((i) => i.isOverdue);

  const resolvedDurations = resolved
    .filter((i) => i.resolvedAt)
    .map((i) => Math.max(0.5, (new Date(i.resolvedAt!).getTime() - new Date(i.createdAt).getTime()) / 86400000));
  const avgResolutionDays =
    resolvedDurations.length > 0
      ? Number((resolvedDurations.reduce((a, b) => a + b, 0) / resolvedDurations.length).toFixed(1))
      : 0;

  res.json({
    success: true,
    data: {
      totalComplaints: issues.length,
      totalCitizenReports: issues.reduce((s, i) => s + i.reports, 0),
      openComplaints: open.length,
      resolvedComplaints: resolved.length,
      overdueComplaints: overdue.length,
      avgResolutionDays,
      budgetAllocatedInr: Number(budgets?.alloc || 0),
      budgetUtilizedInr: Number(budgets?.util || 0),
      budgetSimulated: true,
      wardPerformance: wardHealth,
      weather: getActiveWeather(),
      // Zero personal info exposed!
      publicIssues: issues.map((i) => ({
        id: i.id,
        title: i.title,
        category: i.category,
        wardName: i.wardName,
        locationName: i.locationName,
        latitude: i.latitude,
        longitude: i.longitude,
        severity: i.severity,
        priorityScore: i.priorityScore,
        status: i.status,
        reports: i.reports,
        ageInDays: i.ageInDays,
        createdAt: i.createdAt,
      })),
    },
  });
};
